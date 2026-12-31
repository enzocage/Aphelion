import test from 'node:test'
import assert from 'node:assert/strict'
import {placeLabels} from '../src/overview.js'

test('planet labels respect the edges and other bodies in a short landscape window',()=>{
  const targets=[
    {x:497,y:155,r:30,half:41},
    {x:522,y:88,r:18,half:41}
  ]
  const sun={x:338,y:216,r:35}
  placeLabels(targets,sun,844,57,276)
  for(const {labelX:x,labelY:y,half} of targets){
    assert.ok(x-half>0&&x+half<844)
    assert.ok(y-19>57&&y+19<276)
    for(const body of [sun,...targets]){
      const dx=Math.max(0,Math.abs(body.x-x)-half)
      const dy=Math.max(0,Math.abs(body.y-y)-19)
      assert.ok(Math.hypot(dx,dy)>body.r)
    }
  }
  const [a,b]=targets
  assert.ok(Math.abs(a.labelY-b.labelY)>38||Math.abs(a.labelX-b.labelX)>a.half+b.half)
})
