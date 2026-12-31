import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Matrix4,Quaternion,Color,MeshStandardMaterial} from 'three'
import {loadEngine} from '../src/engine.js'
import {surfaceCamera} from '../src/camera.js'
import {defaultSystem} from '../src/systems.js'
import {models} from '../src/models.js'
import {geometry,terrainData,front,V} from '../src/world.js'
import {landscape} from '../src/landscape.js'

const wasm=readFileSync(new URL('../public/game.wasm',import.meta.url))
const engine=await loadEngine(wasm)

test('adaptive Blood terrain has no holes, doubled faces or inward triangles',()=>{
  for(const params of [defaultSystem,{seed:62,water:27,height:17,scale:100},
    {seed:3258,water:36,height:10,scale:70},{seed:1305,water:0,height:19,scale:100}]){
    const data=engine.surface(params)
    assert.ok(data.length>=5120*9&&data.length<20480*9)
    assert.equal(data.length%9,0)
    const edges=new Map()
    const key=p=>[p.x,p.y,p.z].join(',')
    for(let i=0;i<data.length;i+=9){
      const a=V().fromArray(data,i),b=V().fromArray(data,i+3),c=V().fromArray(data,i+6)
      const normal=b.clone().sub(a).cross(c.clone().sub(a))
      assert.ok(normal.dot(a)>0)
      for(const p of [a,b,c])assert.ok(Math.abs(p.length()-1)<1e-6)
      const ids=[a,b,c].map(key)
      for(let j=0;j<3;j++){
        const pair=[ids[j],ids[(j+1)%3]].sort().join('/')
        edges.set(pair,(edges.get(pair)??0)+1)
      }
    }
    assert.ok([...edges.values()].every(count=>count===2))
    const {seed,water,height,scale}=params
    const sample=(x,y,z)=>engine.sample(x,y,z,seed,water,height,scale)
    const {colors}=terrainData(data,{...defaultSystem,...params},false,sample)
    for(let i=0;i<colors.length;i+=9)for(let k=0;k<6;k++)assert.equal(colors[i+k],colors[i+k+3])
  }
})

test('Bloodshot hulls and landscape meshes have finite, non-degenerate triangles',()=>{
  for(let id=0;id<=10;id++){
    const data=engine.shape(id)
    assert.ok(data.length>0&&data.length%9===0)
    for(let i=0;i<data.length;i+=9){
      const a=V().fromArray(data,i),b=V().fromArray(data,i+3),c=V().fromArray(data,i+6)
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-12)
    }
  }
  assert.throws(()=>engine.shape(999))
  const art=models(engine)
  const walker=art.make(7)
  const rig=walker.userData.rig
  assert.equal(rig.length,6)
  assert.ok(rig.every(piece=>piece.geometry.attributes.normal.array.every(Number.isFinite)))
  assert.ok(rig.reduce((n,part)=>n+part.geometry.attributes.position.count/3,0)<3000)
})

test('scenery follows the camera, retaining the right tint and geometry at each distance',()=>{
  const group=new Group(),pose=new Quaternion()
  const orbit=surfaceCamera(pose)
  const scenery=landscape(group)
  const frontColor=new Color('blue'),backColor=new Color('red')
  const near=geometry(engine.shape(8)),distant=geometry(engine.shape(9))
  scenery.add([
    [new Matrix4().makeTranslation(0,0,10),frontColor],
    [new Matrix4().makeTranslation(0,0,-10),backColor]
  ],near,new MeshStandardMaterial(),distant)
  orbit.resize(1280,800,74,622)
  function check(shape,color){
    scenery.update(orbit.camera,pose)
    const visible=group.children.filter(c=>c.visible)
    assert.equal(visible.length,1)
    const [mesh]=visible
    const {index,drawRange,attributes}=mesh.geometry
    assert.equal(drawRange.count,shape.attributes.position.count)
    const tint=new Color()
    for(let i=0;i<drawRange.count;i++){
      const vertex=index.getX(i)
      tint.fromBufferAttribute(attributes.color,vertex)
      assert.ok(tint.equals(color))
      const expected=V().fromBufferAttribute(shape.attributes.position,i)
      expected.z+=color===frontColor?10:-10
      assert.ok(V().fromBufferAttribute(attributes.position,vertex).distanceTo(expected)<1e-5)
    }
    const version=index.version
    scenery.update(orbit.camera,pose)
    assert.equal(index.version,version)
  }
  check(distant,frontColor)
  orbit.zoomBy(-100)
  orbit.advance(1)
  check(near,frontColor)
  orbit.focus(V(0,0,-1))
  orbit.advance(1)
  check(near,backColor)
  orbit.focus(front(.8,.6))
  orbit.advance(1)
  scenery.update(orbit.camera,pose)
  assert.equal(group.children.some(mesh=>mesh.visible),false)
})
