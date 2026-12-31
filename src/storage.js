// Some browsers deny localStorage on file: URLs and in opaque origins.
const memory = new Map()
export function getSetting(key){
  if (memory.has(key)) return memory.get(key)
  try { return localStorage.getItem(key) } catch { return null }
}
export function saveSetting(key,value){
  const text=String(value)
  memory.set(key,text)
  try {
    localStorage.setItem(key,text)
    return true
  } catch { return false }
}
