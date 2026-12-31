import * as T from 'three'
import {environment,sky,V,R,resourcePoints,satelliteHeight,selectWorld} from './world.js'
import {defaultSystem,normalizeSystem,orbitState} from './systems.js'
import {pads} from './metal.js'
import {overviewScene} from './overview.js'
import {surfaceCamera} from './camera.js'

export function view(engine,canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene()
  const moon=sky(scene,renderer,engine)
  const globe=new T.Group()
  const orbit=surfaceCamera(globe.quaternion)
  const {camera,north,project}=orbit
  let dirty=true,viewport
  let config=defaultSystem,body=0,space=null,overviewOn=false
  function overview(on=!overviewOn){
    if(overviewOn===!!on)return overviewOn
    overviewOn=!!on
    document.body.classList.toggle('show-orbits',overviewOn)
    document.querySelector('#magnification').classList.remove('show')
    dirty=true
    return overviewOn
  }
  function drawOverview(s,ui,dt){
    if(!overviewOn)return
    space??=overviewScene(renderer,engine,scene)
    space.draw(s,ui,config,dt,viewport)
  }
  function chooseBody(x,y){
    return overviewOn&&space?space.chooseBody(x,y):null
  }
  const terrain=[],sites=[]
  function planet(id){
    overview(false)
    dirty=true;body=id
    sites[id]??=resourcePoints(config,id?(x,y,z)=>satelliteHeight(config.moon,x,y,z):engine.height,!!id)
    selectWorld(sites[id],config.moon)
    terrain[id]??=environment(engine,!!id,config,sites[id],pads())
    for(const t of terrain)if(t)globe.remove(t.group)
    globe.add(terrain[id].group);moon.visible=!id
    orbit.setGround(terrain[id].ground)
  }
  function system(settings){
    const c=normalizeSystem(settings)
    if(!terrain.length||JSON.stringify(config)!==JSON.stringify(c)){
      for(const old of terrain)if(old){
        globe.remove(old.group)
        old.group.traverse(m=>{m.geometry?.dispose();m.material?.dispose();if(m.isInstancedMesh)m.dispose()})
      }
      terrain.length=sites.length=0
      config=c
      moon.material.color.setHex({moon:0x968caf,metal:0x92d7ef,asteroid:0xbfa992,gas:0xff9a64}[config.moon])
      moon.scale.setScalar(Math.min(3.2,1.56*config.moonRadius/280))
      for(const [id,palette,key] of [
        ['eos',{earth:'',tropic:'#4edd95',desert:'#ffb45c',lava:'#fb5b24'},config.biome],
        ['nyx',{moon:'',metal:'#82e9fc',asteroid:'#bda389',gas:'#ff9d67'},config.moon]
      ]){
        const icon=document.querySelector('#'+id+' .planet')
        if(!icon)continue
        const caption=document.querySelector('#'+id+' small')
        if(caption)caption.textContent=({moon:'MOND',metal:'METALL',asteroid:'ASTEROID',gas:'GASRIESE',earth:'PLANET',tropic:'TROPEN',lava:'LAVA',desert:'WÜSTE'})[key]
        icon.style.filter=palette[key]?'none':''
        icon.style.background=palette[key]?'radial-gradient(at 25% 22%,#fff,'+palette[key]+' 26%,#274159 67%,#060814)':''
      }
    }
    resize()
    planet(0)
  }
  scene.add(globe)
  scene.add(new T.HemisphereLight(0xd5eaff,0x899fcc,1.42))
  const sun=new T.DirectionalLight(0xfff0cc,2.52)
  sun.position.set(-14,18,11)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-11,right:11,bottom:-11,top:11,near:1,far:48})
  sun.shadow.mapSize.set(1536,1536)
  sun.shadow.bias=-.00015
  sun.shadow.normalBias=.018
  scene.add(sun)
  const rim=new T.DirectionalLight(0x61adff,1.46)
  rim.position.set(6,5,-9)
  scene.add(rim)
  const header=document.querySelector('#hud header'),footer=document.querySelector('#hud footer')
  system(defaultSystem)
  function anchor(a){
    if(a){
      overview(false)
      document.querySelector('#angle').classList.toggle('active',!!a.close)
    }
    return orbit.anchor(a)
  }
  function cinematic(n,enable){
    overview(false)
    return orbit.cinematic(n,enable)
  }
  function layout(){
    const top=header.getBoundingClientRect().bottom
    const bottom=footer.getBoundingClientRect().top||innerHeight
    viewport={top,bottom}
    orbit.resize(innerWidth,innerHeight,top,bottom)
    dirty=true
  }
  function resize(){
    const w=innerWidth,h=innerHeight
    layout()
    renderer.setPixelRatio(Math.min(1.7,devicePixelRatio))
    renderer.setSize(w,h,false)
    const size=Math.tan(camera.fov*Math.PI/360)*85
    moon.position.set(size*.735*camera.aspect,size*1.013,-54)
  }
  window.addEventListener('resize',resize)
  const observer=new ResizeObserver(layout)
  observer.observe(header);observer.observe(footer)
  function rotate(dx,dy){
    if(overviewOn)return space?.rotate(dx,dy)
    orbit.rotate(dx,dy)
  }
  function focus(n){
    overview(false)
    orbit.focus(n)
  }
  function changeZoom(steps,x,y,height){
    if(overviewOn)return space?.zoomBy(steps,x,y)
    orbit.zoomBy(steps,x,y,height==null?undefined:R+height)
  }
  function zoomInfo(){
    return overviewOn&&space?space.zoomInfo():orbit.zoomInfo()
  }
  function pick(x,y){
    return overviewOn?null:orbit.pick(x,y)
  }
  function advance(dt){
    if(overviewOn)return false
    const moved=orbit.advance(dt)
    dirty=dirty||moved
    return moved
  }
  // Pin a separate perspective of the terrain. Units and intelligence are
  // composited live, so a hidden contact cannot persist in the pinned image.
  function capture(a,w,h){
    const pin=orbit.insetCamera(a,w/h)
    const pose=new T.Quaternion().fromArray(a.quaternion)
    const previous=globe.quaternion.clone()
    const hidden=globe.children.filter(m=>m.visible&&m!==terrain[body].group)
    const target=new T.WebGLRenderTarget(w,h)
    target.texture.colorSpace=T.SRGBColorSpace
    const prev=renderer.getRenderTarget()
    const rgba=new Uint8Array(w*h*4)
    try{
      globe.quaternion.copy(pose)
      for(const m of hidden)m.visible=false
      renderer.setRenderTarget(target)
      terrain[body].prepare(pin,pose)
      renderer.render(scene,pin)
      renderer.readRenderTargetPixels(target,0,0,w,h,rgba)
    }finally{
      renderer.setRenderTarget(prev)
      target.dispose()
      globe.quaternion.copy(previous)
      for(const m of hidden)m.visible=true
      dirty=true
    }
    const image=new ImageData(w,h)
    for(let i=0;i<h;i++)image.data.set(rgba.subarray(i*w*4,(i+1)*w*4),(h-i-1)*w*4)
    function project(point,offset){
      const world=point.clone().applyQuaternion(pose)
      if(world.z<R/a.zoom)return null
      world.multiplyScalar(R+offset).project(pin)
      if(Math.abs(world.x)>1||Math.abs(world.y)>1)return null
      return {x:(1+world.x)*w/2,y:(1-world.y)*h/2}
    }
    return {image,project,config}
  }
  let cachedGlobe=false
  function render(animated,terrainOnly){
    // In the strategic view all moving contacts are on the 2D layer. Reuse
    // the globe until a camera change, an effect or an orbit requires 3D.
    const orbitingMoon=body===0&&(config.seed!==0||config.phase!==defaultSystem.phase||config.moonOrbit!==defaultSystem.moonOrbit||config.mass!==defaultSystem.mass)
    const cacheable=terrainOnly&&!orbitingMoon
    if(!dirty&&(!animated||cacheable&&cachedGlobe))return
    cachedGlobe=cacheable
    if(dirty)terrain[body].prepare(camera,globe.quaternion)
    dirty=false
    if(orbitingMoon){
      const orbit=orbitState(config,engine.state[0]).relative
      const size=Math.tan(camera.fov*Math.PI/360)*85
      moon.position.x=size*camera.aspect*.82*orbit.x/config.moonOrbit
      moon.position.y=size*(.81+.22*orbit.y/config.moonOrbit)
      moon.rotation.y=engine.state[0]*.05
    }
    renderer.render(scene,camera)
  }
  return {advance,zoomInfo,tacticalBlend:orbit.tacticalBlend,overview,inOverview:()=>overviewOn,drawOverview,chooseBody,system,capture,get config(){return config},north,anchor,cinematic,invalidate:()=>dirty=true,planet,renderer,globe,camera,rotate,focus,changeZoom,pick,project,render}
}
