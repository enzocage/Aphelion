import {FIRST,ROW,EXTRA,BULLETS,SETTINGS,SERVICE} from './engine.js'

// Leave immutable specs, map settings and empty projectile slots out of the
// half-second snapshots. Rebuild a full state only when the user seeks.
export function snapshot(s){
  const count=s[31]
  const shots=[]
  for(let i=BULLETS;i<SETTINGS;i+=16){
    if(s[i])shots.push(i,...s.subarray(i,i+16))
  }
  return {
    accounts:s.slice(0,64),rival:s.slice(SETTINGS+40,SETTINGS+64),units:s.slice(FIRST,FIRST+count*ROW),
    areas:s.slice(SERVICE,SERVICE+6*count),more:s.slice(EXTRA,EXTRA+count*16),shots:Float32Array.from(shots)
  }
}
export function readFrame(live,frame){
  const s=live.slice()
  s.fill(0,FIRST,SETTINGS);s.fill(0,SERVICE);s.set(frame.areas,SERVICE)
  if(frame.rival)s.set(frame.rival,SETTINGS+40)
  s.set(frame.accounts);s.set(frame.units,FIRST);s.set(frame.more,EXTRA)
  for(let j=0;j<frame.shots.length;j+=17)s.set(frame.shots.subarray(j+1,j+17),frame.shots[j])
  return s
}

// IndexedDB can store typed arrays directly. A blocked file: origin still
// has a tab-local copy of the recording alongside the in-memory save slot.
let local
function recordings(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('aphelion-replays',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('matches')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
}
export async function saveFrames(id,history){
  const value={id,frames:history.slice()}
  local=value
  try{
    const db=await recordings()
    const tx=db.transaction('matches','readwrite')
    tx.objectStore('matches').put(value,'last')
    db.close()
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    return true
  }catch{return false}
}
export async function loadFrames(id){
  if(!id)return []
  if(local?.id===id)return local.frames.slice()
  try{
    const db=await recordings()
    const req=db.transaction('matches').objectStore('matches').get('last')
    db.close()
    const value=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=reject})
    return value?.id===id?value.frames:[]
  }catch{return []}
}
