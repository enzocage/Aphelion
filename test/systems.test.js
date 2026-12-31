import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaultSystem,systemForSeed,parseSystem,normalizeSystem,orbitState,validateMap,symmetry} from '../src/systems.js'
import {front,resourcePoints,satelliteHeight,terrainData,harvestSites} from '../src/world.js'
import {loadEngine,home,FIRST,ROW,catalog} from '../src/engine.js'
import {models} from '../src/models.js'
import {configure,populate} from '../src/setup.js'
const wasm=readFileSync(new URL('../public/game.wasm',import.meta.url))

test('Map templates are reproducible and survive JSON round trips',()=>{
  const a=systemForSeed(321)
  assert.deepEqual(a,systemForSeed(321))
  assert.deepEqual(parseSystem(JSON.stringify(a)),a)
  assert.notDeepEqual(a,systemForSeed(322))
  assert.throws(()=>parseSystem('{}'))
  assert.throws(()=>parseSystem('{"seed":2,"radius":600,"moon":"moon","biome":"__proto__"}'))
  const safe=normalizeSystem({radius:-40,water:1e6,moon:'gas',thrust:3,seed:NaN})
  assert.equal(safe.radius,300)
  assert.equal(safe.water,45)
  assert.equal(safe.seed,0)
  assert.equal(safe.thrust,0)
})
test('Eos and Nyx stay on their respective orbits with the expected speed',()=>{
  assert.equal(orbitState({...defaultSystem,orbit:50000}).eos.speed,100)
  for(const time of [0,100,99999]){
    const {eos,nyx}=orbitState(defaultSystem,time)
    assert.ok(Math.abs(Math.hypot(eos.vx,eos.vy)-Math.sqrt(20000))<1e-8)
    assert.ok(Math.abs(Math.hypot(eos.x-nyx.x,eos.y-nyx.y)-3600)<1e-8)
  }
})
test('Seed regeneration preserves the classic map, both landing pads and legal metal sites',async()=>{
  const engine=await loadEngine(wasm)
  const n=front(-.66,.48)
  const classic=engine.height(n.x,n.y,n.z)
  const c=configure(engine,{seed:421,height:25,water:35,density:70,clusters:65})
  engine.command(0,0,0,home)
  assert.notEqual(classic,engine.height(n.x,n.y,n.z))
  const points=resourcePoints(c,engine.height)
  assert.ok(points.length>30&&points.some(([x,y,z])=>z<0))
  assert.deepEqual(points,resourcePoints(c,engine.height))
  for(const p of points){
    const value=engine.height(...p)
    assert.ok(value>.042&&value<.24)
    assert.equal(value,engine.sample(...p,c.seed,c.water,c.height,c.scale))
  }
  for(const v of [home,front(.414,.454)]){
    const h=engine.height(v.x,v.y,v.z)
    assert.ok(h>.042&&h<.24)
  }
  assert.equal(engine.command(5,133,FIRST,front(...points[0])),0)
  const {colors}=terrainData(engine.mesh(3),c,false,engine.height)
  assert.ok(colors.every(Number.isFinite))
  configure(engine,defaultSystem)
  engine.command(0,0,0,home)
  assert.equal(engine.height(n.x,n.y,n.z),classic)
})
test('The sea-level slider submerges terrain and a gas world has no surface deposits',async()=>{
  const e=await loadEngine(wasm)
  const count=water=>{
    const data=e.mesh(2)
    let wet=0
    for(let i=0;i<data.length;i+=3)if(e.sample(data[i],data[i+1],data[i+2],923,water,16,100)<0)wet++
    return wet
  }
  assert.equal(count(0),0)
  assert.ok(count(14)<count(40))
  assert.deepEqual(resourcePoints({...defaultSystem,moon:'gas'},()=>.1,true),[])
  const metal=resourcePoints({...defaultSystem,moon:'metal'},(...p)=>satelliteHeight('metal',...p),true)
  assert.ok(metal.length>0)
})
test('The map brush rotates and reflects unit vectors and caps the repetition count',()=>{
  const n=front(-.32,.19)
  for(const [mode,count] of [['none',1],['axis',2],['antipode',2],['rotate',12],['dihedral',24],['reflected',24]]){
    const points=symmetry(n,mode,16)
    assert.equal(points.length,count)
    for(const point of points)assert.ok(Math.abs(point.length()-1)<1e-8)
  }
  assert.ok(symmetry(n,'antipode',2)[1].dot(n)<-.99999)
})
test('The editor validates terrain and ownership before serializing units and deposits',async()=>{
  const e=await loadEngine(wasm)
  const unit={kind:265,team:2,planet:0,x:0,y:0,z:-1,wreck:true}
  const bad={...unit,kind:132}
  const deposit={planet:0,x:0,y:0,z:1}
  const input={seed:582,water:0,height:0,density:1,moon:'gas',placed:[
    unit,unit,bad,{...unit,planet:1},{...unit,team:51},{...unit,z:0},{...unit,...home}
  ],deposits:[deposit,deposit]}
  const config=validateMap(input,e)
  assert.deepEqual(config.placed,[unit])
  assert.deepEqual(config.deposits,[deposit])
  assert.deepEqual(parseSystem(JSON.stringify(config)),config)
  const c=configure(e,config)
  assert.ok(resourcePoints(c,e.height).some(p=>front(...p).distanceTo(deposit)<1e-6))
})
test('A dense metal world reserves the five laser pads',async()=>{
  const {pads}=await import('../src/metal.js')
  const config=normalizeSystem({moon:'metal',moonRadius:900,density:100,clusters:100})
  const points=resourcePoints(config,(...q)=>satelliteHeight('metal',...q),true)
  assert.ok(points.length>60)
  for(const p of points)for(const pad of pads())assert.ok(front(...p).distanceTo(pad)>.149)
})
test('Harvestable nodes are reproducible, neutral and clear of resource points',async()=>{
  const e=await loadEngine(wasm)
  assert.deepEqual(harvestSites(defaultSystem,e.height),[])
  const c=configure(e,{...defaultSystem,harvest:true})
  const sites=harvestSites(c,e.height)
  assert.deepEqual(sites,harvestSites(c,e.height))
  assert.ok(sites.length>=50&&sites.length<=100)
  assert.deepEqual(new Set(sites.map(p=>p.kind)),new Set([390,391]))
  e.command(0,0,0,home)
  populate(e,c)
  assert.equal(e.state[31],sites.length+2)
  const metal=resourcePoints(c,e.height).map(p=>front(...p))
  for(const [j,p] of sites.entries()){
    const i=FIRST+(j+2)*ROW
    assert.equal(e.state[i+1],p.kind)
    assert.equal(e.state[i+2],2)
    assert.ok(e.height(p.x,p.y,p.z)>0)
    assert.ok(metal.every(n=>n.distanceToSquared(p)>.014))
  }
})
test('Trees and ore deposits have distinct finite geometry with per-vertex shading',async()=>{
  const e=await loadEngine(wasm)
  const art=models(e,null)
  for(const kind of [390,391]){
    const unit=catalog[kind]
    assert.equal(unit.feature,true)
    assert.deepEqual(unit.producers,[])
    const mesh=art.make(unit.model,2)
    assert.ok(mesh.isMesh)
    const {position,color}=mesh.geometry.attributes
    assert.ok(position.count>12&&position.count===color.count)
    assert.ok(position.array.every(Number.isFinite)&&color.array.every(Number.isFinite))
    assert.ok(new Set(color.array).size>3)
  }
})
