import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {changes,applyChanges} from '../net/wire.js'
import {gameServer} from '../server.mjs'
import {FIRST,ROW,extra,home,SERVICE} from '../src/engine.js'
import {configure} from '../src/setup.js'
import {createMatch,snapshot} from '../net/match.js'

const bytes=readFileSync(new URL('../public/game.wasm',import.meta.url))
const enemy=FIRST+ROW
const move=(i,target=0)=>[3,i,target,home.x,home.y,home.z,0]
const place=(k,i,x,y)=>[2,k,i,x,y,Math.sqrt(1-x*x-y*y),0]

test('Seat-specific state hides enemy orders, unidentified contacts and opposing resources',async()=>{
  const game=await createMatch(bytes,configure)
  const host=game.join(game.room,'host')
  const enemySeat=game.join(game.room,'opponent')
  const observer=game.join(game.spectatorCode,'spectator')
  const state=game.engine.state
  state[1]=1000;state[33]=700
  state[enemy+26]=1
  state[extra(FIRST)+8]=0
  game.process(enemySeat,1,[move(enemy)])
  state.fill(1,SERVICE+6,SERVICE+12)
  const own=snapshot(state,host),opponent=snapshot(state,enemySeat)
  assert.ok(own.slice(SERVICE+6,SERVICE+12).every(n=>!n))
  assert.ok(opponent.slice(SERVICE+6,SERVICE+12).every(n=>n===1))
  assert.equal(own[enemy+26],1)
  assert.notEqual(own[enemy+1],state[enemy+1])
  assert.equal(own[enemy+9],0)
  assert.equal(own[1],1000)
  assert.equal(own[33],0)
  assert.equal(opponent[1],700)
  assert.equal(opponent[33],0)
  assert.ok(opponent.slice(FIRST,FIRST+ROW).every(v=>v===0))
  assert.equal(opponent[enemy+9],1)
  assert.equal(opponent[enemy+2],0)
  assert.equal(snapshot(state,observer)[enemy+26],2)
  assert.equal(snapshot(state,observer)[enemy+9],1)
  state[extra(FIRST)+8]=2
  assert.equal(snapshot(state,enemySeat)[FIRST+1],132)
  assert.equal(state[enemy+2],1)
})

test('Authority enforces actor ownership and visibility, mirrored construction and a shared army',async()=>{
  const game=await createMatch(bytes,configure)
  const host=game.join(game.room,'host'),s=game.engine.state
  assert.equal(game.status().phase,'waiting')
  game.tick()
  assert.equal(s[0],0)
  const opponent=game.join(game.room,'opponent')
  const ally=game.join(game.allyCode,'ally')
  assert.equal(game.join(game.room,'ally'),null)
  assert.equal(game.join(game.room,'spectator'),null)
  assert.equal(game.status().players,3)
  assert.equal(game.process(host,1,[move(enemy)]),1)
  assert.equal(game.process(host,2,[move(FIRST,enemy)]),1)
  assert.equal(game.process(host,3,[[0,0,0,0,0,0,0]]),1)
  assert.equal(game.process(host,4,[[10,FIRST,0,0,0,0,0]]),1)
  assert.equal(game.process(host,5,[[3,FIRST,0,0,0,0,0]]),1)
  assert.equal(game.process(ally,1,[move(FIRST)]),0)
  assert.equal(s[FIRST+9],1)
  assert.equal(game.process(opponent,1,[place(218,enemy,.395,.337)]),0)
  const factory=s[17]
  assert.equal(s[factory+2],1)
  assert.equal(s[factory+20],enemy)
  assert.equal(s[factory+1],218)
  for(let j=0;j<90;j++)game.tick()
  assert.ok(s[factory+11]>0)
  assert.equal(game.process(opponent,2,[[9,enemy,0,0,0,0,0]]),0)
  game.tick()
  assert.equal(snapshot(s,host)[8],1)
  assert.equal(snapshot(s,opponent)[8],-1)
  assert.equal(game.status().phase,'ended')
})

