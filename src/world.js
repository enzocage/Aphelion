import * as T from 'three'
import {landscape} from './landscape.js'
import {pads as controlPoints} from './metal.js'

export const R = 10
const classicSpots=[[-.42,.32],[-.20,.04],[.15,.20],[-.307,.46],[.38,.29],[.57,.026],[.425,-.15],[-.53,-.196],[-.28,.149],[.29,.441],[-.083,.381]]
export let spots=classicSpots
let activeMoon='moon'
export function selectWorld(points,moon){spots=points;activeMoon=moon}
export const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const front = (x,y,z=Math.sqrt(Math.max(0,1-x*x-y*y)))=>V(x,y,z).normalize()
const up = V(0,1,0)
const clamp = x=>Math.max(0,Math.min(1,x))
export function randomStream(seed) {
  return ()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

export function geometry(data) {
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.BufferAttribute(data,3))
  shape.computeVertexNormals()
  return shape
}

// Distribute deposits over the full sphere. Preserve the stock map and give
// each faction usable resources even on the smallest, wettest generated maps.
export function resourcePoints(c,height,lunar=false) {
  if(lunar&&c.moon==='gas')return []
  const extras=(c.deposits||[]).filter(p=>p.planet===+lunar).map(p=>[p.x,p.y,p.z])
  if(!c.seed&&c.water===23&&c.height===14&&c.scale===100&&c.density===30&&c.clusters===20&&(!lunar||c.moon==='moon'))return classicSpots.concat(extras)
  const rand=randomStream(c.seed^(lunar?0xff33bb:0x5aa5e2))
  const points=[]
  const protectedSites=lunar&&c.moon==='metal'?controlPoints():[]
  const count=Math.max(5,Math.round((lunar?c.moonRadius:c.radius)/600*(5+c.density*.75)))
  function put(n){
    const h=height(n.x,n.y,n.z)
    if(h<.056||h>.222||points.some(q=>q.distanceToSquared(n)<.0144))return
    if(protectedSites.some(q=>q.distanceToSquared(n)<.0225))return
    points.push(n)
  }
  if(!lunar){
    for(const [x,y] of [[-.28,.149],[.29,.441],[-.307,.46],[.38,.29]])put(front(x,y))
  }
  for(let i=0;i<4500&&points.length<count;i++){
    const y=rand()*2-1,theta=rand()*Math.PI*2,r=Math.sqrt(1-y*y)
    let n=V(r*Math.sin(theta),y,r*Math.cos(theta))
    if(points.length&&rand()<c.clusters*.01&&i%5!==0){
      n=n.multiplyScalar(.14+rand()*.16).add(points[Math.floor(rand()*points.length)]).normalize()
    }
    if(!lunar&&(n.distanceTo(front(-.196,.29))<.112||n.distanceTo(front(.414,.454))<.112))continue
    put(n)
  }
  return points.map(n=>n.toArray()).concat(extras)
}

export function thermalSites(height){
  return [[-.388,.124],[.56,.36],[-.118,.405],[.306,-.31],[.31,.53],[-.49,.33]]
    .map(p=>front(...p)).filter(n=>{const h=height(n.x,n.y,n.z);return h>=.045&&h<=.24})
}

// These clusters have independent HP and salvage values. Their deterministic
// positions are shared by the editor, rendering and initial simulation state.
export function harvestSites(c,height){
  if(!c.harvest)return []
  const rand=randomStream(c.seed^0xad539f)
  const reserved=[...resourcePoints(c,height).map(p=>front(...p)),...thermalSites(height),
    ...c.placed.filter(o=>!o.planet),front(.045,.296),front(-.148,.135)]
  const starts=[front(-.196,.29),front(.414,.454)]
  const result=[]
  const target=c.biome==='tropic'?96:c.biome==='earth'?78:58
  const trees=c.biome==='tropic'?.82:c.biome==='earth'?.64:0
  for(let i=0;i<5000&&result.length<target;i++){
    const t=rand()*Math.PI*2,y=rand()*2-1,r=Math.sqrt(1-y*y)
    let n=V(r*Math.sin(t),y,r*Math.cos(t))
    // Favor approach routes outside each landing zone for the first sites.
    if(i<60){
      const center=starts[i%2]
      n.projectOnPlane(center).normalize().multiplyScalar(.27+rand()*.16).add(center).normalize()
    }
    const {x,z}=n,h=height(x,n.y,z)
    if(h<.058||h>.28||starts.some(p=>n.distanceToSquared(p)<.061))continue
    if(reserved.some(p=>n.distanceToSquared(p)<.015)||result.some(p=>n.distanceToSquared(p)<.013))continue
    const kind=h<.218&&rand()<trees?390:391
    result.push({kind,x,y:n.y,z,planet:0,team:2,wreck:false})
  }
  return result
}

