import {createServer} from 'node:http'
import {readFileSync,createReadStream} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {campaignMission} from './net/campaign.js'
import {ladder} from './net/ladder.js'
import {changes} from './net/wire.js'
import {createMatch,snapshot} from './net/match.js'
import {configure} from './src/setup.js'

const wasmUrl=new URL('./public/game.wasm',import.meta.url)
const htmlUrl=new URL('./index.html',import.meta.url)
const fail=(status,message)=>Object.assign(new Error(message),{status})

async function request(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw fail(415,'JSON erwartet')
  const origin=req.headers.origin
  if(origin&&origin!=='http://'+req.headers.host&&origin!=='https://'+req.headers.host)throw fail(403,'Fremde Herkunft')
  let body=''
  req.setEncoding('utf8')
  for await(const part of req){
    body+=part
    if(body.length>98304)throw fail(413,'Befehlspaket zu groß')
  }
  try{
    const data=JSON.parse(body)
    if(data&&typeof data==='object'&&!Array.isArray(data))return data
  }catch{}
  throw fail(400,'Ungültige Anfrage')
}

export function gameServer(){
  const rooms=new Set(),codes=new Map(),wasm=readFileSync(wasmUrl)
  const ratings=ladder()
  let pending=0
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    try{
      if(req.method==='GET'&&(req.url==='/'||req.url==='/index.html')){
        res.setHeader('Content-Type','text/html; charset=utf-8')
        createReadStream(htmlUrl).on('error',()=>{res.statusCode=404;res.end('npm run build')}).pipe(res)
        return
      }
      if(req.method!=='POST'||!['/net/join','/net/frame','/net/ladder','/net/rematch'].includes(req.url))throw fail(404,'Unbekannter Pfad')
      const data=await request(req)
      const {room,role,token,commands=[],seq=0}=data
      const json=object=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(object))}
      if(req.url==='/net/ladder')return json(ratings.table())
      let match=codes.get(room)
      if(req.url==='/net/join'){
        const ranked=data.ranked===true
        let mission=null
        if(data.mission!=null){
          if(role!=='host'||ranked)throw fail(400,'Koop-Feldzüge sind ungewertet und werden vom Gastgeber eröffnet.')
          mission=campaignMission(data.mission)
          if(!mission)throw fail(400,'Ungültiger Feldzugseinsatz.')
        }
        let player
        if(role==='opponent'){
          if(!match||match.mission||room!==match.room)throw fail(403,'Raumcode ungültig')
          if(match.ranked!==ranked)throw fail(400,match.ranked?'Bitte Wertung und Kürzel wählen.':'Dieser Raum ist ungewertet.')
        }
        if(ranked&&['host','opponent'].includes(role)){
          player=ratings.player(data.alias,data.aliasKey)
          if(role==='opponent'&&[...match.seats.values()].some(p=>p.player===player))throw fail(403,'Zwei unterschiedliche Kürzel benötigt.')
        }
        if(role==='host'){
          if(rooms.size+pending>=16)throw fail(503,'Alle Räume belegt')
          pending++
          try{match=await createMatch(wasm,configure,mission)}finally{pending--}
          match.ranked=ranked
          rooms.add(match)
          for(const code of [match.room,match.allyCode,match.spectatorCode])if(!ranked||code!==match.allyCode)codes.set(code,match)
        }
        const seat=match?.join(role==='host'?match.room:room,role,token)
        if(!seat)throw fail(403,'Raumcode ungültig oder Platz belegt')
        if(player)seat.player=player
        json({
          mission:match.mission,ranked:match.ranked,round:match.round,alias:seat.player?.name,aliasKey:seat.player?.key,
          room:seat.room,role:seat.role,team:seat.team,token:seat.token,sequence:seat.sequence,
          ...(seat.role==='host'?{allyCode:match.ranked?undefined:match.allyCode,spectatorCode:match.spectatorCode}:{})
        })
        return
      }
      const seat=match?.seats.get(token)
      if(!seat||room!==seat.room)throw fail(403,'Sitzung abgelaufen')
      if(req.url==='/net/rematch'){
        const accepted=match.rematch(seat,data.round)
        if(accepted===null)throw fail(400,'Revanche nicht verfügbar.')
        return json({accepted})
      }
      if(!Array.isArray(commands)||commands.length>512||!Number.isSafeInteger(seq))throw fail(400,'Ungültige Befehlsliste')
      const now=Date.now()
      if(now-seat.lastPoll<30)throw fail(429,'Zu viele Anfragen')
      match.active=seat.last=seat.lastPoll=now
      // An interrupted response may cause the same batch to be resent.
      const error=commands.length&&seq!==seat.sequence?match.process(seat,seq,commands):0
      ratings.score(match)
      const info=match.status()
      if(seat.player&&match.ratings)info.rating=match.ratings[seat.team]
      const state=snapshot(match.engine.state,seat)
      // Never use a different seat's baseline, even if both share an army.
      // Missing ACK, a new tab or a dropped response requests a key frame.
      const base=seat.previous&&data.base===seat.frame?seat.frame:0
      const packet=base?changes(seat.previous,state):state
      seat.previous=state
      seat.frame=(seat.frame||0)+1
      const gzip=/\bgzip\b/.test(req.headers['accept-encoding']||'')
      const buffer=Buffer.from(packet.buffer,packet.byteOffset,packet.byteLength)
      const payload=gzip?gzipSync(buffer,{level:1}):buffer
      // Adapt download cadence for large armies. The simulation always
      // continues at 10 Hz. Budget for request headers and input batches.
      const bytes=payload.length+Number(req.headers['content-length']||0)+1200
      const delay=Math.max(100,Math.min(1500,Math.ceil(bytes/175)))
      const header={...info,code:error,sequence:seat.sequence,base,frame:seat.frame,delay}
      res.setHeader('X-Aphelion',JSON.stringify(header))
      res.setHeader('Content-Type','application/octet-stream')
      if(gzip)res.setHeader('Content-Encoding','gzip')
      res.end(payload)
    }catch(error){
      res.statusCode=error.status||500
      res.end(error.status?error.message:'Serverfehler')
      if(!error.status)console.error(error)
    }
  })
  const timer=setInterval(()=>{
    for(const room of rooms){
      if(Date.now()-room.active>15*60*1000){
        rooms.delete(room)
        for(const code of [room.room,room.allyCode,room.spectatorCode])codes.delete(code)
      }else {room.tick();ratings.score(room)}
    }
  },100)
  timer.unref()
  server.once('close',()=>clearInterval(timer))
  return server
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3100)
  gameServer().listen(port,host,()=>console.log('Aphelion http://'+host+':'+port))
}
