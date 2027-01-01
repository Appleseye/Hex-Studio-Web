import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {example} from './solid-form.js'
import {snapBuild} from './solid-snap-export.js'
import {snapViewer} from './solid-snap-view.js'
import {viewDirection} from './orbit.js'

// Render the same assembly mesh as the ZIP in the CPU fallback. Check
// the projection and the actual pixels, including after crossing modes.
const m=await init()
m.setup()
const d=example('quills')
const {meshes}=snapBuild(m,d,'frame')
const quill={rise:36,tip:.1}
const revised=snapBuild(m,{...d,quill},'frame').meshes
const original=meshes.pieces[0].mesh.vertProperties.slice()
const noop=()=>{},w=420,h=360
let paint,pixels,picked
const captions=new Set()
const ctx={
 setTransform:noop,save:noop,restore:noop,translate:noop,beginPath:noop,closePath:noop,
 moveTo:noop,lineTo:noop,arc:noop,roundRect:noop,stroke:noop,fill:noop,
 fillText:s=>captions.add(s),
 createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(4*width*height)}),
 putImageData:image=>{pixels=image.data.slice()}
}
const canvas=Object.assign(new EventTarget(),{
 style:{},clientWidth:w,clientHeight:h,getContext:type=>type==='2d'?ctx:null,
 setAttribute:noop,remove:noop,setPointerCapture:noop,releasePointerCapture:noop,
 getBoundingClientRect:()=>({left:0,top:0,width:w,height:h})
})
canvas.ownerDocument=ctx.canvas=canvas
const saved=Object.getOwnPropertyDescriptors(globalThis)
const globals={
 document:{createElement:()=>canvas},devicePixelRatio:1,matchMedia:()=>({matches:true}),
 ResizeObserver:class{observe(){}disconnect(){}},
 requestAnimationFrame:fn=>{paint=fn;return 1},cancelAnimationFrame:noop
}
const shot=()=>{captions.clear();paint();return pixels}
const area=data=>{
 let count=0
 for(let i=3;i<data.length;i+=4)if(data[i])count++
 return count
}
Object.assign(globalThis,globals)
try{
 const v=snapViewer({clientWidth:w,clientHeight:h,append:noop},meshes,id=>picked=id)
 v.style({palette:'maple',light:.6,axesTop:58,grid:{xy:true,inch:true}})
 v.study(30,{rise:47,tip:.05})
 const closed=shot(),home=v.getPose()
 assert.ok(area(closed)>w*h*.15)
 assert.deepEqual(captions,new Set(['X','Y','Z']))
 v.update(-1,false,.25)
 const separated=shot()
 assert.deepEqual(v.getPose(),home)
 v.update(-1,false,1)
 const apart=shot()
 assert.ok(area(apart)>area(separated))
 assert.deepEqual(v.getPose(),home)
 v.setProfile(quill)
 const edited=shot()
 assert.ok(area(edited)<area(apart))
 assert.deepEqual(meshes.pieces[0].mesh.vertProperties,original)
 assert.deepEqual(v.getPose(),home)
 for(const n of [1,3,5]){
  v.study(n,{rise:47,tip:.05},.7)
  assert.ok(area(shot())>w*h*.06)
 }
 v.update(-1,false,.25)
 assert.deepEqual(shot(),separated)
 v.study(30,{rise:47,tip:.05})
 assert.deepEqual(shot(),closed)
 for(const name of ['Base','Front','Side','Top']){
  v.fit(name)
  assert.ok(v.getPose().direction.distanceTo(viewDirection(name))<1e-7)
 }
 v.style({labels:true,selected:30,colors:{30:'#e34411'},palette:'studio'})
 const color=shot()
 assert.ok(captions.has('F30'))
 for(const name of ['pointerdown','pointerup'])canvas.dispatchEvent(Object.assign(new Event(name),{
  pointerType:'mouse',pointerId:1,isPrimary:true,clientX:w/2,clientY:h/2,pageX:w/2,pageY:h/2,button:0
 }))
 assert.equal(picked,30)
 v.style({light:0})
 assert.notDeepEqual(shot(),color)
 v.zoom(1.5)
 const closeup=v.getPose()
 v.focus(1)
 assert.ok(v.getPose().direction.z<-.99)
 v.restorePose(closeup)
 assert.ok(v.getPose().direction.distanceTo(closeup.direction)<1e-7)
 assert.equal(v.getPose().zoom,closeup.zoom)
 v.update(0)
 v.follow(1,true)
 const frame=shot()
 assert.ok(v.getPose().direction.z<-.6)
 v.update(0,false,1,true)
 assert.notDeepEqual(shot(),frame)
 v.update(29,false,1,true)
 v.follow(30,true)
 shot()
 assert.ok(v.getPose().direction.z>.6)
 v.dispose()
 // The inexpensive tip edit must match an independent geometry rebuild.
 const fresh=snapViewer({clientWidth:w,clientHeight:h,append:noop},revised)
 fresh.style({palette:'maple',light:.6,axesTop:58,grid:{xy:true,inch:true}})
 fresh.update(-1,false,1)
 const exact=shot()
 let diffs=0
 for(let i=0;i<exact.length;i++)if(Math.abs(edited[i]-exact[i])>1)diffs++
 assert.ok(diffs<10,'The live quills diverged from the rebuilt print geometry')
 fresh.dispose()
}finally{
 for(const name of Object.keys(globals)){
  if(saved[name])Object.defineProperty(globalThis,name,saved[name])
  else delete globalThis[name]
 }
}
console.log('Quills live shape, assembly, camera, fixed explode scale, paint, grid and picking passed.')