test('LAN HTTP game accepts separate seats, authenticates reconnect and suppresses duplicate input',async t=>{
  const server=gameServer()
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  const post=(path,data)=>fetch(url+'/net/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const join=async data=>{
    const response=await post('join',data)
    assert.equal(response.status,200)
    return response.json()
  }
  const host=await join({role:'host'})
  const {room,token}=host
  assert.equal((await post('join',{room,role:'reconnect',token:'fake'})).status,403)
  const rival=await join({room,role:'opponent'})
  assert.equal(rival.team,1)
  assert.equal(rival.allyCode,undefined)
  assert.equal((await post('join',{room,role:'opponent'})).status,403)
  const viewer=await join({room:host.spectatorCode,role:'spectator'})
  const observerFrame=await post('frame',{...viewer,seq:1,commands:[move(FIRST)]})
  assert.equal(JSON.parse(observerFrame.headers.get('x-aphelion')).code,1)
  await observerFrame.arrayBuffer()
  const data={room,token,seq:1,commands:[place(218,FIRST,-.072,.211)]}
  const frame=await post('frame',data)
  assert.equal(frame.headers.get('content-encoding'),'gzip')
  assert.equal(JSON.parse(frame.headers.get('x-aphelion')).code,0)
  const state=new Float32Array(await frame.arrayBuffer())
  assert.equal(state[31],3)
  assert.equal(state[FIRST+2*ROW+1],218)
  const resumed=await join({room,token,role:'reconnect'})
  assert.equal(resumed.sequence,1)
  await delay(240)
  const retry=await post('frame',data)
  const later=new Float32Array(await retry.arrayBuffer())
  assert.ok(later[0]>state[0])
  assert.equal(later[31],3)
  const ack=JSON.parse(retry.headers.get('x-aphelion'))
  assert.equal(ack.code,0)
  await delay(120)
  const diff=await post('frame',{room,token,base:ack.frame})
  const meta=JSON.parse(diff.headers.get('x-aphelion'))
  assert.equal(meta.base,ack.frame)
  const patch=new Uint32Array(await diff.arrayBuffer())
  assert.ok(patch.byteLength<later.byteLength/10)
  const next=applyChanges(later,patch)
  assert.ok(next[0]>later[0])
  assert.equal(next[FIRST+2*ROW+1],218)
  await delay(50)
  const dropped=await post('frame',{room,token,base:ack.frame})
  assert.equal(JSON.parse(dropped.headers.get('x-aphelion')).base,0)
  assert.equal((await dropped.arrayBuffer()).byteLength,next.byteLength)
})

test('Binary deltas reproduce all float bits including signed zero and clear stale fields',()=>{
  const a=new Float32Array(199),b=a.slice()
  a[1]=7
  for(const i of [0,31,32,63,74,191,198])b[i]=i*Math.PI
  b[35]=-0
  assert.deepEqual(applyChanges(a,changes(a,b)),b)
  assert.deepEqual(applyChanges(b,changes(b,a)),a)
  assert.equal(changes(a,a).length,0)
  assert.throws(()=>applyChanges(a,Uint32Array.of(0,3,7)))
  assert.throws(()=>applyChanges(a,Uint32Array.of(192,128,5)))
})

