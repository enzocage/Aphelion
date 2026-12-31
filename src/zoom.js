import {MathUtils} from 'three'

// Browsers report a wheel in pixels, lines or pages. A notched mouse
// typically sends 100–120 px or 3 lines. Preserve sub-pixel trackpad input.
export function wheelSteps(event){
  const {deltaMode,deltaY,deltaX,shiftKey}=event
  // Some browsers move Shift + vertical wheel input to the horizontal axis.
  const delta=deltaY||(shiftKey?deltaX:0)
  if(!Number.isFinite(delta)||!delta)return 0
  const unit=deltaMode===1?3:deltaMode===2?1:100
  return MathUtils.clamp(delta/unit,-1,1)*(shiftKey?.25:1)
}

// Limit bursts in time, not per animation frame. A fast flick cannot cross
// the whole zoom range and excess momentum never queues up after release.
export function wheelControl(){
  const capacity=2.5
  let remaining=capacity,previous=0,direction=0
  return event=>{
    const steps=wheelSteps(event)
    if(!steps)return 0
    const now=Number.isFinite(event.timeStamp)?event.timeStamp:performance.now()
    if(direction!==Math.sign(steps)||now<previous)remaining=capacity
    else remaining=Math.min(capacity,remaining+(now-previous)*.009)
    previous=now
    direction=Math.sign(steps)
    const amount=Math.min(remaining,Math.abs(steps))
    remaining-=amount
    return direction*amount
  }
}

export const STEP=Math.log(1.08)

// Zoom in log space so every detent changes the apparent size by the
// same fraction. Reverse input brakes any unfinished travel immediately.
export function nextScale(current,goal,steps,min,max){
  const change=steps*STEP
  if(!change||!Number.isFinite(change))return goal
  const target=goal+change
  const stillReversing=(target-current)*change<0
  return MathUtils.clamp(stillReversing?current+change:target,min,max)
}

export function approachScale(current,goal,dt){
  const gap=goal-current
  // A short time constant absorbs noisy deltas, with a precise stop.
  const next=goal-gap*Math.exp(-dt*24)
  return Math.abs(next-goal)<.00015?goal:next
}

// In the orbital chart only the chart scale changes. Keep the pointed
// world under the pointer while magnifying, and re-centre at normal size.
export function chartZoom(){
  const min=Math.log(.75),max=Math.log(1.8)
  let current=0,goal=0,x=0,y=0,gx=0,gy=0
  function reset(){
    current=goal=x=y=gx=gy=0
  }
  function change(steps,px=0,py=0){
    const target=nextScale(current,goal,-steps,min,max)
    const ratio=Math.exp(target-goal)
    const limit=Math.max(0,Math.expm1(target))*.5
    gx=MathUtils.clamp(px+(gx-px)*ratio,-limit,limit)
    gy=MathUtils.clamp(py+(gy-py)*ratio,-limit,limit)
    goal=target
  }
  function advance(dt){
    if(current!==goal){
      const next=approachScale(current,goal,dt)
      const t=Math.expm1(next-current)/Math.expm1(goal-current)
      x+=(gx-x)*t
      y+=(gy-y)*t
      current=next
    }else{x=gx;y=gy}
    return {factor:Math.exp(current),x,y}
  }
  function info(){return {factor:Math.exp(goal),near:goal===max,far:goal===min}}
  return {change,advance,info,reset}
}
