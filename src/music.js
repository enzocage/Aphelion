import {getSetting,saveSetting} from './storage.js'
export function soundtrack(iconize){
  const audio=document.querySelector('#track')
  const toggleButton=document.querySelector('#music')
  const volume=document.querySelector('#volume input')
  const output=document.querySelector('#volume output')
  let previous=Number(getSetting('musicVolume'))||32
  let pending=false
  let track=0
  const tracks=__TRACKS__
  audio.src=tracks[0].url
  const next=document.querySelector("#nextTrack")
  function label(){next.textContent=tracks[track].title+" · "+(track+1)+" / "+tracks.length+"　 ⏭"}
  label()
  function advance(){
    track=(track+1)%tracks.length
    audio.src=tracks[track].url
    label()
    start()
  }
  next.onclick=advance
  audio.onended=advance
  function start(){
    if(!audio.paused||pending||audio.muted)return
    pending=true
    audio.play().catch(()=>{
      toggleButton.title='Wiedergabe starten'
      audio.muted=true
      paint()
    }).finally(()=>{pending=false})
  }
  function paint(){
    toggleButton.innerHTML=audio.muted?'<i data-lucide="volume-x"></i>':'<i data-lucide="volume-2"></i>'
    toggleButton.title=audio.muted?'Musik einschalten (M)':'Musik stummschalten (M)'
    toggleButton.setAttribute('aria-pressed',String(!audio.muted))
    volume.value=audio.muted?0:Math.round(audio.volume*100)
    output.textContent=volume.value+' %'
    iconize()
  }
  function set(level){
    audio.volume=level/100
    audio.muted=level===0
    if(level>0)previous=level
    saveSetting('musicVolume',level)
    paint()
  }
  function toggle(){
    set(audio.muted?previous:0)
    start()
  }
  volume.oninput=()=>{set(+volume.value);start()}
  toggleButton.onclick=toggle
  set(Number(getSetting('musicVolume')??32))
  return {start,toggle}
}
