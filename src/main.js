import {getSetting,saveSetting} from './storage.js'
import './style.css'
import './systems.css'
import './campaign.css'
import './pip.css'
import './overview.css'
import {campaign} from './campaign.js'
import {systems,defaultSystem,systemForSeed} from './systems.js'
import {effects} from './effects.js'
import {configure,thermalSites,populate} from './setup.js'
import {trailer} from './trailer.js'
import {match} from './match.js'
import {picture} from './pip.js'
import {pads} from './metal.js'
import {snapshot,readFrame,saveFrames,loadFrames} from './record.js'
import {createIcons,Box,Zap,Gauge,Pause,Play,CircleHelp,Menu,ScanLine,Crosshair,Plus,Minus,History,ChevronsDown,Group,Octagon,Repeat,Trash2,Factory,Shield,Boxes,Volume2,VolumeX,Camera,Move,Swords,Route,Orbit} from 'lucide'
import {loadEngine,FIRST,ROW,home,catalog,extra,MODS,SETTINGS} from './engine.js'
import {view} from './view.js'
import {wheelControl} from './zoom.js'
import {models} from './models.js'
import {V,front,spots} from './world.js'
import {modes,formation,patrolRing} from './commands.js'
import {actors,vec} from './scene.js'

const $=q=>document.querySelector(q)
const icons={Box,Zap,Gauge,Pause,Play,CircleHelp,Menu,ScanLine,Crosshair,Plus,Minus,History,ChevronsDown,Group,Octagon,Repeat,Trash2,Factory,Shield,Boxes,Volume2,VolumeX,Camera,Move,Swords,Route,Orbit}
const iconize=()=>createIcons({icons})
import {soundtrack} from "./music.js"
const music=soundtrack(iconize)
trailer(music)
const engine=await loadEngine(await (await fetch('/game.wasm')).arrayBuffer())
let net=null,netPhase='',mission=null,config=defaultSystem,options={},lastAlert=0,lastWarning=0
function command(action,i=0,t=0,p={}){
  if(net&&![0,5,15,19,21].includes(action))return net.command(action,i,t,{...p,planet:ui.planet})
  return engine.command(action,i,t,p)
}
const anchors=new Map()
const blocked=()=>!!document.querySelector('dialog[open]')
const canvas=$('#world')
const v=view(engine,canvas)
const art=models(engine,v.renderer)
const world=actors(v,engine,art)
const fx=effects(v,engine)
const thumbs={}
function portrait(id){return thumbs[id]??=art.portrait(id)}
const ui={selection:new Set([FIRST]),landing:true,planet:0,build:0,preview:null,drag:null}
let s=engine.state,paused=false,speed=1,remaining=120,tab='',menuKey='',ended=false
const dialog=$('dialog')
const groups=new Map(),loops=new Map(),history=[],orders=new Map()
let cursor=null,timer,review=[],playback=false,saveToken=0
const pip=picture({v,engine,ui,setPlanet,toast})
const war=campaign({start:(m,coop)=>coop?settings.coop(m):reset(0,home,false,systemForSeed(m.seed),m,m),toast})
let pendingMap=config
const editor=systems({engine,toast,start:c=>{pendingMap=c;settings.open()}})
const settings=match({toast,getNet:()=>net,join,leave:()=>reset(),start:(mode,opt)=>reset(mode,home,mode!==0,pendingMap,opt)})
const commander=()=>{
  let found
  each(i=>{if(!found&&s[i]>0&&!s[i+2]&&s[i+1]===132)found=i})
  return found||FIRST
}
const num=n=>Math.floor(n).toLocaleString('de-DE')
const stamp=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const primary=()=>ui.selection.values().next().value
const active=()=>!ui.landing && cursor==null && !ended && (!net||netPhase==="playing"&&net.role!=="spectator")
function toast(text){
  clearTimeout(timer);$('#toast').textContent=text
  timer=setTimeout(()=>$('#toast').textContent='',2500)
}
function join(connection){
  const m=connection.mission
  if(m)reset(3,home,true,systemForSeed(m.seed),m,connection.role==='host'?m:null)
  else reset(3,home,true)
  net=connection;netPhase='waiting'
  $('#speed').disabled=true;$('#pause').disabled=true
  $('#phase').textContent=net.role==='spectator'?'ZUSCHAUER':m?'KOOP · '+m.label.toUpperCase():'MEHRSPIELER'
  let init=true,previous=-1
  return (data,info)=>{
    if(net!==connection)return
    engine.state.set(data);engine.state[24]=ui.planet
    if(!cursor)s=engine.state
    netPhase=info.phase
    if(info.code)toast(errors[info.code]||'Auftrag abgelehnt')
    $('#objective').textContent=netPhase==='waiting'?(m?'Warte auf Verbündete':'Warte auf Gegner'):net.role==='spectator'?'Live-Übertragung':'Commander zerstören'
    $('#hint').textContent='Raum '+net.room+' · '+info.players+' verbunden'
    if(init){init=false;center()}
    if(data[0]!==previous){previous=data[0];step()}
  }
}
function stances(b){
  const visible=!!b&&active()&&s[b+11]>=1
  $('#stances').hidden=!visible
  if(!visible)return
  const labels=[['Feuer frei','Erwidern','Feuer halten'],['Manöver','Verfolgen','Stellung halten'],['Energie an','Energie aus']]
  for(const [j,id] of ['#fire','#movement','#power'].entries()){
    const el=$(id),value=s[extra(b)+j]
    el.textContent=labels[j][value]||labels[j][0]
    el.classList.toggle('active',value!==0)
    el.hidden=j===0?!catalog[s[b+1]]?.dps:j===1?!catalog[s[b+1]]?.speed:false
    el.onclick=()=>{
      if(active())for(const i of ui.selection)command(22,i,j,{x:(value+1)%labels[j].length})
    }
  }
}
let warningAudio
function siren(){
  if($('#track').muted||!window.AudioContext)return
  warningAudio??=new AudioContext()
  const tone=warningAudio.createOscillator(),gain=warningAudio.createGain(),now=warningAudio.currentTime
  tone.type='triangle';tone.connect(gain);gain.connect(warningAudio.destination)
  tone.frequency.setValueAtTime(370,now);tone.frequency.exponentialRampToValueAtTime(810,now+.42)
  gain.gain.setValueAtTime(.22,now);gain.gain.exponentialRampToValueAtTime(.001,now+.8)
  tone.start(now);tone.stop(now+.81)
}
let coreHealth=0
function alerts(){
  if(!active())return
  if(options.sides){
    const others=s[SETTINGS+55]
    const balance=num(s[SETTINGS+41])+' M · '+num(s[SETTINGS+42])+' E'
    $('#hint').textContent=ui.allied?(others?'Verbündete KI · '+balance:'Verbündete KI ausgeschieden'):'Rot und Violett bekämpfen sich auch gegenseitig.'
  }
  const i=commander()
  if(coreHealth>s[i]||s[15]&&lastWarning!==s[15]){
    const target=s[15]||i,planet=s[target+28]
    const p=s[target+1]===380?vec(s,target+32):vec(s,target)
    $('#alert').textContent=(s[15]?'Strategische Warnung':'Commander unter Beschuss')+' ↗'
    $('#alert').onclick=()=>{
      if(s[21+planet])return
      if(planet!==ui.planet){setPlanet(planet);select([])}
      v.focus(p)
    }
    if(!lastAlert||lastAlert<s[0])siren()
    lastAlert=s[0]+7
  }
  coreHealth=s[i];lastWarning=s[15]
  if(s[0]>lastAlert)$('#alert').textContent=''
}

