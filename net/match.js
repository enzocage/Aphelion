import {populate} from '../src/setup.js'
import {systemForSeed} from '../src/systems.js'
import {randomBytes} from 'node:crypto'
import {FIRST,ROW,extra,BULLETS,SETTINGS,SERVICE,home,loadEngine,catalog} from '../src/engine.js'

const invite=()=>randomBytes(6).toString('hex').toUpperCase()
const token=()=>randomBytes(24).toString('hex')
const allowed=new Set([2,3,4,6,7,8,9,13,14,16,17,18,20,22,23,25,27])
const valid=(s,i)=>Number.isInteger(i)&&i>=FIRST&&i<FIRST+ROW*s[31]&&(i-FIRST)%ROW===0
const visibility=(s,i,team)=>s[i+2]===team?2:s[team?extra(i)+8:i+26]

function swap(s,a,b){
  const v=s[a];s[a]=s[b];s[b]=v
}
// Blood commands operate from the local army's perspective. Only the ledger
// fields are relative. Time, IDs and victory status are global.
function mirror(s){
  for(const field of [1,2,3,4,5,6,10,11,12,13,14])swap(s,field,32+field)
  for(const field of [9,14,24])swap(s,SETTINGS+field,SETTINGS+field+1)
  for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW)if(s[i+2]<2)s[i+2]=1-s[i+2]
}

function accept(engine,team,row){
  if(!Array.isArray(row)||row.length!==7||!row.every(Number.isFinite))return 1
  const [action,param,target,x,y,z,planet]=row
  if(!allowed.has(action)||!Number.isInteger(target)||target<0||!Number.isInteger(param)||param<0)return 1
  if(planet!==0&&planet!==1)return 1
  const s=engine.state,owner=action===2?target:param
  if(s[8])return 1
  if(!valid(s,owner)||s[owner]<=0||s[owner+2]!==team||s[owner+32]>0)return 1
  if(action===2){
    if(!Object.hasOwn(catalog,param)||planet!==s[owner+28])return 1
  }else if(action===8||action===13){
    if(target>1)return 1
  }else if(action===22){
    if(target>2||!Number.isInteger(x)||x<0||x>2)return 1
  }else if(action===27){
    if(![6,7,23].includes(target)||Math.hypot(x,y,z)>2.001)return 1
  }else if(target){
    if(!valid(s,target)||visibility(s,target,team)<1)return 1
    if(action===23&&visibility(s,target,team)<2)return 1
  }
  if(action===16){
    if(x<0||x>5000)return 1
  }else if([2,3,8,17,18,20,25].includes(action)||action===13&&[375,226,380].includes(s[owner+1])){
    if(Math.abs(Math.hypot(x,y,z)-1)>.01)return 1
  }
  if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>5000)return 1
  const prior=s[24],serial=s[owner+18]
  s[24]=planet
  if(team)mirror(s)
  try{return engine.command(action,param,target,{x,y,z})}
  finally{
    if(team){
      mirror(s)
      // A manual pulse was created under the acting player's local side.
      if(action===25)for(let q=BULLETS;q<SETTINGS;q+=16){
        if(s[q]===8&&s[q+15]===serial)s[q+1]=1
      }
      if(Math.abs(s[8])===1)s[8]*=-1
    }
    s[24]=prior
  }
}

