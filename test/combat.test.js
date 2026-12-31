import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine,FIRST,ROW,BULLETS,extra,home} from '../src/engine.js'

const bytes=readFileSync('public/game.wasm')
const pos=(x,y=.15)=>({x,y,z:Math.sqrt(1-x*x-y*y)})
async function simulation(){
  const {state:s,command:cmd}=await loadEngine(bytes)
  cmd(0,2,0,home)
  function put(k,p,team=0){
    const i=FIRST+s[31]*ROW
    s[25]=team
    assert.equal(cmd(2,k,FIRST,p),0)
    return i
  }
  function step(n=1){for(let j=0;j<n;j++)cmd(1,0,0,{x:.1})}
  return {s,cmd,put,step}
}
test('Direct fire collides with an intervening wall, ballistic fire clears it',async()=>{
  for(const [k,type] of [[286,1],[267,2]]){
    const {s,cmd,put,step}=await simulation()
    const gun=put(k,pos(0)),wall=put(365,pos(.068),1),target=put(270,pos(.14),1)
    cmd(3,gun,target,pos(.14))
    step()
    assert.equal(s[BULLETS],type)
    assert.equal(s[target],s[target+15])
    step(8)
    assert.equal(s[wall]<s[wall+15],type===1)
    assert.equal(s[target]<s[target+15],type===2)
  }
})
test('Free fire, retaliation, hold fire and a direct target are separate',async()=>{
  const {s,cmd,put,step}=await simulation()
  const i=put(286,pos(0)),j=put(286,pos(.14),1)
  cmd(22,i,0,{x:2});step(8)
  assert.ok(s[i]<s[i+15]);assert.equal(s[j],s[j+15])
  cmd(22,i,0,{x:1});step(7)
  assert.ok(s[j]<s[j+15])
  cmd(22,i,0,{x:2});step(8)
  const prior=s[j]
  cmd(3,i,j,pos(.14));step(8)
  assert.ok(s[j]<prior)
})
test('A commander pulse reserves energy, obeys range and cooldown, then splashes',async()=>{
  const {s,cmd,put,step}=await simulation()
  const p=pos(-.04,.28)
  const i=put(365,p,1),j=put(365,pos(-.04,.33),1)
  cmd(22,FIRST,0,{x:2})
  assert.equal(cmd(25,FIRST,0,pos(.44)),1)
  s[2]=5000
  assert.equal(cmd(25,FIRST,0,p),1)
  s[2]=45000
  assert.equal(cmd(25,FIRST,0,p),0)
  assert.equal(s[2],39000)
  assert.equal(cmd(25,FIRST,0,p),1)
  assert.equal(s[i],s[i+15])
  step(10)
  assert.equal(s[i],800)
  assert.ok(s[j]>s[i]&&s[j]<s[j+15])
})
test('Ground radar cannot identify mines, orbit or submarines. Specialists can.',async()=>{
  const {s,put,step}=await simulation()
  put(381,pos(.01))
  const mine=put(364,pos(.11),1)
  const orbiter=put(338,pos(.08),1)
  const sub=put(324,pos(.23),1)
  s[16]=3
  step()
  assert.deepEqual([s[mine+26],s[orbiter+26],s[sub+26]],[0,0,0])
  s[16]=2
  put(285,pos(.03))
  put(382,pos(.01))
  put(325,pos(.2))
  s[16]=3
  step()
  assert.deepEqual([s[mine+26],s[orbiter+26],s[sub+26]],[2,1,2])
})
test('Jammers mask radar but a scout can identify buildings and leave a ghost',async()=>{
  const {s,put,step,cmd}=await simulation()
  put(381,pos(-.15))
  const building=put(135,pos(.37),1)
  const jammer=put(291,pos(.35),1)
  s[16]=3
  step()
  assert.equal(s[building+26],0)
  s[extra(jammer)+2]=1
  step()
  assert.equal(s[building+26],1)
  s[16]=2
  const scout=put(285,pos(.36))
  s[16]=3
  s[extra(jammer)+2]=0
  step()
  assert.equal(s[building+26],2)
  cmd(9,scout);step()
  assert.equal(s[building+26],0)
  assert.equal(s[extra(building)+7],1)
})
test('A guardian intercepts a missile before it reaches a nearby ally',async()=>{
  const {s,put,step,cmd}=await simulation()
  const target=put(135,pos(.35))
  const guardian=put(315,pos(.33))
  put(274,pos(.1),1)
  step(15)
  assert.equal(s[target],s[target+15])
  cmd(22,guardian,2,{x:1})
  step(17)
  assert.ok(s[target]<s[target+15])
})
test('A commander death explosion spares allies while damaging opponents',async()=>{
  const {s,put,cmd}=await simulation()
  const ally=put(132,pos(-.14,.28)),enemy=put(132,pos(-.17,.29),1)
  cmd(9,FIRST)
  assert.equal(s[ally],12500)
  assert.equal(s[enemy],9500)
})
test('Twelve light bots destroy an isolated twin laser tower with casualties',async()=>{
  const {s,put,cmd,step}=await simulation()
  // Nyx isolates this fight from the starting commanders and their weapons.
  s[24]=1
  const tower=put(367,pos(.40,.1),1)
  const bots=Array.from({length:12},(_,i)=>{
    const a=2*Math.PI*i/12
    const bot=put(265,pos(.4+.16*Math.cos(a),.1+.16*Math.sin(a)))
    cmd(3,bot,tower,pos(.40,.1))
    return bot
  })
  step(170)
  assert.ok(bots.some(i=>s[i]===0))
  assert.equal(s[tower],0)
  assert.ok(bots.some(i=>s[i]>0))
})
test('A neutral tank is not acquired and does not fire',async()=>{
  const {s,put,step}=await simulation()
  const mine=put(286,pos(0)),neutral=put(286,pos(.14),2)
  step(40)
  assert.equal(s[mine+13],0)
  assert.equal(s[neutral+13],0)
})
test('Land titan fires four cannon rounds and separate close-range turrets',async()=>{
  const {s,put,step}=await simulation()
  const i=put(355,pos(0))
  const a=put(365,pos(.14),1),b=put(365,pos(-.12),1)
  step()
  assert.equal(s[i+13],1)
  const shots=Array.from({length:10},(_,i)=>s[BULLETS+i*16])
  assert.equal(shots.filter(v=>v===2).length,4)
  assert.ok(shots.some(v=>v===1))
  step(10)
  assert.ok(s[a]<s[a+15]&&s[b]<s[b+15])
})
test('A gunship circles its ground target while a bomber flies through',async()=>{
  const {s,put,step}=await simulation()
  const gunship=put(309,pos(0)),target=put(365,pos(.07),1),bomber=put(308,pos(.06))
  step(7)
  assert.ok(s[gunship+4]!==Math.fround(.15))
  assert.ok(s[bomber+3]>s[target+3])
  assert.ok(s[target]<s[target+15])
})
test('An orbital laser waits for its 12000 energy budget',async()=>{
  const {s,put,step}=await simulation()
  const laser=put(346,pos(0)),target=put(365,pos(.04),1)
  s[2]=0
  step()
  assert.equal(s[laser+13],0)
  s[2]=12000
  step()
  assert.equal(s[laser+13],1)
  assert.equal(s[target],s[target+15]-250)
  assert.ok(s[2]<500)
})
test('A contact bot can reach its target and detonates once',async()=>{
  const {s,cmd,put,step}=await simulation()
  const i=put(266,pos(0)),wall=put(365,pos(.12),1)
  cmd(3,i,wall,pos(.12));step(42)
  assert.equal(s[i],0)
  assert.equal(s[wall],1400)
})
test('A mobile nuclear charge detonates on death',async()=>{
  const {s,cmd,put,step}=await simulation()
  const i=put(297,pos(.03)),target=put(365,pos(.09),1)
  cmd(9,i)
  step(2)
  assert.equal(s[target],0)
  assert.equal(s[26],1)
})