function cancel(){
  v.invalidate()
  ui.mode=0;ui.transfer=null;ui.build=0;ui.preview=null;ui.gate=0
  $('#tips').textContent=''
  document.querySelectorAll('.card.active,.orderCard.active').forEach(c=>c.classList.remove('active'))
}
function select(items){
  cancel()
  ui.selection=new Set(items)
  tab='';menuKey=''
}
function each(fn){for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW)fn(i)}
function setPlanet(n){
  cancel()
  if(s[21+n]){toast('Himmelskörper zerstört');return}
  ui.planet=n
  engine.state[24]=n
  v.planet(n)
  $('#eos').classList.toggle('active',n===0)
  $('#nyx').classList.toggle('active',n===1)
}
function center(){
  const i=commander()
  if(s[i]<=0||s[i+2])return toast('Commander ausgeschieden')
  if(ui.planet!==s[i+28])setPlanet(s[i+28])
  v.focus(vec(s,i))
  select([i])
}
function pause(value){
  if(net&&value)return toast("Netzwerkpartie läuft weiter")
  paused=value
  $('#pause').innerHTML=paused?'<i data-lucide="play"></i>':'<i data-lucide="pause"></i>'
  $('#pause').classList.toggle('active',paused)
  iconize()
}
function modal(help=false){
  $('#menuBody').hidden=help;$('#helpBody').hidden=!help
  $('.bar h2').textContent=help?'Steuerung':ended?(s[8]===2?'Unentschieden':s[8]>0?'Sieg':'Niederlage'):'Partiemenü'
  $('#result').textContent=ended?'Gefecht beendet nach '+stamp(s[0]):'Partie starten oder fortsetzen'
  $('#load').disabled=!getSetting('aphelion')
  $('#war').textContent=mission?'Zum Feldzug':'Sternenfeldzug'
  $('#online').textContent=net?'Raum · '+net.room:'Mehrspieler'
  $('#save').disabled=!!net||ui.landing||ended||cursor!=null
  dialog.showModal()
}
function live(){
  cursor=null;review=[];playback=false;s=engine.state;$('#timeline').hidden=true
  $('#replay').classList.remove('active')
}
function reset(mode=0,p=home,deploy=false,map=defaultSystem,opt={},m=null){
  net?.close();net=null;netPhase=''
  options=mode===2?{...opt,sides:0}:opt
  mission=m
  ui.allied=options.sides===2
  lastAlert=0;lastWarning=0;coreHealth=0;anchors.clear();pip.close()
  $('#mission .film').hidden=deploy
  $('#alert').textContent=''
  $('#speed').disabled=false
  $('#pause').disabled=false
  if(deploy)music.start()
  clearTimeout(ui.bomb)
  speed=1;$("#speed").textContent="1×"
  $("#loop").classList.remove("active")
  saveToken++;live();history.length=0;groups.clear();loops.clear();orders.clear()
  config=configure(engine,map,options)
  command(0,mode,0,p)
  populate(engine,config)
  v.system(config)
  s=engine.state
  fx.reset()
  if(deploy&&mode!==3)fx.land(vec(s,FIRST))
  if(deploy&&mode!==3)history.push(snapshot(s))
  ui.thermal=thermalSites(engine.height)
  ui.system=config
  ui.anywhere=options.anywhere
  ui.landing=!deploy
  ended=false;remaining=120
  setPlanet(0)
  select([FIRST])
  dialog.close()
  pause(false)
  v.cinematic(vec(s,FIRST),false)
  $("#angle").classList.remove("active")
  $("#land").hidden=!ui.landing
  $('#orders').hidden=ui.landing
  $('#phase').textContent=ui.landing?'LANDEPHASE':mode===2?'SANDBOX':'EINSATZZIEL'
  $('#objective').textContent=ui.landing?'Landezone wählen':mode===2?'Freies Bauen':'Commander zerstören'
  if(options.sides)$('#phase').textContent=ui.allied?'TEAMAGEFECHT':'JEDER GEGEN JEDEN'
  if(mission)$('#phase').textContent=mission.label.toUpperCase()
  $('#hint').textContent=ui.landing&&options.anywhere?'Lande auf einer beliebigen Landfläche.':ui.landing?'Wähle einen Punkt auf der markierten Fläche.':mode===2?'Mit X die Seite wechseln.':'Der Gegner landet im Nordosten. Radar deckt seine Position auf.'
}
function deploy(){
  music.start()
  if(ui.landing)reset(0,vec(s,FIRST),true,config,options,mission)
}
const errors=['','Befehl ungültig','Wähle flaches Land','Bauplatz belegt','Wähle einen passenden Bauherrn','Kein Metallpunkt','Außerhalb der Landezone','Benötigt Wasser','Einheitenlimit erreicht','Noch keine Rakete bereit oder kein Mondtriebwerk','Transporter näher ans Ziel bewegen','Unpassender Himmelskörper oder Spezialstandort','Kapselmagazin voll oder leer']
function startBuild(k){
  v.overview(false)
  if(cursor!=null||ended)return
  if(ui.landing){deploy();tab='Basis'}
  const b=primary()
  if(s[16]!==2&&catalog[s[b+1]]?.factory){
    const err=command(2,k,b,vec(s,b))
    if(err)return toast(errors[err])
    if($('#loop').classList.contains('active'))loops.set(b,k)
    return
  }
  ui.build=k
  document.querySelectorAll('.card').forEach(c=>c.classList.toggle('active',+c.dataset.k===k))
  $('#tips').textContent=catalog[k].name+' platzieren · Rechtsklick zum Abbrechen'
}
function preview(x,y){
  let n=v.pick(x,y)
  if(!n||!ui.build)return null
  let code=0
  if(([133,134].includes(ui.build)&&s[16]!==2)||[137,386].includes(ui.build)){
    const list=ui.build===386?pads():ui.build===137?ui.thermal:spots.map(xy=>front(...xy))
    const spot=list.slice().sort((a,b)=>a.distanceTo(n)-b.distanceTo(n))[0]
    if(!spot||spot.distanceTo(n)>.12)code=ui.build===137||ui.build===386?11:5
    else n=spot
  }
  return {n,code:code||command(5,ui.build,primary(),n)}
}

