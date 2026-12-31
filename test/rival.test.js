import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine,FIRST,ROW,SETTINGS,home} from '../src/engine.js'

const bytes=readFileSync('public/game.wasm')
const bank=SETTINGS+40
const enemy=FIRST+ROW
const pos=(x,y)=>({x,y,z:Math.sqrt(1-x*x-y*y)})
async function scenario(sides,game=0){
  const {state:s,command:cmd}=await loadEngine(bytes)
  s[SETTINGS+34]=sides
  s[SETTINGS+35]=1.5
  cmd(0,game,0,home)
  const third=s[bank+16]
  function step(n=1){for(let j=0;j<n&&!s[8];j++)cmd(1,0,0,{x:.1})}
  return {s,cmd,step,third}
}
test('Third AI builds a factory and pays for its own army',async()=>{
  const {s,step,third}=await scenario(1)
  assert.equal(s[third+2],3)
  assert.equal(s[third+1],132)
  step(40)
  const f=s[bank+17]
  assert.equal(s[f+2],3)
  assert.equal(s[f+20],third)
  assert.equal(s[bank+3],30)
  assert.equal(s[3],20)
  assert.equal(s[35],20)
  s[bank+1]=0
  step(400)
  assert.ok(s[f+11]===1&&s[bank+19]>0)
  assert.equal(s[1],1500)
})
test('Free-for-all continues after the first elimination and ends with the last army',async()=>{
  const {s,step,third}=await scenario(1)
  step(5)
  const f=s[bank+17]
  s[third]=0
  step()
  assert.equal(s[f],0)
  assert.equal(s[8],0)
  s[enemy]=0
  step()
  assert.equal(s[8],1)
})
test('Team mode shares vision and blocks direct and splash damage between allies',async()=>{
  const {s,cmd,step,third}=await scenario(2)
  step()
  assert.equal(s[third+26],2)
  assert.notEqual(cmd(3,FIRST,third,home),0)
  assert.notEqual(cmd(3,third,0,home),0)
  s.set(Object.values(pos(-.11,.29)),third+3)
  cmd(9,FIRST)
  assert.equal(s[third],12500)
  step()
  assert.equal(s[8],0)
  s[enemy]=0
  step()
  assert.equal(s[8],1)
})
test('Independent computer factions fight one another and only the killer gains the bounty',async()=>{
  const {s,step,third}=await scenario(1)
  s[SETTINGS+12]=1
  s.set(Object.values(pos(.28,.44)),third+3)
  s[enemy]=10
  step(15)
  assert.equal(s[SETTINGS+25],0)
  assert.equal(s[8],0)
  assert.equal(s[SETTINGS+35],1.875)
  assert.equal(s[SETTINGS+9],0)
})
test('Allied sudden death ends the coalition if its outside commander is lost',async()=>{
  const {s,step,third}=await scenario(2)
  s[SETTINGS+11]=1
  s[third]=0
  step()
  assert.equal(s[8],-1)
  assert.equal(s[FIRST],0)
})
test('Sandbox and network mode stay two-sided even after rival configuration',async()=>{
  for(const mode of [2,3]){
    const {s,step}=await scenario(1,mode)
    step(50)
    assert.equal(s[31],2)
    assert.equal(s[bank+16],0)
  }
})
