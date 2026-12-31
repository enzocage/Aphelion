import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine,FIRST,ROW,SERVICE,extra,home} from '../src/engine.js'

const bytes=readFileSync('public/game.wasm')
const pos=(x,y=.15)=>({x,y,z:Math.sqrt(1-x*x-y*y)})
const area=(p,r)=>({x:p.x*r,y:p.y*r,z:p.z*r})
async function field(){
  const {state:s,command:cmd}=await loadEngine(bytes)
  cmd(0,2,0,home)
  function put(k,p,team=0){
    const i=FIRST+s[31]*ROW
    assert.equal(cmd(26,k,team,p),0)
    return i
  }
  function step(n=1){for(let j=0;j<n;j++)cmd(1,0,0,{x:.1})}
  return {s,cmd,put,step}
}

test('Area repair finishes its nearest friendly site first, then repairs the next ally',async()=>{
  const {s,cmd,put,step}=await field()
  const b=put(270,pos(0)),site=put(265,pos(.06)),tank=put(286,pos(.14)),outside=put(265,pos(.29)),foe=put(270,pos(.08,.2),1)
  cmd(22,tank,0,{x:2});cmd(22,site,0,{x:2})
  s[site]=32;s[site+11]=.8
  s[tank]=195;s[outside]=25;s[foe]=55
  assert.equal(cmd(27,b,6,area(pos(.10),.063)),0)
  step()
  assert.equal(s[b+21],site)
  step(150)
  assert.equal(s[site+11],1)
  assert.equal(s[tank],250)
  assert.equal(s[foe],55)
  assert.equal(s[outside],25)
  assert.equal(s[b+21],0)
  assert.equal(s[SERVICE+12],0)
})

test('Area reclaim only takes wrecks inside the selected circle',async()=>{
  const {s,cmd,put,step}=await field()
  const b=put(270,pos(0)),a=put(265,pos(.054),6),j=put(265,pos(.107),7)
  const live=put(265,pos(.081,.185)),outside=put(265,pos(.20),6)
  assert.equal(cmd(27,b,7,area(pos(.08),.065)),0)
  step(150)
  assert.equal(s[a+27]+s[j+27],0)
  assert.equal(s[live],40)
  assert.equal(s[outside+27],22.5)
  assert.equal(s[b+21],0)
})

test('Area capture acquires hostile and neutral units and excludes commanders',async()=>{
  const {s,cmd,put,step}=await field()
  const b=put(276,pos(.01)),a=put(270,pos(.066),1),n=put(270,pos(.122),2),commander=put(132,pos(.12,.2),2)
  assert.equal(cmd(27,b,23,area(pos(.12),.10)),0)
  step()
  assert.equal(s[extra(b)+3],a)
  step(35)
  assert.equal(s[a+2]+s[n+2],0)
  assert.equal(s[commander+2],2)
  assert.equal(s[extra(b)+3],0)
  assert.equal(s[SERVICE+12],0)
})

test('Area orders reject unsuitable units and can be cancelled',async()=>{
  const {s,cmd,put,step}=await field()
  const b=put(270,pos(0)),tank=put(286,pos(.05)),wreck=put(265,pos(.09),6)
  const zone=area(pos(.05),.13)
  assert.notEqual(cmd(27,tank,6,zone),0)
  assert.notEqual(cmd(27,b,23,zone),0)
  assert.equal(cmd(27,b,7,zone),0)
  step(5)
  assert.equal(cmd(27,b,7),0)
  const unclaimed=s[wreck+27]
  step(60)
  assert.ok(unclaimed>0)
  assert.equal(s[wreck+27],unclaimed)
  assert.equal(s[b+21],0)
})

test('Area capture does not acquire unseen enemies or units on another planet',async()=>{
  const {s,cmd,put,step}=await field()
  const b=put(276,pos(0)),foe=put(270,pos(.43),1),other=put(270,pos(.07),4)
  s[16]=3
  step()
  assert.equal(s[foe+26],0)
  assert.equal(cmd(27,b,23,area(pos(.20),.31)),0)
  step(40)
  assert.equal(s[b+9],0)
  assert.equal(s[extra(b)+3],0)
  assert.equal(s[foe+2],1)
  assert.equal(s[other+2],1)
})
