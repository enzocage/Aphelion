import {Box3,Frustum,InstancedBufferAttribute,InstancedMesh,Matrix4,Sphere,Vector3,DynamicDrawUsage} from 'three'

// Partition scenery once, then compact the visible cells into a single draw
// per shape and level of detail. With a fixed camera no matrices are copied.
function cellsFor(instances){
  const grid=new Map()
  const position=new Vector3()
  for(const instance of instances){
    position.setFromMatrixPosition(instance[0])
    const key=Math.floor(position.x)+32*Math.floor(position.y)+1024*Math.floor(position.z)
    let cell=grid.get(key)
    if(!cell){
      cell={bounds:new Box3(),items:[]}
      grid.set(key,cell)
    }
    cell.items.push(instance)
    cell.bounds.expandByPoint(position)
  }
  return Array.from(grid.values(),({bounds,items})=>{
    const matrices=new Float32Array(items.length*16),colors=new Float32Array(items.length*3)
    items.forEach(([matrix,color],i)=>{
      matrix.toArray(matrices,16*i)
      color.toArray(colors,3*i)
    })
    const sphere=bounds.getBoundingSphere(new Sphere())
    // Allow room for the props themselves and their shadows at the edge.
    sphere.radius+=1
    return {sphere,matrices,colors,count:items.length,level:-1}
  })
}

function batch(group,geometry,material,count){
  const mesh=new InstancedMesh(geometry,material,count)
  mesh.count=0
  mesh.visible=false
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.instanceColor=new InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
  group.add(mesh)
  return mesh
}

function upload(mesh){
  mesh.visible=mesh.count>0
  if(!mesh.visible)return
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,mesh.count*attr.itemSize)
    attr.needsUpdate=true
  }
}

export function landscape(group){
  const clip=new Matrix4(),frustum=new Frustum(),eye=new Vector3()
  const families=[]
  function add(list,geometry,material,simplified){
    const layers=[batch(group,geometry,material,list.length)]
    if(simplified)layers.push(batch(group,simplified,material,list.length))
    families.push({cells:cellsFor(list),layers})
  }
  function update(camera,pose){
    // Work in planet-local coordinates so the terrain can remain immutable.
    clip.makeRotationFromQuaternion(pose)
    eye.set(clip.elements[2],clip.elements[6],clip.elements[10])
    clip.premultiply(camera.matrixWorldInverse).premultiply(camera.projectionMatrix)
    frustum.setFromProjectionMatrix(clip)
    const z=camera.position.z
    // Tangent to radius 10, with allowance for the tree tops on the horizon.
    const horizon=100/z-3.5*Math.sqrt(1-100/(z*z))
    for(const {cells,layers} of families){
      let changed=false
      for(const cell of cells){
        const {sphere}=cell
        const depth=sphere.center.dot(eye)
        const visible=depth+sphere.radius>horizon&&frustum.intersectsSphere(sphere)
        const level=!visible?-1:layers.length>1&&z-depth>15?1:0
        if(cell.level!==level){cell.level=level;changed=true}
      }
      if(!changed)continue
      for(const mesh of layers)mesh.count=0
      for(const {level,matrices,colors,count} of cells){
        if(level<0)continue
        const mesh=layers[level]
        mesh.instanceMatrix.array.set(matrices,mesh.count*16)
        mesh.instanceColor.array.set(colors,mesh.count*3)
        mesh.count+=count
      }
      for(const mesh of layers)upload(mesh)
    }
  }
  return {add,update}
}