function mobiles(){
  return [...ui.selection].filter(i=>s[i]>0&&!s[i+2]&&s[i+11]===1&&s[i+28]===ui.planet&&catalog[s[i+1]].speed)
}
function chooseMode(mode){
  if(!active())return
  if(mode===4)return stop()
  if([6,7,23,25].includes(mode)&&!mobiles().some(i=>mode===25?s[i+1]===132:mode===23?[132,271,276,278,325].includes(s[i+1]):catalog[s[i+1]].rate))return toast(mode===25?'Commander auswählen':'Passenden Bauer auswählen')
  if(!mobiles().length)return toast('Bewegliche Einheit auswählen')
  cancel()
  ui.mode=mode;tab='Befehle';menuKey=''
  palette()
  if(mode===6||mode===7){$('#tips').textContent=(mode===6?'Reparieren':'Verwerten')+' · Ziel wählen oder links einen Kreis ziehen';return}
  if(mode===23||mode===25){$('#tips').textContent=mode===23?'Übernahme · Ziel wählen oder links ziehen':'Impuls · Ziel in Reichweite 145 wählen · 6.000 Energie';return}
  $('#tips').textContent=modes.find(([id])=>id===mode)[2]+(mode===3?' · Ziel wählen oder Linie ziehen':' · Ziel wählen oder links einen Kreis ziehen')+' · Esc zum Abbrechen'
}
function palette(){
  const b=primary(),k=s[b+1],u=catalog[k]
  const key=[b,k,s[16],s[b+11]>=1,tab,ui.selection.size,ui.landing,ui.planet].join('/')
  if(menuKey===key)return
  menuKey=key
  const free=s[16]===2
  const ids=Object.keys(catalog).map(Number).filter(id=>{
    if(catalog[id].feature)return false
    if(id===386&&(!ui.planet||config.moon!=='metal'))return false
    if(id===385&&(!ui.planet||!config.thrust))return false
    if(id===139&&(!ui.planet||config.moon!=='gas'))return false
    if(id===137&&ui.planet)return false
    if(ui.planet&&config.moon==='gas'&&catalog[id].layer!==4)return false
    return free||(!s[MODS+id*6+5]&&s[b+11]>=1&&catalog[id].producers.includes(k))
  })
  const pages={}
  const add=(name,icon,keys)=>{
    const list=keys.filter(i=>ids.includes(i))
    if(list.length)pages[name]={icon,list}
  }
  add('Basis','boxes',[133,135,218,219,220,381])
  add('Fabriken','factory',[218,219,220,221,222,223,227,228,224,225,226])
  add('Abwehr','shield',ids.filter(i=>i>=364&&i<=380))
  add('Versorgung','box',[140,141,134,136,137,139,387,383])
  const rest=ids.filter(i=>!Object.values(pages).some(p=>p.list.includes(i)))
  if(free){
    for(const [name,a,b] of [['Bots',265,278],['Fahrzeuge',284,297],['Luft',303,315],['See',321,332],['Orbit',338,348],['Koloss',354,358]])add(name,'box',rest.filter(i=>i>=a&&i<=b))
  }
  add(u?.factory?'Produktion':'Spezial','zap',rest.filter(i=>!free||i<265||i>358))
  if(!ui.landing&&mobiles().length)pages.Befehle={icon:'route',list:[]}
  if(!pages[tab])tab=pages.Befehle&&(ui.selection.size>1||(!free&&!u?.rate&&!u?.factory))?'Befehle':Object.keys(pages)[0]||''
  const tabs=$('#tabs'),cards=$('#cards')
  tabs.replaceChildren();cards.replaceChildren()
  for(const [name,{icon}] of Object.entries(pages)){
    const el=document.createElement('button')
    el.innerHTML='<i data-lucide="'+icon+'"></i>'+name.toUpperCase()
    el.classList.toggle('active',name===tab)
    el.onclick=()=>{cancel();tab=name;palette()}
    tabs.append(el)
  }
  for(const id of pages[tab]?.list||[]){
    const data=catalog[id]
    const cost=data.cost*(s[MODS+id*6+1]||1)
    const c=document.createElement('button')
    c.className='card';c.dataset.k=id
    c.innerHTML='<img draggable="false" src="'+portrait(data.model)+'"><b>'+data.name+'</b><span><i data-lucide="box"></i>'+num(Math.round(cost))+'</span><em hidden></em>'
    c.onmouseenter=()=>{
      if(ui.build||cursor!=null)return
      const stats=[data.name,num(Math.round(data.hp*(s[MODS+id*6]||1)))+' TP']
      if(data.metal)stats.push('+'+num(data.metal)+' Metall/s')
      if(data.energy)stats.push('+'+num(data.energy)+' Energie/s')
      if(data.dps)stats.push(num(data.dps*(s[MODS+id*6+2]||1))+' Schaden/s')
      if(data.radar)stats.push('Reichweite '+data.radar)
      if(!free&&u?.rate)stats.push((cost/(u.rate*(s[MODS+6*k+4]||1))).toFixed(1)+' s')
      $('#tips').textContent=stats.join('  ·  ')
    }
    c.onmouseleave=()=>{if(!ui.build)$('#tips').textContent=''}
    c.onclick=e=>{
      const n=e.shiftKey&&u?.factory&&!free?5:1
      for(let j=0;j<n;j++)startBuild(id)
    }
    cards.append(c)
  }
  if(tab==='Befehle'){
    for(const [id,key,label,icon,desc] of modes){
      if((id===6||id===7)&&!mobiles().some(i=>catalog[s[i+1]].rate))continue
      if(id===23&&!mobiles().some(i=>[132,271,276,278,325].includes(s[i+1])))continue
      if(id===25&&!mobiles().some(i=>s[i+1]===132))continue
      const c=document.createElement('button')
      c.className='orderCard'
      c.dataset.action=id
      c.title=desc
      c.classList.toggle('active',ui.mode===id)
      c.innerHTML='<i data-lucide="'+icon+'"></i><b>'+label+'</b><kbd>'+key+'</kbd>'
      c.onmouseenter=()=>{if(!ui.mode)$('#tips').textContent=desc}
      c.onmouseleave=()=>{if(!ui.mode)$('#tips').textContent=''}
      c.onclick=()=>chooseMode(id)
      cards.append(c)
    }
  }
  if(!tab){
    tabs.textContent=s[b+11]<1?'BAUFORTSCHRITT':'BEFEHLE'
    cards.textContent=s[b+11]<1?'Bauherrn per Rechtsklick zur Unterstützung schicken.':'Rechtsklick für Bewegung oder Angriff. Mit C zum Commander springen.'
  }
  cards.scrollLeft=0;iconize()
  const activeTab=tabs.querySelector('.active')
  if(activeTab)tabs.scrollLeft=activeTab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-activeTab.offsetWidth)/2
}

