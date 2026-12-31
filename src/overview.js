import * as T from 'three'
import {FIRST,ROW,catalog} from './engine.js'
import {V,geometry,terrainData,randomStream,satelliteHeight} from './world.js'
import {orbitState} from './systems.js'
import {chartZoom} from './zoom.js'

const tau=2*Math.PI
const names=['Eos','Nyx']
const types={earth:'Erde',desert:'Wüste',lava:'Lava',tropic:'Tropen',gas:'Gasriese',asteroid:'Asteroid',moon:'Mond',metal:'Metallwelt'}

// Reuse the game's meshes and height functions at a lower subdivision level.
// The orbital plane is inclined towards the camera. Display distances and
// radii are compressed independently, angles come from the simulation clock.
function globe(engine,c,moon){
  const height=moon?(x,y,z)=>satelliteHeight(c.moon,x,y,z):engine.height
  const {data,colors}=terrainData(engine.mesh(moon?3:4),c,moon,height)
  const geo=geometry(data)
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  geo.scale(.1,.1,.1)
  return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.82}))
}

function orbit(color){
  const points=Array.from({length:192},(_,j)=>V(Math.cos(j*tau/192),Math.sin(j*tau/192),0))
  const geometry=new T.BufferGeometry().setFromPoints(points)
  const line=new T.LineLoop(geometry,new T.LineBasicMaterial({color,opacity:.53,transparent:true,depthWrite:false}))
  return line
}
function aura(rgb,width){
  const mat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{tint:{value:new T.Vector3(...rgb)},spread:{value:width}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform vec3 tint;uniform float spread;
      void main(){
        float d=max(0.,length(p)-1.);
        float energy=.82*exp(-d*spread)+.24*exp(-d*spread*.22);
        gl_FragColor=vec4(tint,energy);
      }`
  })
  return new T.Mesh(new T.PlaneGeometry(10,10),mat)
}
function star(engine){
  const group=new T.Group()
  const geo=geometry(engine.mesh(3))
  const rand=randomStream(377)
  const attr=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3)
  for(let i=0;i<attr.count;i+=3){
    const t=rand()
    for(let j=0;j<3;j++)attr.setXYZ(i+j,1,.46+t*.4,.09+t*.22)
  }
  geo.setAttribute('color',attr)
  group.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true})))
  group.add(aura([1,.42,.13],5))
  return group
}

// Prefer a label directly under a planet. Near an edge, try above and
// beside it before covering another world, its label or the central star.
export function placeLabels(targets,sun,width,top,bottom){
  const placed=[]
  for(const body of targets){
    const {x,y,r,half}=body
    const dx=r+half+15,dy=r+35
    let best=Infinity
    for(const [ox,oy] of [[0,dy],[0,-dy],[dx,0],[-dx,0],[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy]]){
      const px=T.MathUtils.clamp(x+ox,half+6,width-half-6)
      const py=T.MathUtils.clamp(y+oy,top+20,bottom-20)
      let score=Math.abs(x+ox-px)+Math.abs(y+oy-py)
      for(const planet of [sun,...targets]){
        const gapX=Math.max(0,Math.abs(planet.x-px)-half)
        const gapY=Math.max(0,Math.abs(planet.y-py)-19)
        score+=8*Math.max(0,planet.r+10-Math.hypot(gapX,gapY))
      }
      for(const label of placed){
        const h=half+label.half+6-Math.abs(px-label.labelX)
        const v=44-Math.abs(py-label.labelY)
        score+=8*Math.max(0,Math.min(h,v))
      }
      if(score>=best)continue
      best=score
      body.labelX=px;body.labelY=py
      if(best===0)break
    }
    placed.push(body)
  }
}

export function overviewScene(renderer,engine,sky){
  const scene=new T.Scene()
  scene.background=sky.background
  for(const stars of sky.children)if(stars.isPoints)scene.add(stars.clone())
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,12000)
  camera.position.z=6000
  const sun=star(engine)
  const light=new T.PointLight(0xffefd7,2.4,0,0)
  const rim=new T.DirectionalLight(0x9fe0ff,1.85)
  rim.position.set(1,3,7)
  const paths=[orbit(0x87daff),orbit(0x74e9ff)]
  const glows=[aura([.2,.72,1],36),aura([.38,.49,.8],50)]
  scene.add(sun,light,rim,new T.HemisphereLight(0xbde5ff,0x596e94,.99),...paths,...glows)
  const overlay=document.querySelector('#overlay')
  const ctx=overlay.getContext('2d')
  let config,planets=[],targets=[],yaw=0,incline=.78
  const zoom=chartZoom()
  let centerY=0,viewHeight=1
  function zoomBy(steps,x=innerWidth/2,y=centerY){
    zoom.change(steps,x/innerWidth-.5,(y-centerY)/viewHeight)
  }
  function rotate(dx,dy){
    yaw+=dx*.007
    incline=T.MathUtils.clamp(incline+dy*.004,.32,.88)
  }
  function chooseBody(x,y){
    const live=targets.filter(t=>!t.dead)
    const planet=live.find(t=>Math.hypot(x-t.x,y-t.y)<t.r+10)
    if(planet)return planet.id
    if(overlay.hidden)return null
    return live.find(t=>Math.abs(x-t.labelX)<t.half&&Math.abs(y-t.labelY)<22)?.id??null
  }
  function rebuild(c){
    for(const body of planets){
      scene.remove(body)
      body.geometry.dispose();body.material.dispose()
    }
    config=c
    zoom.reset()
    planets=[globe(engine,c,false),globe(engine,c,true)]
    scene.add(...planets)
    yaw=0;incline=.78
  }
  function marker(body,active,caption){
    const {x,y,r,id,dead,labelX,labelY}=body
    const ink=dead?'#ff8b67':active?'#73f8ff':'#e7f2ff'
    ctx.strokeStyle=ink
    if(dead){
      ctx.beginPath()
      ctx.moveTo(x-9,y-9);ctx.lineTo(x+9,y+9)
      ctx.moveTo(x-9,y+9);ctx.lineTo(x+9,y-9)
      ctx.stroke()
    }else{
      ctx.lineWidth=active?2:1.2
      for(let j=0;j<4;j++){
        ctx.beginPath()
        ctx.arc(x,y,r+7,j*Math.PI/2+.49,j*Math.PI/2+1.08)
        ctx.stroke()
      }
    }
    ctx.lineWidth=1
    ctx.beginPath()
    ctx.roundRect(labelX-body.half,labelY-19,body.half*2,38,5)
    ctx.fillStyle='#061522f2';ctx.fill()
    ctx.strokeStyle=active?ink:'#5d8295';ctx.stroke()
    ctx.fillStyle=ink;ctx.font='600 17px "Barlow Condensed", sans-serif'
    ctx.fillText(names[id].toUpperCase(),labelX,labelY-6)
    ctx.fillStyle='#c0d8e9';ctx.font='500 11px "Space Grotesk", sans-serif'
    ctx.fillText(dead?'Zerstört':caption,labelX,labelY+9)
  }
  function traffic(s,counts){
    const [a,b]=targets
    let total=0,time=0
    const controlX=(a.x+b.x)/2+(a.y-b.y)*.52
    const controlY=(a.y+b.y)/2+(b.x-a.x)*.52
    for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW){
      if(s[i]<=0||s[i+2])continue
      const delay=s[i+32],dest=s[i+28]
      if(delay<=0){counts[dest]++;continue}
      const orbital=catalog[s[i+1]]?.layer===4
      if(delay>6||!orbital&&s[i+33]!==1)continue
      if(!total++){
        ctx.setLineDash([4,5])
        ctx.beginPath()
        ctx.moveTo(a.x,a.y)
        ctx.quadraticCurveTo(controlX,controlY,b.x,b.y)
        ctx.strokeStyle='#e7fff89a';ctx.stroke();ctx.setLineDash([])
      }
      const t=dest?1-delay/(orbital?6:5):delay/(orbital?6:5)
      const u=1-t
      const x=u*u*a.x+2*t*u*controlX+t*t*b.x
      const y=u*u*a.y+2*t*u*controlY+t*t*b.y
      ctx.fillStyle=orbital?'#77ffff':'#ffce61'
      ctx.beginPath();ctx.arc(x,y,4.5,0,tau);ctx.fill()
      time=Math.max(time,delay)
    }
    return total?total+' im Transfer · '+Math.ceil(time)+' s':''
  }
  function draw(s,ui,c,dt,viewport){
    if(c!==config)rebuild(c)
    const w=innerWidth,h=innerHeight
    const compact=w<820||h<=620
    if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
    ctx.clearRect(0,0,w,h)
    const padding=overlay.hidden?0:compact?13:24
    const top=viewport.top+padding,bottom=viewport.bottom-padding
    const space=Math.max(1,bottom-top)
    centerY=(top+bottom)/2
    viewHeight=space
    const scale=zoom.advance(dt)
    let dist=Math.min(w*.41,space*.86)*scale.factor
    let separation=dist*(.47+c.moonOrbit/75000)
    const radii=[dist*(.14+Math.min(.036,c.radius*.000031)),dist*(.076+Math.min(.045,c.moonRadius*.00006))]
    let sunRadius=dist*.183
    const {eos,relative}=orbitState(c,s[0])
    const axis=new T.Euler(incline,0,yaw)
    const root=V()
    const earth=V(eos.x,eos.y,0).multiplyScalar(dist/c.orbit).applyEuler(axis)
    const moon=V(relative.x,relative.y,0).multiplyScalar(separation/c.moonOrbit).applyEuler(axis).add(earth)
    const positions=[earth,moon]
    const left=Math.min(-sunRadius,earth.x-radii[0],moon.x-radii[1])
    const right=Math.max(sunRadius,earth.x+radii[0],moon.x+radii[1])
    const high=Math.max(sunRadius,earth.y+radii[0],moon.y+radii[1])
    const low=Math.min(-sunRadius,earth.y-radii[0],moon.y-radii[1])
    // Fit the unzoomed system at every orbital angle. Manual magnification
    // remains independent of this fit so scrolling can still reveal details.
    const fit=Math.min(1,(w-20)*scale.factor/(right-left),space*scale.factor/(high-low))
    for(const point of positions)point.multiplyScalar(fit)
    radii[0]*=fit;radii[1]*=fit
    dist*=fit;separation*=fit;sunRadius*=fit
    const x0=w/2-(right+left)*fit/2+scale.x*w
    const y0=centerY+(high+low)*fit/2+scale.y*space
    camera.left=-x0;camera.right=w-x0;camera.top=y0;camera.bottom=y0-h
    camera.updateProjectionMatrix()
    sun.scale.setScalar(sunRadius)
    sun.children[0].rotation.y=s[0]*.05
    light.position.copy(root)
    targets=positions.map((point,id)=>{
      const r=radii[id],dead=!!s[21+id]
      paths[id].position.copy(id?earth:root)
      paths[id].scale.setScalar(id?separation:dist)
      paths[id].rotation.copy(axis)
      paths[id].visible=!dead
      planets[id].position.copy(point)
      planets[id].rotation.y=s[0]*(id?.03:.016)
      planets[id].scale.setScalar(r)
      glows[id].position.copy(point)
      glows[id].scale.setScalar(r)
      planets[id].visible=glows[id].visible=!dead
      return {id,x:x0+point.x,y:y0-point.y,r,dead,half:compact?41:64}
    })
    renderer.render(scene,camera)
    if(overlay.hidden)return
    ctx.save()
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='600 16px "Barlow Condensed", sans-serif'
    ctx.fillStyle='#fff0c1'
    ctx.fillText('HELIOS',x0,y0+sunRadius+20)
    const counts=[0,0],transit=traffic(s,counts)
    placeLabels(targets,{x:x0,y:y0,r:sunRadius},w,top,bottom)
    for(const t of targets){
      const type=t.id?c.moon:c.biome
      const caption=compact?types[type]:types[type]+'  ·  '+counts[t.id]+' eigene'
      marker(t,ui.planet===t.id,caption)
    }
    const warn=s[15]
    if(warn){
      const target=targets[s[warn+1]===386?0:s[warn+28]]
      ctx.strokeStyle='#ff9069'
      ctx.lineWidth=3
      ctx.beginPath()
      ctx.arc(target.x,target.y,target.r+12+Math.sin(s[0]*5)*4,0,tau)
      ctx.stroke()
    }
    ctx.fillStyle='#9acddd';ctx.font='600 15px "Barlow Condensed", sans-serif'
    ctx.fillText(transit||(compact?'WELT WÄHLEN':'WELT WÄHLEN   ·   O ZURÜCK'),w/2,bottom-5)
    ctx.restore()
  }
  return {draw,chooseBody,rotate,zoomBy,zoomInfo:zoom.info}
}
