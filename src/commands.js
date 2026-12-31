import {catalog,MODS} from './engine.js'
import {V} from './world.js'

export const modes=[
  [3,'G','Marsch','move','Bis zum Ziel weiterfahren und unterwegs feuern'],
  [17,'R','Angriff','swords','Feinde in Reichweite bekämpfen, dann weitermarschieren'],
  [18,'P','Patrouille','repeat','Zwischen Start und Ziel pendeln und Feinde bekämpfen'],
  [6,'D','Reparatur','plus','Beschädigte Einheiten reparieren und Baustellen fertigstellen'],
  [7,'E','Verwerten','trash-2','Wracks im ausgewählten Gebiet verwerten'],
  [23,'U','Übernahme','scan-line','Gegnerische Einheit übernehmen'],
  [25,'B','Impuls','zap','Manuelle Commander-Waffe · 6.000 Energie'],
  [4,'S','Stopp','octagon','Anhalten und Folgeaufträge löschen']
]

// Resolve destinations in the tangent plane at the target. Preserve lateral
// order within each rank so that neighbours need not cross to reach the line.
export function formation(s,units,end,start=null){
  const count=units.length
  const slots=new Map()
  if(count<=1){
    if(count)slots.set(units[0],end)
    return {slots,limit:0}
  }
  const specs=i=>catalog[s[i+1]]
  const limit=Math.min(...units.map(i=>specs(i).speed*(s[MODS+6*s[i+1]+3]||1)))
  const positions=new Map(units.map(i=>[i,V().fromArray(s,i+3)]))
  const bySide=axis=>(a,b)=>positions.get(a).dot(axis)-positions.get(b).dot(axis)
  if(start&&start.distanceTo(end)>.001){
    const axis=end.clone().sub(start).normalize()
    const angle=start.angleTo(end)
    const tangent=axis.clone().projectOnPlane(start).normalize()
    units.slice().sort(bySide(axis)).forEach((i,j)=>{
      const theta=angle*j/(count-1)
      slots.set(i,start.clone().multiplyScalar(Math.cos(theta)).addScaledVector(tangent,Math.sin(theta)).normalize())
    })
  }else{
    const center=V()
    for(const p of positions.values())center.add(p)
    const forward=center.negate().projectOnPlane(end)
    if(forward.lengthSq()<1e-8)forward.copy(Math.abs(end.y)<.9?V(0,1,0):V(1,0,0)).projectOnPlane(end)
    forward.normalize()
    const side=forward.clone().cross(end)
    const spacing=Math.max(.044,...units.map(i=>s[i+16]*.20+.008))
    const columns=Math.ceil(Math.sqrt(count*1.5)),rows=Math.ceil(count/columns)
    const priority=i=>!specs(i).dps?3:specs(i).reach>120?2:specs(i).hp>=200?0:1
    const sorted=units.slice().sort((a,b)=>priority(a)-priority(b)||bySide(side)(a,b))
    for(let row=0;row<rows;row++){
      const rank=sorted.slice(row*columns,(row+1)*columns).sort(bySide(side))
      rank.forEach((i,j)=>slots.set(i,end.clone()
        .addScaledVector(forward,spacing*((rows-1)/2-row))
        .addScaledVector(side,spacing*(j-(rank.length-1)/2)).normalize()))
    }
  }
  return {slots,limit}
}

// A small circle on the sphere, with evenly spaced starting points.
export function patrolRing(center,edge,count){
  return Array.from({length:count},(_,j)=>edge.clone().applyAxisAngle(center,j*2*Math.PI/count).normalize())
}
