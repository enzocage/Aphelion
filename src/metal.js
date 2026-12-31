import {front} from './world.js'
export function pads(){
  return [[-.31,.36],[.12,.42],[.4,.11],[.07,-.19],[-.32,-.05]].map(([x,y])=>front(x,y))
}
