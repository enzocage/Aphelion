// The first response is a full Float32 state. Subsequent requests acknowledge
// that frame ID. Each delta contains only groups with changed words, encoded
// as [block index, 32-bit mask, XORs for the set bits]. No quantization.
// Both sides use Uint32 views to preserve exact Float32 bit patterns.
const words=state=>new Uint32Array(state.buffer,state.byteOffset,state.length)

export function changes(previous,current){
  if(previous.length!==current.length)throw Error('Zustandsgröße geändert')
  const a=words(previous),b=words(current)
  const packet=new Uint32Array(b.length+2*Math.ceil(b.length/32))
  let count=0
  for(let offset=0;offset<b.length;offset+=32){
    let mask=0
    const header=count,stop=Math.min(b.length,offset+32)
    count+=2
    for(let i=offset;i<stop;i++){
      const difference=a[i]^b[i]
      if(difference!==0){
        mask|=1<<(i-offset)
        packet[count++]=difference
      }
    }
    if(mask){packet[header]=offset;packet[header+1]=mask}
    else count=header
  }
  return packet.subarray(0,count)
}

export function applyChanges(previous,packet){
  const next=previous.slice(),target=words(next)
  let last=-1
  for(let j=0;j<packet.length;){
    const offset=packet[j++]
    let mask=packet[j++]
    if(offset<=last||(offset&31)||!mask)throw Error('Fehlerhafter Zustandsblock')
    last=offset
    while(mask){
      const i=offset+31-Math.clz32(mask&-mask)
      if(i>=target.length||j>=packet.length)throw Error('Unvollständiger Zustandsblock')
      target[i]^=packet[j++]
      mask&=mask-1
    }
  }
  return next
}