const hues=cols=>cols.split(' ').map(c=>new T.Color('#'+c))
const palettes={
  earth:hues('0d437c 075eaa 098eb9 19c4ca 77e5cf ffe7af d4db7e b1c95d 90b955 7ca052 626e5a 696d73 b3bbcb f1f8ff'),
  tropic:hues('003858 045276 007c91 13b9b8 72f9d1 fff0b2 c1e76d 55cd6e 23a873 10796a 346153 465f56 b5c6bf f1f8ff'),
  desert:hues('27436f 355978 34778b 45b7bc 91d3be fbe3b6 f1d08c efb866 e09851 b86938 c2744f 94574a 743e36 fff0d4'),
  lava:hues('aa120c ed260d ff5000 ff9721 ffd36a d83814 9e3729 713341 483246 382c43 312943 242036 1e1e33 60405b')
}
const levels=[-.52,-.30,-.18,-.075,-.021,.034,.059,.10,.16,.22,.306,.41,.53,Infinity]
const ice=new T.Color('#d6f0ff')
const gold=new T.Color('#e3ab56')
const gasBands=hues('643e68 a25b7f d28270 eeaa80 ffdfa4')
export function terrainData(data,c,lunar,height,rand=randomStream(c.seed||1337)){
  const colors=new Float32Array(data.length)
  const palette=palettes[c.biome]
  const key=V()
  for(let i=0;i<data.length;i+=9) {
    let h=0
    for(let j=i;j<i+9;j+=3) {
      key.fromArray(data,j)
      const r=height(key.x,key.y,key.z)
      h+=r/3
      key.multiplyScalar(R+Math.max(0,r)).toArray(data,j)
    }
    const idx=levels.findIndex(bound=>h<bound)
    let col
    if(!lunar){
      col=palette[idx].clone()
      const cold=clamp((44-c.temperature)/41)
      const hot=clamp((c.temperature-62)/48)
      if(c.biome!=='lava'){
        if(h>0)col.lerp(gold,hot*.6)
        col.lerp(ice,cold*(h<0?.12:clamp(.55+Math.abs(key.y)*.055+h)))
      }
    }else if(c.moon==='gas'){
      const stripe=Math.sin(key.y*2.7+.3*Math.sin(key.x))+.53*Math.cos(key.y*5.7)
      col=gasBands[Math.round(clamp(.5+stripe*.3)*4)].clone()
    }else if(c.moon==='metal'){
      col=new T.Color(h>.118?0x7489a1:h>.10?0x415878:0x1d344c)
    }else if(c.moon==='asteroid'){
      col=new T.Color(h>.16?0x96836f:0x675750)
    }else col=new T.Color(h>.15?0xacaab6:0x858397)
    col.multiplyScalar(.81+rand()*.37)
    for(let j=i;j<i+9;j+=3) col.toArray(colors,j)
  }
  return {data,colors}
}

