import {profiles} from './setup.js'
import {connect,leaderboard} from './net.js'

export function match({start,join,toast,leave,getNet}){
  const box=document.createElement('dialog')
  box.className='match'
  box.innerHTML=`<div class="bar"><h2>Gefecht einrichten</h2><button aria-label="Schließen">×</button></div>
  <form><label>Modus<select name="sides"><option value="0">Duell · zwei Armeen</option><option value="1">Jeder gegen jeden · drei Armeen</option><option value="2">Team · verbündete KI mit eigenem Konto</option></select></label>
  <label class="rival" hidden>Wirtschaft der dritten Armee<select name="rivalFactor"><option value=".5">50 %</option><option value="1" selected>100 %</option><option value="1.5">150 %</option><option value="2">200 %</option></select></label>
  <label>KI-Profil<select name="profile">${Object.entries(profiles).map(([id,v])=>'<option value="'+id+'">'+v.label+'</option>').join('')}</select></label>
  <div class="match-grid">${['Eigene Armee','Gegner'].map((side,i)=>`<section><b>${side}</b>
  <label>Wirtschaft<select name="${i?'enemyFactor':'economyFactor'}">${[.35,.5,.75,1,1.25,1.5,2].map(n=>'<option value="'+n+'" '+(n===1?'selected':'')+'>'+n*100+' %</option>').join('')}</select></label>
  <label>Commander<select name="${i?'enemyCores':'cores'}"><option>1</option><option>2</option><option>3</option></select></label></section>`).join('')}</div>
  <label><input type="checkbox" name="anywhere"> Freie Landung</label>
  <label><input type="checkbox" name="sudden"> Erster Commander-Verlust entscheidet</label>
  <label><input type="checkbox" name="bounty"> Kopfgeld · 25 % mehr Einkommen pro Abschuss</label>
  <label><input type="checkbox" name="ally"> Verbündete Verstärkung</label>
  <div class="match-grid"><button value="land">Landezone wählen</button><button value="quick">Schnellstart</button></div>
  <button value="free">Sandbox auf diesem System</button></form>
  <section class="network"><div id="netIntro"></div>
  <div id="invite"><label>Einladungscode<input id="code" maxlength="12" placeholder="12 Zeichen"></label>
  <label><input id="ranked" type="checkbox"> Gewertetes 1 gegen 1 · Eos und Nyx</label>
  <div id="registration" hidden><label>Kürzel für die LAN-Rangliste<input id="alias" maxlength="18" placeholder="2 bis 18 Zeichen" autocomplete="off"></label>
  <p>Wertung und Kürzel sind auf diesem Server sichtbar. Die Saison endet zum Quartalswechsel. Ein Serverneustart löscht die Rangliste.</p></div>
  <div class="match-grid"><button data-role="host">Raum erstellen</button><button data-role="opponent">Beitreten</button>
  <button data-role="ally">Gemeinsam spielen</button><button data-role="spectator">Zuschauen</button></div>
  <button data-role="reconnect">Wiederverbinden</button></div>
  <button id="rematch" hidden>Revanche anfragen</button>
  <button id="ladder">LAN-Rangliste</button>
  <section id="standings" hidden></section>
  <button id="leave">Raum verlassen</button>
  <p id="netError" role="status"></p></section>`
  document.body.append(box)
  const el=q=>box.querySelector(q)
  el('.bar button').onclick=()=>box.close()
  el('[name=sides]').onchange=()=>{
    el('.rival').hidden=el('[name=sides]').value==='0'
  }
  el('form').onsubmit=e=>{
    e.preventDefault()
    const o=Object.fromEntries(new FormData(e.target))
    for(const k of ['economyFactor','enemyFactor','cores','enemyCores','sides','rivalFactor'])o[k]=Number(o[k])
    for(const k of ['ally','bounty','sudden','anywhere'])o[k]=!!o[k]
    box.close()
    start({land:0,quick:1,free:2}[e.submitter.value],o)
  }
  let pending=false
  el('#leave').onclick=()=>{box.close();leave()}
  el('#ranked').onchange=()=>{
    const checked=el('#ranked').checked
    el('#registration').hidden=!checked
    el('[data-role="ally"]').hidden=checked
  }
  el('#ladder').onclick=async()=>{
    const panel=el('#standings')
    if(!panel.hidden){panel.hidden=true;return}
    panel.hidden=false;panel.textContent='Wertung wird geladen …'
    try{
      const {period,rows}=await leaderboard()
      panel.replaceChildren()
      const heading=document.createElement('p')
      heading.textContent='Saison '+period+' · Top 20'
      panel.append(heading)
      if(!rows.length){panel.append('Noch keine gewerteten Partien.');return}
      const table=document.createElement('table')
      table.style.cssText='width:100%;text-align:left;font-size:13px;font-variant-numeric:tabular-nums'
      table.innerHTML='<thead><tr><th>Platz</th><th>Kürzel</th><th>Elo</th><th>Siege</th><th>Spiele</th></tr></thead>'
      rows.forEach(({name,elo,wins,games},j)=>{
        const row=table.createTBody().insertRow()
        for(const value of [j+1,name,elo,wins,games])row.insertCell().textContent=value
      })
      panel.append(table)
    }catch{panel.textContent='Rangliste nicht erreichbar.'}
  }
  async function enter(params){
    let receiver,first
    const net=await connect({...params,onState:(s,info)=>receiver?receiver(s,info):first=[s,info],
      onError:msg=>{if(box.open)el('#netError').textContent=msg;else toast(msg)}})
    box.close()
    receiver=join(net)
    if(first)receiver(...first)
    if(params.role==='host')open(true)
  }
  el('#invite').onclick=async e=>{
    const role=e.target.dataset.role
    if(!role||pending)return
    pending=true
    const room=role==='host'?'':el('#code').value.trim().toUpperCase()
    el('#netError').textContent='Verbinde …'
    try{
      await enter({room,role,ranked:el('#ranked').checked,alias:el('#alias').value})
    }catch(err){
      el('#netError').textContent=err.message||'Keine Verbindung zum Spielserver'
    }finally{pending=false}
  }
  el('#rematch').onclick=async()=>{
    const net=getNet()
    if(!net?.rating||pending)return
    pending=true
    el('#netError').textContent='Warte auf die Zustimmung des Gegners …'
    try{
      while(box.open&&net===getNet()){
        if(await net.rematch()){
          if(getNet()===net)await enter({role:'reconnect',room:net.room,token:net.token})
          break
        }
        await new Promise(resolve=>setTimeout(resolve,1000))
      }
    }catch(err){
      el('#netError').textContent=err.message||'Revanche nicht erreichbar.'
    }finally{pending=false}
  }
  function open(online=false){
    el('h2').textContent=online?'Mehrspieler':'Gefecht einrichten'
    el('form').hidden=online;el('.network').hidden=!online
    el('#netError').textContent=''
    if(online){
      const net=getNet()
      const offline=location.protocol!=='http:'&&location.protocol!=='https:'
      el('#standings').hidden=true
      el('#ladder').hidden=offline
      el('#rematch').hidden=!net?.rating
      el('#leave').hidden=!net;el('#invite').hidden=offline||!!net
      el('#netIntro').textContent=net?[net.ranked?'Wertung · '+(net.alias||'Zuschauer')+' · Runde '+net.round:'',
        net.rating?net.rating.elo+' Elo ('+(net.rating.delta>0?'+':'')+net.rating.delta+')':'',
        net.mission?'Koop · '+net.mission.label+'\nRaum zur Wiederverbindung  '+net.room:'Raum  '+net.room,net.allyCode?'Verbündete  '+net.allyCode:'',net.spectatorCode?'Zuschauer  '+net.spectatorCode:''].filter(Boolean).join('\n'):
      offline?'Mehrspieler benötigt den separaten Spielserver. Im entpackten Quellcode mit Node.js 24 zuerst npm ci und dann npm run server ausführen. Öffne anschließend http://localhost:3100.':
      'Teile den Raumcode mit deinem Gegner. Verbündete steuern dieselbe Armee. Zuschauer sehen beide Seiten.'
    }
    box.showModal()
  }
  async function coop(mission){
    if(pending)return
    pending=true
    try{await enter({role:'host',mission})}
    catch(err){toast(err.message||'Keine Verbindung zum Spielserver')}
    finally{pending=false}
  }
  return {open,coop}
}
