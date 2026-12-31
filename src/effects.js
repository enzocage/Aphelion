import * as T from 'three'
import {FIRST,ROW,LIMIT,catalog} from './engine.js'
import {V,R,moonHeight} from './world.js'

const up=V(0,1,0),identity=new T.Quaternion(),tau=2*Math.PI
const clamp=x=>Math.max(0,Math.min(1,x))
const ion=new T.Color(.09,.78,1),white=new T.Color(.74,1,1),fire=new T.Color(1,.37,.09)
const rock=new T.Color(.32,.33,.41)

const baseVertex=`
  vUv=uv;
  vec4 pos=modelViewMatrix*instanceMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*pos;`

// Beam centerlines and widths live in globe space. Face the luminous
// cross-section towards the viewer even when the camera rolls over a pole.
const rayVertex=`
  vUv=uv;
  mat4 m=modelViewMatrix*instanceMatrix;
  vec3 p=m[3].xyz;
  vec3 d=m[1].xyz;
  vec3 axis=cross(p,d);
  vec3 side=length(axis)>.00001?normalize(axis):vec3(1.,0.,0.);
  gl_Position=projectionMatrix*vec4(p+d*position.y+side*length(m[0].xyz)*position.x,1.);`
const flareVertex=`
  vUv=uv;
  mat4 m=modelViewMatrix*instanceMatrix;
  vec3 p=m[3].xyz;
  p.xy+=position.xy*length(m[0].xyz);
  gl_Position=projectionMatrix*vec4(p,1.);`
const rayFragment=`
  float d=abs(2.*vUv.x-1.);
  float peak=exp(-d*d*170.);
  float glow=pow(1.-d,3.);
  float ripple=.65+.35*sin(time*21.-vUv.y*32.);
  vec3 light=vTint*(peak+glow*.52)+vec3(vTint.g*.73)*peak*peak;
  gl_FragColor=vec4(light,.78+.22*ripple);`
const flareFragment=`
  vec2 p=2.*vUv-1.;
  float r=length(p);
  float glare=pow(max(0.,1.-r),3.);
  float streak=exp(-abs(p.y)*47.)*pow(max(0.,1.-abs(p.x)),2.);
  float star=pow(abs(cos(atan(p.y,p.x+.00001)*6.+time*.6)),36.)*pow(max(0.,1.-r),2.);
  gl_FragColor=vec4(vTint*(glare+streak*.76+star*.34)+vec3(.8)*vTint.g*exp(-r*r*85.),1.);`
const waveFragment=`
  float r=length(2.*vUv-1.);
  float d=abs(r-.82);
  float rim=exp(-d*d*2200.);
  float field=max(0.,1.-d*5.);
  gl_FragColor=vec4(vTint*(rim+field*field*.42)+vec3(.28)*vTint.g*rim,1.);`
const latticeFragment=`
  vec2 grid=vUv*8.;
  vec2 gap=abs(fract(grid-.5)-.5)/max(fwidth(grid),vec2(.001));
  float line=1.-min(1.,min(gap.x,gap.y));
  float sweep=exp(-abs(vUv.y-fract(time*.76))*20.);
  float corner=pow(abs(vUv.x-.5)*2.,15.)*pow(abs(vUv.y-.5)*2.,5.);
  gl_FragColor=vec4(vTint*(.08+line*.44+sweep*.40+corner*.7),1.);`

