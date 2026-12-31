import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRun,restoreRun,advance,galaxy} from '../src/campaign.js'

test('Galaxy generation is seeded, bidirectional and connects both strongholds',()=>{
  assert.deepEqual(galaxy(29),galaxy(29))
  assert.notDeepEqual(galaxy(29),galaxy(28))
  for(let seed=0;seed<100;seed++){
    const {stars}=galaxy(seed)
    const reachable=new Set([0])
    for(const id of reachable){
      for(const to of stars[id].neighbors){
        assert.ok(stars[to].neighbors.includes(id))
        reachable.add(to)
      }
    }
    assert.equal(reachable.size,stars.length)
    assert.equal(stars.filter(s=>s.boss).length,2)
  }
})

test('Only adjacent explored systems can launch. Saves keep rewards, losses are terminal',()=>{
  let run=createRun(123)
  assert.ok(advance(run,'equip','armor'))
  assert.ok(!advance(run,'scout',9))
  assert.ok(!advance(run,'launch',1))
  assert.ok(advance(run,'scout',1))
  const battle=advance(run,'launch',1)
  assert.ok(battle.locked.includes(220)&&!battle.locked.includes(219))
  run=restoreRun(JSON.stringify(run))
  const retry=advance(run,'retry')
  assert.notEqual(battle.id,retry.id)
  assert.equal(battle.seed,retry.seed)
  assert.ok(!advance(run,'finish',battle.id,true))
  assert.ok(advance(run,'finish',retry.id,true))
  assert.ok(!advance(run,'finish',retry.id,true))
  assert.equal(run.phase,'reward')
  assert.equal(run.offers.length,3)
  const copy=restoreRun(JSON.stringify(run))
  assert.deepEqual(copy,run)
  assert.ok(advance(copy,'reward',copy.offers[0]))
  assert.ok(advance(copy,'move',0))
  assert.ok(advance(copy,'scout',2))
  const second=advance(copy,'launch',2)
  assert.ok(second.locked.length<battle.locked.length)
  assert.ok(advance(copy,'finish',second.id,false))
  assert.equal(copy.phase,'lost')
  assert.ok(!advance(copy,'move',1))
  assert.ok(!advance(copy,'retry'))
})

test('A complete campaign supports card swaps, equipment and both bosses',()=>{
  const run=createRun(549)
  const {stars}=galaxy(run.seed)
  advance(run,'equip','orbit')
  let turns=0,bosses=0
  // Walk all branches except the second boss until all other stars are secured.
  function visit(id){
    for(const target of stars[id].neighbors){
      if(run.owned.includes(target)||run.phase==='won')continue
      if(stars[target].boss&&bosses===1&&run.owned.length<stars.length-1)continue
      assert.ok(advance(run,'scout',target))
      const mission=advance(run,'launch',target)
      assert.ok(mission&&mission.enemyFactor>0)
      assert.equal(mission.boss,stars[target].boss)
      assert.equal(mission.economyFactor,run.tech.includes('power')?1.2:1)
      assert.equal(mission.ally,run.tech.includes('ally'))
      if(mission.boss)bosses++
      assert.ok(advance(run,'finish',mission.id,true))
      turns++
      if(bosses===2)break
      assert.equal(run.phase,'reward')
      const pick=run.offers[1]
      assert.ok(!run.tech.includes(pick))
      if(turns>4)assert.ok(!advance(run,'reward',pick))
      assert.ok(advance(run,'reward',pick,turns%4))
      assert.ok(run.tech.includes(pick)&&run.tech.length<=4)
      visit(target)
      if(run.phase!=='won')assert.ok(advance(run,'move',id))
    }
  }
  visit(0)
  if(run.phase!=='won')visit(0)
  assert.equal(run.phase,'won')
  assert.equal(bosses,2)
  assert.ok(turns>4)
})
test('Unreadable campaign saves fall back to a new run',()=>{
  assert.equal(restoreRun('broken'),null)
  assert.equal(restoreRun(JSON.stringify({...createRun(42),tech:['unknown']})),null)
})
