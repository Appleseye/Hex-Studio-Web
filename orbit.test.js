import assert from 'node:assert/strict'
import {OrthographicCamera,Vector3} from 'three'
import {studioOrbit} from './orbit.js'

const camera=new OrthographicCamera(-400,400,300,-300,.01,4000)
camera.up.set(0,0,1)
camera.position.set(0,-1000,0)
// Native wheel handling is a bubble listener. Keep the capture phase
// separate so the touchpad handler can consume the event first.
const capture=new EventTarget()
const canvas=Object.assign(new EventTarget(),{style:{},clientWidth:800,clientHeight:600,
 ownerDocument:new EventTarget(),getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}),
 addEventListener(type,fn,options){
  EventTarget.prototype.addEventListener.call(options?.capture?capture:this,type,fn,options)
 }})
const prior=globalThis.matchMedia
globalThis.matchMedia=()=>({matches:true})
const orbit=studioOrbit(camera,canvas)
if(prior)globalThis.matchMedia=prior
else delete globalThis.matchMedia
const events=[]
for(const type of ['start','change','end'])orbit.addEventListener(type,()=>events.push(type))
const send=(target,type,extra)=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),
 {clientX:600,clientY:225,deltaMode:0,deltaX:0,deltaY:-12,...extra}))
const wheel=extra=>send(capture,'wheel',extra)
const pose=()=>[...camera.position,...camera.quaternion,camera.zoom,...orbit.target]
const gesture=()=>{
 assert.equal(events.shift(),'start')
 assert.equal(events.pop(),'end')
 assert.ok(events.includes('change'))
 events.length=0
}

const initial=pose()
orbit.enableRotate=false
wheel({shiftKey:true})
assert.deepEqual(pose(),initial,'Shift-scroll must respect the fixed overhead view')
orbit.enableRotate=true
orbit.enablePan=false
wheel()
orbit.enablePan=true
orbit.enableZoom=false
wheel({ctrlKey:true})
orbit.enableZoom=true
orbit.enabled=false
wheel()
wheel({shiftKey:true})
wheel({ctrlKey:true})
assert.deepEqual(pose(),initial)
assert.deepEqual(events,[])
orbit.enabled=true
wheel()
gesture()
assert.ok(orbit.target.length()>0)
wheel({shiftKey:true})
gesture()
camera.updateMatrixWorld()
const cursor=new Vector3(.5,.25,0),point=cursor.clone().unproject(camera)
wheel({ctrlKey:true})
gesture()
camera.updateMatrixWorld()
assert.ok(point.clone().project(camera).distanceTo(cursor)<1e-8)
send(canvas,'gesturestart',{scale:1})
send(canvas,'gesturechange',{scale:1.25})
send(canvas,'gestureend')
gesture()
camera.updateMatrixWorld()
assert.ok(point.project(camera).distanceTo(cursor)<1e-8)
const last=pose()
orbit.dispose()
wheel({ctrlKey:true})
wheel()
assert.deepEqual(pose(),last)
assert.deepEqual(events,[])
console.log('Touchpad camera locks, playback interrupts, anchored zoom and cleanup passed.')
