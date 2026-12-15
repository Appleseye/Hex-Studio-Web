import {navigation} from './navigation.js'
import {periodic} from './periodic.js'
import {stripHeight,stripDown,stripXY,weaveKind,weaveOffsets,key,xy,clamp,profile} from './model.js'
// Canvas Y increases downwards. Painting already flips the model's Y.
export function screenCell(dx,dy,unit,layout,settings){
 if(periodic(layout,settings))return periodic(layout,settings).hit(dx/unit,-dy/unit)
 if(layout==='strip'){
  const x=2*dx/unit,y=dy/unit,band=Math.floor((y+.5)/stripHeight)
  const q=band+2*Math.round((x-band)/2),h=y-band*stripHeight-.5
  if(h<0)return {q,r:band*2}
  return {q:Math.abs(x-q)<=1-h*2/Math.sqrt(3)?q:q+Math.sign(x-q),r:band*2+1}
 }
 if(layout==='weave'){
  const x=dx/unit,y=dy/unit
  let best=Infinity,center
  for(let j=Math.floor(y/Math.sqrt(3));j<=Math.ceil(y/Math.sqrt(3));j++){
   const q=j+2*Math.round((x-j)/2),dist=(q-x)**2+(j*Math.sqrt(3)-y)**2
   if(dist<best){best=dist;center={q,r:3*j}}
  }
  const {q,r}=center
  for(const [a,b] of weaveOffsets)if((x-q)*a+(y-r/Math.sqrt(3))*b/Math.sqrt(3)>1)return {q:q+a,r:r+b}
  return center
 }
 if(layout==='triangle'){
  const x=2*dx/unit,y=2*dy/(unit*Math.sqrt(3)),r=Math.floor(y)
  const up=2*Math.round((x-r)/2)+r
  return {q:Math.abs(x-up)<=y-r?up:up+Math.sign(x-up),r}
 }
 if(layout){
  const x=dx/unit,y=dy/unit,q=Math.round(x),r=Math.round(y)
  if(layout==='mixed'&&Math.abs(x-q)+Math.abs(y-r)>Math.SQRT1_2)return {q:Math.floor(x)+.5,r:Math.floor(y)+.5}
  return {q,r}
 }
 const a=dx*2/(unit*Math.sqrt(3)),b=dy/unit-a/2,c=-a-b
 let q=Math.round(a),r=Math.round(b),s=Math.round(c)
 if(Math.abs(a-q)>Math.max(Math.abs(b-r),Math.abs(c-s)))q=-r-s
 else if(Math.abs(b-r)>Math.abs(c-s))r=-q-s
 return {q,r}
}
const minGridUnit=12
export function grid(canvas,stroke,apply,hover,eraseBrush){
 const ctx=canvas.getContext('2d')
 let unit=50,x=0,y=0,drag,tool='Draw',parts=[],selected,layout,settings
 const w=()=>canvas.clientWidth,h=()=>canvas.clientHeight
 function fit(){
  if(!w()||!h())return
  if(!parts.length){unit=48;x=y=0;return paint()}
  const pts=parts.flatMap(t=>{
   const [x,y]=xy(t,1,layout,settings)
   return periodic(layout,settings)||layout==='weave'?profile(layout,t,1,settings).points.map(([a,b])=>[x+a,y+b]):[[x,y]]
  }),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
  const compact=getComputedStyle(canvas.closest('#stage').querySelector('[data-mode="Split"]')).display==='none'
  unit=Math.min(85,Math.max(minGridUnit,(w()-(compact?24:115))/(Math.max(...xs)-Math.min(...xs)+1.2)),Math.max(minGridUnit,(h()-(compact?98:155))/(Math.max(...ys)-Math.min(...ys)+1.2)))
  x=-(Math.max(...xs)+Math.min(...xs))*unit/2;y=(Math.max(...ys)+Math.min(...ys))*unit/2
  paint()
 }
 let cursor,previewKey
 function preview(p){
  const id=p?key(cell(p.u,p.v)):undefined
  cursor=p
  if(id!==previewKey)paint()
 }
 function paint(){
  if(!w()||!h())return
  const target=cursor&&cell(cursor.u,cursor.v)
  previewKey=target?key(target):undefined
  const valid=target&&Math.max(Math.abs(target.q),Math.abs(target.r))<=200
  const ghost=valid&&tool==='Draw'&&parts.length<127&&!parts.some(t=>key(t)===previewKey)
  const brush=valid&&tool!=='Draw'?eraseBrush(tool,target):null
  const ratio=Math.min(2,devicePixelRatio)
  const width=Math.floor(w()*ratio),height=Math.floor(h()*ratio)
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height)
  ctx.lineWidth=1;ctx.lineJoin='miter'
  ctx.scale(width/w(),height/h())
  ctx.translate(w()/2+x,h()/2+y)
  function path(q,r=0){
   const p=new Path2D()
   for(const [a,b] of profile(layout,{q,r},unit,settings).points)p.lineTo(a,-b)
   p.closePath();return p
  }
  const tri=layout==='triangle',primary=path(0),small=path(layout==='mixed'?.5:1)
  const weave=layout==='weave'?[path(1,-1),primary,path(1,1)]:null
  const strip=layout==='strip'?[primary,path(0,1),path(1,1)]:null
  const stripPath=t=>strip[t.r%2===0?0:stripDown(t)?1:2]
  const motif=periodic(layout,settings)
  const paths=motif?.faces.map((_,i)=>layout==='voronoi'?path(i%9,Math.floor(i/9)):path(i))
  if(motif){
   if(unit>=minGridUnit){
    ctx.strokeStyle='#39313a'
    motif.nearby(-x/unit,y/unit,w()/2/unit+2,h()/2/unit+2,t=>{
     if(Math.abs(t.q)>200||Math.abs(t.r)>200)return
     const [u,v]=motif.position(t)
     ctx.save();ctx.translate(u*unit,-v*unit);ctx.stroke(paths[motif.index(t)]);ctx.restore()
    })
   }
  }else if(strip&&unit>=minGridUnit){
   ctx.strokeStyle='#39313a'
   for(let r=-200;r<=200;r++){
    if(Math.abs(r*unit*stripHeight/2+y)>h()/2+2*unit)continue
    for(let q=-200;q<=200;q++){
     const t={q,r}
     if(Math.abs(q*unit/2+x)>w()/2+unit||(!(r%2)&&!stripDown(t)))continue
     const [u,v]=stripXY(t,unit)
     ctx.save();ctx.translate(u,-v);ctx.stroke(stripPath(t));ctx.restore()
    }
   }
  }else if(weave&&unit>=minGridUnit){
   ctx.strokeStyle='#39313a'
   const firstRow=Math.max(-200,Math.floor((-h()/2-y-unit)*Math.sqrt(3)/unit))
   for(let r=firstRow;r<=200&&r*unit/Math.sqrt(3)+y<h()/2+unit;r++){
    for(let q=-200+Math.abs(r%2);q<=200;q+=2){
     if(Math.abs(q*unit+x)>w()/2+unit)continue
     ctx.save();ctx.translate(q*unit,r*unit/Math.sqrt(3));ctx.stroke(weave[1+weaveKind(r)]);ctx.restore()
    }
   }
  }else if(unit>=minGridUnit){
   ctx.strokeStyle='#39313a'
   for(const offset of layout==='mixed'?[0,.5]:[0]){
    for(let q=-200+offset;q<=200;q++){
     const u=q*unit*(tri?.5:layout?1:Math.sqrt(3)/2)
     if(Math.abs(u+x)>w()/2+unit)continue
     const shift=layout?0:q/2,dy=tri?unit*Math.sqrt(3)/2:unit
     const a=Math.max(-200,Math.floor((-h()/2-y)/dy-shift)-1),b=Math.min(200,Math.ceil((h()/2-y)/dy-shift))
     for(let r=a+offset;r<=Math.min(200,b+offset);r++){
      const inverted=tri&&(q+r)%2
      ctx.save();ctx.translate(u,tri?(r+(inverted?1:2)/3)*dy:(r+shift)*unit);ctx.stroke(inverted||offset?small:primary);ctx.restore()
     }
    }
   }
  }
  if(ghost){
   const [u,v]=xy(target,unit,layout,settings)
   const shape=path(target.q,target.r)
   ctx.save();ctx.translate(u,-v)
   ctx.fillStyle='rgba(255,173,130,.32)';ctx.fill(shape)
   ctx.lineWidth=clamp(unit*.035,1,2);ctx.lineJoin='round'
   ctx.strokeStyle='#ffbd98';ctx.stroke(shape)
   ctx.restore()
  }
  ctx.font='bold '+clamp(unit*.24,10,19)+'px Space';ctx.textAlign='center';ctx.textBaseline='middle'
  const outlines=new Path2D(),erasing=new Path2D()
  for(const t of parts){
   const [u,v]=xy(t,unit,layout,settings),hex=motif?paths[motif.index(t)]:strip?stripPath(t):weave?weave[1+weaveKind(t.r)]:(tri?(t.q+t.r)%2:!Number.isInteger(t.q))?small:primary
   ctx.save();ctx.translate(u,-v);ctx.fillStyle=t.color;ctx.fill(hex)
   ctx.strokeStyle='#181319';ctx.stroke(hex)
   if(brush?.has(key(t))){
    ctx.fillStyle='#b51f3aeb';ctx.fill(hex)
    erasing.addPath(hex,{e:u,f:-v})
   }else if(selected?.has(key(t)))outlines.addPath(hex,{e:u,f:-v})
   const light=[1,3,5].reduce((sum,j,i)=>{
    const v=parseInt(t.color.slice(j,j+2),16)/255
    return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
   },0)
   ctx.fillStyle=!brush?.has(key(t))&&light>.179?'#090607':'white'
   if(unit>=21)ctx.fillText(t.i+1,0,0,unit*(hex===small?.35:.8))
   if(t.height!=null&&unit>=16)ctx.fillRect(-2,unit*(t.n===3?.15:hex===small?.2:.3),4,4)
   ctx.restore()
  }
  // Stroke once above all fills so neighboring tiles cannot cover half an edge.
  ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='#fff';ctx.stroke(outlines)
  ctx.strokeStyle='#ffad98';ctx.stroke(erasing)
 }
 function cell(u,v){
  return screenCell(u-w()/2-x,v-h()/2-y,unit,layout,settings)
 }
 // Snapshot coordinates during dispatch. Cached event offsets can change
 // after dispatch or pointer capture, especially during multi-touch.
 function point(e){
  const rect=canvas.getBoundingClientRect()
  return {u:(e.clientX-rect.left)*w()/rect.width,v:(e.clientY-rect.top)*h()/rect.height}
 }
 function move({u,v}){
  if(drag.tool!=='Pan'&&(u<0||v<0||u>=w()||v>=h())){
   drag.outside=true
   return
  }
  if(drag.outside){drag.x=u;drag.y=v;drag.outside=false}
  const dx=u-drag.x,dy=v-drag.y
  if(drag.tool==='Pan'){x+=dx;y+=dy;paint()}
  else{
   const cells=[]
   const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)*3/unit))
   for(let i=drag.seen.size?1:0;i<=steps;i++){
    const t=cell(drag.x+i*dx/steps,drag.y+i*dy/steps)
    if(!drag.seen.has(key(t))&&Math.max(Math.abs(t.q),Math.abs(t.r))<=200){
     drag.seen.add(key(t));cells.push(t)
    }
   }
   if(cells.length)apply(drag.tool,cells)
  }
  drag.x=u;drag.y=v
 }
 const touches=new Map()
 function gesture(){
  const [a,b]=touches.values()
  return {u:(a.u+b.u)/2,v:(a.v+b.v)/2,
   distance:Math.max(1,Math.hypot(b.u-a.u,b.v-a.v))}
 }
 canvas.onpointerdown=e=>{
  const p=point(e)
  if(e.pointerType==='touch'){
   touches.set(e.pointerId,p)
   canvas.setPointerCapture(e.pointerId)
   if(touches.size>1){drag=null;preview();return}
  }
  if(drag)return
  hover();canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:p.u,y:p.v,seen:new Set(),tool:e.button===2?'Erase':e.button===1||e.shiftKey?'Pan':tool}
  stroke(e.ctrlKey||e.metaKey)
  if(e.pointerType==='touch'&&(tool==='Draw'||tool==='Erase'||tool==='Wide erase'))preview(p)
  else{
   preview()
   if(e.pointerType!=='touch')move(p)
  }
 }
 canvas.onpointermove=e=>{
  const p=point(e)
  if(!touches.has(e.pointerId)){
   if(drag?.id===e.pointerId)move(p)
   else if(!drag&&!touches.size&&e.pointerType!=='touch'){
    preview(!e.shiftKey&&(tool==='Draw'||tool==='Erase'||tool==='Wide erase')?p:null)
    hover(key(cell(p.u,p.v)),e)
   }
   return
  }
  if(touches.size>=2){
   const a=gesture()
   touches.set(e.pointerId,p)
   const b=gesture()
   x+=b.u-a.u;y+=b.v-a.v
   zoom(b.distance/a.distance,b.u,b.v)
  }else{
   touches.set(e.pointerId,p)
   if(drag?.id===e.pointerId&&Math.hypot(p.u-drag.x,p.v-drag.y)>4){preview();move(p)}
  }
 }
 canvas.onpointerup=e=>{
  if(drag?.id===e.pointerId){
   if(touches.has(e.pointerId)){
    // A tap belongs to the initial contact. Never interpolate a stroke
    // to a stale or missing coordinate reported on finger lift.
    const last=touches.get(e.pointerId)
    move(drag.seen.size||drag.tool==='Pan'?last:{u:drag.x,v:drag.y})
   }
   if(!touches.has(e.pointerId)&&(point(e).u!==drag.x||point(e).v!==drag.y))move(point(e))
   drag=null
  }
  preview()
  touches.delete(e.pointerId)
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  preview()
  touches.delete(e.pointerId)
  if(drag?.id===e.pointerId)drag=null
 }
 canvas.onpointerleave=()=>{preview();hover()}
 canvas.oncontextmenu=e=>e.preventDefault()
 function zoom(f,u=w()/2,v=h()/2){
  const next=clamp(unit*f,minGridUnit,190)
  x+=(u-w()/2-x)*(1-next/unit);y+=(v-h()/2-y)*(1-next/unit)
  unit=next;paint()
 }
 navigation(canvas,(dx,dy)=>{x+=dx;y+=dy;paint()},null,(f,e)=>{
  const {u,v}=point(e)
  zoom(f,u,v)
 })
 canvas.onwheel=e=>{e.preventDefault();const {u,v}=point(e);if(e.deltaY>0&&unit<=minGridUnit)return;zoom(Math.exp(-e.deltaY*.0015),u,v)}
 new ResizeObserver(paint).observe(canvas)
 return {fit,zoom,setTool:v=>{tool=v;preview()},update:(data,k)=>{settings=data;layout=data.layout;parts=data.parts;selected=k;paint()}}
}
