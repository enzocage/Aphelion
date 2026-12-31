import {getSetting,saveSetting} from './storage.js'
import {catalog} from './engine.js'
import {pads} from './metal.js'
import {randomStream,front,V,resourcePoints,terrainData,satelliteHeight,harvestSites} from './world.js'

export const defaultSystem=Object.freeze({
  seed:0,harvest:false,biome:'earth',moon:'moon',radius:600,moonRadius:280,
  water:23,height:14,scale:100,temperature:52,density:30,clusters:20,
  mass:50000,orbit:25000,moonOrbit:3600,phase:32,thrust:1,placed:Object.freeze([]),deposits:Object.freeze([])
})
const presets={
  'Eos · Klassisch':defaultSystem,
  'Archipel':{harvest:true,seed:3258,biome:'tropic',radius:520,water:36,height:10,temperature:78,scale:70,clusters:77,moon:'moon',thrust:2,phase:75},
  'Zinnober':{harvest:true,seed:62,biome:'lava',radius:720,water:27,height:17,temperature:98,density:42,moon:'asteroid',moonRadius:205,thrust:1,phase:22},
  'Dünenmeer':{harvest:true,seed:1305,biome:'desert',radius:760,water:0,height:19,temperature:88,density:46,clusters:86,moon:'gas',moonRadius:620,thrust:0,phase:140},
  'Frostschmiede':{harvest:true,seed:914,biome:'earth',temperature:3,height:18,water:19,density:58,moon:'metal',moonRadius:390,thrust:0,phase:288}
}
const biomes={earth:'Erde',tropic:'Tropen',desert:'Wüste',lava:'Lava'}
const moons={moon:'Mond',metal:'Metallwelt',asteroid:'Asteroid',gas:'Gasriese'}
const ranges={
  radius:['Radius',300,1500,10],height:['Gebirge',0,25],water:['Meeresspiegel',0,45],
  temperature:['Temperatur',0,100],density:['Metalldichte',1,100],clusters:['Metallgruppen',0,100],
  scale:['Biomgröße',50,180],moonRadius:['Radius',200,900,10],thrust:['Triebwerke',0,3],
  mass:['Masse · Eos',5000,100000,1000],orbit:['Sonnenabstand',10000,80000,1000],
  moonOrbit:['Mondabstand',2000,8000,100],phase:['Startwinkel',0,359]
}

const placeable=Object.keys(catalog).map(Number).filter(id=>!catalog[id].feature&&![132,133,134,137,139,358,385,386].includes(id))
function objects(records,units){
  if(!Array.isArray(records))return []
  const result=[]
  for(const item of records.slice(0,units?50:60)){
    if(!item||![0,1].includes(item.planet)||![item.x,item.y,item.z].every(Number.isFinite))continue
    const n=V().copy(item)
    if(Math.abs(n.length()-1)>.0001)continue
    const point={planet:item.planet,x:n.x,y:n.y,z:n.z}
    if(units){
      if(!placeable.includes(item.kind)||![0,1,2].includes(item.team))continue
      Object.assign(point,{kind:item.kind,team:item.team,wreck:item.wreck===true})
    }
    result.push(point)
  }
  return result
}

export function symmetry(point,mode,count){
  const n=V().copy(point).normalize()
  if(mode==='axis')return [n,V(-n.x,n.y,-n.z)]
  if(mode==='antipode')return [n,n.clone().negate()]
  if(!['rotate','dihedral','reflected'].includes(mode))return [n]
  const points=[]
  const repeats=Math.max(2,Math.min(12,Math.round(count)||2))
  for(let i=0;i<repeats;i++){
    const t=i*Math.PI*2/repeats
    points.push(n.clone().applyAxisAngle(V(0,1,0),t))
    if(mode!=='rotate')points.push(V(-n.x,mode==='reflected'?-n.y:n.y,n.z).applyAxisAngle(V(0,1,0),t))
  }
  return points
}

