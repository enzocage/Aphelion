import {FIRST,ROW,catalog} from './engine.js'
import {satelliteHeight,V} from './world.js'

const labels=['Eos','Nyx']
export function picture({v,engine,ui,setPlanet,toast}){
  const hud=document.querySelector('#hud')
  const panel=document.createElement('section')
  panel.className='plate pin-view'
  panel.hidden=true
  panel.innerHTML=`<div>
    <small></small>
    <button class="pin-replace" title="Aktuelle Ansicht anheften">Ersetzen</button>
    <button class="pin-close" aria-label="Zweitansicht schließen">×</button>
  </div>
  <button class="pin-jump" aria-label="Zur angehefteten Ansicht wechseln">
    <canvas width="500" height="300"></canvas>
  </button>`
  hud.append(panel)
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d')
  const flight=document.createElement('div')
  flight.className='plate pin-flight'
  flight.hidden=true
  flight.innerHTML='<small></small><div><i></i></div>'
  hud.append(flight)
  let pin=null,lastTick=-1
  function close(){panel.hidden=true;pin=null}
  function replace(){
    if(ui.landing)return toast('Zuerst landen')
    const camera=v.anchor(),planet=ui.planet
    pin={camera,planet,run:ui.system,...v.capture(camera,canvas.width,canvas.height)}
    panel.hidden=false
    lastTick=-1
    panel.querySelector('small').textContent=labels[planet].toUpperCase()+' · ZWEITANSICHT'
  }
  function jump(){
    if(!pin)return
    if(engine.state[21+pin.planet])return toast('Himmelskörper zerstört')
    if(ui.planet!==pin.planet)setPlanet(pin.planet)
    v.anchor(pin.camera)
    document.querySelector('#angle')?.classList.toggle('active',pin.camera.close)
  }
  panel.querySelector('.pin-replace').onclick=replace
  panel.querySelector('.pin-close').onclick=close
  panel.querySelector('.pin-jump').onclick=jump
  const toggle=()=>pin?jump():replace()

  function render(s){
    if(pin&&(pin.config!==v.config||pin.run!==ui.system||ui.landing))close()
    if(s[0]===lastTick)return
    lastTick=s[0]
    if(pin)ctx.putImageData(pin.image,0,0)
    let target=0,flying=0,seconds=0
    for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW){
      if(s[i]<=0)continue
      const team=s[i+2],dest=s[i+28],remaining=s[i+32]
      if(remaining>0){
        if(!team&&remaining<=6&&catalog[s[i+1]]?.layer===4){
          flying++
          if(remaining>seconds){seconds=remaining;target=dest}
        }
        continue
      }
      if(!pin||pin.planet!==dest||team&&s[i+26]===0)continue
      const n=V().fromArray(s,i+3)
      const h=dest?satelliteHeight(pin.config.moon,n.x,n.y,n.z):engine.height(n.x,n.y,n.z)
      const p=pin.project(n,Math.max(h,.05)+.1)
      if(!p)continue
      const unknown=team&&s[i+26]===1
      const unit=catalog[s[i+1]]
      const radius=unknown?4:s[i+1]===132?10:unit.speed?5:7
      ctx.fillStyle=team===3?(ui.allied?'#80ffa2':'#dd89ff'):team===2?'#ffdb5e':team?'#ff785f':'#74eaff'
      ctx.strokeStyle='#04121d';ctx.lineWidth=2
      ctx.beginPath()
      if(unknown||unit.speed)ctx.arc(p.x,p.y,radius,0,Math.PI*2)
      else ctx.rect(p.x-radius,p.y-radius,radius*2,radius*2)
      ctx.fill();ctx.stroke()
      if(!unknown&&s[i]<s[i+15]){
        ctx.fillStyle='#061522';ctx.fillRect(p.x-10,p.y-radius-6,20,3)
        ctx.fillStyle=team?'#ff8466':'#9ef486'
        ctx.fillRect(p.x-10,p.y-radius-6,20*s[i]/s[i+15],3)
      }
    }
    if(pin&&s[21+pin.planet]){
      ctx.fillStyle='#04121def';ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.font='bold 30px sans-serif';ctx.fillStyle='#ff9a76'
      ctx.textAlign='center';ctx.fillText('Welt zerstört',250,150)
    }
    flight.hidden=!flying
    if(flying){
      flight.querySelector('small').textContent=flying+' → '+labels[target]+' · '+Math.ceil(seconds)+' s'
      flight.querySelector('i').style.left=((1-seconds/6)*100)+'%'
    }
  }
  return {toggle,render,close}
}