function update(){
  $('time').textContent=stamp(s[0])
  $('#land strong').textContent=stamp(Math.ceil(remaining))
  for(let j=0;j<2;j++){
    const el=$(j?'#energy':'#metal')
    const net=s[3+j]-s[10+j],m=el.querySelector('meter')
    m.max=Math.max(1,s[12+j]);m.value=s[1+j]
    el.querySelector('b').textContent=num(s[1+j])
    const rate=el.querySelector('span')
    rate.textContent=(net>0?'+':'')+num(net)+'/s'
    rate.style.color=net<0?'#ff785f':net===0?'var(--green)':'var(--cyan)'
    el.title='Lager '+num(m.max)+' · Einnahme '+num(s[3+j])+' · Bedarf '+num(s[10+j])
    el.style.pointerEvents='auto'
  }
  $('#eff b').textContent=Math.round(100*s[5])+' %'
  $('#eff b').style.color=s[5]<.999?'#ff795c':'var(--green)'
  for(const i of ui.selection)if(s[i]<=0)ui.selection.delete(i)
  const b=primary(),k=s[b+1],u=catalog[k]
  stances(b);alerts()
  const face=$('#portrait')
  if(face.dataset.k!==String(k)){
    face.dataset.k=k;face.innerHTML=u?'<img src="'+portrait(u.model)+'">':''
  }
  const warn=s[15]
  $('#warning').hidden=!warn||s[warn+34]<=0
  if(warn)$('#warning').textContent=(s[warn+1]===380?'Rakete im Anflug':s[warn+1]===385?'Kollision':s[warn+1]===386?'Planetenstrahl':'Planetenkern instabil')+' · '+Math.ceil(s[warn+34])+' s'
  $('#team').textContent=s[16]===2?(s[25]?'GEGNER':'EIGENE SEITE'):ui.selection.size>1?'KAMPFGRUPPE':'EIGENE EINHEIT'
  $('#name').textContent=ui.selection.size>1?ui.selection.size+' Einheiten':u?.name||'Keine Auswahl'
  const progress=s[b+11]
  $('#health').value=u?s[b]/s[b+15]:0
  $('#hp').textContent=!u?'C · Commander':progress<1?Math.floor(progress*100)+' % gebaut':num(s[b])+' / '+num(s[b+15])+' TP'
  const blocked=[...ui.selection].filter(i=>s[i+17]===3).length
  if(blocked)$('#hp').textContent=(blocked>1?blocked+' × ':'')+'Ziel unerreichbar'
  else if(s[b+9]&&u?.speed)$('#hp').textContent=(s[b+12]?'Angriff':['Marsch','Angriff','Patrouille','','Kreispatrouille'][s[b+17]]||'Marsch')+' · '+num(s[b+39]||u.speed)+' m/s'
  $('#hp').classList.toggle('blocked',!!blocked)
  palette()
  if(k===226)$('#hp').textContent=num(s[b+33])+' / 16 Kapseln'
  if(s[16]!==2){
    if(k===380||k===379)$('#cards').textContent='Munition · '+num(s[b+33])+' / '+(k===380?'30.000 · Rechtsklick zum Feuern':'15.000 · automatische Abwehr')
    if(k===385||k===386){
      let n=0
      each(i=>{if(s[i]>0&&s[i+1]===k&&!s[i+2]&&s[i+11]>=1&&!s[extra(i)+2])n++})
      $('#cards').textContent=n+' / '+(k===385?config.thrust+' Triebwerke · Rechtsklick für Kollision': 'Lichtanker · Rechtsklick für Planetenstrahl')
    }
    if(k===375)$('#cards').textContent='Rechtsklick für Botabwurf · 50 Metall pro Schuss'
    if(k===384)$('#cards').textContent=s[b+38]?'Tor aktiv · Truppen per Rechtsklick schicken.':'Zweites Tor mit Rechtsklick verknüpfen, auch auf einem anderen Planeten.'
    if(tab!=='Befehle'&&(k===338||k===304))$('#cards').textContent=s[b+38]?'Rechtsklick auf den Boden zum Entladen.':'Rechtsklick auf eine nahe Einheit zum Einladen.'
  }
  const counts={}
  each(i=>{if(s[i]>0&&s[i+20]===b)counts[s[i+1]]=(counts[s[i+1]]||0)+1})
  for(const c of document.querySelectorAll('.card')){
    const count=counts[c.dataset.k],el=c.querySelector('em')
    el.hidden=!count
    if(count)el.textContent=count
  }
}