export function snapshot(s,seat){
  const out=s.slice(),team=seat.team,observer=seat.role==='spectator'
  if(team){
    mirror(out)
    if(Math.abs(out[8])===1)out[8]*=-1
  }
  if(!observer){
    out.fill(0,32,64)
    out.fill(0,17,21)
  }
  const seen=new Set()
  for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW){
    const v=observer?2:visibility(s,i,team)
    if(v===2)seen.add(s[i+18])
    const aux=extra(i)
    out[i+26]=v
    // Do not leak the other side's detection channels or hidden orders.
    out[aux+8]=0
    if(observer||out[i+2]===0)continue
    out.fill(0,aux,aux+16)
    const area=SERVICE+(i-FIRST)/ROW*6
    out.fill(0,area,area+6)
    if(v>=2){
      out[aux+11]=s[aux+11];out[aux+4]=s[aux+4]
      out.fill(0,i+6,i+11);out[i+12]=0
      out.fill(0,i+20,i+26);out[i+33]=0
      out.fill(0,i+29,i+32);out.fill(0,i+35,i+40)
      continue
    }
    out.fill(0,i,i+ROW)
    if(v===1&&s[i]>0){
      // A neutral contact has a fixed dummy hull, type and health.
      out[i]=1;out[i+1]=265;out[i+2]=1
      out.set(s.subarray(i+3,i+6),i+3)
      out[i+15]=1;out[i+26]=1;out[i+28]=s[i+28]
    }
    if(i===s[15]){out[i+1]=s[i+1];out[i+34]=s[i+34]}
  }
  if(!observer){
    // Leave no heading or target data from projectiles outside vision.
    for(let b=BULLETS;b<SETTINGS;b+=16){
      if(!out[b])continue
      if(!seen.has(out[b+15])){
        out.fill(0,b,b+16)
        continue
      }
      if(team)out[b+1]=1-out[b+1]
      if(out[b+14]&&!seen.has(out[b+14]))out.fill(0,b+13,b+15)
    }
  }
  return out
}

export async function createMatch(bytes,configure,mission=null){
  const engine=await loadEngine(bytes)
  if(mission){
    const settings=configure(engine,systemForSeed(mission.seed),mission)
    engine.command(0,0,0,home)
    populate(engine,settings)
  }else{
    configure(engine)
    engine.command(0,3,0,home)
  }
  const room=invite(),allyCode=invite(),spectatorCode=invite(),seats=new Map()
  const match={room,mission,allyCode,spectatorCode,engine,seats,active:Date.now(),round:1,ranked:false,ratings:null}
  function join(code,role,key){
    if(role==='reconnect'){
      const seat=seats.get(key)
      if(!seat||seat.room!==code)return null
      seat.last=Date.now();seat.lastPoll=0
      return seat
    }
    if(role==='host'){
      if(seats.size!==0)return null
    }else if(role==='opponent'){
      if(mission||code!==room||[...seats.values()].some(p=>p.team===1))return null
    }else if(role==='ally'){
      if(match.ranked||code!==allyCode||[...seats.values()].filter(p=>p.role==='ally').length>=3)return null
    }else if(role==='spectator'){
      if(code!==spectatorCode||[...seats.values()].filter(p=>p.role==='spectator').length>=8)return null
    }else return null
    const seat={room:code,role,team:role==='opponent'?1:0,token:token(),last:Date.now(),sequence:0,lastPoll:0}
    seats.set(seat.token,seat)
    return seat
  }
  function status(now=Date.now()){
    const players=[...seats.values()].filter(p=>p.role!=='spectator'&&now-p.last<15000)
    const both=mission
      ?players.some(p=>p.role==='host')&&players.some(p=>p.role==='ally')
      :new Set(players.map(p=>p.team)).size===2
    return {players:players.length,phase:engine.state[8]?'ended':both?'playing':'waiting'}
  }
  function tick(){
    if(status().phase==='playing')engine.command(1,0,0,{x:.1})
  }
  function process(seat,seq,commands){
    if(seat.role==='spectator'||status().phase!=='playing'||seq!==seat.sequence+1)return 1
    seat.sequence=seq
    let error=0
    for(const row of commands){
      const code=accept(engine,seat.team,row)
      if(code&&!error)error=code
    }
    return error
  }
  function rematch(seat,round){
    if(!match.ranked||!seat.player||!Number.isSafeInteger(round)||round<1||round>match.round)return null
    if(round<match.round)return true
    if(!match.ratings)return null
    seat.agreed=round
    seat.last=Date.now()
    const players=[...seats.values()].filter(s=>s.player)
    if(!players.every(p=>p.agreed===round&&Date.now()-p.last<5000))return false
    configure(engine)
    engine.command(0,3,0,home)
    match.ratings=null
    match.round++
    for(const s of seats.values())s.previous=null
    return true
  }
  return Object.assign(match,{join,status,tick,process,rematch})
}
