import {test} from 'node:test'
import assert from 'node:assert/strict'
import {formation,patrolRing} from '../src/commands.js'
import {front,V} from '../src/world.js'
import {ROW,catalog} from '../src/engine.js'

function group(){
  const units=[0,ROW,2*ROW,3*ROW,4*ROW,5*ROW]
  const s=new Float32Array(units.length*ROW)
  units.forEach((i,j)=>{
    const k=[267,286,286,265,270,265][j]
    s[i+1]=k;s[i+16]=catalog[k].scale
    s.set(front((j-2.5)*.055,-.25).toArray(),i+3)
  })
  return {s,units}
}
test('A mixed group puts armor in front, with distinct positions and one speed',()=>{
  const {s,units}=group()
  const {slots,limit}=formation(s,units,front(0,.15))
  assert.equal(limit,10)
  assert.ok(slots.get(ROW).y>slots.get(0).y)
  for(const [a,p] of slots){
    assert.ok(Math.abs(p.length()-1)<1e-6)
    for(const [b,q] of slots)if(a!==b)assert.ok(p.distanceTo(q)>.04)
  }
})
test('Dragging in either direction preserves lateral order and arc spacing',()=>{
  const {s,units}=group()
  const a=front(-.45,.17),b=front(.45,.17)
  const {slots}=formation(s,units,b,a)
  const reverse=formation(s,units.slice().reverse(),a,b).slots
  for(const [j,i] of units.entries()){
    const p=slots.get(i)
    assert.ok(p.distanceTo(reverse.get(i))<1e-6)
    if(j)assert.ok(Math.abs(p.angleTo(slots.get(units[j-1]))-a.angleTo(b)/5)<1e-6)
  }
})
test('A circular patrol can straddle the north pole',()=>{
  const axis=V(0,1,0),edge=front(0,.99)
  const ring=patrolRing(axis,edge,8)
  for(const p of ring)assert.ok(Math.abs(p.dot(axis)-.99)<1e-6)
  assert.ok(ring[4].z<0)
})
