import catalog from "./catalog.json" with {type:"json"}
export const FIRST=9664, ROW=40
export const LIMIT=2000, EXTRA=FIRST+ROW*LIMIT, BULLETS=EXTRA+16*LIMIT
export const SETTINGS=BULLETS+2048*16, MODS=SETTINGS+64, SITES=MODS+400*6, SERVICE=SITES+2048
export const extra=i=>EXTRA+(i-FIRST)/ROW*16
export const home={x:-.196,y:.29,z:Math.sqrt(1-.196**2-.29**2)}
export {catalog}
export async function loadEngine(bytes) {
  const {instance} = await WebAssembly.instantiate(bytes)
  const api = instance.exports
  const capacity = 184320 // Bloodshot icosphere at subdivision 5
  const ptr = api.blood_alloc(capacity * 4, 16)
  function mesh(sides, path = []) {
    const view = () => new Float32Array(api.memory.buffer, ptr, capacity)
    view().set(path)
    const n = api.game_mesh(ptr, capacity, sides, path.length/2)
    if (!n) throw Error('Ungültiges Mesh')
    return view().slice(0,n)
  }
  function shape(kind){
    const count=api.game_shape(ptr,capacity,kind)
    if(!count)throw Error('Unbekannte Form '+kind)
    return new Float32Array(api.memory.buffer,ptr,count).slice()
  }
  function surface({seed,water,height,scale}){
    const count=api.game_surface(ptr,capacity,seed,water,height,scale)
    if(!count)throw Error('Gelände konnte nicht erstellt werden')
    return new Float32Array(api.memory.buffer,ptr,count).slice()
  }
  function model(kind){
    const n = api.game_model(ptr,capacity,kind)
    return new Float32Array(api.memory.buffer,ptr,n).slice()
  }
  const n = SERVICE+6*LIMIT
  // Navigation caches live outside the part serialized for saves and replay.
  const words=api.game_root(ptr,capacity,15,0,0,0,0)
  const statePtr=api.blood_alloc(words*4,16)
  function command(action,param=0,target=0,{x=0,y=0,z=0}={}){
    return api.game_root(statePtr,words,action,param,target,x,y,z)
  }
  let state=new Float32Array(api.memory.buffer,statePtr,n)
  const fields=["hp","cost","scale","speed","reach","dps","sight","layer","rate","drain","metal","energy","factory","radar"]
  for(const [id,unit] of Object.entries(catalog)){
    const offset=64+24*id
    state.set(fields.map(f=>unit[f]??(f==="sight"?100:0)),offset)
    state.set(unit.producers,offset+16)
  }
  command(0,0,0,home)
  function route(i){
    const offset=command(19,i)
    if(!offset)return null
    const ptr=statePtr+offset*4
    const count=new Float32Array(api.memory.buffer,ptr,1)[0]
    return new Float32Array(api.memory.buffer,ptr+4,count*3)
  }
  function height(x,y,z){
    if(!state.length)state=new Float32Array(api.memory.buffer,statePtr,n)
    return api.game_height(x,y,z,state[SETTINGS],state[SETTINGS+1],state[SETTINGS+2],state[SETTINGS+3])
  }
  return {mesh,shape,surface,model,height,sample:api.game_height,command,route,
    get state(){return new Float32Array(api.memory.buffer,statePtr,n)}
  }
}
