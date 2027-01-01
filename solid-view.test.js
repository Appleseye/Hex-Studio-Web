import assert from 'node:assert/strict'
import {createSolidView} from './solid-view.js'
import {createPiecePreview} from './solid-piece.js'
import {buildSolid} from './solid-form.js'
import {newSolid} from './solid-project.js'

// Record the actual projected edges in the canvas renderer. Both renderers
// use the same orthographic camera, part transforms and annotation pass.
const noop=()=>{}
let frame,path,outlines,axes,scale
const ctx={
 save:noop,restore:noop,translate:noop,scale:noop,fillRect:noop,fill:noop,
 stroke:noop,arc:noop,moveTo:noop,setLineDash:noop,
 createRadialGradient:()=>({addColorStop:noop}),
 setTransform(x){scale=x},
 clearRect(){outlines=[];axes={}},
 beginPath(){path=[]},
 lineTo(x,y){path.push([x,y])},
 closePath(){if(path.length>=3)outlines.push(path)},
 fillText(label,x,y){axes[label]=[x,y]}
}
const element=()=>Object.assign(new EventTarget(),{
 style:{},ownerDocument:new EventTarget(),clientWidth:800,clientHeight:600,
 append(...children){this.children=children},setAttribute:noop,remove:noop,
 getContext:type=>type==='2d'?ctx:null
})
const globals={
 document:{createElement:element},devicePixelRatio:1,matchMedia:()=>({matches:true}),
 ResizeObserver:class{observe(){}disconnect(){}},
 requestAnimationFrame(callback){frame=callback;return 1},cancelAnimationFrame:noop
}
const saved=Object.getOwnPropertyDescriptors(globalThis)
const doc={...newSolid('cube'),rise:26}
const model=buildSolid(doc),host=element()
Object.assign(globalThis,globals)
try{
 const view=createSolidView(host)
 const edges=explode=>{
  view.update(model,{explode})
  frame()
  return outlines.map(([[x,y],[u,v]])=>Math.hypot(u-x,v-y))
 }
 const same=(a,b)=>assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-7))
 const initial=edges(0),home=axes
 assert.ok(initial.length>=model.parts.length)
 assert.ok(axes.X[0]>0&&axes.X[1]>0&&axes.Y[0]>0&&axes.Y[1]<0&&axes.Z[1]<0)
 const seated=outlines
 same(initial,edges(.24))
 assert.notDeepEqual(outlines,seated)
 view.zoom(1.6)
 const zoomed=initial.map(v=>1.6*v)
 for(const separation of [0,.24,1])same(zoomed,edges(separation))
 assert.deepEqual(axes,home)
 view.fit()
 const fitted=edges(1)
 assert.ok(outlines.flat().every(([x,y])=>x>0&&x<800&&y>0&&y<600))
 same(fitted,edges(0))
 view.focus(1);frame()
 assert.notDeepEqual(axes,home)
 view.reset();frame()
 assert.deepEqual(axes,home)
 view.dispose()

 const preview=createPiecePreview(host)
 const [canvas,lift]=host.children[0].children
 canvas.clientWidth=260;canvas.clientHeight=135
 preview.update(model,doc);frame()
 const panelScale=scale
 lift.onclick();frame()
 assert.equal(lift.title,'Seat crown')
 assert.ok(Math.abs(scale-panelScale)<1e-8)
 preview.dispose()
}finally{
 for(const name of Object.keys(globals)){
  if(saved[name])Object.defineProperty(globalThis,name,saved[name])
  else delete globalThis[name]
 }
}
console.log('Polyhedron axes, fixed explode scale, explicit fit and crown inspection passed.')
