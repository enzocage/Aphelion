import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine, FIRST, ROW, home, catalog} from '../src/engine.js'

const bytes=readFileSync('public/game.wasm')
const pos=(x,y)=>({x,y,z:Math.sqrt(1-x*x-y*y)})
const enemy=FIRST+ROW
const close=(a,b,tol=.01)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
async function setup(mode=2){
  const e=await loadEngine(bytes)
  const {command:cmd,state:s}=e
  cmd(0,mode,0,home)
  function step(n=1){for(let j=0;j<n;j++)cmd(1,0,0,{x:.1})}
  function put(k,p,team=0){
    const id=FIRST+ROW*s[31]
    s[25]=team
    assert.equal(cmd(2,k,FIRST,p),0)
    return id
  }
  return {e,s,cmd,step,put}
}
test('Bloodshot sphere, lathe and all referenced model kits compile and emit triangles',async()=>{
  const {e}=await setup()
  assert.equal(e.mesh(5).length,20480*9)
  assert.equal(e.mesh(4,[0,0,1,0,1,1,0,1]).length,16*9)
  for(const id of new Set(Object.values(catalog).map(u=>u.model))){
    const data=e.model(id)
    assert.ok(data.length>=10&&data.length%10===0&&data.every(Number.isFinite))
  }
})
test('Normal landing starts with just two commanders. Real building consumes over time',async()=>{
  const {s,cmd,step}=await setup(0)
  assert.equal(s[31],2)
  assert.equal(cmd(2,218,FIRST,pos(-.09,.255)),0)
  const f=s[17]
  assert.equal(s[1],1500)
  step(100)
  close(s[f+11],.5)
  assert.equal(s[1],1400)
  step(100)
  assert.equal(s[f+11],1)
  assert.equal(cmd(2,265,f,home),0)
  const first=s[17]
  assert.equal(cmd(2,265,f,home),0)
  const second=s[17]
  step(29);assert.ok(s[first+11]<1)
  step();assert.equal(s[first+11],1)
  step(29);assert.equal(s[second+11],0)
  step(2);assert.ok(s[second+11]>0)
})
test('One or two vehicle builders and a half-supplied builder',async()=>{
  for(const [helpers,supply,expected] of [[0,20,31.8],[1,22,15.9],[0,5.5,63.6]]){
    const {s,put,cmd,step}=await setup()
    const builder=put(288,pos(-.08,.22))
    const helper=put(288,pos(.045,.22))
    s[16]=0;s[64+132*24+10]=supply;s[1]=0
    assert.equal(cmd(2,367,builder,pos(-.014,.221)),0)
    const site=s[17]
    if(helpers)assert.equal(cmd(6,helper,site,home),0)
    let energy=0
    while(s[site+11]<1&&s[0]<90){
      step();energy+=s[11]*s[6]*.1
    }
    close(s[0],expected,.11)
    close(energy,expected*(helpers+1)*700,145)
  }
})
test('Radar switches to unidentified contacts and shuts down below 90% power',async()=>{
  const {s,cmd,put,step}=await setup()
  const radar=put(381,pos(-.08,.22))
  s[16]=0
  step();assert.equal(s[enemy+26],1)
  s[2]=0;s[64+132*24+11]=100
  step();assert.equal(s[enemy+26],0)
  s[64+132*24+11]=2000
  step();assert.equal(s[enemy+26],1)
  assert.equal(cmd(9,radar),0)
  step();assert.equal(s[enemy+26],0)
})
test('800-metal tank leaves 400 salvage',async()=>{
  const {s,cmd,put}=await setup()
  const tank=put(293,pos(-.08,.2))
  assert.equal(cmd(9,tank),0)
  assert.equal(s[tank+27],400)
})
test('Nuclear shot leaves 1610 HP, second kills the opposing commander',async()=>{
  const {s,cmd,step,put}=await setup()
  const silo=put(380,pos(-.23,.09))
  s[16]=0
  for(const result of [1610,0]){
    s[silo+33]=30000
    assert.equal(cmd(13,silo,0,pos(.414,.454)),0)
    step(92)
    close(s[enemy],result)
  }
  assert.equal(s[8],1)
})
test('Transfer to moon and ground passage through linked gates',async()=>{
  const {s,cmd,step,put}=await setup()
  const a=put(384,pos(-.11,.26))
  const drone=put(342,pos(-.2,.26))
  assert.equal(cmd(8,drone,1,home),0)
  s[24]=1
  const b=put(384,pos(.2,.35))
  assert.equal(cmd(14,a,b),0)
  assert.equal(cmd(14,FIRST,a),0)
  step(70)
  assert.equal(s[drone+28],1)
  assert.equal(s[FIRST+28],1)
  assert.ok(s[drone+32]<=0)
})
test('AI produces attackers and can defeat an idle player',async()=>{
  const {s,step}=await setup(0)
  step(5000)
  assert.ok(s[7]>0)
  assert.equal(s[8],-1)
})
test('Interception consumes one interceptor and shields a commander',async()=>{
  const {s,cmd,step,put}=await setup()
  const silo=put(380,pos(-.21,.11))
  const defense=put(379,pos(.35,.47),1)
  s[defense+33]=5000
  s[silo+33]=30000
  assert.equal(cmd(13,silo,0,pos(.414,.454)),0)
  step(92)
  close(s[enemy],12500)
  assert.ok(s[defense+33]<5000)
})
test('Mobile armor wins a duel against a light raider',async()=>{
  const {s,put,step}=await setup()
  const tank=put(286,pos(-.02,-.25))
  const bot=put(265,pos(.06,-.25),1)
  step(20)
  assert.equal(s[bot],0)
  assert.ok(s[tank]>0)
})
test('Orders carry a unit over the north pole without discontinuity',async()=>{
  const {s,put,cmd,step}=await setup()
  const u=put(265,pos(0,.993))
  assert.equal(cmd(3,u,0,{x:0,y:.993,z:-.118}),0)
  for(let j=0;j<55;j++){
    const z=s[u+5]
    step()
    const delta=z-s[u+5]
    assert.ok(delta>.0032 && delta<.0034)
    close(Math.hypot(...s.slice(u+3,u+6)),1,.0001)
  }
  assert.ok(s[u+5]<0)
})
test('Planet destruction kills both commanders on the same planet',async()=>{
  const {s,put,step}=await setup()
  put(358,pos(.14,.08))
  step(673)
  assert.equal(s[8],2)
  assert.equal(s[FIRST],0)
  assert.equal(s[enemy],0)
})
test('Orders and state reproduce identically for the same starting position',async()=>{
  const a=await setup(1),b=await setup(1)
  for(const game of [a,b]){
    game.cmd(3,FIRST+ROW*6,enemy,pos(.414,.454))
    game.step(1540)
  }
  assert.deepEqual(a.s,b.s)
})
test('A player can win from a normal landing using only build and attack orders',async()=>{
  const {s,cmd,step}=await setup(0)
  function build(kind,p){
    assert.equal(cmd(2,kind,FIRST,p),0)
    return s[17]
  }
  const a=build(218,pos(-.09,.255)),b=build(218,pos(-.31,.226))
  build(381,pos(-.027,.357))
  for(const [ticks,f] of [[210,a],[340,b]]){
    step(ticks)
    for(let n=0;n<20;n++)assert.equal(cmd(2,267,f,home),0)
  }
  for(const ticks of [740,1100]){
    step(ticks)
    if(s[8])break // Do not issue orders after a decisive first wave.
    assert.ok(s[enemy+26])
    for(let j=FIRST;j<FIRST+s[31]*ROW;j+=ROW){
      if(s[j+1]===267&&!s[j+2]&&s[j]>0&&s[j+11]>=1)assert.equal(cmd(3,j,enemy,home),0)
    }
  }
  step(1100)
  assert.equal(s[8],1)
})

