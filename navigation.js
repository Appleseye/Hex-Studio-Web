import {storagePrefix} from './settings.js'
const key=storagePrefix+'navigation'
let mode='auto'
try{mode=localStorage.getItem(key)||mode}catch{}
export function navigationPreference(select){
 select.value=mode
 select.onchange=()=>{
  mode=select.value
  try{localStorage.setItem(key,mode)}catch{}
 }
}

// Wheel events carry no device ID. Keep a sequence together through inertia.
export function navigation(canvas,pan,orbit,pinch,signal){
 let last=-Infinity,pad=false,scale=0
 canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||scale){
   e.preventDefault();e.stopImmediatePropagation()
   if(!scale)pinch(Math.exp(-Math.max(-80,Math.min(80,e.deltaY))*.01),e)
   return
  }
  const x=e.deltaX,y=e.deltaY
  if(e.timeStamp-last>180)pad=false
  last=e.timeStamp
  if(e.deltaMode!==0)pad=false
  else if(x||Math.abs(y)<40||!Number.isInteger(y))pad=true
  else if([53,100,120].includes(Math.abs(y)))pad=false
  if(mode==='mouse'||(mode!=='pad'&&!pad))return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.shiftKey&&orbit)orbit(x,y)
  else pan(-x,-y)
 },{capture:true,passive:false,signal})
 // Safari exposes pinch as a gesture instead of a Ctrl-wheel sequence.
 if(!matchMedia('(any-pointer: fine)').matches)return
 canvas.addEventListener('gesturestart',e=>{e.preventDefault();scale=e.scale||1},{signal})
 canvas.addEventListener('gesturechange',e=>{
  e.preventDefault()
  if(scale&&e.scale>0){pinch(e.scale/scale,e);scale=e.scale}
 },{signal})
 canvas.addEventListener('gestureend',()=>{scale=0},{signal})
}