function execute(i,{action,n,target,limit,serial,victim,center}){
  const state=engine.state
  if(state[i+18]!==serial||target&&state[target+18]!==victim)return
  const err=command(action,i,target,n)
  if(!err&&center)command(20,i,0,center)
  if(!err&&[3,17,18].includes(action))command(16,i,0,{x:limit})
}
function issue(i,n,target=0,append=false,limit=0,center=null){
  if(!active())return
  const k=s[i+1]
  if(!ui.mode&&[226,375,380,385,386].includes(k)){
    const err=command(13,i,[226,375].includes(k)?ui.planet:0,n)
    if(err)toast(errors[err])
    return
  }
  if(!ui.mode&&(((k===338||k===304)&&(target||s[i+38]))||(target&&[357,384].includes(s[target+1])&&!s[target+2]))){
    const err=command(14,i,target,n)
    if(err)toast(errors[err])
    else orders.delete(i)
    return
  }
  const action=target?(s[target]<=0||s[target+1]>=390&&catalog[k]?.rate?7:s[target+2]?3:6):ui.mode||3
  const order={action,n,target,limit,center,serial:s[i+18],victim:target?s[target+18]:0}
  if(append&&s[i+9]&&s[i+17]!==2&&s[i+17]!==4){
    const q=orders.get(i)||[]
    q.push(order);orders.set(i,q);return
  }
  orders.delete(i)
  execute(i,order)
}
function areaOrder(center,edge,append){
  const units=mobiles()
  const {slots,limit}=formation(s,units,center)
  if(ui.mode===18){
    const ring=patrolRing(center,edge,units.length)
    units.forEach((i,j)=>issue(i,ring[j],0,append,limit,center))
  }else{
    const enemies=[]
    each(i=>{
      if(s[i]>0&&(s[i+2]===1||s[i+2]===3&&!ui.allied)&&s[i+26]&&s[i+28]===ui.planet&&vec(s,i).distanceTo(center)<=center.distanceTo(edge))enemies.push(i)
    })
    enemies.sort((a,b)=>vec(s,a).distanceToSquared(center)-vec(s,b).distanceToSquared(center))
    for(const i of units){
      let add=append
      for(const enemy of enemies){
        issue(i,vec(s,enemy),enemy,add,limit)
        add=true
      }
      issue(i,slots.get(i),0,add,limit)
    }
    toast(enemies.length?enemies.length+' Ziele im Gebiet':'Angriff auf Gebietsmitte')
  }
}
function click(e,d){
  const n=v.pick(e.clientX,e.clientY)
  const hit=world.hit(e.clientX,e.clientY)
  if(ui.transfer&&n){
    let sent=0
    for(const i of ui.transfer){
      const k=s[i+1]
      if(command(k===226?13:8,i,ui.planet,n)===0)sent++
    }
    cancel();toast(sent?sent+' Aufträge im Transfer':'Kein Transfer möglich')
    return
  }
  if(ui.gate&&hit&&[357,384].includes(s[hit+1])&&d.button===2){
    toast(command(14,ui.gate,hit)?'Verknüpfung fehlgeschlagen':'Sprungtore verknüpft')
    cancel();return
  }
  if(ui.build){
    if(d.button===2){cancel();return}
    const p=preview(e.clientX,e.clientY)
    if(!p)return
    if(d.formation&&[133,134,135,365,366,367,384].includes(ui.build)){
      const a=v.pick(d.x,d.y),z=v.pick(e.clientX,e.clientY)
      if(!a||!z)return
      const samples=[133,134].includes(ui.build)
        ?spots.map(xy=>front(...xy)).filter(q=>q.distanceTo(a)<a.distanceTo(z))
        :Array.from({length:Math.ceil(a.distanceTo(z)/.105)+1},(_,j)=>j).map((_,j,list)=>a.clone().lerp(z,j/(list.length-1)).normalize())
      let built=0
      for(const q of samples)if(!command(2,ui.build,primary(),q))built++
      toast(built+' Bauaufträge')
      cancel();return
    }
    const err=p.code||command(2,ui.build,primary(),p.n)
    if(err)return toast(errors[err])
    if(!e.shiftKey&&s[16]!==2)cancel()
    return
  }
  if(ui.landing){
    if(!n)return
    if(!options.anywhere&&n.distanceTo(front(home.x,home.y))>.215)return toast(errors[6])
    if(engine.height(n.x,n.y,n.z)<.04)return toast(errors[2])
    s.set(n.toArray(),FIRST+3);v.invalidate()
    return
  }
  if(d.box){
    const set=new Set(e.shiftKey?ui.selection:[])
    for(const [i,p] of world.projected){
      if((p.x-d.x)*(p.x-d.x-d.dx)<=0 && (p.y-d.y)*(p.y-d.y-d.dy)<=0 && !s[i+2] && s[i]>0 && catalog[s[i+1]].speed)set.add(i)
    }
    select(set);return
  }
  if(!ui.mode&&d.button===0&&hit&&!s[hit+2]&&s[hit]>0){
    const set=new Set(e.shiftKey?ui.selection:[])
    if(set.has(hit))set.delete(hit);else set.add(hit)
    select(set);return
  }
  if(!active())return
  if([6,7,23].includes(ui.mode)&&d.area){
    const {center,edge}=d.area
    const radius=center.distanceTo(edge)
    if(radius>.01){
      let done=0
      for(const i of mobiles())if(!command(27,i,ui.mode,center.clone().multiplyScalar(radius))){orders.delete(i);done++}
      toast(done?done+' Einheiten im Einsatz':'Passenden Bauer auswählen')
      cancel();return
    }
  }
  if([6,7,23,25].includes(ui.mode)){
    let done=0
    for(const i of ui.selection)if(n&&command(ui.mode,i,hit||0,n)===0){orders.delete(i);done++}
    toast(done?(ui.mode===23?'Übernahme gestartet':ui.mode===25?'Impuls abgefeuert':'Auftrag erteilt'):ui.mode===23?'Fertiges feindliches Ziel wählen':'Außer Reichweite, zu wenig Energie oder noch nicht bereit')
    cancel();return
  }
  if(hit&&ui.allied&&s[hit+2]===3&&!ui.mode)return toast('Verbündete KI · eigenes Kommando')
  if(ui.mode||d.button===2||d.touch||hit&&s[hit+2]){
    if(d.area&&ui.mode&&d.area.center.distanceTo(d.area.edge)>.032){
      areaOrder(d.area.center,d.area.edge,e.shiftKey)
      if(!e.shiftKey)cancel()
      return
    }
    const directHit=!ui.mode||ui.mode===17&&hit&&s[hit+2]&&s[hit]>0
    const target=directHit&&!d.formation?hit||0:0
    const end=target?vec(s,target):n
    if(!end)return
    const a=d.formation?v.pick(d.x,d.y):null
    const {slots,limit}=formation(s,mobiles(),end,a)
    for(const i of ui.selection){
      if(ui.mode&&!slots.has(i))continue
      issue(i,target?end:slots.get(i)||end,target,e.shiftKey,slots.has(i)?limit:0)
    }
    if(ui.mode&&!e.shiftKey)cancel()
  }else if(!hit)select([])
}

