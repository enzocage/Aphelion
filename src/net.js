import {getSetting,saveSetting} from './storage.js'
import {applyChanges} from '../net/wire.js'

export async function leaderboard(){
  const response=await fetch('/net/ladder',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)})
  if(!response.ok)throw Error('Keine lokale Rangliste auf diesem Server.')
  return response.json()
}

// One in-flight frame per client. Keep an unacknowledged input batch for a
// retry after a transient outage. The server acknowledges each sequence once.
export async function connect({room='',role='host',token='',mission=null,ranked=false,alias='',onState=()=>{},onError=()=>{}}={}){
  if(!/^https?:$/.test(location.protocol))throw Error('Öffne Aphelion über den Spielserver.')
  room=room.trim().toUpperCase()
  if(role==='reconnect'&&!token){
    try{token=sessionStorage.getItem('aphelion.seat.'+room)}catch{}
    if(!token)throw Error('Kein Sitz für diesen Raum in diesem Tab.')
  }
  const controller=new AbortController()
  async function post(url,data){
    const response=await fetch('/net/'+url,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)])
    })
    if(!response.ok){
      const reason=await response.text()
      throw Object.assign(Error(reason.length<128?reason:'Kein Aphelion-Server erreichbar'),{status:response.status})
    }
    return response
  }
  alias=alias.normalize('NFC').trim()
  const key=name=>'aphelion.rank.'+name.toLowerCase()
  const ranking=ranked&&['host','opponent'].includes(role)?{ranked,alias,aliasKey:getSetting(key(alias))}:{}
  const joined=await post('join',{room,role,token,mission,...ranking})
  if(!joined.headers.get('content-type')?.includes('application/json'))throw Error('Öffne Aphelion über den Spielserver.')
  const seat=await joined.json()
  if(seat.aliasKey){
    saveSetting(key(seat.alias),seat.aliasKey)
    delete seat.aliasKey
  }
  try{sessionStorage.setItem('aphelion.seat.'+seat.room,seat.token)}catch{}
  const queue=[]
  let previous=null,base=0
  let sent=[],timer,paused=true,busy=false,sequence=seat.sequence
  function command(action,param=0,target=0,{x=0,y=0,z=0,planet=0}={}){
    if(controller.signal.aborted||seat.role==='spectator'||paused||queue.length>=4096)return 1
    queue.push([action,param,target,x,y,z,planet])
    return 0
  }
  async function rematch(){
    const response=await post('rematch',{room:seat.room,token:seat.token,round:seat.round})
    return (await response.json()).accepted
  }
  function close(){
    clearTimeout(timer)
    controller.abort()
  }
  async function frame(){
    if(controller.signal.aborted)return
    const started=performance.now()
    if(!sent.length)sent=queue.splice(0,512)
    try{
      const data={base,room:seat.room,token:seat.token,seq:sequence+(sent.length?1:0),commands:sent}
      const res=await post('frame',data)
      const info=JSON.parse(res.headers.get('X-Aphelion'))
      const payload=await res.arrayBuffer()
      if(info.base&&(!previous||info.base!==base))throw Error('Fehlender Bezugszustand')
      const state=info.base?applyChanges(previous,new Uint32Array(payload)):new Float32Array(payload)
      base=info.frame
      previous=state.slice()
      if(controller.signal.aborted)return
      sent=[];sequence=info.sequence
      paused=info.phase!=='playing'
      if(paused)queue.length=0
      busy=false
      connection.rating=info.rating
      onState(state,info)
      if(info.phase!=='ended')timer=setTimeout(frame,Math.max(1,(info.delay||100)-(performance.now()-started)))
    }catch(error){
      if(controller.signal.aborted)return
      paused=true;base=0;previous=null
      if(error.status===403||error.status===400){close();onError(error.message);return}
      if(!busy)onError('Verbindung unterbrochen. Neuer Versuch läuft.')
      busy=true
      timer=setTimeout(frame,1000)
    }
  }
  const connection={...seat,command,close,rematch}
  timer=setTimeout(frame,0)
  return connection
}
