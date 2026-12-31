import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine,FIRST,ROW,SETTINGS,extra,home} from '../src/engine.js'
import {configure,populate,thermalSites} from '../src/setup.js'
import {pads} from '../src/metal.js'
import {front} from '../src/world.js'
import {snapshot,readFrame} from '../src/record.js'
const wasm=readFileSync('public/game.wasm')
const enemy=FIRST+ROW
async function game(map={},options={},mode=2){
  const e=await loadEngine(wasm)
  const c=configure(e,map,options)
  const cmd=e.command
  cmd(0,mode,0,home)
  populate(e,c)
  const s=e.state
  function step(n=1){for(let i=0;i<n&&!s[8];i++)cmd(1,0,0,{x:.1})}
  function put(k,p,team=0){
    const i=FIRST+s[31]*ROW
    s[25]=team
    assert.equal(cmd(2,k,FIRST,p),0,'placing '+k)
    return i
  }
  return {e,s,step,cmd,put}
}
test('Two friendly commanders survive a first loss unless sudden death is enabled',async()=>{
  for(const sudden of [false,true]){
    const {s,cmd,step}=await game({},{cores:2,sudden,bounty:true},3)
    const ally=FIRST+ROW*2
    assert.equal(s[ally],12500)
    cmd(9,FIRST);step()
    assert.equal(s[8],sudden?-1:0)
    if(!sudden){
      assert.equal(s[ally],12500)
      assert.equal(s[SETTINGS+10],1.25)
      cmd(9,ally);step()
      assert.equal(s[8],-1)
    }
  }
})
test('Technology modifiers apply only to the correct army, with locks enforced in Blood',async()=>{
  const {s,cmd,step}=await game({},{locked:[219],economyFactor:1.5,enemyFactor:.5,
    modifiers:[{ids:[132],field:'hp',factor:1.3},{ids:[132],field:'rate',factor:1.25}]},3)
  assert.ok(Math.abs(s[FIRST]-16250)<.002)
  assert.equal(s[enemy],12500)
  assert.equal(cmd(2,219,FIRST,front(-.09,.255)),1)
  assert.equal(cmd(2,218,FIRST,front(-.09,.255)),0)
  step(160)
  assert.equal(s[s[17]+11],1)
  assert.equal(s[3],30)
  assert.equal(s[35],10)
})
test('Metal planet laser requires all five intact pads through firing',async()=>{
  const {s,cmd,step,put}=await game({moon:'metal',thrust:0})
  s[24]=1
  const p=pads(),anchor=put(386,p[0])
  assert.equal(cmd(2,386,FIRST,p[0]),3)
  assert.equal(cmd(13,anchor),9)
  for(const n of p.slice(1))put(386,n)
  assert.equal(cmd(13,anchor),0)
  step(300)
  assert.ok(s[anchor+34]>0)
  cmd(9,anchor+ROW);step(180)
  assert.equal(s[21],0)
  assert.equal(s[anchor+34],0)
  put(386,p[1])
  assert.equal(cmd(13,anchor),0)
  step(455)
  assert.equal(s[21],1);assert.equal(s[22],0)
  assert.equal(s[8],2)
})
test('A moon requires the configured number of drives, collision destroys both bodies',async()=>{
  const {s,cmd,step,put}=await game({thrust:2})
  s[24]=1
  const drive=put(385,front(.28,.11))
  assert.equal(cmd(13,drive),9)
  put(385,front(-.14,.11))
  assert.equal(cmd(13,drive),0)
  step(305)
  assert.deepEqual([...s.slice(21,23)],[1,1])
})
test('Gas world allows orbital harvesting only, geothermal requires a vent',async()=>{
  const {e,s,cmd,step,put}=await game({moon:'gas'})
  assert.equal(cmd(2,137,FIRST,front(.2,.2)),11)
  const vent=thermalSites(e.height)[0]
  put(137,vent)
  assert.equal(cmd(2,139,FIRST,vent),11)
  s[24]=1
  assert.equal(cmd(2,286,FIRST,home),11)
  const gas=put(139,home)
  step()
  assert.equal(s[3],20+30+12)
  assert.equal(cmd(22,gas,2,{x:1}),0)
  step()
  assert.equal(s[3],32)
})
test('Stored capsule units deploy onto the selected moon after flight',async()=>{
  const {s,cmd,step,put}=await game()
  const gun=put(226,front(-.2,.06))
  s[16]=3
  for(let j=0;j<16;j++)assert.equal(cmd(2,265,gun,home),0)
  assert.equal(cmd(2,265,gun,home),12)
  step(720)
  assert.equal(s[gun+33],16)
  assert.equal(cmd(13,gun,1,front(.2,.16)),0)
  assert.equal(s[gun+33],0)
  step(52)
  for(let j=1;j<=16;j++){
    const i=gun+j*ROW
    assert.ok(s[i]>0&&s[i+28]===1&&s[i+32]<=0)
  }
})
test('Neutral map unit can be claimed, interruption decays progress',async()=>{
  const c={placed:[{kind:286,planet:1,team:2,...front(.04,-.23)}]}
  const {s,cmd,step,put}=await game(c)
  const target=FIRST+2*ROW
  assert.equal(s[target+2],2)
  s[24]=1
  const worker=put(271,front(-.024,-.23))
  assert.equal(cmd(23,worker,target),0)
  step(10)
  assert.equal(s[extra(target)+4],75)
  cmd(4,worker);step(10)
  assert.equal(s[extra(target)+4],0)
  cmd(23,worker,target);step(36)
  assert.equal(s[target+2],0)
})
test('Mine explodes on contact with a hostile ground unit',async()=>{
  const {s,step,put}=await game()
  const mine=put(364,front(.1,-.38))
  const bot=put(265,front(.108,-.38),1)
  step()
  assert.equal(s[bot],0)
  assert.equal(s[mine],0)
})
test('500 bots pass a narrow gap without bypassing walls or getting stuck',async()=>{
  const {s,cmd,step,put}=await game()
  s[24]=1
  for(let n=0;n<11;n++)for(const d of [1,-1])put(365,front(0,d*(.14+n*.069)))
  const ids=Array.from({length:500},(_,n)=>put(265,front(-.14-(n%20)*.034,(Math.floor(n/20)-12)*.034)))
  ids.forEach((i,n)=>cmd(3,i,0,front(.14+(19-n%20)*.034,(Math.floor(n/20)-12)*.034)))
  const passed=new Set()
  for(let n=0;n<460;n++){
    step()
    for(const i of ids)if(!passed.has(i)&&s[i+3]>=0){
      assert.ok(Math.abs(s[i+4])<.12)
      passed.add(i)
    }
  }
  assert.equal(passed.size,500)
  assert.ok(ids.every(i=>!s[i+9]&&!s[i+17]&&s[i+3]>.05))
})
test('Seeking back five minutes restores live shells and never mutates the running simulation',async()=>{
  const {s,step,put}=await game()
  const tank=put(286,front(-.18,.012))
  put(265,front(-.07,.012),1)
  step()
  const archived=snapshot(s)
  const first=s.slice()
  step(3000)
  const now=s.slice()
  const past=readFrame(s,archived)
  assert.ok(s[0]-past[0]>299.9)
  assert.deepEqual(past,first)
  past[tank]=0
  assert.deepEqual(s,now)
})
test('Harvesting a neutral ore outcrop converts it into the advertised metal amount',async()=>{
  const {s,cmd,step}=await game()
  const i=FIRST+2*ROW
  s[1]=0;s[64+132*24+10]=0
  assert.equal(cmd(26,391,2,front(-.126,.29)),0)
  assert.equal(cmd(23,FIRST,i),1)
  assert.equal(cmd(7,FIRST,i),0)
  step(75)
  assert.ok(Math.abs(s[1]-180)<.01)
  assert.equal(s[i],0)
})
test('Carrier reserves cargo immediately and cannot unload during transfer or on a gas giant',async()=>{
  const {s,cmd,step,put}=await game({moon:'gas'})
  const carrier=put(338,home),other=put(338,home),plane=put(304,home),plant=put(135,home)
  assert.equal(cmd(14,plane,FIRST),1)
  assert.equal(cmd(14,carrier,plant),1)
  assert.equal(cmd(14,carrier,FIRST),0)
  assert.equal(cmd(14,other,FIRST),1)
  assert.equal(cmd(8,carrier,1,home),0)
  assert.equal(cmd(14,carrier),1)
  step(62)
  assert.equal(s[FIRST+28],1)
  assert.equal(cmd(14,carrier),11)
  assert.equal(s[carrier+38],FIRST)
  assert.equal(cmd(8,carrier,0,home),0)
  step(62)
  assert.equal(cmd(14,carrier),0)
  assert.equal(s[FIRST+32],0)
  assert.equal(s[FIRST+28],0)
})
test('A surviving AI commander takes over the unfinished factory',async()=>{
  const {s,step}=await game({},{enemyCores:2},0)
  step(40)
  const factory=s[18],second=FIRST+2*ROW
  assert.ok(s[factory+11]>0&&s[factory+11]<1)
  s[enemy]=0
  s[factory+20]=0
  step()
  assert.equal(s[factory+20],second)
  step(370)
  assert.equal(s[factory+11],1)
  assert.ok(s[19]>0)
})