for(const bar of [$('#tabs'),$('#cards')]){
  bar.onwheel=e=>{
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&bar.scrollWidth>bar.clientWidth){
      e.preventDefault()
      bar.scrollLeft+=e.deltaY
    }
  }
}
const speedInput=$('#zoomSpeed input')
const speedOutput=$('#zoomSpeed output')
speedInput.value=getSetting('aphelion.zoomSpeed')??100
speedOutput.value=speedInput.value+' %'
speedInput.oninput=()=>{
  speedOutput.value=speedInput.value+' %'
  saveSetting('aphelion.zoomSpeed',speedInput.value)
}
const readWheel=wheelControl()
const magnification=$('#magnification')
let zoomTimer,hover=null
function zoom(steps,x,y){
  if(!steps)return
  const hit=x!=null&&!v.inOverview()?world.hit(x,y):null
  v.changeZoom(steps,x,y,world.projected.get(hit)?.height)
  const {factor}=v.zoomInfo()
  magnification.value=Math.round(factor*100)+' %'
  magnification.classList.add('show')
  clearTimeout(zoomTimer)
  zoomTimer=setTimeout(()=>magnification.classList.remove('show'),850)
}
function onWheel(e){
  e.preventDefault()
  if(blocked()||ui.drag)return
  const steps=readWheel(e)*Number(speedInput.value)/100
  if(e.currentTarget===canvas){
    hover={x:e.clientX,y:e.clientY}
    zoom(steps,hover.x,hover.y)
  }else zoom(steps)
}
canvas.addEventListener('wheel',onWheel,{passive:false})
$('#controls').addEventListener('wheel',onWheel,{passive:false})
canvas.onpointerleave=()=>{hover=null;ui.preview=null;v.invalidate()}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(e.button===1)e.preventDefault()
  music.start()
  canvas.setPointerCapture(e.pointerId)
  if(v.inOverview()){
    ui.drag={overview:true,x:e.clientX,y:e.clientY,button:e.button,rotate:true}
    return
  }
  ui.drag={x:e.clientX,y:e.clientY,button:e.button,touch:e.pointerType==='touch',rotate:e.button===1||e.altKey||e.pointerType==='touch'||ui.landing,dx:0,dy:0}
}
canvas.onpointermove=e=>{
  hover={x:e.clientX,y:e.clientY}
  if(v.inOverview()&&!ui.drag?.overview)return
  if(ui.build&&!v.inOverview())ui.preview=preview(e.clientX,e.clientY)
  const d=ui.drag
  if(!d)return
  d.dx=e.clientX-d.x;d.dy=e.clientY-d.y
  if(Math.hypot(d.dx,d.dy)<5)return
  if(d.rotate){v.rotate(e.movementX,e.movementY);d.moved=true}
  else if(ui.build){d.formation=d.button===0}
  else {
    d.box=!d.button&&!ui.mode
    d.formation=d.button===2||ui.mode===3
    if(d.button===0&&[6,7,17,18,23].includes(ui.mode)){
      const center=v.pick(d.x,d.y),edge=v.pick(e.clientX,e.clientY)
      d.area=center&&edge?{center,edge}:null
    }
    if(d.formation){
      const start=v.pick(d.x,d.y),end=v.pick(e.clientX,e.clientY)
      d.slots=start&&end?formation(s,mobiles(),end,start).slots:null
    }
  }
}
canvas.onpointerup=e=>{
  const d=ui.drag
  ui.drag=null
  if(d?.overview&&v.inOverview()&&!d.moved){
    const n=v.chooseBody(e.clientX,e.clientY)
    if(n===null||s[21+n])return
    if(ui.landing){
      if(n===1)return toast('Landezone auf Eos wählen')
      setPlanet(0);select([FIRST])
    }else{
      const body=$(n?'#nyx':'#eos')
      if(d.button===2)body.oncontextmenu(e)
      else body.click()
    }
    return
  }
  if(d&&!d.moved&&!d.overview&&!v.inOverview())click(e,d)
}
canvas.onpointercancel=()=>ui.drag=null
function army(){
  const group=[]
  each(i=>{const u=catalog[s[i+1]];if(s[i]>0&&!s[i+2]&&s[i+28]===ui.planet&&u.speed&&u.dps&&s[i+1]!==132&&s[i+11]===1)group.push(i)})
  if(group.length)select(group);else toast('Keine Kampfeinheiten verfügbar')
}
function stop(){
  if(!active())return
  for(const i of ui.selection){orders.delete(i);loops.delete(i);command(4,i)}
  cancel()
}
function toggleReplay(){
  if(cursor!=null)return live()
  if(history.length<2)return toast('Noch keine Aufzeichnung')
  review=history.slice()
  playback=false
  $('#reviewPlay').textContent='▶'
  cancel();cursor=readFrame(engine.state,review.at(-1));$('#timeline').hidden=false
  $('#replay').classList.add('active')
  const el=$('#timeline input')
  el.max=review.length-1;el.value=el.max
  el.oninput=()=>{cursor=readFrame(engine.state,review[+el.value]);s=cursor;$('#timeline output').textContent=stamp(cursor[0])}
  el.oninput()
}
$('#reviewLive').onclick=live
$('#reviewPlay').onclick=()=>{
  const el=$('#timeline input')
  if(!cursor||!review.length)return
  if(!playback&&el.value===el.max){el.value=0;el.oninput()}
  playback=playback?false:performance.now()
  $('#reviewPlay').textContent=playback?'Ⅱ':'▶'
}
$('#pause').onclick=()=>pause(!paused)
$('#speed').onclick=()=>{
  speed=speed===8?1:speed*2
  $('#speed').textContent=speed+'×'
}
$('#menu').onclick=()=>modal()
$('#help').onclick=()=>modal(true)
$('#close').onclick=()=>dialog.close()
$('#deploy').onclick=deploy
$('#restart').onclick=()=>reset()
$('#war').onclick=()=>{dialog.close();war.open()}
$('#custom').onclick=()=>{dialog.close();pendingMap=config;settings.open()}
$('#systems').onclick=()=>{dialog.close();editor.open()}
$('#online').onclick=()=>{dialog.close();settings.open(true)}
$('#quick').onclick=()=>reset(1,home,true)
$('#sandbox').onclick=()=>reset(2,home,true)
$('#save').onclick=()=>{
  const recording=Date.now()
  saveFrames(recording,history)
  const persistent=saveSetting('aphelion',JSON.stringify({recording,state:Array.from(engine.state),orders:[...orders],groups:[...groups],loops:[...loops],config,options,mission,planet:ui.planet,camera:v.anchor()}))
  dialog.close();toast(persistent?'Spielstand gespeichert':'Browserspeicher gesperrt. Spielstand nur in diesem Tab verfügbar.')
}
$('#load').onclick=()=>{
  const data=getSetting('aphelion')
  if(!data)return
  const save=JSON.parse(data),saved=save.state||save
  reset(saved[16],home,true,save.config,save.options,save.mission)
  const token=saveToken
  history.length=0
  loadFrames(save.recording).then(frames=>{
    if(token!==saveToken||!frames.length)return
    history.unshift(...frames)
    if(history.length>601)history.splice(0,history.length-601)
  })
  fx.reset()
  engine.state.set(saved)
  if(save.camera){setPlanet(save.planet);v.anchor(save.camera);select(save.planet===s[FIRST+28]?[FIRST]:[])}
  else center()
  for(const [key,g] of save.groups||[])groups.set(key,g)
  for(const [i,k] of save.loops||[])loops.set(i,k)
  for(const [i,q] of save.orders||[])orders.set(i,q.map(o=>({...o,n:V().copy(o.n)})))
}
$('#center').onclick=center
$('#orbits').onclick=()=>{ui.drag=null;v.overview()}
$('#angle').onclick=()=>{
  const n=primary()?vec(s,primary()):v.pick()||front(0,.18)
  $('#angle').classList.toggle('active',v.cinematic(n))
}
$('#plus').onclick=()=>zoom(-1)
$('#minus').onclick=()=>zoom(1)
$('#army').onclick=army
$('#stop').onclick=stop
$('#replay').onclick=toggleReplay
$('#loop').onclick=()=>{
  if(!active()||!catalog[s[primary()+1]]?.factory)return toast('Zuerst eine Fabrik wählen')
  const on=$('#loop').classList.toggle('active')
  if(!on)loops.delete(primary())
  toast(on?'Nächsten Auftrag wiederholen':'Serienproduktion beendet')
}
$('#destroy').onclick=()=>{
  if(!active())return
  const units=Array.from(ui.selection,i=>[i,s[i+18]])
  const round=s[0]
  toast('Selbstzerstörung in 3 s · Esc zum Abbrechen')
  clearTimeout(ui.bomb)
  ui.bomb=setTimeout(()=>{
    if(active()&&s[0]>=round)for(const [i,id] of units)if(s[i+18]===id)command(9,i)
  },3000)
}
for(const [n,id] of ['#eos','#nyx'].entries()){
  $(id).onclick=()=>{if(!ui.landing){const g=primary();setPlanet(n);select([]);if([357,384].includes(s[g+1]))ui.gate=g}else toast('Landezone auf Eos wählen')}
  $(id).oncontextmenu=e=>{
    e.preventDefault()
    if(!active())return
    const transfer=[...ui.selection].filter(i=>catalog[s[i+1]]?.layer===4||s[i+1]===226)
    if(!transfer.length||s[21+n])return toast('Orbitale Einheit oder Kapselwerfer auswählen')
    setPlanet(n);select([]);ui.transfer=transfer
    $('#tips').textContent='Transfer · Landepunkt wählen oder Esc drücken' 
  }
}
window.addEventListener('keydown',e=>{
  if(blocked()||e.repeat)return
  const key=e.key.toLowerCase()
  if(key==='o')$('#orbits').click()
  if(key==='n')toast(v.north()?'Norden oben':'Freie Kamera')
  if(key==='i')pip.toggle()
  if(/^f[1-4]$/.test(key)){
    e.preventDefault()
    if(e.shiftKey){anchors.set(key,{planet:ui.planet,data:v.anchor()});toast('Kamera gespeichert · '+key.toUpperCase())}
    else if(anchors.has(key)){const a=anchors.get(key);setPlanet(a.planet);v.anchor(a.data)}
    return
  }
  if(key==="m")music.toggle()
  if(key==='escape'){v.overview(false);clearTimeout(ui.bomb);cancel();live();return}
  if(key==='enter'&&ui.landing){e.preventDefault();deploy()}
  if(key===' '){e.preventDefault();pause(!paused)}
  if(key==='c')center()
  if(key==='v')$('#angle').click()
  if(key==='a'&&!ui.landing)army()
  const mode=modes.find(([,shortcut])=>shortcut.toLowerCase()===key)
  if(mode&&!e.ctrlKey&&!e.metaKey)chooseMode(mode[0])
  if(key==='h')modal(true)
  if(key==='x'&&s[16]===2&&active())s[25]=1-s[25]
  if(key==='f'){
    $('#hud').hidden=!$('#hud').hidden
    $('#overlay').hidden=$('#hud').hidden
    v.invalidate()
  }
  if(!e.ctrlKey&&!e.metaKey&&['+','=','-'].includes(key)){
    e.preventDefault()
    zoom(key==='-'?1:-1)
  }
  if(/^[1-9]$/.test(key)){
    e.preventDefault()
    if(e.ctrlKey)groups.set(key,[...ui.selection].map(i=>[i,s[i+18]]))
    else if(groups.has(key))select(groups.get(key).filter(([i,id])=>s[i]>0&&s[i+18]===id).map(([i])=>i))
  }
})
function step(){
  const liveState=engine.state
  if(!net)command(1,0,0,{x:.1})
  if(Math.round(liveState[0]*10)%5===0){
    history.push(snapshot(liveState))
    if(history.length>601)history.shift()
  }
  for(const [i,q] of orders){
    if(liveState[i]<=0||!q.length){orders.delete(i);continue}
    if(!liveState[i+9]){
      execute(i,q.shift())
    }
  }
  for(const [i,k] of loops){
    if(liveState[i]<=0)loops.delete(i)
    else if(!liveState[i+22]&&!liveState[i+24]&&liveState[i+28]===ui.planet){
      let queued=false
      for(let j=FIRST;j<FIRST+ROW*liveState[31];j+=ROW)if(liveState[j]>0&&liveState[j+20]===i)queued=true
      if(!queued)command(2,k,i,home)
    }
  }
  if(liveState[21+ui.planet]&&!liveState[8])setPlanet(1-ui.planet)
  if(liveState[8]&&!ended){
    live();ended=true
    if(mission&&war.result(liveState[8]===1,mission))war.open()
    else modal()
  }
}
let last=performance.now(),acc=0,lastUi=0
function frame(now){
  const dt=Math.max(0,Math.min(.35,(now-last)/1000))
  last=now
  if(!net&&!paused&&!blocked()&&!ended){
    if(ui.landing){remaining-=dt;if(remaining<=0)deploy()}
    else{
      acc+=dt*speed
      while(acc>=.1&&!ended){step();acc-=.1}
    }
  }
  if(playback&&cursor&&now-playback>=500){
    const el=$('#timeline input')
    el.value=Math.min(+el.max,+el.value+Math.floor((now-playback)/500))
    el.oninput()
    playback=now
    if(el.value===el.max){playback=false;$('#reviewPlay').textContent='▶'}
  }
  s=cursor||engine.state
  if(now-lastUi>100||!menuKey){update();lastUi=now}
  ui.orders=cursor||net?null:orders
  ui.smooth=!ui.landing&&!cursor&&!paused&&!ended&&!blocked()
  const {near,far}=v.zoomInfo()
  if($('#plus').disabled!==near)$('#plus').disabled=near
  if($('#minus').disabled!==far)$('#minus').disabled=far
  if(v.inOverview()){
    v.drawOverview(s,ui,dt)
    requestAnimationFrame(frame)
    return
  }
  // Use one camera pose for picking, tactical icons, effects and geometry.
  const moved=v.advance(dt)
  if(moved&&hover&&ui.build)ui.preview=preview(hover.x,hover.y)
  const iconsOnly=world.render(s,ui,dt,now)
  const activeEffects=fx.update(s,ui,paused||cursor||blocked()||ended?0:dt)
  pip.render(s)
  v.render((!ui.landing&&!paused&&!ended&&!blocked())||!!ui.preview||!!cursor,iconsOnly&&!activeEffects)
  requestAnimationFrame(frame)
}
iconize()
update()
v.focus(vec(s,FIRST))
v.advance(1)
$('#loading').remove()
requestAnimationFrame(frame)
