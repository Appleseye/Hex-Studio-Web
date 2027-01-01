import {MathUtils,Vector3} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {navigation} from './navigation.js'

export function viewDirection(name){
 const preset={Top:[0,-.00001,1],Base:[0,-.00001,-1],Front:[0,-1,0],Side:[1,0,0],Angle:[.57,-.81,.71]}
 return new Vector3(...(preset[name]||preset.Angle)).normalize()
}

// Use the same upright orbit in the studio and the assembly viewer. The
// camera's Z-up axis must already be set when OrbitControls is constructed.
export function studioOrbit(cam,canvas){
 const orbit=new OrbitControls(cam,canvas)
 orbit.rotateSpeed=.68
 orbit.zoomToCursor=true
 orbit.minZoom=.15
 orbit.maxZoom=24

 const abort=new AbortController()
 const {signal}=abort
 const dispose=orbit.dispose.bind(orbit)
 orbit.dispose=()=>{abort.abort();dispose()}

 // Let OrbitControls handle the actual gesture. Picking must remember the
 // whole path, since a circular drag can finish at its starting pixel.
 let tap
 canvas.addEventListener('pointerdown',e=>{
  tap=e.isPrimary&&e.button===0&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey?e:null
 },{signal})
 const moved=e=>tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>=4
 const cancel=()=>{tap=null}
 canvas.addEventListener('pointermove',e=>{if(moved(e))cancel()},{signal})
 for(const type of ['pointercancel','lostpointercapture','wheel'])canvas.addEventListener(type,cancel,{signal,capture:true})
 canvas.addEventListener('pointerup',e=>{
  const pick=tap?.pointerId===e.pointerId&&!moved(e)
  cancel()
  if(pick)orbit.dispatchEvent({type:'pick',pointer:e})
 },{signal})

 // Programmatic OrbitControls methods skip the input locks and gesture
 // events. Respect fixed views and pause playback just as a mouse does.
 const gesture=(flag,action)=>(x,y)=>{
  if(!orbit.enabled||!orbit[flag]||!canvas.clientWidth||!canvas.clientHeight)return
  orbit.dispatchEvent({type:'start'})
  action(x,y)
  orbit.dispatchEvent({type:'end'})
 }
 navigation(canvas,gesture('enablePan',(dx,dy)=>orbit.pan(dx,dy)),gesture('enableRotate',(dx,dy)=>{
  const speed=2*Math.PI*orbit.rotateSpeed/canvas.clientHeight
  orbit.rotateLeft(-dx*speed);orbit.rotateUp(-dy*speed)
 }),gesture('enableZoom',(factor,e)=>{
  const rect=canvas.getBoundingClientRect()
  const anchor=new Vector3((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2,0)
  cam.updateMatrixWorld()
  const delta=anchor.clone().unproject(cam)
  cam.zoom=MathUtils.clamp(cam.zoom*factor,orbit.minZoom,orbit.maxZoom)
  cam.updateProjectionMatrix()
  delta.sub(anchor.unproject(cam))
  cam.position.add(delta);orbit.target.add(delta)
  // A pinch exactly at the center changes zoom alone.
  if(!orbit.update())orbit.dispatchEvent({type:'change'})
 }),signal)
 return orbit
}
