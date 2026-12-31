import {SETTINGS,MODS,SITES} from './engine.js'
import {front,resourcePoints,satelliteHeight,harvestSites,thermalSites} from './world.js'
import {pads} from './metal.js'
import {validateMap} from './systems.js'
import profiles from './ai.json' with {type:'json'}
export {profiles,thermalSites}
export function configure(engine,config={},options={}){
  const c=validateMap(config,engine)
  const {state:s}=engine
  const {economyFactor=1,enemyFactor=1,sudden=false,bounty=false,ally=false,cores=1,enemyCores=1,profile='balanced'}=options
  const ai=profiles[profile]||profiles.balanced
  const terrain=[c.seed,c.water,c.height,c.scale]
  if(terrain.some((n,i)=>s[SETTINGS+i]!==n))engine.command(21)
  s.fill(0,SETTINGS)
  s.set([...terrain,c.radius,c.moonRadius,c.moon==='metal'?1:c.moon==='gas'?2:0,
    c.thrust,+(c.biome==='lava'),economyFactor,enemyFactor,+sudden,+bounty,+ally,cores-1,enemyCores-1,
    ai.factory,...ai.squad,ai.first,ai.interval,ai.threshold],SETTINGS)
  s[SETTINGS+33]=ai.reserve
  s[SETTINGS+34]=options.sides||0
  s[SETTINGS+35]=options.rivalFactor||1
  for(const id of options.locked||[])s[MODS+id*6+5]=1
  for(const {ids,field,factor} of options.modifiers||[]){
    const j=['hp','cost','dps','speed','rate'].indexOf(field)
    if(j>=0)for(const id of ids)s[MODS+id*6+j]=factor
  }
  function mark(points,type){
    for(const n of points)s.set([...n.toArray(),type],SITES+4*s[SETTINGS+32]++)
  }
  mark(resourcePoints(c,engine.height).map(p=>front(...p)),1)
  mark(resourcePoints(c,(...p)=>satelliteHeight(c.moon,...p),true).map(p=>front(...p)),4)
  mark(thermalSites(engine.height),2)
  if(c.moon==='metal')mark(pads(),3)
  return c
}

export function populate(engine,c){
  for(const p of [...c.placed,...harvestSites(c,engine.height)]){
    const flags=p.team+3*p.planet+(p.wreck?6:0)
    engine.command(26,p.kind,flags,p)
  }
}
