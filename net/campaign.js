import {isDeepStrictEqual} from 'node:util'
import {createRun,advance,galaxy} from '../src/campaign.js'

// Mission inputs describe a loadout, never arbitrary engine state. Infer its
// card IDs, then regenerate the canonical values with the single-player rules.
// The host retains the galaxy save and decides which valid battle to launch.
const kits=[[219,'armor'],[220,'air'],[221,'navy'],[222,'orbit']]
const upgrades=new Map([['speed','sprint'],['dps','artillery'],['cost','foundry'],['rate','tools'],['hp','shield']])
export function campaignMission(input){
  if(!input||typeof input.id!=='string'||!/^\d{1,10}-\d{1,10}-\d{1,2}$/.test(input.id))return null
  const [seed,turn,id]=input.id.split('-').map(Number)
  if(turn<1||id===0||!Array.isArray(input.modifiers)||input.modifiers.length>4)return null
  if(!Array.isArray(input.locked)||input.locked.length>80)return null
  const run=createRun(seed),star=galaxy(seed).stars[id]
  if(!star)return null
  const available=kits.filter(([k])=>!input.locked.includes(k)).map(([,name])=>name)
  if(!available.length)return null
  advance(run,'equip',available.shift())
  const active=available
  if(input.ally)active.push('ally')
  if(input.economyFactor===1.2)active.push('power')
  for(const entry of input.modifiers){
    const card=upgrades.get(entry?.field)
    if(!card)return null
    active.push(card)
  }
  if(active.length>4||active.length>=turn||new Set(active).size!==active.length)return null
  run.here=star.neighbors[0]
  run.turn=turn-1
  run.tech=active
  advance(run,'scout',id)
  const mission=advance(run,'launch',id)
  return isDeepStrictEqual(input,mission)?mission:null
}
