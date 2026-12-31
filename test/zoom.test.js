import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,PlaneGeometry,Quaternion} from 'three'
import {R,V,front} from '../src/world.js'
import {surfaceCamera} from '../src/camera.js'
import {wheelSteps,wheelControl,nextScale,approachScale,chartZoom,STEP} from '../src/zoom.js'

function near(actual,expected,epsilon=1e-6){
  assert.ok(Math.abs(actual-expected)<epsilon,`${actual} ≠ ${expected}`)
}
function setup(){
  const q=new Quaternion()
  const orbit=surfaceCamera(q)
  orbit.resize(1280,800,74,622)
  return {orbit,q}
}
function settle(orbit){
  for(let i=0;i<120;i++)if(!orbit.advance(1/60))return
  assert.fail('Camera did not settle')
}

test('mouse wheels, page wheels and fractional trackpad input have comparable scales',()=>{
  for(const [deltaY,deltaMode] of [[100,0],[120,0],[3,1],[1,2],[9999,0]]){
    assert.equal(wheelSteps({deltaY,deltaMode}),1)
    assert.equal(wheelSteps({deltaY:-deltaY,deltaMode}),-1)
  }
  assert.equal(wheelSteps({deltaY:.15}),.0015)
  assert.equal(wheelSteps({deltaY:0,deltaX:-100}),0)
  assert.equal(wheelSteps({deltaY:NaN}),0)
  assert.equal(wheelSteps({deltaY:100,shiftKey:true}),.25)
  assert.equal(wheelSteps({deltaX:-100,deltaY:0,shiftKey:true}),-.25)
})

test('fast wheel bursts have a finite budget, no backlog and an immediate reverse',()=>{
  const read=wheelControl()
  let steps=0
  for(let i=0;i<150;i++)steps+=read({timeStamp:20,deltaY:1500})
  assert.equal(steps,2.5)
  near(read({timeStamp:30,deltaY:120}),.09)
  assert.equal(read({timeStamp:30,deltaY:-120}),-1)
  assert.equal(read({timeStamp:530,deltaY:-1}),-.01)
  assert.equal(read({timeStamp:540,deltaY:0}),0)
  assert.equal(read({deltaY:100}),1)
})

test('one notch changes magnification by 8%, a train of tiny pulses adds up linearly',()=>{
  const {orbit}=setup()
  const read=wheelControl()
  for(let i=0;i<8;i++)orbit.zoomBy(read({deltaY:-2,timeStamp:i}))
  near(orbit.zoomInfo().factor,1.08**.16)
  for(let i=8;i<50;i++)orbit.zoomBy(read({deltaY:-2,timeStamp:i}))
  near(orbit.zoomInfo().factor,1.08)
  settle(orbit)
  orbit.zoomBy(1)
  settle(orbit)
  near(orbit.camera.position.z,31)
})

test('zoom response is independent of frame rate, monotonic and immediately reversible',()=>{
  const goal=nextScale(0,0,2.5,-1,1)
  let current=0
  for(let i=0;i<12;i++){
    const next=approachScale(current,goal,1/120)
    assert.ok(current<next&&next<goal)
    current=next
  }
  near(current,approachScale(0,goal,.1))
  assert.ok(nextScale(current,goal,-.01,-1,1)<current)
  assert.equal(nextScale(current,goal,-1000,-1,1),-1)
  assert.equal(nextScale(current,goal,1000,-1,1),1)
  assert.equal(approachScale(current,goal,10),goal)
  near(goal,2.5*STEP)
})

test('the globe stays centred throughout zoom and fills the free viewport after resize',()=>{
  const {orbit}=setup()
  const layouts=[[1280,800,74,622],[1920,1080,74,900],[1600,540,56,406],
    [390,844,56,709],[844,390,56,255],[1024,768,74,590],[1280,800,0,800]]
  orbit.zoomBy(100,820,315)
  for(const [w,h,top,bottom] of layouts){
    orbit.resize(w,h,top,bottom)
    for(let i=0;i<60;i++){
      const changed=orbit.advance(1/60)
      const center=orbit.project(V())
      near(center.x,w/2)
      near(center.y,(top+bottom)/2)
      if(!changed)break
    }
    const {position,fov}=orbit.camera
    const radius=R+.12
    const diameter=h*radius/Math.sqrt(position.z**2-radius**2)/Math.tan(fov*Math.PI/360)
    const fill=diameter/Math.min(w,bottom-top)
    assert.ok(fill>.89&&fill<.97,`${w}×${h} fill ${fill}`)
    assert.equal(orbit.zoomInfo().far,true)
    orbit.zoomBy(1)
    assert.equal(orbit.advance(.1),false)
  }
  orbit.zoomBy(-1000)
  settle(orbit)
  near(orbit.camera.position.z,14)
  assert.equal(orbit.zoomInfo().near,true)
  orbit.zoomBy(-1)
  assert.equal(orbit.advance(.1),false)
})

