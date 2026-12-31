import * as T from 'three'
import {FIRST,ROW,catalog,extra,LIMIT,SERVICE} from './engine.js'
import {V,front,spots,moonHeight} from './world.js'
import {patrolRing} from './commands.js'
import {drawProjectiles} from './projectiles.js'
import {position} from './models.js'

export const vec=(s,i)=>V().fromArray(s,i+3)
export function actors(v,engine,art){
  const pool=new Map(),batches=new Map()
  // Unit geometry is shared per team and hull. Keep articulated walkers as
  // separate rigs, but submit all static hulls and selection rings in batches.
  function batch(key,source,matrix){
    let group=batches.get(key)
    if(!group){
      group=new T.InstancedMesh(source.geometry,source.material,LIMIT)
      group.count=0;group.frustumCulled=false
      group.castShadow=source.castShadow;group.receiveShadow=source.receiveShadow
      group.renderOrder=source.renderOrder
      group.instanceMatrix.setUsage(T.DynamicDrawUsage)
      v.globe.add(group);batches.set(key,group)
    }
    group.setMatrixAt(group.count++,matrix)
  }
  function symbol(p,unit,color,selected,alpha){
    ctx.save();ctx.translate(p.x,p.y);ctx.globalAlpha=alpha
    ctx.fillStyle=color;ctx.strokeStyle='#051528';ctx.lineWidth=2
    ctx.beginPath()
    if(unit.model===7||unit.layer===4){
      ctx.moveTo(0,-8);ctx.lineTo(7,0);ctx.lineTo(0,8);ctx.lineTo(-7,0)
    }else if(unit.layer===2){
      ctx.moveTo(0,-7);ctx.lineTo(7,5);ctx.lineTo(0,2);ctx.lineTo(-7,5)
    }else if(unit.layer===3){
      ctx.moveTo(-8,-3);ctx.lineTo(8,-3);ctx.lineTo(4,4);ctx.lineTo(-4,4)
    }else if(!unit.speed||unit.model===6)ctx.rect(-5,-5,10,10)
    else ctx.arc(0,0,5,0,Math.PI*2)
    ctx.closePath();ctx.stroke();ctx.fill()
    if(selected){ctx.strokeStyle='#f1ffff';ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.stroke()}
    ctx.restore()
  }
  const overlay=document.querySelector('#overlay')
  const ctx=overlay.getContext('2d')
  const fx=[]
  const ringMat=new T.MeshBasicMaterial({color:0x73faff,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(1,1.022,80),ringMat)
  ring.geometry.rotateX(-Math.PI/2)
  const ghostMat=ringMat.clone()
  ghostMat.opacity=.59
  let ghost=null
  let lastBlast=0,flash=0
  const projected=new Map()
  function line(a,b,color,w=1){
    ctx.strokeStyle=color;ctx.lineWidth=w
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
  }
  function dot(p,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill()
  }
  function circle(n,r,color,w=1,fill='transparent'){
    const u=n.clone().cross(V(0,1,0)).normalize(),b=u.clone().cross(n)
    ctx.beginPath()
    for(let i=0;i<=96;i++){
      const a=i/96*2*Math.PI
      const d=n.clone().addScaledVector(u,r*Math.sin(a)).addScaledVector(b,r*Math.cos(a)).normalize()
      const p=v.project(d,.19)
      if(!p.visible)return
      if(!i)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y)
    }
    ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();ctx.fillStyle=fill;ctx.fill()
  }
  function marker(p,color){
    if(!p.visible)return
    dot(p,5,'#041626')
    dot(p,4,color)
    dot(p,2,'#041626')
  }
  function trajectory(s,i,orders,height,time){
    const mode=s[i+17],focus=s[i+12]
    const color=mode===2||mode===4?'#8af5ae':mode===1||focus?'#ffbf57':'#78ebff'
    const goal=focus&&s[focus+26]?vec(s,focus):vec(s,i+3)
    const project=p=>v.project(p,Math.max(.05,height(p.x,p.y,p.z))+.045)
    let last=vec(s,i)
    function arc(to){
      const samples=Math.max(1,Math.ceil(last.distanceTo(to)*24))
      for(let j=1;j<=samples;j++){
        const p=project(last.clone().lerp(to,j/samples).normalize())
        if(p.visible)ctx.lineTo(p.x,p.y)
        else ctx.moveTo(p.x,p.y)
      }
      last=to
    }
    ctx.save()
    ctx.setLineDash([6,5]);ctx.lineDashOffset=-time*14
    ctx.strokeStyle=color;ctx.lineWidth=1.6
    const start=project(last)
    ctx.beginPath();ctx.moveTo(start.x,start.y)
    const path=orders&&engine.route(i)
    if(path){
      for(let j=0;j<path.length;j+=3)arc(V().fromArray(path,j))
    }else if(!orders&&s[i+29]**2+s[i+30]**2+s[i+31]**2>.9)arc(vec(s,i+26))
    arc(goal)
    ctx.stroke();marker(project(goal),color)
    const queue=orders?.get(i)
    if(mode===2||mode===4||queue?.length){
      ctx.beginPath()
      const a=project(goal)
      ctx.moveTo(a.x,a.y)
      ctx.setLineDash([2,5]);ctx.globalAlpha=.72
      const points=mode===4?[...patrolRing(vec(s,i+32),goal,8).slice(1),goal]:
        mode===2?[vec(s,i+32)]:queue.map(o=>o.n)
      for(const to of points){arc(to)}
      ctx.stroke()
      for(const to of points)marker(project(to),color)
    }
    ctx.restore()
  }
  function render(s,ui,dt,now){
    const {planet,selection,landing,drag,preview}=ui
    const height=planet?moonHeight:engine.height
    const w=innerWidth,h=innerHeight
    if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
    ctx.clearRect(0,0,w,h)
    projected.clear()
    const seen=new Set()
    for(const group of batches.values())group.count=0
    const time=now/1000
    const scaled=h*.5*v.camera.projectionMatrix.elements[5]/(v.camera.position.z-10)
    const strategic=landing||overlay.hidden?0:v.tacticalBlend()
    art.opacity(1-strategic)
    ringMat.opacity=.9*(1-strategic)
    if(!landing&&s[26]!==lastBlast){lastBlast=s[26];flash=s[26]?1:0}
    if(flash>0&&s[23]===planet){
      flash-=dt*.62
      const epicenter=V().fromArray(s,27)
      circle(epicenter,.31*(1-flash),"#ffe797",5,"rgba(255,157,24,"+Math.max(0,flash)+")")
    }
    if(landing){
      const base=front(-.196,.29)
      ctx.setLineDash([9,7])
      if(!ui.anywhere)circle(base,.218,'#cdffffd9',2,'#00d8f51e')
      ctx.setLineDash([])
      const n=vec(s,FIRST)
      circle(n,.096,'#7cffff',2,'#03edff14')
      ctx.setLineDash([21,8])
      ctx.lineDashOffset=-time*20
      circle(n,.105,'#ffffffcd',3)
      ctx.setLineDash([])
    }
    if(!planet&&ui.thermal&&ui.build===137)for(const site of ui.thermal)circle(site,.038,'#ffc251',2,'#ffb23455')
    if(ui.build===133||ui.build===134){
      for(const xy of spots)circle(front(...xy),.035,'#8effff',2)
    }
    if(ghost)ghost.visible=false
    if(preview){
      if(!ghost || ghost.userData.model!==catalog[ui.build].model){
        if(ghost)v.globe.remove(ghost)
        ghost=art.make(catalog[ui.build].model)
        ghost.userData.model=catalog[ui.build].model
        ghost.traverse(m=>{if(m.isMesh)m.material=ghostMat})
        v.globe.add(ghost)
      }
      ghost.visible=true
      ghostMat.color.set(preview.code?0xff5944:0x44fff5)
      position(ghost,preview.n,height(...preview.n.toArray()),catalog[ui.build].scale,.33)
    }
    for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW){
      const wreck=s[i]<=0
      if((wreck&&!s[i+27])||s[i+28]!==planet||s[i+32]>0)continue
      const k=s[i+1],unit=catalog[k],team=s[i+2]
      const tint=team===3&&ui.allied?4:team
      const color=['#56edff','#ff604c','#ffde8d','#dd89ff','#80ffa2'][tint]
      if(team && (!s[i+26]||landing))continue
      const id=[s[i+18],k,tint].join('-')
      const n=vec(s,i),prev=pool.get(id)?.userData.direction
      if(prev&&ui.smooth&&n.distanceToSquared(prev)<.01)n.lerp(prev,Math.exp(-dt*24)).normalize()
      const ground=height(n.x,n.y,n.z)
      const elev=Math.max(.016,ground)+(unit.layer===4?1.26:unit.layer===2?.62:0)
      const size=s[i+16]*(unit.model===7?.844:1),heightAtCenter=elev+size*.62
      const p=v.project(n,heightAtCenter)
      if(team&&s[i+26]===1){
        if(p.visible){dot(p,7,'#210b0b');dot(p,5,color);projected.set(i,{...p,r:10,height:heightAtCenter})}
        continue
      }
      if(strategic===1){
        if(p.visible){
          projected.set(i,{...p,r:10,height:heightAtCenter})
          if(selection.has(i)&&s[i+9])trajectory(s,i,ui.orders,height,time)
          if(!unit.feature&&!wreck)symbol(p,unit,color,selection.has(i),1)
        }
        continue
      }
      seen.add(id)
      if(!pool.has(id)){
        const mesh=art.make(unit.model,tint)
        mesh.add(ring.clone())
        pool.set(id,mesh)
        if(!mesh.isMesh)v.globe.add(mesh)
      }
      const obj=pool.get(id)
      obj.userData.direction=n
      const mark=obj.children.at(-1)
      mark.renderOrder=3
      mark.visible=selection.has(i)&&!landing&&!wreck&&!overlay.hidden
      mark.position.y=.125
      mark.scale.setScalar(unit.model===7?1.91:1.19)
      position(obj,n,elev,size,s[i+19])
      if(obj.userData.rig){
        const rig=obj.userData.rig
        const go=s[i+9]&&!wreck
        const phase=go?s[0]*7:0
        for(let l=1;l<=4;l++){
          const a=phase+((l===1||l===4)?0:Math.PI)
          const leg=rig[l]
          leg.position.set(0,go?Math.max(0,Math.sin(a))*.18:0,go?Math.cos(a)*.14:0)
          leg.rotation.x=go?Math.cos(a)*.055:0
        }
        rig[0].position.y=go?.035*Math.cos(phase*2):0
        rig[5].position.y=rig[0].position.y
        rig[5].position.z=.037*Math.sin(s[0]*3)
      }
      if(wreck){obj.scale.y*=.14;obj.scale.x*=.8}
      else if(s[i+11]<1){obj.scale.y*=.14+.86*s[i+11]}
      if(obj.isMesh){
        obj.updateMatrix()
        batch(unit.model+tint*100,obj,obj.matrix)
        if(mark.visible){
          mark.updateMatrix()
          batch('rings',mark,mark.matrixWorld.multiplyMatrices(obj.matrix,mark.matrix))
        }
      }
      if(!p.visible)continue
      const r=T.MathUtils.lerp(Math.max(11,size*scaled*(unit.model===7?1.35:.73)),10,strategic)
      projected.set(i,{...p,r,height:heightAtCenter})
      if(!wreck && !landing){
        ctx.globalAlpha=1-strategic
        if(unit.layer===4)line(p,v.project(n,ground),'#aaffff88')
        if(s[i+11]<1||selection.has(i)||s[i]<s[i+15]||team&&!unit.feature){
          const width=Math.min(67,Math.max(21,r*1.35)),x=p.x-width/2,y=p.y-r-8
          ctx.fillStyle='#061017dd';ctx.fillRect(x-1,y-1,width+2,5)
          ctx.fillStyle=s[i+11]<1?'#ffc954':color
          ctx.fillRect(x,y,width*(s[i+11]<1?s[i+11]:s[i]/s[i+15]),3)
        }
        if(s[extra(i)+4]>0){
          ctx.fillStyle='#ffbc52'
          ctx.fillRect(p.x-22,p.y+12,44*Math.min(1,s[extra(i)+4]/s[i]),4)
        }
        if(s[i+13]!==obj.userData.shots&&s[i+13]>0&&s[extra(i)+6]===0)fx.push({source:i,i:s[i+14],ttl:.21,color:team?'#ff6926':'#68efff'})
        obj.userData.shots=s[i+13]
        ctx.globalAlpha=1
        if(strategic&&!unit.feature)symbol(p,unit,color,selection.has(i),strategic)
        if(selection.has(i)&&s[i+9])trajectory(s,i,ui.orders,height,time)
        if(selection.has(i)&&s[i+17]===3){
          const q=v.project(vec(s,i+3),.12)
          if(q.visible){
            line({x:q.x-5,y:q.y-5},{x:q.x+5,y:q.y+5},'#ff9457',2)
            line({x:q.x+5,y:q.y-5},{x:q.x-5,y:q.y+5},'#ff9457',2)
          }
        }
        const area=SERVICE+(i-FIRST)/ROW*6
        if(selection.has(i)&&s[area]){
          const center=V().fromArray(s,area+1),r=s[area+4]
          const axis=Math.abs(center.y)<.98?V(0,1,0):V(1,0,0)
          const edge=center.clone().applyAxisAngle(axis.cross(center).normalize(),2*Math.asin(Math.min(1,r/2)))
          let prev
          for(const d of [...patrolRing(center,edge,64),edge]){
            const q=v.project(d,.13)
            if(prev?.visible&&q.visible)line(prev,q,'#aaffbf99')
            prev=q
          }
        }
      }
    }
    for(const group of batches.values()){
      group.visible=group.count>0
      if(!group.visible)continue
      group.instanceMatrix.clearUpdateRanges()
      group.instanceMatrix.addUpdateRange(0,group.count*16)
      group.instanceMatrix.needsUpdate=true
    }
    for(const [id,obj] of pool)if(!seen.has(id)){if(obj.parent)v.globe.remove(obj);pool.delete(id)}
    for(let j=fx.length-1;j>=0;j--){
      const f=fx[j],a=projected.get(f.source),b=projected.get(f.i)
      f.ttl-=dt
      if(!a||!b||f.ttl<0){fx.splice(j,1);continue}
      ctx.shadowBlur=14;ctx.shadowColor=f.color
      line(a,b,f.color,3);line(a,b,'#fff',1);dot(b,6,'#ffe9ae')
      ctx.shadowBlur=0
    }
    drawProjectiles({s,ctx,v,planet,height})
    if(drag?.box){
      ctx.fillStyle='#4acbf533';ctx.strokeStyle='#75e6ff'
      ctx.fillRect(drag.x,drag.y,drag.dx,drag.dy)
      ctx.strokeRect(drag.x,drag.y,drag.dx,drag.dy)
    }
    if(drag?.area){
      const {center,edge}=drag.area
      const color=ui.mode===18?'#8af5ae':'#ffbf57'
      let prev
      for(const n of [...patrolRing(center,edge,72),edge]){
        const p=v.project(n,Math.max(.05,height(n.x,n.y,n.z))+.045)
        if(prev?.visible&&p.visible)line(prev,p,color,2)
        prev=p
      }
      marker(v.project(center,.14),color)
    }else if(drag?.slots?.size){
      let prev
      for(const point of drag.slots.values()){
        const p=v.project(point,Math.max(.05,height(point.x,point.y,point.z))+.045)
        if(prev&&prev.visible&&p.visible)line(prev,p,'#8efaffad',2)
        marker(p,'#cfffff');prev=p
      }
    }else if(drag?.formation)line(drag,{x:drag.x+drag.dx,y:drag.y+drag.dy},'#aaffff',3)
    return strategic===1&&!preview
  }
  function hit(x,y){
    let best=null,dist=Infinity
    for(const [i,p] of projected){
      const d=Math.hypot(p.x-x,p.y-y)
      if(d<dist&&d<=p.r*1.16){best=i;dist=d}
    }
    return best
  }
  return {render,hit,projected}
}
