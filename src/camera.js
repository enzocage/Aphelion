import {Euler,PerspectiveCamera,Quaternion,Raycaster,Sphere,MathUtils} from 'three'
import {V,R} from './world.js'
import {approachScale,nextScale} from './zoom.js'

const {clamp,smoothstep}=MathUtils
const up=V(0,1,0),forward=V(0,0,1),axisX=V(1,0,0)
const groundRadius=R+.12
const home=31,near=14
const altitude=d=>Math.log(d-R)
const distance=z=>R+Math.exp(z)
const rim=.87
const rimAngle=Math.asin(rim),rimSlope=1/Math.sqrt(1-rim*rim)

// North lock allows only longitude followed by latitude. Solve for those
// angles directly so keeping north up doesn't roll the cursor off its target.
function northPose(local,desired,start){
  const span=Math.hypot(local.x,local.z)
  if(span<1e-5)return start.clone()
  const x=clamp(desired.x,-span,span)
  const z=Math.sqrt(Math.max(0,span*span-x*x))
  const longitude=Math.atan2(local.x,local.z)
  const elevation=Math.atan2(desired.y,desired.z)
  let pose,best=Infinity
  for(const depth of [z,-z]){
    const tilt=Math.atan2(local.y,depth)-elevation
    if(Math.cos(tilt)<-1e-6)continue
    const yaw=Math.atan2(x,depth)-longitude
    const q=new Quaternion().setFromAxisAngle(axisX,tilt)
      .multiply(new Quaternion().setFromAxisAngle(up,yaw))
    const travel=q.angleTo(start)
    if(travel<best){best=travel;pose=q}
  }
  return pose||start.clone()
}

