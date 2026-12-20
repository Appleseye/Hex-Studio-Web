import {OrthographicCamera} from 'three'
import {studioOrbit} from './orbit.js'
import {backToFront} from './drawings.js'
import {section} from './relief-study.js'
import {terrain} from './relief-field.js'

// Draw the two projections without creating two more WebGL contexts. Only
// the visible faces matter here. Use the same occlusion sort as the drawings.
function context(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio)
 if(!w||!h)return
 if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
  canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)
 }
 const ctx=canvas.getContext('2d')
 ctx.setTransform(r,0,0,r,0,0)
 ctx.clearRect(0,0,w,h)
 ctx.lineJoin='round'
 return {w,h,ctx}
}
function path(ctx,points,fill,stroke,width=1){
 ctx.beginPath()
 points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function shade(color,f){
 const n=parseInt(color.slice(1),16)
 return 'rgb('+[16,8,0].map(i=>Math.round(((n>>i)&255)*f)).join(',')+')'
}
function elevation(canvas,model,spans){
 const box=context(canvas)
 if(!box)return
 const {w,h,ctx}=box,{doc}=model
 const X=x=>3+(x+.5)*(w-6),Y=z=>h-3-(z-doc.minimum)/(doc.maximum-doc.minimum)*(h-8)
 for(const f of [0,.5,1])path(ctx,[[3,h-3-f*(h-8)],[w-3,h-3-f*(h-8)]],null,'#fff2')
 const line=[]
 for(const {left,right,z,i} of spans){
  const a=X(left),b=X(right),y=Y(z)
  ctx.fillStyle=model.data.parts[i].color
  ctx.fillRect(a,y,b-a,h-y-3)
  line.push([a,y],[b,y])
 }
 path(ctx,line,null,'#e5bc8c',1.6)
 path(ctx,Array.from({length:261},(_,i)=>{
  const x=i/260-.5
  return [X(x),Y(doc.minimum+terrain(x,cut)*(doc.maximum-doc.minimum))]
 }),null,'#fffbf4',1.6)
}
const cut=.13
function map(ctx,model,base){
 const {data,seams,check,detached}=model
 const bad=new Set(check.conflicts)
 for(const [i,{points}] of model.cells.entries()){
  const shape=points.map(base)
  path(ctx,shape,detached.has(i)?'#79609e':'#253b3d','#907866')
 }
 for(const {a,b,linked,short} of seams){
  path(ctx,[base(a),base(b)],null,linked?'#79dabb':short?'#ff906d':'#948e91',linked?2.2:short?2:1.2)
 }
 for(const t of data.parts){
  if(detached.has(t.i)||bad.has(t.i+1)){
   const [x,y]=base(model.cells[t.i].site)
   if(bad.has(t.i+1)){
    ctx.beginPath();ctx.arc(x,y,8.5,0,2*Math.PI)
    ctx.fillStyle='#9b3f22';ctx.fill()
   }
   ctx.fillStyle='#fff3d3';ctx.font='bold 10px Space';ctx.textAlign='center'
   ctx.fillText(t.i+1,x,y+3)
  }
 }
}
function projection(canvas,model,cam,target,joints,spans){
 const box=context(canvas)
 if(!box)return
 const {w,h,ctx}=box
 const v=cam.position.clone().sub(target),theta=Math.atan2(v.x,-v.y)
 const c=Math.cos(theta),s=Math.sin(theta),rise=v.z/v.length(),pitch=Math.sqrt(Math.max(0,1-rise*rise))
 const scale=w*cam.zoom/(cam.right-cam.left)
 const xy=([x,y])=>[w/2+((x-target.x)*c+(y-target.y)*s)*scale,h/2+((x-target.x)*s-(y-target.y)*c)*scale*rise]
 if(joints){map(ctx,model,xy);return}
 const zOffset=target.z*scale*pitch
 const lift=z=>z*scale*pitch/model.footprint
 const scene=model.cells.map(({points},i)=>{
  const base=points.map(xy),xs=base.map(p=>p[0])
  return {i,base,range:[Math.min(...xs),Math.max(...xs)]}
 })
 const cross=new Map(spans.map(span=>[span.i,span]))
 for(const {base,i} of backToFront(scene)){
  const {h:height,color}=model.data.parts[i],top=base.map(([x,y])=>[x,y+zOffset-lift(height)])
  for(let k=0;k<base.length;k++){
   const j=(k+1)%base.length,[a,b]=base[k],[x,y]=base[j]
   if(x-a<1e-6)continue
   const side=ctx.createLinearGradient(a,top[k][1],a,Math.max(b+zOffset,top[k][1]+1))
   const f=.54+.25*(y-b)/Math.hypot(x-a,y-b)
   side.addColorStop(0,shade(color,f+.07))
   side.addColorStop(1,shade(color,f*.58))
   path(ctx,[top[k],top[j],[x,y+zOffset],[a,b+zOffset]],side,'#0e101661',.8)
  }
  const face=ctx.createLinearGradient(top[0][0],Math.min(...top.map(p=>p[1])),top[0][0],Math.max(...top.map(p=>p[1])))
  face.addColorStop(0,shade(color,1.13));face.addColorStop(1,color)
  path(ctx,top,face,'#101920b8',1.1)
  path(ctx,[...top,top[0]],null,'#fff5cd73',.65)
  const span=cross.get(i)
  if(span){
   const segment=[span.left,span.right].map(x=>{
    const [a,b]=xy([x,cut]);return [a,b+zOffset-lift(height)]
   })
   ctx.setLineDash([4,3])
   path(ctx,segment,null,'#15171d91',2.4)
   path(ctx,segment,null,'#fff4df',1.15)
   ctx.setLineDash([])
  }
 }
}

// Both plots share a camera and matching targets, including trackpad pans.
export function linkedViews(plots){
 const cam=new OrthographicCamera(-1,1,1,-1,.01,10)
 cam.up.set(0,0,1)
 cam.position.set(1,-2,1.35)
 let models,mode='Angle',frame=0
 const orbits=plots.map(({canvas})=>studioOrbit(cam,canvas))
 const target=orbits[0].target
 orbits[1].target=target
 function render(){
  frame=0
  if(!models)return
  const {clientWidth:w,clientHeight:h}=plots[0].canvas
  if(!w||!h)return
  const top=mode!=='Angle'
  const direction=cam.position.clone().sub(target).normalize()
  const minHeight=top?1.085:Math.max(.92,Math.SQRT2*direction.z+.15)
  const half=Math.max(top?1.085:1.46,minHeight*w/h)/2
  cam.left=-half;cam.right=half;cam.top=half*h/w;cam.bottom=-cam.top
  cam.updateProjectionMatrix()
  models.forEach((m,i)=>{
   const spans=section(m,cut)
   projection(plots[i].canvas,m,cam,target,mode==='Joints',spans)
   if(mode!=='Joints')elevation(plots[i].graph,m,spans)
  })
 }
 const repaint=()=>{if(!frame)frame=requestAnimationFrame(render)}
 const observer=new ResizeObserver(repaint)
 plots.forEach(({canvas,graph},i)=>{
  const o=orbits[i]
  o.minZoom=.55;o.maxZoom=7;o.maxPolarAngle=Math.PI*.48
  o.addEventListener('change',repaint)
  observer.observe(canvas);observer.observe(graph)
 })
 function view(next){
  mode=next
  const top=mode!=='Angle'
  cam.zoom=1
  target.set(0,0,top?0:.04)
  cam.position.set(...(top?[0,-.00001,3]:[1.2,-2.1,1.59]))
  for(const orbit of orbits){orbit.enableRotate=!top;orbit.update()}
  repaint()
 }
 return {view,set(data){models=data;repaint()}}
}