// Fixed instance pools. A busy factory line costs the same number of draw
// calls as a single builder, and changing planets allocates no GPU objects.
export function effects(v,engine){
  const root=new T.Group()
  root.name='Orbital descent and fabrication'
  v.globe.add(root)
  const time={value:0},pools=[]
  const matrix=new T.Matrix4(),scale=V(),tint=new T.Color()
  function pool(geometry,capacity,fragment,vertex=baseVertex){
    const material=fragment?new T.ShaderMaterial({
      uniforms:{time},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
      vertexShader:`varying vec2 vUv; varying vec3 vTint; void main(){vTint=instanceColor; ${vertex} }`,
      fragmentShader:`uniform float time; varying vec2 vUv; varying vec3 vTint; void main(){ ${fragment} }`
    }):new T.MeshStandardMaterial({roughness:.92,flatShading:true})
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,white)
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false;mesh.renderOrder=fragment?4:1;mesh.count=0
    root.add(mesh);pools.push(mesh)
    return (p,q,x,y,z,color,energy=1)=>{
      if(energy<=0||mesh.count>=capacity)return
      const i=mesh.count++
      mesh.setMatrixAt(i,matrix.compose(p,q,scale.set(x,y,z)))
      mesh.setColorAt(i,tint.copy(color).multiplyScalar(energy))
    }
  }
  const beam=pool(new T.PlaneGeometry(),2*LIMIT+80,rayFragment,rayVertex)
  const halo=pool(new T.PlaneGeometry(),4*LIMIT+100,flareFragment,flareVertex)
  const shock=pool(new T.PlaneGeometry().rotateX(-Math.PI/2),LIMIT+48,waveFragment)
  const cage=pool(new T.BoxGeometry(1,1,1).translate(0,.5,0),LIMIT,latticeFragment)
  const debris=pool(new T.DodecahedronGeometry(1,0),50)
  const point=V(),delta=V(),orient=new T.Quaternion()
  function ray(a,b,w,color,energy){
    delta.subVectors(b,a)
    const length=delta.length()
    if(length<.0001)return
    orient.setFromUnitVectors(up,delta.normalize())
    beam(point.lerpVectors(a,b,.5),orient,w,length,1,color,energy)
  }
  function flare(at,size,color,energy){halo(at,identity,size,size,1,color,energy)}
  function wave(p,q,size,color,energy){shock(p,q,size,size,size,color,energy)}

  const landing=V(),landingQ=new T.Quaternion()
  let age=Infinity
  function land(n){
    landing.copy(n).normalize()
    landingQ.setFromUnitVectors(up,landing)
    landing.multiplyScalar(R+Math.max(.02,engine.height(n.x,n.y,n.z))+.1)
    age=0
  }
  const a=V(),b=V(),normal=V(),start=V(),end=V(),q=new T.Quaternion()
  function local(out,x,y,z,center,rotation){
    return out.set(x,y,z).applyQuaternion(rotation).add(center)
  }
  function burst(center,rotation,t,power,color,count){
    const pulse=1-t
    if(pulse<=0)return
    flare(center,power*(3+t),color,pulse*pulse*2)
    wave(center,rotation,power*(.3+3.1*Math.sqrt(t)),color,pulse)
    for(let i=0;i<count;i++){
      const angle=i*2.39996323
      const speed=(.45+.7*((i*17)%19)/19)*power
      const x=Math.sin(angle)*speed,z=Math.cos(angle)*speed
      const y=power*(.35+.3*(i%6))
      const trail=Math.max(0,t-.11)
      local(a,x*t,y*t-1.6*power*t*t,z*t,center,rotation)
      local(b,x*trail,y*trail-1.6*power*trail*trail,z*trail,center,rotation)
      ray(a,b,.056*power,color,pulse)
    }
  }
  function descent(){
    const t=age,energy=clamp((1.32-t)*1.6)
    local(a,0,18,0,landing,landingQ)
    ray(a,landing,1.04*energy+.18,ion,energy*1.65)
    ray(a,landing,2.25,ion,.31*energy)
    local(b,0,.98,0,landing,landingQ)
    flare(b,6.6,ion,energy)
    burst(landing,landingQ,t/1.45,1.72,ion,58)
    if(t>.28)wave(landing,landingQ,1.5+3*(t-.28),white,clamp(1.35-t)*.64)
    // A lip of faceted ground debris lifts, falls and sinks into the crater.
    const fall=clamp(t/1.8)
    for(let i=0;i<45;i++){
      const theta=tau*i/45,noise=(i*23%37)/37
      const r=1.38+fall*.54+noise*.09
      const y=Math.max(0,t*(1.9+noise)-3.4*t*t)-.22*fall*fall
      local(a,Math.cos(theta)*r,0,Math.sin(theta)*r,landing,landingQ).normalize()
      a.multiplyScalar(R+Math.max(0,engine.height(a.x,a.y,a.z))+y+.035)
      q.setFromAxisAngle(up,theta+t*(noise-.5)*5).premultiply(landingQ)
      const sz=(.14+.09*noise)*clamp((2.3-t)*2)
      debris(a,q,sz,sz*.84,sz,rock,.45+noise*.55)
    }
  }
  function locate(s,i,height,out,rot){
    normal.fromArray(s,i+3)
    const layer=catalog[s[i+1]]?.layer
    const lift=layer===4?1.26:layer===2?.62:0
    out.copy(normal).multiplyScalar(R+Math.max(.016,height(normal.x,normal.y,normal.z))+lift)
    rot.setFromAxisAngle(up,s[i+19])
    return rot.premultiply(orient.setFromUnitVectors(up,normal))
  }
  const sq=new T.Quaternion(),eq=new T.Quaternion(),tool=V(),site=V()
  function construct(s,i,j,height){
    const size=s[j+16],progress=s[j+11],t=time.value*4+i
    const commander=s[i+1]===132,power=s[i+16]*(commander?.844:1)
    const color=s[i+2]?fire:ion
    locate(s,i,height,start,sq)
    locate(s,j,height,end,eq)
    const movingSite=.26+progress*1.1+.08*Math.sin(t)
    for(let side=commander?-1:1;side<=1;side+=2){
      if(commander)local(tool,side*1.2*power,1.4*power,1.31*power,start,sq)
      else local(tool,0,power*.94,power*.25,start,sq)
      local(site,Math.sin(t)*size*.48,movingSite*size,Math.cos(t)*size*.48,end,eq)
      ray(tool,site,commander?.29:.138,color,1.05)
      flare(tool,commander?.81:.32,color,1.18)
      flare(site,size*2.35,color,.92)
      for(let pulse=0;pulse<3;pulse++){
        const f=(t*.36+pulse/3)%1
        flare(point.lerpVectors(tool,site,f),.13,color,.9)
      }
    }
  }

  const last=new Map(),explosions=[]
  function reset(){
    last.clear();explosions.length=0
    age=Infinity;time.value=0
    for(const mesh of pools){mesh.count=0;mesh.visible=false}
    v.invalidate()
  }
  function update(s,ui,dt){
    time.value+=dt
    for(const mesh of pools)mesh.count=0
    if(!ui.landing&&age<2.3){
      if(ui.planet===0)descent()
      age+=dt
    }
    const height=ui.planet?moonHeight:engine.height
    const limit=FIRST+ROW*s[31]
    for(let i=FIRST;!ui.landing&&i<limit;i+=ROW){
      const team=s[i+2],id=s[i+18]
      if(s[i+28]!==ui.planet||s[i+32]>0||team&&s[i+26]!==2){
        last.delete(i);continue
      }
      if(s[i]<=0){
        if(last.get(i)===id&&explosions.length<18){
          locate(s,i,height,end,eq)
          explosions.push({center:end.clone(),q:eq.clone(),age:0,planet:ui.planet,power:Math.max(.23,s[i+16]*1.3)})
        }
        last.delete(i);continue
      }
      last.set(i,id)
      if(s[i+11]<1){
        locate(s,i,height,end,eq)
        const r=s[i+16],rise=.45+s[i+11]
        const color=team?fire:ion
        cage(end,eq,r*2,r*rise,r*2,color,s[i+23]>0?.8:.36)
        local(a,0,r*rise,0,end,eq)
        wave(a,eq,r*2.6,color,.32)
        continue
      }
      const j=s[i+22]
      if(j>=FIRST&&j<limit&&s[j+28]===ui.planet&&s[j+2]===team&&s[j]>0&&s[j+23]>0){
        construct(s,i,j,height)
      }
    }
    for(let i=explosions.length-1;i>=0;i--){
      const e=explosions[i]
      if(e.planet===ui.planet)burst(e.center,e.q,e.age/.65,e.power,fire,13)
      e.age+=dt
      if(e.age>.65)explosions.splice(i,1)
    }
    for(const m of pools){
      m.visible=!!m.count
      if(!m.visible)continue
      for(const attr of [m.instanceMatrix,m.instanceColor]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,m.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
    return pools.some(mesh=>mesh.visible)
  }
  return {land,update,reset}
}