// Reject points below sea level, inside another object, on restricted pads or
// near landing areas. The same validation applies to imported map records.
export function validateMap(input,engine){
  const c=normalizeSystem(input)
  if(!c.placed.length&&!c.deposits.length)return c
  const heights=[(x,y,z)=>engine.sample(x,y,z,c.seed,c.water,c.height,c.scale),
    (x,y,z)=>satelliteHeight(c.moon,x,y,z)]
  const {placed,deposits}=c
  c.placed=[];c.deposits=[]
  const taken=heights.map((height,id)=>resourcePoints(c,height,!!id).map(p=>front(...p)))
  if(c.moon==='metal')taken[1].push(...pads())
  const starts=[front(-.196,.29),front(.414,.454)]
  for(const item of [...deposits,...placed]){
    const {planet,x,y,z,kind}=item
    const h=heights[planet](x,y,z),layer=catalog[kind]?.layer||0
    const n=V(x,y,z)
    if(planet===0&&starts.some(v=>n.distanceTo(v)<.235))continue
    if(planet===1&&c.moon==='gas'&&layer!==4)continue
    if(layer===3&&(planet===1||h>=0||c.biome==='lava'))continue
    if(layer<2&&(h<.045||h>.235))continue
    if(taken[planet].some(v=>n.distanceTo(v)<.112))continue
    taken[planet].push(n)
    if(kind)c.placed.push(item)
    else c.deposits.push(item)
  }
  return c
}

export function normalizeSystem(data={}){
  const c={...defaultSystem}
  if(!data||typeof data!=='object')return c
  for(const [key,[,low,high]] of Object.entries({...ranges,seed:['Seed',0,999999]})){
    if(Number.isFinite(data[key]))c[key]=Math.max(low,Math.min(high,Math.round(data[key])))
  }
  if(typeof data.biome==='string'&&Object.hasOwn(biomes,data.biome))c.biome=data.biome
  if(typeof data.moon==='string'&&Object.hasOwn(moons,data.moon))c.moon=data.moon
  c.harvest=data.harvest===true
  c.placed=objects(data.placed,true)
  c.deposits=objects(data.deposits,false)
  if(c.moon==='gas')c.thrust=0
  return c
}

export function systemForSeed(seed){
  const rand=randomStream(seed)
  return normalizeSystem({
    ...Object.values(presets)[1+Math.floor(rand()*4)],
    seed:1+(Math.abs(Math.trunc(seed))%999999),phase:Math.floor(rand()*360),
    scale:72+Math.floor(rand()*57),orbit:15000+Math.floor(rand()*36)*1000,
    water:Math.round(10+rand()*19)
  })
}

// Closed circular orbits avoid accumulating floating-point integration error.
export function orbitState(c,time=0){
  function body(mass,r,phase){
    const speed=Math.sqrt(5000*mass/r)
    const a=phase+speed*time/r
    return {x:r*Math.cos(a),y:r*Math.sin(a),vx:-speed*Math.sin(a),vy:speed*Math.cos(a),speed}
  }
  const eos=body(100000,c.orbit,c.phase*Math.PI/180)
  const relative=body(c.mass,c.moonOrbit,c.phase*Math.PI/90)
  const nyx={...relative}
  for(const k of ['x','y','vx','vy'])nyx[k]+=eos[k]
  return {eos,nyx,relative}
}

export function parseSystem(text){
  if(typeof text!=='string'||text.length>32000)throw Error('Die Systemdatei ist zu groß.')
  const config=JSON.parse(text)
  if(!config||!Number.isInteger(config.seed)||!Number.isInteger(config.radius)||
    typeof config.biome!=='string'||!Object.hasOwn(biomes,config.biome)||
    typeof config.moon!=='string'||!Object.hasOwn(moons,config.moon))throw Error('Kein gültiges Aphelion-System.')
  return normalizeSystem(config)
}

const localKey='aphelion.systems'
function readLibrary(){
  try{
    const list=JSON.parse(getSetting(localKey)||'[]')
    return list.slice(0,20).filter(v=>v.name&&v.config&&typeof v.name==='string')
      .map(v=>({name:v.name.slice(0,28),config:normalizeSystem(v.config)}))
  }catch{return []}
}