test('cursor points stay fixed during every frame, including elevated units and the ground view',()=>{
  for(const close of [false,true])for(const height of [.12,.51,1.45]){
    const {orbit}=setup()
    orbit.cinematic(front(-.196,.29),close)
    settle(orbit)
    const x=765,y=397
    const point=orbit.pick(x,y,R+height)
    assert.ok(point)
    for(const delta of [-1,1]){
      orbit.zoomBy(delta,x,y,R+height)
      while(orbit.advance(1/60)){
        const p=orbit.project(point,height)
        near(p.x,x)
        near(p.y,y)
      }
    }
  }
})

test('leaving the horizon releases the surface smoothly without reversing the globe',()=>{
  for(const fraction of [.86,.90,.95,.975,.999,1.001]){
    const {orbit,q}=setup()
    const {position,fov}=orbit.camera
    const radius=10.12/Math.sqrt(position.z**2-10.12**2)*400/Math.tan(fov*Math.PI/360)
    orbit.zoomBy(2.5,640+radius*fraction,348)
    let last=0
    const start=q.clone()
    while(orbit.advance(1/60)){
      const angle=start.angleTo(q)
      assert.ok(angle>=last-1e-6)
      assert.ok(angle-last<.09)
      last=angle
    }
    if(fraction>1)near(last,0)
  }
})

test('north stays up during off-axis zoom near a pole and after recalling a camera bookmark',()=>{
  const {orbit,q}=setup()
  orbit.anchor({zoom:31,north:true,close:false,quaternion:new Quaternion().setFromAxisAngle(V(1,0,0),1.2).toArray()})
  settle(orbit)
  const bookmark=orbit.anchor()
  for(const x of [730,910,1120]){
    orbit.zoomBy(1,x,315)
    while(orbit.advance(1/60))near(V(0,1,0).applyQuaternion(q).x,0)
  }
  orbit.anchor(bookmark)
  settle(orbit)
  near(q.angleTo(new Quaternion().fromArray(bookmark.quaternion)),0)
  assert.equal(orbit.anchor().north,true)
})

test('the system map has an independent bounded scale and retains the pointed position',()=>{
  const chart=chartZoom()
  chart.change(-1,.22,-.13)
  for(let i=0;i<26;i++){
    const {x,y,factor}=chart.advance(1/60)
    near(x+factor*.22,.22)
    near(y-factor*.13,-.13)
  }
  chart.change(1)
  assert.deepEqual(chart.advance(1),{factor:1,x:0,y:0})
  chart.change(500)
  assert.ok(chart.info().far)
  near(chart.advance(1).factor,.75)
  chart.change(-500)
  assert.ok(chart.info().near)
  near(chart.advance(1).factor,1.8)
  chart.reset()
  assert.deepEqual(chart.advance(.02),{factor:1,x:0,y:0})
})

test('strategic symbols blend in smoothly and reach full opacity in portrait and landscape',()=>{
  for(const [w,h,top,bottom] of [[1280,800,74,622],[390,844,56,709]]){
    const orbit=surfaceCamera()
    orbit.resize(w,h,top,bottom)
    assert.equal(orbit.tacticalBlend(),0)
    let mixed=false
    for(let i=0;i<60&&!orbit.zoomInfo().far;i++){
      const before=orbit.tacticalBlend()
      orbit.zoomBy(.25)
      settle(orbit)
      const now=orbit.tacticalBlend()
      assert.ok(now>=before)
      if(now>0&&now<1)mixed=true
    }
    assert.ok(mixed)
    assert.equal(orbit.tacticalBlend(),1)
  }
})

test('wheel input uses the visible terrain face at the cursor instead of a fixed nominal elevation',()=>{
  const globe=new Group()
  const orbit=surfaceCamera(globe.quaternion)
  orbit.resize(1280,800,74,622)
  const ground=new Mesh(new PlaneGeometry(9,9))
  globe.add(ground)
  orbit.setGround(ground)
  for(const height of [0,.82]){
    ground.position.z=R+height
    globe.quaternion.identity()
    const n=front(0,0)
    orbit.focus(n)
    settle(orbit)
    const actual=V(2,1.3,R+height)
    const r=actual.length(),point=actual.normalize()
    const pixel=orbit.project(point,r-R)
    assert.ok(point.distanceTo(orbit.pick(pixel.x,pixel.y))<1e-6)
    orbit.zoomBy(-2,pixel.x,pixel.y)
    settle(orbit)
    const projected=orbit.project(point,r-R)
    near(pixel.x,projected.x)
    near(pixel.y,projected.y)
    assert.ok(point.distanceTo(orbit.pick(pixel.x,pixel.y))<1e-6)
  }
})
