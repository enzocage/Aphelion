import {randomBytes} from 'node:crypto'

export function season(date=new Date()){
  return date.getUTCFullYear()+' · Q'+(Math.floor(date.getUTCMonth()/3)+1)
}
const reject=message=>{throw Object.assign(Error(message),{status:400})}

// Local aliases are reserved by a random browser key for this server process.
// No accounts, IP history or external lookup. Public results omit credentials.
export function ladder(){
  const aliases=new Map(),records=new Map()
  function player(alias,key){
    const name=typeof alias==='string'?alias.normalize('NFC').trim():''
    if(!/^[\p{L}0-9_-]{2,18}$/u.test(name))reject('Kürzel mit 2 bis 18 Buchstaben, Ziffern, _ oder - wählen.')
    const slug=name.toLowerCase()
    const old=aliases.get(slug)
    if(old){
      if(old.key!==key)reject('Kürzel ist bereits vergeben.')
      return old
    }
    if(aliases.size>=4096)reject('Keine weiteren Kürzel verfügbar.')
    const p={name,key:randomBytes(24).toString('hex')}
    aliases.set(slug,p)
    return p
  }
  function standing(p,date){
    const period=season(date)
    if(!records.has(period))records.set(period,new Map())
    const table=records.get(period)
    if(!table.has(p.name))table.set(p.name,{name:p.name,elo:1000,games:0,wins:0})
    return table.get(p.name)
  }
  function score(match,date=new Date()){
    const result=match.engine.state[8]
    if(!match.ranked||!result||match.ratings)return
    const players=[...match.seats.values()].filter(s=>s.player).sort((a,b)=>a.team-b.team)
    if(players.length!==2)return
    const [a,b]=players.map(seat=>standing(seat.player,date))
    const expected=1/(1+10**((b.elo-a.elo)/400))
    const delta=Math.round(32*((result===2?.5:result===1?1:0)-expected))
    a.elo+=delta;b.elo-=delta
    a.games++;b.games++
    if(result===1)a.wins++
    if(result===-1)b.wins++
    match.ratings=[{elo:a.elo,delta},{elo:b.elo,delta:-delta}]
  }
  function table(date=new Date()){
    const period=season(date)
    const rows=[...(records.get(period)?.values()||[])].sort((a,b)=>b.elo-a.elo||b.wins-a.wins||a.name.localeCompare(b.name)).slice(0,20)
    return {period,rows}
  }
  return {player,score,table}
}