test('LAN ranked duel is opt-in. Server scores once, protects public aliases and requires both rematch votes',async t=>{
  const server=gameServer()
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  const post=(path,data={})=>fetch(url+'/net/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const ranked=true,role='host'
  assert.equal((await post('join',{role,ranked,alias:'<bad>'})).status,400)
  const host=await (await post('join',{role,ranked,alias:'Ada'})).json()
  const {room}=host
  assert.ok(host.ranked&&host.aliasKey&&!host.allyCode)
  assert.equal((await post('join',{room,role:'opponent'})).status,400)
  assert.equal((await post('join',{room,role:'ally'})).status,403)
  assert.equal((await post('join',{room,role:'opponent',ranked,alias:'ADA'})).status,400)
  const opp=await (await post('join',{room,role:'opponent',ranked,alias:'Linus'})).json()
  assert.equal(opp.team,1)
  await (await post('frame',{room,token:opp.token,commands:[[9,enemy,0,0,0,0,0]],seq:1})).arrayBuffer()
  await delay(215)
  const win=await post('frame',{room,token:host.token})
  const meta=JSON.parse(win.headers.get('x-aphelion'))
  assert.equal(meta.phase,'ended')
  assert.deepEqual(meta.rating,{elo:1016,delta:16})
  await win.arrayBuffer()
  const table=await (await post('ladder')).json()
  assert.equal(table.rows.length,2)
  assert.deepEqual(table.rows[0],{name:'Ada',elo:1016,wins:1,games:1})
  assert.deepEqual(table.rows[1],{name:'Linus',elo:984,wins:0,games:1})
  const vote=async seat=>(await (await post('rematch',{room,token:seat.token,round:seat.round})).json()).accepted
  assert.equal(await vote(host),false)
  assert.equal(await vote(opp),true)
  assert.equal(await vote(host),true)
  const reconnect=await (await post('join',{room,role:'reconnect',token:host.token})).json()
  assert.equal(reconnect.round,2)
  const frame=await post('frame',{room,token:host.token})
  assert.equal(JSON.parse(frame.headers.get('x-aphelion')).phase,'playing')
  assert.equal(new Float32Array(await frame.arrayBuffer())[8],0)
  assert.deepEqual((await (await post('ladder')).json()).rows,table.rows)
})

test('Quarterly Elo uses UTC season boundaries and supports draws',async()=>{
  const {ladder}=await import('../net/ladder.js')
  const board=ladder()
  const a=board.player('Erde'),b=board.player('Mond')
  const dec=new Date('2026-12-31T23:59:59Z'),jan=new Date('2027-01-01T00:00:00Z')
  const match={ranked:true,seats:new Map([[0,{team:0,player:a}],[1,{team:1,player:b}]]),engine:{state:{8:2}}}
  board.score(match,dec)
  assert.equal(board.table(dec).rows[0].elo,1000)
  assert.equal(board.table(dec).period,'2026 · Q4')
  assert.deepEqual(board.table(jan),{period:'2027 · Q1',rows:[]})
})

test('Co-op campaigns validate cards, run AI and share a single commander over LAN',async t=>{
  const {createRun,advance}=await import('../src/campaign.js')
  const {campaignMission}=await import('../net/campaign.js')
  const {MODS,SETTINGS}=await import('../src/engine.js')
  const {systemForSeed}=await import('../src/systems.js')
  const run=createRun(123)
  advance(run,'equip','armor')
  advance(run,'scout',1)
  const first=advance(run,'launch',1)
  assert.deepEqual(campaignMission(first),first)
  advance(run,'finish',first.id,true)
  advance(run,'reward',run.offers[1])
  advance(run,'move',0)
  advance(run,'scout',2)
  const mission=advance(run,'launch',2)
  assert.deepEqual(campaignMission(mission),mission)
  assert.equal(campaignMission({...mission,enemyFactor:0}),null)
  assert.equal(campaignMission({...mission,modifiers:[{ids:[132],field:'dps',factor:1e10}]}),null)
  assert.equal(campaignMission({...mission,state:[0,1]}),null)
  const server=gameServer()
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  const post=(path,data)=>fetch(url+'/net/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const join=async data=>{
    const response=await post('join',data)
    assert.equal(response.status,200)
    const seat=await response.json()
    assert.deepEqual(seat.mission,mission)
    return seat
  }
  assert.equal((await post('join',{role:'host',mission,ranked:true})).status,400)
  assert.equal((await post('join',{role:'host',mission:{...mission,locked:[99999]}})).status,400)
  const h=await join({role:'host',mission})
  assert.equal((await post('join',{room:h.room,role:'opponent'})).status,403)
  const viewer=await join({role:'spectator',room:h.spectatorCode})
  const waiting=await post('frame',{room:h.room,token:h.token})
  assert.equal(JSON.parse(waiting.headers.get('x-aphelion')).phase,'waiting')
  const s=new Float32Array(await waiting.arrayBuffer())
  assert.equal(s[0],0)
  assert.equal(s[16],0)
  assert.equal(s[SETTINGS],systemForSeed(mission.seed).seed)
  assert.ok(Math.abs(s[SETTINGS+10]-mission.enemyFactor)<.00001)
  assert.equal(s[MODS+mission.locked[0]*6+5],1)
  const ally=await join({role:'ally',room:h.allyCode})
  const play=await post('frame',{room:ally.room,token:ally.token,commands:[move(FIRST)],seq:1})
  const info=JSON.parse(play.headers.get('x-aphelion'))
  assert.equal(info.phase,'playing')
  assert.equal(info.code,0)
  assert.equal(new Float32Array(await play.arrayBuffer())[FIRST+9],1)
  await delay(240)
  const watch=await post('frame',{room:viewer.room,token:viewer.token})
  const state=new Float32Array(await watch.arrayBuffer())
  assert.ok(state[0]>.09)
  assert.ok(state[18]>=FIRST+2*ROW)
  assert.equal(state[state[18]+2],1)
  assert.equal((await join({role:'reconnect',room:h.room,token:h.token})).role,'host')
})
