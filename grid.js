import {key,xy,clamp} from './model.js'
export function grid(canvas,stroke,apply,hover){
 const ctx=canvas.getContext('2d')
 let unit=50,x=0,y=0,drag,tool='Draw',parts=[],selected
 const w=()=>canvas.clientWidth,h=()=>canvas.clientHeight
 function fit(){
  if(!w())return
  if(!parts.length){unit=48;x=y=0;return paint()}
  const pts=parts.map(t=>xy(t,1)),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
  const compact=canvas.closest('#stage').querySelector('#modeMenu').offsetWidth>0
  unit=Math.min(85,Math.max(1,(w()-(compact?24:115))/(Math.max(...xs)-Math.min(...xs)+1.2)),Math.max(1,(h()-(compact?98:155))/(Math.max(...ys)-Math.min(...ys)+1)))
  x=-(Math.max(...xs)+Math.min(...xs))*unit/2;y=(Math.max(...ys)+Math.min(...ys))*unit/2
  paint()
 }
 function paint(){
  if(!w())return
  const ratio=Math.min(2,devicePixelRatio)
  canvas.width=w()*ratio;canvas.height=h()*ratio
  ctx.scale(ratio,ratio)
  ctx.translate(w()/2+x,h()/2+y)
  const hex=new Path2D()
  for(let i=0;i<6;i++)hex.lineTo(unit*Math.cos(i*Math.PI/3)/Math.sqrt(3),unit*Math.sin(i*Math.PI/3)/Math.sqrt(3))
  hex.closePath()
  if(unit>=9){
   ctx.strokeStyle='#39313a'
   for(let q=-200;q<=200;q++){
    const u=q*unit*Math.sqrt(3)/2
    if(Math.abs(u+x)>w()/2+unit)continue
    const a=Math.max(-200,Math.floor((-h()/2-y)/unit-q/2)),b=Math.min(200,Math.ceil((h()/2-y)/unit-q/2))
    for(let r=a;r<=b;r++){
     const v=(r+q/2)*unit
     ctx.save();ctx.translate(u,v);ctx.stroke(hex);ctx.restore()
    }
   }
  }
  ctx.font='bold '+clamp(unit*.24,10,19)+'px Space';ctx.textAlign='center';ctx.textBaseline='middle'
  for(const t of parts){
   const [u,v]=xy(t,unit)
   ctx.save();ctx.translate(u,-v);ctx.fillStyle=t.color;ctx.fill(hex)
   ctx.lineWidth=key(t)===selected?3:1;ctx.strokeStyle=key(t)===selected?'#fff':'#181319';ctx.stroke(hex)
   ctx.fillStyle=parseInt(t.color.slice(3,5),16)>144?'#241319':'white'
   if(unit>=21)ctx.fillText(t.i+1,0,0)
   if(t.height!=null&&unit>=16)ctx.fillRect(-2,unit*.3,4,4)
   ctx.restore()
  }
 }
 function cell(u,v){
  const a=(u-w()/2-x)*2/(unit*Math.sqrt(3)),b=-(v-h()/2-y)/unit-a/2,c=-a-b
  let q=Math.round(a),r=Math.round(b),s=Math.round(c)
  if(Math.abs(a-q)>Math.max(Math.abs(b-r),Math.abs(c-s)))q=-r-s
  else if(Math.abs(b-r)>Math.abs(c-s))r=-q-s
  return {q,r}
 }
 function move(e){
  const u=e.offsetX,v=e.offsetY
  if(!drag)return hover(key(cell(u,v)),e)
  const dx=u-drag.x,dy=v-drag.y
  if(drag.tool==='Pan'){x+=dx;y+=dy;paint()}
  else{
   const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)*3/unit))
   for(let i=1;i<=steps;i++){
    const t=cell(drag.x+i*dx/steps,drag.y+i*dy/steps)
    if(!drag.seen.has(key(t))&&Math.max(Math.abs(t.q),Math.abs(t.r))<=200){
     drag.seen.add(key(t));apply(drag.tool,t)
    }
   }
  }
  drag.x=u;drag.y=v
 }
 const touches=new Map()
 function gesture(){
  const [a,b]=touches.values()
  return {u:(a.offsetX+b.offsetX)/2,v:(a.offsetY+b.offsetY)/2,
   distance:Math.max(1,Math.hypot(b.offsetX-a.offsetX,b.offsetY-a.offsetY))}
 }
 canvas.onpointerdown=e=>{
  if(e.pointerType==='touch'){
   touches.set(e.pointerId,e)
   canvas.setPointerCapture(e.pointerId)
   if(touches.size>1){drag=null;return}
  }
  if(drag)return
  hover();canvas.setPointerCapture(e.pointerId)
  drag={x:e.offsetX,y:e.offsetY,seen:new Set(),tool:e.button===2?'Erase':e.button===1||e.shiftKey?'Pan':tool}
  stroke()
  if(e.pointerType!=='touch')move(e)
 }
 canvas.onpointermove=e=>{
  if(!touches.has(e.pointerId))return move(e)
  if(touches.size>=2){
   const a=gesture()
   touches.set(e.pointerId,e)
   const b=gesture()
   x+=b.u-a.u;y+=b.v-a.v
   zoom(b.distance/a.distance,b.u,b.v)
  }else if(drag&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)>4)move(e)
 }
 canvas.onpointerup=e=>{
  if(drag&&touches.has(e.pointerId))move(e)
  touches.delete(e.pointerId);drag=null
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);drag=null}
 canvas.onpointerleave=()=>hover()
 canvas.oncontextmenu=e=>e.preventDefault()
 function zoom(f,u=w()/2,v=h()/2){
  const next=clamp(unit*f,1,190)
  x+=(u-w()/2-x)*(1-next/unit);y+=(v-h()/2-y)*(1-next/unit)
  unit=next;paint()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)}
 new ResizeObserver(paint).observe(canvas)
 return {fit,zoom,setTool:v=>tool=v,update:(data,k)=>{parts=data.parts;selected=k;paint()}}
}