export function environment(engine,lunar,c,points,pads=[]) {
  const group = new T.Group()
  const rand = randomStream(c.seed||1337)
  const height=lunar?moonHeight:engine.height
  const shell=lunar?engine.mesh(4):engine.surface(c)
  const {data,colors}=terrainData(shell,c,lunar,height,rand)
  const geo=geometry(data)
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  const ground=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.88}))
  ground.receiveShadow=true
  ground.castShadow=true
  group.add(ground)
  if(lunar&&c.moon==='metal'){
    const grid=new T.LineSegments(new T.WireframeGeometry(geometry(engine.mesh(3))),
      new T.LineBasicMaterial({color:0x80eaff,transparent:true,opacity:.32}))
    grid.scale.setScalar(10.21)
    group.add(grid)
    for(const n of pads){
      const base=new T.Group()
      base.position.copy(n).multiplyScalar(R+.16)
      base.quaternion.setFromUnitVectors(up,n)
      for(const [radius,color] of [[.67,0x10253c],[.54,0xffd376],[.48,0x283f58],[.18,0xffd376]]){
        const ring=new T.Mesh(new T.CylinderGeometry(radius,radius+.045,.045,10),
          new T.MeshStandardMaterial({color,emissive:color===0xffd376?0xdb6200:0x132030}))
        ring.position.y=(.68-radius)*.21
        base.add(ring)
      }
      group.add(base)
    }
  }
  // Batch landscape props by shape. Each instance has its own tint and scale.
  const rock=geometry(engine.shape(7))
  const pine=geometry(engine.shape(8))
  const distantPine=geometry(engine.shape(9))
  const shard=geometry(engine.shape(10))
  // Tint whole faces. Undersides, lit tips and side panels stay distinct
  // even when a crystal or conifer occupies only a few screen pixels.
  function facets(shape,shade){
    const {position,normal}=shape.attributes
    const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i+=3){
      const y=(position.getY(i)+position.getY(i+1)+position.getY(i+2))/3
      const color=shade(y,normal.getY(i),normal.getX(i))
      for(let j=0;j<3;j++)colors.setXYZ(i+j,...color)
    }
    shape.setAttribute('color',colors)
  }
  for(const tree of [pine,distantPine]){
    facets(tree,(y,ny,x)=>{
      if(ny<0)return [.23,.37,.45]
      const k=(y>.46?1.26:y>.23?1:.64)*(1+.17*x)
      return [k,k,k]
    })
  }
  facets(shard,(y,ny,x)=>y>.66?[1.6,1.3,1.24]:x<0?[.15,.55,1.05]:[.18,1,.85])
  const instances=[[],[],[]]
  const tmp=new T.Object3D()
  function prop(kind,n,h,size,color,tilt=0) {
    tmp.position.copy(n).multiplyScalar(R+h)
    tmp.quaternion.setFromUnitVectors(up,n)
    tmp.rotateY(rand()*6.28)
    tmp.rotateZ(tilt)
    tmp.scale.copy(size)
    tmp.updateMatrix()
    instances[kind].push([tmp.matrix.clone(),new T.Color(color).multiplyScalar(.82+rand()*.36)])
  }
  const home=front(-.19,.28), enemy=front(.45,.46)
  const features=lunar?[]:harvestSites(c,height)
  const amount=lunar?({metal:0,gas:0,asteroid:690}[c.moon]??320):
    ({tropic:2200,lava:540,desert:350}[c.biome]??1650)
  for(let i=0;i<amount;i++) {
    const n=V(rand()*2-1,rand()*2-1,rand()*2-1).normalize()
    const {x,y,z}=n
    const h=height(x,y,z)
    if(z>.86 && x>-.06 && x<.19 && y>.15 && y<.42)continue
    if(c.seed&&points.some(p=>n.distanceToSquared(front(...p))<.007))continue
    if(h<.055||n.distanceTo(home)<.228||n.distanceTo(enemy)<.18)continue
    const stone=h>.207 || c.biome==='lava'||c.biome==='desert'||rand()<.18
    const count=stone?4:5+rand()*12
    const pineColor=c.temperature<22?'#43889d':rand()<.52?'#145846':'#307947'
    for(let j=0;j<count;j++){
      const offset=stone?.047:.065
      const d=n.clone().addScaledVector(V(rand()-.5,rand()-.5,rand()-.5),offset*2).normalize()
      if(features.some(p=>d.distanceToSquared(p)<.0036))continue
      const v=height(d.x,d.y,d.z)
      if(v<.047)continue
      if(stone || lunar) {
        const s=(.055+rand()*.16)*(v>.26?1.86:1)
        const tone=c.biome==='lava'&&!lunar?'#402834':v>.45?'#e4f2ff':v>.23?'#81899c':'#928e80'
        prop(0,d,v-.025,V(s*1.22,s*(.72+rand()),s),tone,rand()*.65-.325)
      } else if(v<.215){
        const s=.155+rand()*.29
        prop(1,d,v-.026,V(s*.82,s,s*.82),c.temperature<22&&s>.34?'#b7dfe3':pineColor)
      }
    }
  }
  for(const p of points){
    const n=front(...p)
    for(let i=0;i<8;i++){
      const d=n.clone().addScaledVector(V(rand()-.5,rand()-.5,rand()-.5),.052).normalize()
      const h=height(d.x,d.y,d.z)
      if(h<=0)continue
      const s=.26+rand()*.3
      prop(2,d,h-.05,V(s,s,s),i%2?'#6cffff':'#19f4ee',rand()*.72)
      prop(0,d,h-.035,V(.14,.11,.14),'#366064')
    }
  }
  const scenery=landscape(group)
  instances.forEach((list,k)=>{
    const mat=new T.MeshStandardMaterial({roughness:1,vertexColors:k!==0,emissive:k===2?0x005987:0})
    scenery.add(list,[rock,pine,shard][k],mat,k===1?distantPine:null)
  })
  group.userData.prepare=scenery.update
  // Integrate an atmosphere along each camera ray using its closest approach.
  const glow=new T.Mesh(new T.SphereGeometry(12,48,32),new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,side:T.BackSide,
    vertexShader:`varying vec3 eye; varying vec3 center;
      void main(){vec4 v=modelViewMatrix*vec4(position,1.);eye=v.xyz;center=modelViewMatrix[3].xyz;gl_Position=projectionMatrix*v;}`,
    fragmentShader:`varying vec3 eye; varying vec3 center;
      void main(){
        float d=length(cross(normalize(eye),center))-10.14;
        vec3 c=vec3(.06,.32,.55)*exp(-abs(d)*3.1)+vec3(.30,.52,.62)*exp(-abs(d)*18.);
        gl_FragColor=vec4(c, .9*(1.-smoothstep(.3,1.7,abs(d))));
      }`
  }))
  if((!lunar&&c.biome==='lava')||(lunar&&c.moon==='gas')){
    glow.material.fragmentShader=glow.material.fragmentShader
      .replace('vec3(.06,.32,.55)','vec3(.65,.12,.02)').replace('vec3(.30,.52,.62)','vec3(.9,.38,.12)')
  }
  glow.renderOrder=1
  group.add(glow)
  return group
}

