import * as T from 'three'
import {navigation} from './navigation.js'

// Map a drag to a rotation in the view at pointer-down. Returning to the
// start returns to the same attitude, even across a pole. No world-up clamp.
export function dragOrientation(start,dx,dy,size){
 const length=Math.hypot(dx,dy)
 if(!length)return start.clone()
 const axis=new T.Vector3(-dy/length,-dx/length,0)
 return start.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,length*4/Math.max(1,size))).normalize()
}

export function studioOrbit(cam,canvas){
 const orbit=new T.EventDispatcher(),target=orbit.target=new T.Vector3()
 const points=new Map(),abort=new AbortController()
 const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal:abort.signal,passive:false})
 const start=()=>orbit.dispatchEvent({type:'start'})
 const update=orbit.update=()=>{
  cam.updateMatrixWorld()
  orbit.dispatchEvent({type:'change'})
 }
 const size=()=>Math.min(canvas.clientWidth,canvas.clientHeight)
 function rotate(q,x,y){
  const radius=cam.position.distanceTo(target)
  cam.quaternion.copy(dragOrientation(q,x,y,size()))
  cam.position.set(0,0,radius).applyQuaternion(cam.quaternion).add(target)
  update()
 }
 function translate(x,y){
  const delta=new T.Vector3(-x*(cam.right-cam.left)/canvas.clientWidth,y*(cam.top-cam.bottom)/canvas.clientHeight,0)
   .multiplyScalar(1/cam.zoom).applyQuaternion(cam.quaternion)
  cam.position.add(delta);target.add(delta)
 }
 function zoom(factor,x,y){
  const rect=canvas.getBoundingClientRect()
  const u=Number.isFinite(x)?(x-rect.left)/rect.width:.5,v=Number.isFinite(y)?(y-rect.top)/rect.height:.5
  const anchor=new T.Vector3(u*2-1,1-v*2,0)
  const before=anchor.clone().unproject(cam)
  cam.zoom=T.MathUtils.clamp(cam.zoom*factor,.15,24)
  cam.updateProjectionMatrix()
  const delta=before.sub(anchor.unproject(cam))
  cam.position.add(delta);target.add(delta)
 }
 let drag=null,tap=null
 function anchor(){
  const [a,b]=points.values()
  if(!a){drag=null;return}
  drag={x:a.x,y:a.y,q:cam.quaternion.clone(),mode:a.mode}
  if(b)Object.assign(drag,{x:(a.x+b.x)/2,y:(a.y+b.y)/2,gap:Math.hypot(a.x-b.x,a.y-b.y)})
 }
 function wheel(action){
  start();tap=null;action()
  if(drag)anchor()
 }
 navigation(canvas,(x,y)=>wheel(()=>{translate(x,y);update()}),
  (x,y)=>wheel(()=>rotate(cam.quaternion,x,y)),
  (factor,e)=>wheel(()=>{zoom(factor,e.clientX,e.clientY);update()}),abort.signal)
 listen('wheel',e=>{
  e.preventDefault()
  const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1)
  wheel(()=>{zoom(Math.exp(-Math.max(-240,Math.min(240,dy))*.0013),e.clientX,e.clientY);update()})
 })
 canvas.style.touchAction='none'
 listen('contextmenu',e=>e.preventDefault())
 listen('pointerdown',e=>{
  if(e.button>2)return
  canvas.setPointerCapture(e.pointerId)
  const mode=e.button===1?'zoom':e.button===2||e.shiftKey||e.ctrlKey||e.metaKey?'pan':'rotate'
  points.set(e.pointerId,{x:e.clientX,y:e.clientY,mode})
  tap=e.isPrimary&&points.size===1&&mode==='rotate'?e:null
  anchor()
  if(!tap)start()
 })
 listen('pointermove',e=>{
  const p=points.get(e.pointerId)
  if(!p)return
  const x=e.clientX,y=e.clientY
  if(tap){
   if(Math.hypot(x-tap.clientX,y-tap.clientY)<4)return
   tap=null;start()
  }
  p.x=x;p.y=y
  if(points.size>1){
   const [a,b]=points.values(),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,gap=Math.hypot(a.x-b.x,a.y-b.y)
   if(drag.gap>1&&gap>1)zoom(gap/drag.gap,drag.x,drag.y)
   translate(cx-drag.x,cy-drag.y);update();anchor()
  }else if(drag.mode==='rotate')rotate(drag.q,x-drag.x,y-drag.y)
  else{
   if(drag.mode==='pan')translate(x-drag.x,y-drag.y)
   else zoom(Math.exp((drag.y-y)*.009))
   update();anchor()
  }
 })
 function end(e){
  if(!points.delete(e.pointerId))return
  const pick=e.type==='pointerup'&&tap&&tap.pointerId===e.pointerId&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<4
  tap=null;anchor()
  if(pick)orbit.dispatchEvent({type:'pick',pointer:e})
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(type,end)
 orbit.dispose=()=>{abort.abort();points.clear()}
 return orbit
}
