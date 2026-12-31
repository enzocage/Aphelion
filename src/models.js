import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {V,geometry,R} from './world.js'

export function models(engine, renderer){
  const shapes=[
    geometry(engine.mesh(4,[0,0,.62,0,.707,.14,.707,.8,.60,1,0,1])).rotateY(Math.PI*.25),
    geometry(engine.mesh(10,[0,0,.9,0,1,.15,1,.77,.89,1,0,1])),
    geometry(engine.mesh(6,[0,0,1,.05,.79,.65,0,1]))
  ]
  const material=new T.MeshStandardMaterial({vertexColors:true,transparent:true,metalness:.23,roughness:.55})
  const palette=[0x132036,0x405169,0xe3efff,0x018ed9,0x50ffff,0x061831,0xffac37]
  const colors=[palette,palette.map((c,i)=>i===3?0xff3216:i===4?0xff7339:i===2?0xffe6d7:c),palette.map((c,i)=>i===3?0x807367:i===4?0xffdb5e:c)]
  colors.push(palette.map((c,i)=>i===3?0x9942eb:i===4?0xf9a8ff:c))
  colors.push(palette.map((c,i)=>i===3?0x04a76f:i===4?0xb5ff8b:c))
  const profiles=[
    geometry(engine.mesh(8,[0,0,.78,0,1,.1,1,.86,.81,1,0,1])),
    geometry(engine.mesh(5,[0,0,.58,0,1,.14,.67,.49,.032,1,0,1])),
    geometry(engine.mesh(12,[.8,0,.96,0,1,.32,.94,.87,.86,1,.74,.98,.69,.71,.69,.22,.8,0])),
    geometry(engine.mesh(6,[0,0,1,.57,.83,.76,0,1]))
  ]
  // Reserved foliage and rock colors distinguish recoverable materials.
  const resources={
    20:[0x422a26,0x126544,0x48ae58,0x6e4927,0x8fe04b,0x104231,0xc0e95a],
    21:[0x414152,0x60627a,0x9494a7,0x8e6549,0xff8822,0x302937,0xffcf6e]
  }
  const cache = new Map()
  function make(kind,team=0){
    const id=kind+team*100
    if(!cache.has(id)){
      const data=engine.model(kind)
      const finishes=resources[kind]||colors[team]
      const parts=Array.from({length:6},()=>[])
      for(let i=0;i<data.length;i+=10){
        const [type,finish,x,y,z,w,h,d,yaw,tilt]=data.subarray(i,i+10)
        let g
        if(type>=10){
          const axis=V(w-x,h-y,d-z)
          const length=axis.length()
          const orient=new T.Quaternion().setFromUnitVectors(V(0,1,0),axis.normalize())
          g=profiles[type%10].clone().scale(yaw,length,tilt).applyQuaternion(orient).translate(x,y,z)
        }else g=shapes[type].clone().scale(w,h,d).rotateX(tilt).rotateY(yaw).translate(x,y,z)
        const color=new T.Color(finishes[finish]).multiplyScalar(finish===4?(resources[kind]?2:4.7):1)
        const attr=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
        for(let j=0;j<attr.count;j++)attr.setXYZ(j,color.r,color.g,color.b)
        g.setAttribute('color',attr)
        parts[Math.max(0,Math.floor(type/10)-1)].push(g)
      }
      cache.set(id,parts.filter(group=>group.length).map(group=>mergeGeometries(group)))
    }
    const pieces=cache.get(id).map(geo=>{
      const piece=new T.Mesh(geo,material)
      piece.renderOrder=2
      piece.castShadow=piece.receiveShadow=true
      return piece
    })
    if(pieces.length===1)return pieces[0]
    const robot=new T.Group()
    robot.add(...pieces)
    robot.userData.rig=pieces
    return robot
  }
  // Draw the same geometry to a transparent target for HUD thumbnails.
  function portrait(kind){
    const sc=new T.Scene()
    const cam=new T.OrthographicCamera(-1.6,1.6,1.2,-1.2,.1,30)
    cam.zoom=({7:.49,13:.78,15:.68,16:.68,17:.68,18:.8})[kind]??1
    cam.updateProjectionMatrix()
    const y=kind===7?1.48:kind===18?1.14:kind>4?.4:.54
    cam.position.set(4,4.7,7)
    if(kind===7)cam.position.set(2.5,4.35,7)
    cam.lookAt(0,y,0)
    const key=new T.DirectionalLight(0xffefd7,3.3)
    key.position.set(-2,6,4)
    const rim=new T.DirectionalLight(0x54b8ff,3.1)
    rim.position.set(1,2,-4)
    sc.add(make(kind),key,rim,new T.HemisphereLight(0xddecff,0xd4e7ff,1.8))
    const target=new T.WebGLRenderTarget(240,180,{samples:4})
    target.texture.colorSpace=T.SRGBColorSpace
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.render(sc,cam)
    const pixels=new Uint8Array(240*180*4)
    renderer.readRenderTargetPixels(target,0,0,240,180,pixels)
    renderer.setRenderTarget(null)
    target.dispose()
    const canvas=document.createElement('canvas')
    canvas.width=240;canvas.height=180
    const ctx=canvas.getContext('2d')
    for(let i=0;i<180;i++){
      ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer,i*960,960),240),0,179-i)
    }
    return canvas.toDataURL()
  }
  return {make,portrait}
}

export function position(obj,n,h,scale,angle){
  obj.quaternion.setFromUnitVectors(V(0,1,0),n)
  obj.rotateY(angle)
  obj.position.copy(n).multiplyScalar(R+Math.max(0,h))
  obj.scale.setScalar(scale)
}
