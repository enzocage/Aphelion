export function trailer(music){
  const film=document.createElement('dialog')
  film.id='cinema'
  film.setAttribute('aria-label','Aphelion · Trailer')
  film.innerHTML='<video controls playsinline preload="none"></video><button aria-label="Trailer schließen">×</button>'
  document.body.append(film)
  const video=film.querySelector('video')
  const track=document.querySelector('#track')
  const menu=document.querySelector('#menuBody').closest('dialog')
  let resume=false,fromMenu=false
  function play(){
    fromMenu=menu.open
    if(fromMenu)menu.close()
    resume=!track.paused
    track.pause()
    if(!video.hasAttribute('src'))video.src='/trailer.mp4'
    video.muted=track.muted;video.volume=track.volume
    video.currentTime=0
    film.showModal()
    video.play().catch(()=>{})
  }
  film.onclose=()=>{
    video.pause()
    if(resume)music.start()
    if(fromMenu)menu.showModal()
  }
  film.querySelector('button').onclick=()=>film.close()
  video.onended=()=>film.close()
  for(const button of document.querySelectorAll('.film'))button.onclick=play
}
