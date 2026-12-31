import {getSetting,saveSetting} from './storage.js'
import {systemForSeed} from './systems.js'

const saveKey='aphelion.campaign.1'
const capacity=4
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i)
const kits=['armor','air','navy','orbit']
const cards={
  armor:{name:'Panzerkorps',text:'Fahrzeugwerk, Panzer und Behemoth',unlock:[219,227,355,...range(284,297)]},
  air:{name:'Luftflotte',text:'Hangar, Luftlabor und Donner',unlock:[220,228,356,...range(303,315)]},
  navy:{name:'Seemacht',text:'Werften, Schiffe und Torpedoabwehr',unlock:[221,224,371,372,...range(321,332)]},
  orbit:{name:'Raumfahrt',text:'Raumhafen, Orbitaldock und Sonnenbote',unlock:[222,225,357,...range(338,348)]},
  sprint:{name:'Servoantrieb',text:'Bots bewegen sich 25 % schneller',effect:{ids:range(265,278),field:'speed',factor:1.25}},
  artillery:{name:'Impulskern',text:'Bots verursachen 20 % mehr Schaden',effect:{ids:range(265,278),field:'dps',factor:1.2}},
  foundry:{name:'Gussformen',text:'Fabriken kosten 20 % weniger Metall',effect:{ids:range(218,228),field:'cost',factor:.8}},
  tools:{name:'Montagearme',text:'Mobile Bauer arbeiten 25 % schneller',effect:{ids:[132,270,277,288,296,307,312,322,329,342],field:'rate',factor:1.25}},
  shield:{name:'Verbundstahl',text:'Abwehrgebäude erhalten 30 % mehr TP',effect:{ids:range(365,377),field:'hp',factor:1.3}},
  power:{name:'Reaktornetz',text:'Die Wirtschaft produziert 20 % mehr Ressourcen'},
  ally:{name:'Geleitschutz',text:'Ein KI-Verbündeter unterstützt deinen Einsatz'}
}
const names=['Caelis','Hadar','Ilya','Keral','Pulsar','Rigel','Nira','Kodiak','Aerion','Antares','Tyche','Orris','Juno','Vela','Dione','Portia','Aster','Indra','Varda','Rhea']
function random(seed){
  let x=seed>>>0
  return ()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
}
function shuffle(values,rng){
  const pool=values.slice()
  return values.map(()=>pool.splice(Math.floor(rng()*pool.length),1)[0])
}

// Lanes keep the network readable. Each star links to the previous lane and
// every lane also has a route forward, even with the most extreme jitter.
export function galaxy(seed){
  const rng=random(seed),labels=shuffle(names,rng)
  const stars=[],links=[]
  function connect(a,b){
    if(a.neighbors.includes(b.id))return
    a.neighbors.push(b.id);b.neighbors.push(a.id)
    links.push([a.id,b.id])
  }
  const nearest=(a,targets)=>targets.reduce((p,q)=>Math.abs(a.y-p.y)<Math.abs(a.y-q.y)?p:q)
  let prev=[]
  for(const [col,rows] of [[50],[27,72],[15,49,82],[26,68],[17,52,84],[31,72]].entries()){
    const lane=rows.map((row,j)=>{
      const id=stars.length,boss=col===5
      const star={id,label:labels[id],boss,neighbors:[],
        x:9+col*16.4+(rng()-.5)*5,y:row+(rng()-.5)*10,
        seed:1+Math.floor(rng()*999999),
        faction:!col?'Vorposten':row<50?'Kobaltgarde':'Gluthof',
        enemyFactor:Math.round(100*(boss?1.35+.1*j:.45+.13*col+.14*rng()))/100}
      stars.push(star)
      if(col)connect(nearest(star,prev),star)
      return star
    })
    for(const star of prev)connect(star,nearest(star,lane))
    for(let i=1;i<lane.length;i++)if(col<5&&rng()>.45)connect(lane[i-1],lane[i])
    prev=lane
  }
  return {stars,links}
}

export function createRun(seed){
  return {seed:seed>>>0,kit:null,here:0,owned:[0],scouted:[0],tech:[],offers:[],phase:'setup',turn:0,battle:null}
}
function validSave(run){
  if(!run||!Number.isInteger(run.seed)||!Number.isInteger(run.turn))return false
  if(!['setup','map','battle','reward','lost','won'].includes(run.phase))return false
  if(run.phase!=='setup'&&!kits.includes(run.kit))return false
  const {stars}=galaxy(run.seed)
  if(![run.owned,run.scouted].every(list=>Array.isArray(list)&&list.every(i=>Number.isInteger(i)&&stars[i])))return false
  if(!run.owned.includes(run.here)||run.phase==='battle'&&!stars[run.battle?.star])return false
  return [run.tech,run.offers].every(list=>Array.isArray(list)&&list.length<=capacity&&list.every(id=>Object.hasOwn(cards,id)))
}
export function restoreRun(raw){
  try{
    const run=JSON.parse(raw)
    if(validSave(run))return run
  }catch{}
  return null
}

