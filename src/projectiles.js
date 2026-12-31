import {BULLETS,FIRST,ROW,extra,SETTINGS,catalog} from './engine.js'
import {V} from './world.js'

// The overlay reads the same simulated shots in the live view and replay.
// Use the planet normal for altitude so long ballistic trails follow the globe.
export function drawProjectiles({s,ctx,v,planet,height}){
  if(s.length<BULLETS)return
  ctx.save()
  const known=new Set()
  for(let i=FIRST;i<FIRST+ROW*s[31];i+=ROW){
    if(s[i+28]!==planet)continue
    if(s[i+26])known.add(s[i+18])
    if(!s[extra(i)+7]||s[i+26])continue
    const n=V().fromArray(s,i+3)
    const p=v.project(n,Math.max(.03,height(...n.toArray()))+.10)
    if(!p.visible)continue
    ctx.strokeStyle='#ffae9299';ctx.fillStyle='#ff8b681f';ctx.lineWidth=1
    ctx.setLineDash([3,3])
    ctx.fillRect(p.x-8,p.y-8,16,16);ctx.strokeRect(p.x-8,p.y-8,16,16)
    ctx.setLineDash([])
  }
  ctx.globalCompositeOperation='lighter'
  ctx.lineCap='round'
  for(let i=BULLETS;i<BULLETS+2048*16;i+=16){
    if(!s[i]||s[i+2]!==planet)continue
    if(s[i+1]&&!known.has(s[i+15])&&!known.has(s[i+14]))continue
    const type=Math.abs(s[i]),impact=s[i]<0
    const a=V().fromArray(s,i+3),goal=V().fromArray(s,i+6)
    const color=s[i+1]?'#ff6027':type===8?'#d894ff':type===4?'#4b98ff':'#48dfff'
    const progress=impact?1:1-s[i+9]/s[i+10]
    if(type===9){
      const size=s[SETTINGS+4+planet]||(planet?280:600)
      const radius=s[i+12]/size*(1-Math.max(0,s[i+9]-.1)/.6)
      const x=V(Math.abs(a.y)>.9?1:0,Math.abs(a.y)>.9?0:1,0).cross(a).normalize()
      const y=a.clone().cross(x)
      ctx.globalAlpha=Math.min(.85,s[i+9]*2)
      ctx.strokeStyle=color;ctx.lineWidth=2.5
      ctx.beginPath()
      for(let j=0;j<=60;j++){
        const angle=Math.PI*j/30
        const n=a.clone().addScaledVector(x,radius*Math.cos(angle)).addScaledVector(y,radius*Math.sin(angle)).normalize()
        const p=v.project(n,Math.max(0,height(...n.toArray()))+.05)
        if(!p.visible||!j)ctx.moveTo(p.x,p.y)
        else ctx.lineTo(p.x,p.y)
      }
      ctx.stroke()
      continue
    }
    const from=catalog[s[i+11]]?.layer,to=s[i+13]?catalog[s[s[i+13]+1]]?.layer:0
    const elevation=l=>l===4?1.26:l===2?.62:.08
    const lift=t=>{
      if(type===4)return .02
      const base=elevation(from)*(1-t)+elevation(to)*t
      const crest=type===2||type===6?.64:type===3?.24:type===7?.49:0
      return base+4*crest*t*(1-t)
    }
    const p=v.project(a,Math.max(0,height(...a.toArray()))+lift(progress))
    if(!p.visible)continue
    const size=type===8?5:type===6||type===7?4:type===2?3:2
    ctx.strokeStyle=color;ctx.fillStyle=color
    if(impact){
      const f=Math.min(1,s[i+9]/.2)
      ctx.globalAlpha=.6*f
      ctx.lineWidth=1+3*f
      ctx.beginPath();ctx.arc(p.x,p.y,size*(6-4*f),0,2*Math.PI);ctx.stroke()
      ctx.globalAlpha=.17*f
      ctx.fill()
    }else{
      const tail=Math.min(progress,.07/s[i+10])
      const b=a.clone().lerp(goal,-tail/Math.max(.001,1-progress)).normalize()
      const q=v.project(b,Math.max(0,height(...b.toArray()))+lift(progress-tail))
      ctx.globalAlpha=.82;ctx.lineWidth=size
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()
      ctx.globalAlpha=.26;ctx.lineWidth=size*3;ctx.stroke()
      ctx.globalAlpha=.93;ctx.fillStyle='#efffff'
      ctx.beginPath();ctx.arc(p.x,p.y,size*.84,0,Math.PI*2);ctx.fill()
    }
  }
  ctx.restore()
}