export function sky(scene,renderer,engine) {
  const rand=randomStream(2011)
  const skyMat=new T.ShaderMaterial({
    depthWrite:false,
    vertexShader:`varying vec2 p;
    void main(){p=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`varying vec2 p;
      float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 q=p*vec2(4.,3.);
        float n=0., a=.5;
        for(int i=0;i<7;i++){n+=a*noise(q);q=mat2(1.6,1.2,-1.2,1.6)*q+8.8;a*=.56;}
        float k=exp(-abs(p.y-p.x*.48-.26+.4*(n-.5))*6.);
        vec3 c=vec3(.006,.069,.112)+vec3(.008,.142,.197)*n;
        c+=mix(vec3(.014,.32,.282),vec3(.05,.242,.4),p.x)*k*n*1.18;
        gl_FragColor=vec4(pow(c,vec3(2.15)),1.);
      }`
  })
  const nebula=new T.Mesh(new T.PlaneGeometry(2,2),skyMat)
  nebula.frustumCulled=false
  nebula.renderOrder=-5
  skyMat.toneMapped=false
  const skyTexture=new T.WebGLRenderTarget(1024,640)
  const skyScene=new T.Scene()
  skyScene.add(nebula)
  renderer.setRenderTarget(skyTexture)
  renderer.render(skyScene,new T.Camera())
  renderer.setRenderTarget(null)
  skyTexture.texture.colorSpace=T.SRGBColorSpace
  scene.background=skyTexture.texture
  for(let j=0;j<3;j++){
    const xyz=[],rgb=[]
    for(let i=0;i<2100/(1+j*4);i++){
      xyz.push(2*rand()-1,2*rand()-1,.999)
      const v=.28+rand()*.69
      rgb.push(v*.82,v*.95,v)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    const stars=new T.Points(g,new T.ShaderMaterial({
      transparent:true,vertexColors:true,depthWrite:false,
      vertexShader:`varying vec3 tint;void main(){tint=color;gl_PointSize=${[1.4,2.4,4.0][j].toFixed(1)};gl_Position=vec4(position,1.);}`,
      fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.-smoothstep(.08,.51,length(gl_PointCoord-.5)));}`
    }))
    stars.frustumCulled=false
    stars.renderOrder=-3
    scene.add(stars)
  }
  const moon=new T.Mesh(geometry(engine.mesh(2)),new T.MeshStandardMaterial({color:0x968caf}))
  moon.scale.setScalar(1.56)
  scene.add(moon)
  return moon
}
export function satelliteHeight(type,x,y,z){
  if(type==='gas')return .08
  if(type==='metal')return .09+.045*Math.round(Math.sin(x*11)*Math.cos(y*18)+Math.cos(z*11)*Math.sin(y*18))
  const craters=.105*Math.sin(13*x+7*y)*Math.cos(17*z+9*y)+.037*Math.sin(39*z-22*x)
  return type==='asteroid'?.157+craters*1.65:.124+craters
}
export function moonHeight(x,y,z){return satelliteHeight(activeMoon,x,y,z)}
