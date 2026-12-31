import {Box3,BufferAttribute,BufferGeometry,Frustum,Matrix3,Matrix4,Mesh,Sphere,Vector3,DynamicDrawUsage} from 'three'

// Group static props in a local grid. Both representations of each cell
// occupy contiguous ranges, so the camera only has to change the index list.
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
  return [...grid.values()]
}

function bake(cells,count,shapes){
  const geometry=new BufferGeometry()
  const vertices=shapes.map(g=>g.attributes.position.count)
  const length=count*vertices.reduce((a,b)=>a+b)
  const positions=new BufferAttribute(new Float32Array(length*3),3)
  const normals=new BufferAttribute(new Int16Array(length*3),3,true)
  const colors=new BufferAttribute(new Float32Array(length*3),3)
  const normalMatrix=new Matrix3(),point=new Vector3()
  const ranges=[]
  let offset=0
  for(const {items,bounds} of cells){
    const sphere=bounds.getBoundingSphere(new Sphere())
    // Allow room for the props themselves and their shadows at the edge.
    sphere.radius+=1
    const levels=[]
    for(const shape of shapes){
      const {position,normal,color}=shape.attributes
      levels.push({start:offset,end:offset+items.length*position.count})
      for(const [matrix,tint] of items){
        normalMatrix.getNormalMatrix(matrix)
        for(let i=0;i<position.count;i++,offset++){
          point.fromBufferAttribute(position,i).applyMatrix4(matrix)
          positions.setXYZ(offset,point.x,point.y,point.z)
          point.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
          normals.setXYZ(offset,point.x,point.y,point.z)
          if(color)colors.setXYZ(offset,tint.r*color.getX(i),tint.g*color.getY(i),tint.b*color.getZ(i))
          else colors.setXYZ(offset,tint.r,tint.g,tint.b)
        }
      }
    }
    ranges.push({sphere,levels,level:-1})
  }
  geometry.setAttribute('position',positions)
  geometry.setAttribute('normal',normals)
  geometry.setAttribute('color',colors)
  const Index=length>=65535?Uint32Array:Uint16Array
  geometry.setIndex(new BufferAttribute(new Index(count*Math.max(...vertices)),1).setUsage(DynamicDrawUsage))
  return {geometry,ranges}
}

export function landscape(group){
  const clip=new Matrix4(),frustum=new Frustum(),eye=new Vector3()
  const families=[]
  function add(list,geometry,material,simplified){
    const shapes=simplified?[geometry,simplified]:[geometry]
    if(!list.length)return
    const {geometry:merged,ranges}=bake(cellsFor(list),list.length,shapes)
    material.vertexColors=true
    const mesh=new Mesh(merged,material)
    mesh.visible=false
    mesh.frustumCulled=false
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    families.push({mesh,ranges})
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
    for(const {mesh,ranges} of families){
      let changed=false
      for(const cell of ranges){
        const {sphere}=cell
        const depth=sphere.center.dot(eye)
        const visible=depth+sphere.radius>horizon&&frustum.intersectsSphere(sphere)
        const level=!visible?-1:cell.levels.length>1&&z-depth>15?1:0
        if(cell.level!==level){cell.level=level;changed=true}
      }
      if(!changed)continue
      const {index}=mesh.geometry
      let count=0
      for(const {level,levels} of ranges){
        if(level<0)continue
        const {start,end}=levels[level]
        for(let i=start;i<end;i++)index.array[count++]=i
      }
      mesh.visible=count>0
      mesh.geometry.setDrawRange(0,count)
      if(!mesh.visible)continue
      index.clearUpdateRanges()
      index.addUpdateRange(0,count)
      index.needsUpdate=true
    }
  }
  return {add,update}
}