// The planet rotates about the origin. Optical zoom is a change in altitude
// above the surface. Keep this independent of the renderer for replay and tests.
export function surfaceCamera(orientation=new Quaternion()){
  const camera=new PerspectiveCamera(29,1,.1,180)
  const endCamera=camera.clone()
  const goal=orientation.clone()
  const raycaster=new Raycaster()
  const sphere=new Sphere(V(),groundRadius)
  let width,height,centerY,far,close=false,locked=false,tilt=0
  let scale=altitude(home),target=scale,pin=null,ground=null

  // Keep the optical axis in the middle of the playable area at *all*
  // zoom levels. Only the explicit ground view (V) tilts toward the horizon.
  function pitch(d,t){
    return t*.87*Math.asin(groundRadius/d)*(1-smoothstep(d,18,far))
  }
  function projection(cam,d,t){
    cam.position.z=d
    cam.rotation.x=pitch(d,t)
    cam.setViewOffset(width,height,0,height/2-centerY,width,height)
    cam.updateMatrixWorld()
  }
  function insetCamera(a,aspect){
    const inset=new PerspectiveCamera(camera.fov,aspect,camera.near,camera.far)
    inset.position.z=a.zoom
    inset.rotation.x=pitch(a.zoom,+a.close)
    inset.updateMatrixWorld()
    return inset
  }
  function resize(w,h,top=0,bottom=h){
    const wasFar=far!=null&&target===altitude(far)
    const atRest=target===scale
    width=w;height=h
    centerY=(top+bottom)/2
    const focal=Math.min(h/.534,w/.662)
    const radius=Math.max(1,Math.min(w,bottom-top)/2-5)
    // Fit a tangent to the terrain and atmosphere, leaving only a thin rim.
    far=clamp(10.65*Math.hypot(1,focal/radius),34,120)
    camera.fov=endCamera.fov=2*Math.atan(h/(2*focal))*180/Math.PI
    target=wasFar?altitude(far):Math.min(target,altitude(far))
    scale=wasFar&&atRest?target:Math.min(scale,altitude(far))
    pin=null
    projection(camera,distance(scale),tilt)
  }
  function alignNorth(q){
    if(!locked)return
    const pole=up.clone().applyQuaternion(q)
    if(Math.hypot(pole.x,pole.y)>1e-5)
      q.premultiply(new Quaternion().setFromAxisAngle(forward,Math.atan2(pole.x,pole.y)))
  }
  function north(on=!locked){
    pin=null
    locked=!!on
    alignNorth(goal)
    return locked
  }
  function anchor(a){
    if(a){
      close=!!a.close
      target=altitude(clamp(a.zoom,near,far))
      goal.fromArray(a.quaternion).normalize()
      north(a.north??false)
    }
    return {zoom:distance(target),close,north:locked,quaternion:goal.toArray()}
  }
  function rotate(dx,dy){
    pin=null
    const scale=.00195*(camera.position.z-R)/21
    goal.premultiply(new Quaternion().setFromEuler(new Euler(dy*scale,dx*scale,0))).normalize()
    alignNorth(goal)
  }
  function ray(cam,x,y){
    raycaster.setFromCamera({x:x/width*2-1,y:1-y/height*2},cam)
    return raycaster.ray
  }
  function surface(cam,x,y,radius){
    sphere.radius=radius
    return ray(cam,x,y).intersectSphere(sphere,V())?.normalize()??null
  }
  function setGround(mesh){
    ground=mesh
    pin=null
  }
  function groundHit(x,y){
    ground.updateWorldMatrix(true,false)
    ray(camera,x,y)
    return raycaster.intersectObject(ground,false)[0]?.point
  }
  function pick(x=width/2,y=centerY,radius){
    const p=ground&&radius==null?groundHit(x,y)?.normalize():surface(camera,x,y,radius??groundRadius)
    return p?p.applyQuaternion(orientation.clone().invert()):null
  }
  function project(n,h=0){
    const p=n.clone().applyQuaternion(orientation)
    const visible=p.z>R/camera.position.z
    p.multiplyScalar(R+h).project(camera)
    return {x:(1+p.x)*width/2,y:(1-p.y)*height/2,visible}
  }
  function focus(n){
    pin=null
    projection(endCamera,distance(target),+close)
    const axis=surface(endCamera,width/2,centerY+(close?height*.08:0),groundRadius)||forward
    goal.premultiply(new Quaternion().setFromUnitVectors(n.clone().applyQuaternion(goal),axis)).normalize()
    alignNorth(goal)
  }
  function cinematic(n,enable=!close){
    close=enable
    target=altitude(close?16.5:home)
    focus(n)
    return close
  }

  // Solve the ray/sphere intersection in polar coordinates. Its derivative
  // diverges at tangency. Ease the slope to zero near the rim, so the globe
  // coasts to a stop instead of snapping back when the ray reaches the sky.
  function zoomAim(cam,x,y,radius){
    const dir=ray(cam,x,y).direction
    const radial=Math.hypot(dir.x,dir.y)
    if(radial<1e-8)return forward.clone()
    const s=cam.position.z*radial/radius
    const t=Math.min(1,s)-rim
    const angle=(s<=rim?Math.asin(s):rimAngle+rimSlope*t*(1-t/(2*(1-rim))))-Math.asin(radial)
    const k=Math.sin(angle)/radial
    return V(dir.x*k,dir.y*k,Math.cos(angle))
  }
  function pinnedPose(cam,z){
    const {x,y,radius,point,start,local,initial}=pin
    const hit=zoomAim(cam,x,y,radius)
    const q=locked?northPose(local,hit,start):
      new Quaternion().setFromUnitVectors(point,hit).multiply(start)
    const limit=1.5*Math.abs(z-initial)
    const angle=start.angleTo(q)
    if(angle>limit){
      q.slerp(start,1-limit/angle)
      alignNorth(q)
    }
    return q
  }
  function zoomBy(steps,x=width/2,y=centerY,radius){
    const next=nextScale(scale,target,steps,altitude(near),altitude(far))
    if(next===target)return
    if(!pin||pin.x!==x||pin.y!==y){
      // Sample actual relief just once per pointer position. All subsequent
      // frames can intersect its sphere cheaply, even over mountains or sea.
      if(radius==null)radius=ground?groundHit(x,y)?.length():groundRadius
      if(!radius||!surface(camera,x,y,radius)){
        // Sky and the empty margin around a globe use a central surface ray.
        x=width/2;y=centerY+(close?height*.08:0);radius=groundRadius
      }
      const point=zoomAim(camera,x,y,radius)
      pin={x,y,radius,point,start:orientation.clone(),initial:scale,
        local:point.clone().applyQuaternion(orientation.clone().invert())}
    }
    target=next
    projection(endCamera,distance(target),+close)
    goal.copy(pinnedPose(endCamera,target))
  }
  function advance(dt){
    if(scale===target&&tilt===+close&&orientation.angleTo(goal)<1e-6)return false
    const blend=1-Math.exp(-dt*12)
    scale=approachScale(scale,target,dt)
    tilt+=(+close-tilt)*blend
    if(Math.abs(tilt- +close)<.0001)tilt=+close
    projection(camera,distance(scale),tilt)
    if(pin){
      orientation.copy(pinnedPose(camera,scale))
      if(scale===target&&tilt===+close){pin=null;goal.copy(orientation)}
    }else{
      orientation.slerp(goal,blend)
      alignNorth(orientation)
      if(orientation.angleTo(goal)<.0001)orientation.copy(goal)
    }
    return true
  }
  // Blend into tactical symbols before the full globe fits, including on
  // narrow portrait windows with a smaller distance to the far limit.
  function tacticalBlend(){
    const end=Math.min(far,39)
    return smoothstep(camera.position.z,Math.max(home,end-5),end)
  }
  function zoomInfo(){
    return {factor:Math.exp(altitude(home)-target),near:target<=altitude(near),far:target>=altitude(far)}
  }
  return {camera,insetCamera,tacticalBlend,setGround,advance,resize,focus,zoomBy,zoomInfo,rotate,north,anchor,cinematic,pick,project}
}