export function systems({start,toast,engine}){
  const dialog=document.createElement('dialog')
  dialog.id='atlas-editor'
  dialog.setAttribute('aria-labelledby','atlas-title')
  const options=items=>Object.entries(items).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')
  const sliders=items=>items.split(' ').map(key=>{
    const [label,min,max,step=1]=ranges[key]
    return '<label class="atlas-range"><span>'+label+'</span><input data-field="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output></output></label>'
  }).join('')
  dialog.innerHTML=`
    <div class="atlas-head">
      <div><small>APHELION · KARTENWERKSTATT</small><h2 id="atlas-title">Systemeditor</h2></div>
      <button type="button" class="atlas-close" aria-label="Schließen">×</button>
    </div>
    <div class="atlas-grid">
      <div class="atlas-preview">
        <canvas width="840" height="780" title="Mit der Maus drehen" aria-label="Vorschau der Welt"></canvas>
        <div class="atlas-caption"><b></b><small></small></div>
        <div class="atlas-legend"></div>
      </div>
      <section>
        <div class="atlas-pair">
          <label>VORLAGE<select id="atlas-preset"></select></label>
          <label>SEED<span class="atlas-seed"><input type="number" min="0" max="999999" data-field="seed" step="1"><button type="button" aria-label="Zufälliger Seed" title="Zufälliger Seed">↻</button></span></label>
        </div>
        <div class="atlas-tabs">
          <button data-tab="eos">Eos</button><button data-tab="nyx">Nyx</button><button data-tab="orbit">Bahnen</button><button data-tab="paint">Platzieren</button>
        </div>
        <div data-pane="eos">
          <label class="atlas-choice">Biom<select data-field="biome">${options(biomes)}</select></label>
          ${sliders('radius height water temperature density clusters scale')}
          <label class="atlas-harvest"><input id="atlas-harvest" type="checkbox"> Wälder und Felsen abbauen</label>
        </div>
        <div data-pane="nyx" hidden>
          <label class="atlas-choice">Typ<select data-field="moon">${options(moons)}</select></label>
          ${sliders('moonRadius thrust')}
          <p id="atlas-moon"></p>
        </div>
        <div data-pane="paint" hidden>
          <label class="atlas-choice">Welt<select id="atlas-world"><option value="eos">Eos</option><option value="nyx">Nyx</option></select></label>
          <label class="atlas-choice">Objekt<select id="atlas-kind"><option value="0">Metallpunkt</option>${placeable.map(id=>'<option value="'+id+'">'+catalog[id].name+'</option>').join('')}</select></label>
          <label class="atlas-choice">Seite<select id="atlas-team"><option value="0">Eigene Armee</option><option value="1">Gegner</option><option value="2">Neutral</option><option value="3">Wrack</option></select></label>
          <label class="atlas-choice">Symmetrie<select id="atlas-sym"><option value="none">Einzeln</option><option value="antipode">Antipodal</option><option value="axis">Punktachse</option><option value="rotate">Rotierend</option><option value="dihedral">Diedrisch</option><option value="reflected">Diedrisch gespiegelt</option></select></label>
          <label class="atlas-range">Wiederholung<input id="atlas-repeat" type="range" min="2" max="12" value="4"><output></output></label>
          <div class="atlas-tools"><button id="atlas-undo">Zurück</button><button id="atlas-clear">Leeren</button><small></small></div>
          <p>Zum Platzieren in die Vorschau klicken. Ziehen dreht den Planeten. Startzonen bleiben frei.</p>
        </div>
        <div data-pane="orbit" hidden>
          ${sliders('mass orbit moonOrbit phase')}
          <div class="atlas-report"></div>
          <label class="atlas-range">Vorschau<input type="range" min="0" max="3600" value="0" id="atlas-time"><output></output></label>
        </div>
      </section>
    </div>
    <div class="atlas-library">
      <input id="atlas-name" aria-label="Kartenname" maxlength="28" placeholder="Kartenname">
      <button type="button" id="atlas-save">Speichern</button>
      <button type="button" id="atlas-export">Export</button>
      <button type="button" id="atlas-import">Import</button>
      <input hidden type="file" id="atlas-file" accept=".json,application/json">
    </div>
    <div class="atlas-actions">
      <p role="status">Die Karte wird beim Start übernommen.</p>
      <button type="button" id="atlas-start">Weiter <span>→</span></button>
    </div>`
  document.body.append(dialog)
  const $=q=>dialog.querySelector(q)
  const $$=q=>dialog.querySelectorAll(q)
  const undo=[]
  const preview=mapPreview($('canvas'),engine,point=>{
    if(tab!=='paint')return
    const planet=+($('#atlas-world').value==='nyx')
    const kind=+$('#atlas-kind').value,team=+$('#atlas-team').value
    const group=symmetry(point,$('#atlas-sym').value,+$('#atlas-repeat').value)
    const field=kind?'placed':'deposits'
    const records=group.map(({x,y,z})=>({x,y,z,planet,team:Math.min(team,2),wreck:team===3,kind}))
    const next=validateMap({...c,[field]:[...c[field],...records]},engine)
    const added=next[field].length-c[field].length
    if(next.placed.length<c.placed.length)return status('Einheit im Weg. Bitte einen anderen Ort wählen.')
    if(added<=0)return status('Standort ungültig oder Objektlimit erreicht.')
    undo.push(c)
    edit(next,true)
    status(added+' von '+records.length+' platziert. Freie, geeignete Standorte werden übernommen.')
  })
  let c={...defaultSystem},tab='eos',saved=readLibrary()
  const status=msg=>$('.atlas-actions p').textContent=msg
  function redraw(){
    const display=tab==='paint'?$('#atlas-world').value:tab
    const moon=display==='nyx',orbit=display==='orbit'
    const kinds=$('#atlas-kind')
    for(const option of kinds.options){
      const layer=catalog[+option.value]?.layer
      option.disabled=(moon&&c.moon==='gas'&&layer!==4)||(layer===3&&(moon||c.biome==='lava'||c.water===0))
    }
    if(kinds.selectedOptions[0]?.disabled)kinds.value=moon&&c.moon==='gas'?'339':'0'
    $('#atlas-harvest').checked=c.harvest
    $('#atlas-team').disabled=kinds.value==='0'
    $('#atlas-repeat').disabled=['none','antipode','axis'].includes($('#atlas-sym').value)
    $('#atlas-repeat').nextElementSibling.textContent=$('#atlas-repeat').value
    $('#atlas-undo').disabled=!undo.length
    $('#atlas-clear').disabled=!c.placed.length&&!c.deposits.length
    $('.atlas-tools small').textContent=c.placed.length+' / 50 Objekte · '+c.deposits.length+' / 60 Punkte'
    const t=+$('#atlas-time').value
    const {eos,relative}=orbitState(c,t)
    const n=preview.update(c,display,t)
    $('.atlas-caption b').textContent=orbit?'Systemübersicht':moon?'Nyx':'Eos'
    $('.atlas-caption small').textContent=orbit?'BAHNEN · SCHEMATISCH':
      (moon?moons[c.moon]:biomes[c.biome]).toUpperCase()+' · R '+(moon?c.moonRadius:c.radius)
    $('.atlas-legend').textContent=orbit?'Eos  ·  Nyx  ·  '+t+' s':(n?n+' Metallpunkte  ·  ':'')+'Ziehen zum Drehen'
    $('#atlas-moon').textContent=({
      moon:'Offenes Kratergelände. Mit genügend Triebwerken kann Nyx auf Kollisionskurs gehen.',
      asteroid:'Eine zerklüftete Oberfläche mit kurzen Wegen. Für eine frühe Kollision einen kleinen Radius wählen.',
      metal:'Fünf Kontrollpunkte versorgen den Planetenlaser. Auf jedem Punkt einen Katalysator bauen.',
      gas:'Die Atmosphäre bietet keine Landefläche. Hier sind nur orbitale Anlagen und Einheiten möglich.'
    })[c.moon]
    const report=$('.atlas-report')
    report.textContent='Tempo um die Sonne '+eos.speed.toFixed(1)+' · Tempo um Eos '+relative.speed.toFixed(1)
    $('#atlas-time').nextElementSibling.textContent=t+' s'
    for(const input of $$('[data-field]')){
      const field=input.dataset.field
      if(input.type==='range'){
        const v=c[field]
        input.nextElementSibling.textContent=field==='thrust'&&v===0?'Aus':v.toLocaleString('de-DE')+(field==='phase'?'°':'')
      }
      input.disabled=field==='thrust'&&c.moon==='gas'
    }
  }
  function show(next){
    tab=next
    for(const el of $$('[data-pane]'))el.hidden=el.dataset.pane!==tab
    for(const el of $$('[data-tab]'))el.classList.toggle('active',el.dataset.tab===tab)
    redraw()
  }
  function load(config){
    c=validateMap(config,engine)
    for(const el of $$('[data-field]'))el.value=c[el.dataset.field]
    redraw()
  }
  function refreshLibrary(){
    const list=$('#atlas-preset')
    list.replaceChildren(...Object.keys(presets).map((name,i)=>new Option(name,'p'+i)),
      ...saved.map(({name},i)=>new Option('★ '+name,'s'+i)),new Option('Eigene Karte','custom'))
  }
  refreshLibrary()
  for(const el of $$('[data-pane="paint"] select,#atlas-repeat'))el.oninput=redraw
  $('#atlas-undo').onclick=()=>{if(undo.length)edit(undo.pop(),true)}
  $('#atlas-clear').onclick=()=>{undo.push(c);edit({...c,placed:[],deposits:[]},true)}
  function edit(config,painting=false){
    const count=c.placed.length+c.deposits.length
    if(!painting)undo.length=0
    $('#atlas-preset').value='custom'
    load(config)
    const removed=count-c.placed.length-c.deposits.length
    status(!painting&&removed>0?removed+' ungeeignete Standorte entfernt.':'Die Karte wird beim Start übernommen.')
  }
  for(const el of $$('[data-field]'))el.oninput=()=>{
    if(el.value==='')return
    const value=el.tagName==='SELECT'?el.value:+el.value
    edit({...c,[el.dataset.field]:value})
  }
  $('[data-field="seed"]').onchange=e=>e.target.value=c.seed
  $('.atlas-seed button').onclick=()=>edit({...c,seed:1+Math.floor(Math.random()*999999)})
  $('#atlas-preset').onchange=e=>{
    const val=e.target.value
    if(val==='custom')return
    undo.length=0
    const i=+val.slice(1)
    const local=val[0]==='s'
    $('#atlas-name').value=local?saved[i].name:''
    load(local?saved[i].config:Object.values(presets)[i])
    status('Die Karte wird beim Start übernommen.')
  }
  for(const b of $$('[data-tab]'))b.onclick=()=>show(b.dataset.tab)
  $('#atlas-time').oninput=redraw
  $('#atlas-harvest').onchange=e=>edit({...c,harvest:e.target.checked})
  $('#atlas-save').onclick=()=>{
    const name=$('#atlas-name').value.trim()||'Eos '+c.seed
    saved=[{name,config:c},...saved.filter(s=>s.name!==name)].slice(0,20)
    const persistent=saveSetting(localKey,JSON.stringify(saved))
    refreshLibrary()
    $('#atlas-preset').value='s0'
    $('#atlas-name').value=name
    status(persistent?'Karte in den Vorlagen gespeichert.':'Nur im aktuellen Tab gespeichert. Export für dauerhafte Ablage nutzen.')
  }
  $('#atlas-export').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url
    a.download='Aphelion-'+c.seed+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
    status('JSON-Datei zum Speichern übergeben.')
  }
  $('#atlas-import').onclick=()=>$('#atlas-file').click()
  $('#atlas-file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    try{
      if(file.size>32000)throw Error()
      edit(parseSystem(await file.text()))
      $('#atlas-name').value=file.name.replace(/\.json$/i,'').slice(0,28)
      status('System importiert.')
    }catch{status('Die Datei enthält kein gültiges Aphelion-System.')}
  }
  $('#atlas-start').onclick=()=>{
    dialog.close()
    start({...c})
    toast?.('System gewählt · Seed '+c.seed)
  }
  $('.atlas-close').onclick=()=>dialog.close()
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  return {open(config){
    if(config){c=normalizeSystem(config);$('#atlas-preset').value='custom'}
    dialog.showModal()
    dialog.scrollTop=0
    load(c)
    show(tab)
  }}
}