function missionFor(run,star){
  const tech=[run.kit,...run.tech]
  return {id:run.seed+'-'+run.turn+'-'+star.id,label:star.label,seed:star.seed,boss:star.boss,
    enemyFactor:star.enemyFactor,economyFactor:tech.includes('power')?1.2:1,ally:tech.includes('ally'),
    locked:kits.filter(id=>!tech.includes(id)).flatMap(id=>cards[id].unlock),
    modifiers:tech.flatMap(id=>cards[id].effect?[structuredClone(cards[id].effect)]:[])}
}
function drawCards(run,star){
  const rng=random(star.seed+run.turn)
  const choices=shuffle(Object.keys(cards).filter(id=>id!==run.kit&&!run.tech.includes(id)),rng)
  const unlock=choices.find(id=>cards[id].unlock)
  return [unlock,...choices.filter(id=>id!==unlock)].filter(Boolean).slice(0,3)
}

// Serialized progress only contains decisions. Rebuild all map and unit data
// from the seed and card IDs, including on an interrupted mission.
export function advance(run,action,value,slot){
  const {stars}=galaxy(run.seed)
  if(action==='equip'&&run.phase==='setup'&&kits.includes(value)){
    run.kit=value;run.phase='map'
    return true
  }
  if(action==='finish'&&run.phase==='battle'&&run.battle.id===value){
    const star=stars[run.battle.star]
    run.battle=null
    if(!slot){run.phase='lost';return true}
    run.here=star.id
    run.owned.push(star.id)
    run.phase=stars.every(s=>!s.boss||run.owned.includes(s.id))?'won':'reward'
    if(run.phase==='reward')run.offers=drawCards(run,star)
    return true
  }
  if(action==='reward'&&run.phase==='reward'){
    if(value!==null){
      if(!run.offers.includes(value))return false
      if(run.tech.length<capacity)run.tech.push(value)
      else if(Number.isInteger(slot)&&slot>=0&&slot<capacity)run.tech[slot]=value
      else return false
    }
    run.offers=[];run.phase='map'
    return true
  }
  if(action==='retry'&&run.phase==='battle')value=run.battle.star
  else if(run.phase!=='map')return false
  if(!stars[run.here].neighbors.includes(value))return false
  if(run.owned.includes(value)){
    if(action!=='move')return false
    run.here=value
    return true
  }
  if(!run.scouted.includes(value)){
    if(action!=='scout')return false
    run.scouted.push(value)
    return true
  }
  if(action!=='launch'&&action!=='retry')return false
  run.turn++
  const mission=missionFor(run,stars[value])
  run.phase='battle'
  run.battle={id:mission.id,star:value}
  return mission
}

const seed=()=>Math.floor(Math.random()*1e8)
const fmt=n=>n.toLocaleString('de-DE',{minimumFractionDigits:2})
const cta=(id,text)=>'<button class="war-go" data-war="'+id+'">'+text+'<span aria-hidden="true">→</span></button>'
function choice(key,id,index){
  const card=cards[id]
  return '<button class="war-choice" data-war="'+key+'" data-card="'+id+'" data-index="'+index+'"><b>'+card.name+'</b><span>'+card.text+'</span></button>'
}

function paintStars(canvas,seed){
  const rand=random(seed)
  canvas.width=1300;canvas.height=850
  const ctx=canvas.getContext('2d')
  for(let j=0;j<1100;j++){
    const x=rand()*canvas.width,y=rand()*canvas.height,r=rand()**5
    ctx.fillStyle='rgba(193,231,255,'+(.18+r*.72)+')'
    ctx.beginPath();ctx.arc(x,y,.5+r*1.25,0,Math.PI*2);ctx.fill()
  }
}