const distance=(s,i,p)=>Math.hypot(s[i+3]-p.x,s[i+4]-p.y,s[i+5]-p.z)
test('Ground units bypass the lake both ways, hover and amphibious units cross it',async()=>{
  const a=pos(.084,.15),b=pos(.36,.15)
  for(const [kind,start,end] of [[286,a,b],[286,b,a],[289,a,b],[265,a,b]]){
    const {e,s,cmd,step,put}=await setup()
    const i=put(kind,start)
    assert.equal(cmd(3,i,0,end),0)
    let wet=0,steps=0
    while(s[i+9]&&steps++<500){
      step()
      if(e.height(...s.slice(i+3,i+6))<0)wet++
      if(steps===1&&kind===286){
        const path=e.route(i)
        assert.ok(path.length>=6)
        for(let j=0;j<path.length;j+=3)close(Math.hypot(...path.slice(j,j+3)),1)
      }
    }
    assert.equal(wet===0,kind===286)
    assert.ok(distance(s,i,end)<.0081)
    assert.equal(s[i+17],0)
  }
})
test('Completed walls invalidate an existing route, demolition opens it again',async()=>{
  const {e,s,cmd,step,put}=await setup()
  const i=put(286,pos(-.22,.13)),end=pos(.08,.13)
  cmd(3,i,0,end);step(8)
  assert.equal(e.route(i),null)
  const walls=[.12,.18,.06].map(y=>put(365,pos(-.03,y)))
  step()
  assert.ok(e.route(i)?.length)
  for(const j of walls)cmd(9,j)
  step()
  assert.equal(e.route(i),null)
  for(const y of [.12,.18,.06])put(365,pos(-.03,y))
  step(420)
  assert.ok(distance(s,i,end)<.0081)
})
test('A convoy can round a lake and reports a submerged destination',async()=>{
  const {s,cmd,step,put,e}=await setup()
  const group=Array.from({length:6},(_,j)=>{
    const i=put(286,pos(.01+.05*(j%3),.12+.05*(j>=3)))
    const end=pos(.35+.042*(j%3),.105+.052*(j>=3))
    cmd(3,i,0,end)
    return {i,end}
  })
  step(900)
  for(const {i,end} of group){
    assert.equal(s[i+9],0)
    assert.ok(e.height(...s.slice(i+3,i+6))>=0)
    const water=e.height(end.x,end.y,end.z)<0
    assert.equal(s[i+17],water?3:0)
    assert.ok(distance(s,i,end)<(water?.03:.0081))
  }
})
test('Patrol respects convoy speed, reverses twice and stops on command',async()=>{
  const {s,cmd,step,put}=await setup()
  const i=put(265,pos(-.22,-.29)),goal=pos(.2,-.29)
  cmd(18,i,0,goal);cmd(16,i,0,{x:10})
  step(60)
  close(distance(s,i,pos(-.22,-.29)),.1,.002)
  step(230)
  assert.ok(s[i+6]<0&&s[i+17]===2)
  step(250)
  assert.ok(s[i+6]>0&&s[i+17]===2)
  cmd(4,i)
  const p=s.slice(i+3,i+6)
  step(15)
  assert.equal(s[i+9]+s[i+17]+s[i+39],0)
  close(Math.hypot(...s.slice(i+3,i+6).map((v,j)=>v-p[j])),0,.0001)
})
test('Attack move pauses to fight and resumes toward its original target',async()=>{
  const {s,cmd,step,put}=await setup()
  const i=put(265,pos(-.22,-.29)),goal=pos(.2,-.29)
  const victim=put(270,pos(0,-.29),1)
  cmd(17,i,0,goal)
  step(40)
  const x=s[i+3]
  assert.ok(s[victim]>0&&s[victim]<s[victim+15])
  step(10)
  close(s[i+3],x,.0001)
  step(240)
  assert.equal(s[victim],0)
  assert.ok(distance(s,i,goal)<.0081)
})
test('Circular patrol turns at eight equidistant waypoints',async()=>{
  const {s,cmd,step,put}=await setup()
  const center=pos(-.1,-.28),edge=pos(-.02,-.28)
  const i=put(265,edge)
  cmd(18,i,0,edge)
  assert.equal(cmd(20,i,0,center),0)
  let turns=0
  for(let n=0;n<280&&turns<8;n++){
    const last=s.slice(i+6,i+9)
    step()
    if(s[i+6]!==last[0]||s[i+7]!==last[1])turns++
    close(distance(s,i+3,center),Math.hypot(center.x-edge.x,center.y-edge.y,center.z-edge.z),.0001)
  }
  assert.equal(turns,8)
  close(distance(s,i+3,edge),0,.0001)
  assert.equal(s[i+17],4)
})
test('A patrolling builder repairs, assists and salvages, then continues',async()=>{
  const {s,cmd,step,put}=await setup()
  const i=put(270,pos(0,-.25)),ally=put(265,pos(.06,-.25)),wreck=put(265,pos(-.06,-.25))
  const site=put(265,pos(0,-.31))
  s[site+11]=.9;s[site]=36
  s[ally]-=7
  cmd(9,wreck)
  cmd(18,i,0,pos(.31,-.25))
  step(22)
  assert.equal(s[ally],s[ally+15])
  assert.equal(s[site+11],1)
  assert.ok(s[wreck+27]>0)
  step(70)
  assert.equal(s[wreck+27],0)
  assert.ok(s[i+3]>.06&&s[i+17]===2)
})
