import * as T from 'three'
import {environment,sky,V,R,resourcePoints,satelliteHeight,selectWorld} from './world.js'
import {defaultSystem,normalizeSystem,orbitState} from './systems.js'
import {pads} from './metal.js'
import {overviewScene} from './overview.js'

export function view(engine,canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(29,1,.1,180)
  const moon=sky(scene,renderer,engine)
  const globe=new T.Group()
  let config=defaultSystem,body=0,space=null,overviewOn=false
  function overview(on=!overviewOn){
    if(overviewOn===!!on)return overviewOn
    overviewOn=!!on
    document.body.classList.toggle('show-orbits',overviewOn)
    dirty=true
    return overviewOn
  }
  function drawOverview(s,ui){
    if(!overviewOn)return
    space??=overviewScene(renderer,engine,scene)
    space.draw(s,ui,config)
  }
  function chooseBody(x,y){
    return overviewOn&&space?space.chooseBody(x,y):null
  }
  const terrain=[],sites=[]
  function planet(id){
    if(overviewOn&&zoom>40)zoom=31
    overview(false)
    dirty=true;body=id
    sites[id]??=resourcePoints(config,id?(x,y,z)=>satelliteHeight(config.moon,x,y,z):engine.height,!!id)
    selectWorld(sites[id],config.moon)
    terrain[id]??=environment(engine,!!id,config,sites[id],pads())
    for(const t of terrain)if(t)globe.remove(t)
    globe.add(terrain[id]);moon.visible=!id
  }
  function system(settings){
    const c=normalizeSystem(settings)
    if(!terrain.length||JSON.stringify(config)!==JSON.stringify(c)){
      for(const old of terrain)if(old){
        globe.remove(old)
        old.traverse(m=>{m.geometry?.dispose();m.material?.dispose();if(m.isInstancedMesh)m.dispose()})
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
  const ray=new T.Raycaster()
  const target=new T.Quaternion()
  let zoom=31,distance=zoom,close=false,dirty=true,locked=false
  system(defaultSystem)
  function alignNorth(q){
    if(!locked)return
    const pole=V(0,1,0).applyQuaternion(q)
    if(Math.hypot(pole.x,pole.y)>1e-5)q.premultiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.atan2(pole.x,pole.y)))
  }
  function north(on=!locked){
    locked=!!on
    alignNorth(target);dirty=true
    return locked
  }
  function anchor(a){
    if(a){
      overview(false)
      close=!!a.close
      zoom=T.MathUtils.clamp(a.zoom,14,52)
      target.fromArray(a.quaternion).normalize()
      north(a.north??false)
    }
    return {zoom,close,north:locked,quaternion:target.toArray()}
  }
  function cinematic(n,enable=!close){
    close=enable
    zoom=close?16.5:31
    focus(n)
    return close
  }
  function resize(){
    dirty=true
    const w=innerWidth,h=innerHeight
    camera.aspect=w/h
    camera.fov=2*Math.atan(.267*Math.max(1,1.24/camera.aspect))*180/Math.PI
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.7,devicePixelRatio))
    renderer.setSize(w,h,false)
    const size=Math.tan(camera.fov*Math.PI/360)*85
    moon.position.set(size*.735*camera.aspect,size*1.013,-54)
  }
  window.addEventListener('resize',resize)
  function rotate(dx,dy){
    if(overviewOn)return space?.rotate(dx,dy)
    const scale=.00195*(distance-R)/21
    target.premultiply(new T.Quaternion().setFromEuler(new T.Euler(dy*scale,dx*scale,0))).normalize()
    alignNorth(target)
  }
  function focus(n){
    overview(false)
    target.premultiply(new T.Quaternion().setFromUnitVectors(n.clone().applyQuaternion(target),V(0,close?.71:.15,1).normalize()))
    alignNorth(target)
  }
  function changeZoom(delta){
    if(overviewOn){
      if(delta<0)overview(false)
      return
    }
    if(delta>0&&zoom+delta>52)return overview(true)
    zoom=T.MathUtils.clamp(zoom+delta,14,52)
  }
  canvas.addEventListener('wheel',e=>{e.preventDefault();changeZoom(Math.sign(e.deltaY)*1.7)},{passive:false})
  function pick(x,y){
    if(overviewOn)return null
    ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera)
    const hit=ray.ray.intersectSphere(new T.Sphere(V(),10.12),V())
    return hit?globe.worldToLocal(hit).normalize():null
  }
  function project(n,h=0){
    const p=n.clone().applyQuaternion(globe.quaternion)
    const visible=p.z>R/distance
    p.multiplyScalar(R+h).project(camera)
    return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2,visible}
  }
  // Pin a separate perspective of the terrain. Units and intelligence are
  // composited live, so a hidden contact cannot persist in the pinned image.
  function capture(a,w,h){
    const pin=new T.PerspectiveCamera(29,w/h,.1,180)
    pin.position.z=a.zoom
    pin.rotation.x=a.close?Math.atan2(6.39,a.zoom-8.99):0
    pin.updateMatrixWorld()
    const pose=new T.Quaternion().fromArray(a.quaternion)
    const previous=globe.quaternion.clone()
    const hidden=globe.children.filter(m=>m.visible&&m!==terrain[body])
    const target=new T.WebGLRenderTarget(w,h)
    target.texture.colorSpace=T.SRGBColorSpace
    const prev=renderer.getRenderTarget()
    const rgba=new Uint8Array(w*h*4)
    try{
      globe.quaternion.copy(pose)
      for(const m of hidden)m.visible=false
      renderer.setRenderTarget(target)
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
  function render(dt,animated){
    const pitch=close?Math.atan2(6.39,distance-8.99):0
    const moving=Math.abs(distance-zoom)>.001||globe.quaternion.angleTo(target)>.0001||Math.abs(camera.rotation.x-pitch)>.0001
    if(!moving&&!dirty&&!animated)return
    dirty=false
    const t=1-Math.exp(-dt*12)
    distance+=(zoom-distance)*t
    camera.position.z=distance
    camera.rotation.x+=(pitch-camera.rotation.x)*t
    camera.setViewOffset(innerWidth,innerHeight,0,close?0:-innerHeight*(camera.aspect<.82?.025:.265)*Math.min(1,(distance-14)/17),innerWidth,innerHeight)
    camera.updateMatrixWorld()
    globe.quaternion.slerp(target,t)
    alignNorth(globe.quaternion)
    if(body===0&&(config.seed!==0||config.phase!==defaultSystem.phase||config.moonOrbit!==defaultSystem.moonOrbit||config.mass!==defaultSystem.mass)){
      const orbit=orbitState(config,engine.state[0]).relative
      const size=Math.tan(camera.fov*Math.PI/360)*85
      moon.position.x=size*camera.aspect*.82*orbit.x/config.moonOrbit
      moon.position.y=size*(.81+.22*orbit.y/config.moonOrbit)
      moon.rotation.y=engine.state[0]*.05
    }
    renderer.render(scene,camera)
  }
  return {overview,inOverview:()=>overviewOn,drawOverview,chooseBody,system,capture,get config(){return config},north,anchor,cinematic,invalidate:()=>dirty=true,planet,renderer,globe,camera,rotate,focus,changeZoom,pick,project,render}
}