export function campaign({start,toast}){
  let run=restoreRun(getSetting(saveKey))||createRun(seed())
  let selected=run.battle?.star??run.here,confirm=false,swap=null,persistent=true
  const coop=/^https?:$/.test(location.protocol)?'<button data-war="coop">Koop im LAN</button>':''
  const dialog=document.createElement('dialog')
  dialog.className='war'
  dialog.setAttribute('aria-labelledby','warTitle')
  document.body.append(dialog)
  const save=()=>{persistent=saveSetting(saveKey,JSON.stringify(run))}
  function draw(){
    const {stars,links}=galaxy(run.seed)
    const here=stars[run.here],star=stars[selected]
    const conquered=id=>run.owned.includes(id)
    const nearby=id=>here.neighbors.includes(id)
    const bosses=stars.filter(s=>s.boss)
    const wins=bosses.filter(s=>conquered(s.id)).length
    const routes=links.map(([a,b])=>{
      const primary=a===run.here||b===run.here
      const used=conquered(a)&&conquered(b)
      return '<line class="'+(used?'taken':primary?'near':'')+'" x1="'+stars[a].x+'%" y1="'+stars[a].y+'%" x2="'+stars[b].x+'%" y2="'+stars[b].y+'%"/>'
    }).join('')
    const nodes=stars.map(s=>{
      const active=selected===s.id,owned=conquered(s.id)
      const name=s.label+(s.boss?' · Festung':'')+(s.id===run.here?' · Standort':owned?' · Gesichert':nearby(s.id)?' · Erreichbar':'')
      const cls=[s.boss?'boss':'',owned?'taken':'',s.id===run.here?'here':'',nearby(s.id)?'near':'',active?'chosen':''].join(' ')
      return '<button data-war="select" data-index="'+s.id+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+active+'" class="war-star '+cls+'" style="left:'+s.x+'%;top:'+s.y+'%"><i></i><span>'+s.label+'</span></button>'
    }).join('')
    const unitPanel=()=>{
      if(confirm)return '<small>NEUER FELDZUG</small><h2>Fortschritt ersetzen?</h2><p>Die neue Sternenkarte ersetzt deinen bisherigen Feldzug.</p>'+cta('new','Neu anfangen')+'<button data-war="back">Zurück</button>'
      if(run.phase==='setup')return '<small>01 &nbsp; / &nbsp; STARTAUSSTATTUNG</small><h2>Wähle deine Flotte</h2><p>Deine Bots stehen bereit. Wähle eine weitere Gattung und erobere beide Festungen. Eine Niederlage beendet den Feldzug.</p>'+kits.map((id,j)=>choice('equip',id,j)).join('')
      if(run.phase==='reward'){
        if(swap)return '<small>ALLE PLÄTZE BELEGT</small><h2>'+cards[swap].name+'</h2><p>Wähle eine Karte zum Ersetzen. Ihre Wirkung geht verloren.</p>'+run.tech.map((id,j)=>choice('swap',id,j)).join('')+'<button data-war="back">Zurück</button>'
        return '<small>'+here.label.toUpperCase()+' GESICHERT</small><h2>Technik bergen</h2><p>Wähle eine Karte für die nächsten Einsätze. '+(run.tech.length===capacity?'Ersetze eine aktive Karte oder ziehe weiter.':'')+'</p>'+run.offers.map((id,j)=>choice('reward',id,j)).join('')+'<button data-war="skip">Ohne Karte weiter</button>'
      }
      if(run.phase==='lost'||run.phase==='won'){
        return '<small>FELDZUG BEENDET</small><h2>'+(run.phase==='won'?'Sektor gesichert':'Flotte verloren')+'</h2><p>'+ (run.phase==='won'?'Kobaltgarde und Gluthof haben ihre Festungen verloren.':'Die Verbindung zu deinem Commander ist abgebrochen.')+'</p><p>'+run.turn+' Einsätze · '+(run.owned.length-1)+' Siege</p>'+cta('new','Neuer Feldzug')
      }
      if(run.phase==='battle')return '<small>OFFENER EINSATZ</small><h2>'+stars[run.battle.star].label+'</h2><p>Schließe die Karte, um zum Spiel zurückzukehren. Du kannst diesen Einsatz auch von vorne beginnen.</p>'+cta('close','Karte schließen')+'<button data-war="retry">Einsatz neu beginnen</button>'+coop
      const seen=run.scouted.includes(star.id)
      const heading='<small>'+(conquered(star.id)?'GESICHERT':star.boss?'FESTUNG':seen?'ERKUNDET':'UNERKUNDET')+'</small><h2>'+star.label+'</h2>'
      if(star.id===run.here)return heading+'<p>Du befindest dich in diesem System. Wähle einen verbundenen Stern, um ihn zu erkunden oder zu einem gesicherten System zu fliegen.</p>'
      if(!nearby(star.id))return heading+'<p>Außer Reichweite. Folge den hellen Routen von '+here.label+' aus. Durch gesicherte Systeme reist du kostenlos.</p>'
      if(conquered(star.id))return heading+'<p>Deine Flotte kontrolliert diese Route.</p>'+cta('move','Weiterfliegen')
      if(!seen)return heading+'<p>Ein Signal der '+(star.faction==='Gluthof'?'Gluthof-Flotte':'Kobaltgarde')+' wurde geortet. Sende eine Sonde, um die Stärke der Verteidigung zu ermitteln.</p>'+cta('scout','Erkunden')
      const world=systemForSeed(star.seed)
      const biome={earth:'Erde',desert:'Wüste',lava:'Lava',tropic:'Tropen'}[world.biome]
      const moon={moon:'Mond',gas:'Gasriese',asteroid:'Asteroid',metal:'Metallwelt'}[world.moon]
      return heading+'<p>'+(star.boss?'Zerstöre den Commander dieser Festung.':'Schalte den feindlichen Commander aus, um neue Technik zu bergen.')+'</p><div class="war-intel">Fraktion <b>'+star.faction+'</b>KI-Wirtschaft <b>'+fmt(star.enemyFactor)+' ×</b>Eos <b>'+biome+' · R '+world.radius+'</b>Nyx <b>'+moon+'</b>Kartenschlüssel <b>'+star.seed+'</b></div>'+cta('launch','Gefecht starten')+coop
    }
    const tech=Array.from({length:capacity},(_,j)=>{
      const tech=cards[run.tech[j]]
      return tech?'<span class="filled" title="'+tech.text+'">'+tech.name+'</span>':'<span>Frei</span>'
    }).join('')
    dialog.innerHTML=`
      <div class="war-head">
        <div><small>APHELION &nbsp; / &nbsp; SEKTOR ${run.seed}</small><h2 id="warTitle">Sternenfeldzug</h2></div>
        <div class="war-progress"><small>FESTUNGEN</small><b>${wins} / 2</b></div>
        <button data-war="reset" title="Feldzug zurücksetzen" aria-label="Feldzug zurücksetzen">↻</button>
        <button data-war="close" title="Karte schließen" aria-label="Karte schließen">×</button>
      </div>
      <div class="war-body">
        <div class="war-chart">
          <div class="war-map"><canvas aria-hidden="true"></canvas>
          <svg aria-hidden="true">${routes}</svg>${nodes}</div>
          <div class="war-key"><span>Standort</span><span>Route</span><span>Festung</span></div>
        </div>
        <div class="war-panel" aria-live="polite">${unitPanel()}</div>
      </div>
      <div class="war-loadout"><div><small>${run.kit?'BOTS + '+cards[run.kit].name.toUpperCase():'TECHNIK'}</small><b>${run.tech.length} / ${capacity} Plätze</b></div>${tech}</div>
      ${persistent?'':'<p class="war-note">Der Browser speichert diesen Feldzug nur im geöffneten Tab.</p>'}
    `
    paintStars(dialog.querySelector('canvas'),run.seed)
  }
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  dialog.addEventListener('click',e=>{
    const button=e.target.closest('button[data-war]')
    if(!button)return
    const {war,card,index}=button.dataset
    if(war==='close'){dialog.close();return}
    if(war==='select'){
      if(run.phase!=='map'||confirm)return
      selected=Number(index)
    }else if(war==='reset')confirm=true
    else if(war==='back'){confirm=false;swap=null}
    else if(war==='new'){run=createRun(seed());confirm=false;swap=null;selected=0;save()}
    else if(war==='reward'&&run.tech.length===capacity)swap=card
    else{
      const action=war==='coop'?(run.phase==='battle'?'retry':'launch'):war==='swap'||war==='skip'?'reward':war
      const value=war==='skip'?null:war==='swap'?swap:card??selected
      const result=advance(run,action,value,Number(index))
      if(!result)return
      save();swap=null
      if(typeof result==='object'){
        dialog.close()
        start(result,war==='coop')
        return
      }
      if(war==='equip')selected=galaxy(run.seed).stars[0].neighbors[0]
    }
    draw()
    const focus=dialog.querySelector('.war-go,.war-choice')||dialog.querySelector('.war-star.chosen')
    focus?.focus({preventScroll:true})
  })
  return {
    isOpen:()=>dialog.open,
    open(){
      confirm=false;swap=null
      draw()
      if(!dialog.open)dialog.showModal()
    },
    result(won,mission){
      if(!advance(run,'finish',mission?.id??run.battle?.id,won))return false
      selected=run.here;save()
      if(!persistent)toast?.('Feldzug nur in diesem Tab gespeichert.')
      if(dialog.open)draw()
      return true
    }
  }
}
