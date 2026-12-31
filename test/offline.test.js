import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {getSetting,saveSetting} from '../src/storage.js'

test('Double-click entry contains its own script, icon, engine and playlist',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const markup=html.replace(/<script type="module">[\s\S]*?<\/script>/g,'')
  assert.match(html,/<script type="module">/)
  assert.doesNotMatch(markup,/<script\b|(?:href|src)="(?!data:)|url\(\//i)
  assert.match(markup,/href="data:image\/svg\+xml;base64,/)
  assert.doesNotMatch(html,/\/src\/main\.js|\/mark\.svg|\/game\.wasm/)
  const assets=new URL('../public/',import.meta.url)
  for(const name of readdirSync(assets).filter(n=>/\.(mp3|mp4|wasm|svg)$/.test(n))){
    assert.ok(html.includes(readFileSync(new URL(name,assets),'base64')),name)
  }
})
test('Blocked browser storage still allows startup and in-memory saves',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Storage disabled')}})
  try {
    assert.equal(getSetting('musicVolume'),null)
    assert.equal(saveSetting('aphelion','fixture'),false)
    assert.equal(getSetting('aphelion'),'fixture')
  } finally {
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})
test('Replay save falls back to the current session when IndexedDB is unavailable',async()=>{
  const {saveFrames,loadFrames}=await import('../src/record.js')
  const h=[{accounts:new Float32Array([1,2,3])}]
  assert.equal(await saveFrames(42,h),false)
  h.length=0
  assert.deepEqual([...(await loadFrames(42))[0].accounts],[1,2,3])
  assert.deepEqual(await loadFrames(41),[])
})
