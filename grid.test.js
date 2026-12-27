import assert from 'node:assert/strict'
import {grid} from './grid.js'
import {periodic} from './periodic.js'
import {freeField,freeRelief,painted,resample} from './free-field.js'

// Compare the complete neighborhood search on one owner with a large
// drawing containing exactly the same patch and a distant second island.
{
 const relief=freeRelief(),field=freeField(relief)
 const paint=painted(relief,[[0,0]],{mode:'more',radius:.55,strength:6})
 const [[q,r]]=paint.paint
 const owner={...field.hit(...field.fixed({q,r})),height:28}
 const island=[]
 field.unrelaxed(24,24,6,t=>island.push(t))
 assert(island.length>64)
 const small=resample({relief,tiles:[owner]},paint).doc
 assert(small.tiles.some(t=>t.r>200))
 assert(small.tiles.every(t=>t.height===28))
 const {position}=field
 let scans=0,large
 field.position=t=>{scans++;return position(t)}
 try{
  large=resample({relief,tiles:[owner,...island]},paint).doc
 }finally{field.position=position}
 assert.equal(scans,1)
 assert.deepEqual(large.tiles,[owner,...island,...small.tiles.slice(1)])
 // A footprint edit starts a fresh baseline. Removing its existing marks
 // must still find the disappearing children and restore the coarse site.
 const clear=doc=>{
  const {base,...current}=doc.relief
  return resample({...doc,relief:current},{...current,paint:[]}).doc.tiles
 }
 assert.deepEqual(clear(large),[owner,...island,...clear(small).slice(1)])
 // A global spacing edit still has to adjust the distant island.
 const global=resample({relief,tiles:island},{...relief,bias:0}).doc
 assert.notDeepEqual(global.tiles,island)
}

// Exercise the actual canvas event handlers on a narrow Draw viewport.
{
 const noop=()=>{},fills=[]
 const globals={
  devicePixelRatio:1,matchMedia:()=>({matches:false}),
  ResizeObserver:class{observe(){}},getComputedStyle:()=>({display:'none'}),
  Path2D:class{lineTo(){}closePath(){}}
 }
 const saved=Object.getOwnPropertyDescriptors(globalThis)
 Object.assign(globalThis,globals)
 try{
  let x,origin
  const ctx={
   setTransform(){x=0},clearRect:noop,save(){origin=x},restore(){x=origin},
   scale:noop,translate(u){x+=u},fill(){fills.push(x)},stroke:noop
  }
  const canvas={
   clientWidth:320,clientHeight:480,getContext:()=>ctx,addEventListener:noop,
   getBoundingClientRect:()=>({width:320,height:480,left:0,top:0}),
   closest:()=>({querySelector:noop})
  }
  let hovered
  const drawing=grid(canvas,noop,noop,k=>hovered=k,noop)
  const parts=[-200,200].map(q=>({q,r:0,x:q,y:0,color:'#fff'}))
  drawing.update({parts,width:1,layout:'square'},new Set(),false)
  drawing.fit()
  assert.equal(fills.length,2)
  assert(fills[0]>0&&fills[0]<30&&fills[1]>290&&fills[1]<320)

  const data={layout:'voronoi',parts:[],width:1}
  const field=periodic(data.layout,data),hit=field.hit
  let calls=0
  field.hit=(...args)=>{calls++;return hit(...args)}
  try{
   drawing.update(data,new Set(),false)
   canvas.onpointermove({pointerType:'mouse',pointerId:1,clientX:160,clientY:240})
   assert.equal(hovered,'0,0')
   assert.equal(calls,1)
  }finally{field.hit=hit}
 }finally{
  for(const name of Object.keys(globals)){
   if(saved[name])Object.defineProperty(globalThis,name,saved[name])
   else delete globalThis[name]
  }
 }
}
console.log('Draw fit, hover hit reuse and local density checks passed.')