// The projection is cheap enough for live editing. Sample the actual Blood
// surface and its deposits without resetting the running simulation.
function mapPreview(canvas,engine,pick){
  const ctx=canvas.getContext('2d')
  let tab,c,time,signature,faces,sites=[],resources=[],drag=null,yaw=0,pitch=.21
  function map(){
    const moon=tab==='nyx'
    const sample=moon?(x,y,z)=>satelliteHeight(c.moon,x,y,z):
      (x,y,z)=>engine.sample(x,y,z,c.seed,c.water,c.height,c.scale)
    resources=moon?[]:harvestSites(c,sample)
    sites=resourcePoints(c,sample,moon).map(p=>front(...p))
    const {data,colors}=terrainData(engine.mesh(4),c,moon,sample)
    faces=[]
    for(let i=0;i<data.length;i+=9){
      const points=[0,3,6].map(j=>V().fromArray(data,i+j))
      const rgb=[colors[i],colors[i+1],colors[i+2]].map(v=>Math.sqrt(v)*255)
      faces.push({points,rgb})
    }
  }
  function halo(x,y,r,color){
    const glow=ctx.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,color);glow.addColorStop(1,'#00000000')
    ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  function disc(x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  function orbitPreview(){
    const {eos,relative}=orbitState(c,time)
    const radius=136+c.orbit/640,moonR=48+c.moonOrbit/160
    const x=420+radius*eos.x/c.orbit,y=390+radius*eos.y/c.orbit
    const nx=x+moonR*relative.x/c.moonOrbit,ny=y+moonR*relative.y/c.moonOrbit
    for(const [a,b,r] of [[420,390,radius],[x,y,moonR]]){
      ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2)
      ctx.strokeStyle='#548ba7';ctx.lineWidth=2;ctx.stroke()
    }
    halo(420,390,180,'#fe8c37');halo(420,390,84,'#ffe9a8')
    disc(420,390,27,'#fffed3')
    halo(x,y,66,'#33beff');disc(x,y,12+c.radius/120,'#5cc9ff')
    disc(nx,ny,6+c.moonRadius/160,'#ecddff')
    ctx.textAlign='center';ctx.font='bold 23px sans-serif';ctx.fillStyle='#edfbff'
    ctx.fillText('Eos',x,y+46);ctx.fillText('Nyx',nx,ny-22)
  }
  function surface(){
    const sx=Math.sin(pitch),cx=Math.cos(pitch),sy=Math.sin(yaw),cy=Math.cos(yaw)
    const radius=tab==='nyx'?225+Math.min(75,c.moonRadius/9):292
    const rotate=({x,y,z})=>{
      const a=z*cy-x*sy
      return {x:x*cy+z*sy,y:y*cx-a*sx,z:a*cx+y*sx}
    }
    const project=p=>[420+p.x*radius/10,390-p.y*radius/10]
    const rim=tab==='eos'&&c.biome==='lava'?'#ff8b38':'#4ab6ff'
    halo(420,390,radius*1.35,rim)
    disc(420,390,radius+4,rim)
    disc(420,390,radius,'#253e52')
    const visible=[]
    for(const f of faces){
      const [a,b,d]=f.points.map(rotate)
      const z=(a.z+b.z+d.z)/3
      if(z<-.35)continue
      const light=Math.max(.31,.52+.05*z+.019*(a.y-a.x))
      const color='rgb('+f.rgb.map(v=>Math.round(v*light)).join(',')+')'
      visible.push({z,color,a:project(a),b:project(b),d:project(d)})
    }
    visible.sort((a,b)=>a.z-b.z)
    for(const f of visible){
      ctx.beginPath()
      ctx.moveTo(...f.a);ctx.lineTo(...f.b);ctx.lineTo(...f.d);ctx.closePath()
      ctx.strokeStyle=ctx.fillStyle=f.color;ctx.lineWidth=1.6
      ctx.stroke();ctx.fill()
    }
    for(const node of resources){
      const p=rotate(node)
      if(p.z<.1)continue
      const x=420+p.x*radius,y=390-p.y*radius
      disc(x,y,5,'#182c35')
      disc(x,y,3,node.kind===390?'#aaf65f':'#ffc76d')
    }
    for(const point of sites){
      const p=rotate(point)
      if(p.z<.1)continue
      const x=420+p.x*radius,y=390-p.y*radius
      disc(x,y,6,'#053a55');disc(x,y,3.8,'#75ffff')
    }
    if(tab==='nyx'&&c.moon==='metal')for(const n of pads()){
      const p=rotate(n)
      if(p.z<=0)continue
      disc(420+p.x*radius,390-p.y*radius,10,'#ffc752')
      disc(420+p.x*radius,390-p.y*radius,6,'#183b57')
    }
    for(const obj of c.placed){
      if(obj.planet!==+(tab==='nyx'))continue
      const p=rotate(obj)
      if(p.z<=0)continue
      const x=420+p.x*radius,y=390-p.y*radius
      ctx.fillStyle='#061725'
      ctx.fillRect(x-9,y-9,18,18)
      ctx.fillStyle=obj.wreck?'#aab7bf':['#70ffb3','#ff644e','#ffe982'][obj.team]
      ctx.fillRect(x-6,y-6,12,12)
    }
    if(tab==='eos')for(const [n,color] of [[front(-.196,.29),'#70ffb3'],[front(.414,.454),'#ff644e']]){
      const p=rotate(n)
      if(p.z<.12)continue
      const x=420+p.x*radius,y=390-p.y*radius
      disc(x,y,13,'#0b172b');disc(x,y,10,color);disc(x,y,5,'#0b172b')
    }
  }
  function draw(){
    const rand=randomStream(2011)
    ctx.clearRect(0,0,840,780)
    for(let i=0;i<330;i++)disc(rand()*840,rand()*780,rand()*1.7,'#c4ebff88')
    if(tab==='orbit')orbitPreview()
    else surface()
  }
  canvas.onpointerdown=e=>{
    if(tab==='orbit')return
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY,yaw,pitch]
  }
  canvas.onpointermove=e=>{
    if(!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<4)return
    yaw=drag[2]+(e.clientX-drag[0])*.009
    pitch=drag[3]+(e.clientY-drag[1])*.009
    draw()
  }
  canvas.onpointerup=e=>{
    if(!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>5)return
    const r=canvas.getBoundingClientRect()
    const radius=tab==='nyx'?225+Math.min(75,c.moonRadius/9):292
    const u=((e.clientX-r.left)*840/r.width-420)/radius
    const v=(390-(e.clientY-r.top)*780/r.height)/radius
    if(u*u+v*v>.995)return
    pick(front(u,v).applyAxisAngle(V(1,0,0),-pitch).applyAxisAngle(V(0,1,0),-yaw))
  }
  canvas.onlostpointercapture=()=>drag=null
  return {update(config,type,t){
    c=config;tab=type;time=t
    const key=type+JSON.stringify(c)
    if(key!==signature&&tab!=='orbit')map()
    signature=key
    draw()
    return sites.length
  }}
}
