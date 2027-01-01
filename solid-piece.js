import {solidColor} from './solid-colors.js'
import {faceID} from './solid-project.js'

const elevation=a=>Math.max(-1.55,Math.min(1.55,a))
const color=(base,gain,lift=0)=>'rgb('+base.map(v=>Math.round(v*gain+lift)).join(',')+')'
const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))

// Inspect the actual mitered panel and its matching crown. The panel STL
// sits outside down. Turn it over about its first edge direction before
// putting the crown on it. Both mating surfaces now lie at Z = 0.
function part(mesh,hex,panel=false){
 const {vertProperties:v,triVerts:indices}=mesh
 const sign=panel?-1:1,points=[]
 for(let i=0;i<v.length;i+=3)points.push([v[i],sign*v[i+1],sign*v[i+2]])
 return {points,indices,base:channels(hex),panel}
}

export function createPiecePreview(host){
 const frame=document.createElement('div'),canvas=document.createElement('canvas')
 const ctx=canvas.getContext('2d'),button=document.createElement('button')
 frame.style.cssText='position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit'
 canvas.style.cssText='display:block;width:100%;height:100%;cursor:grab;touch-action:none;outline-offset:-3px'
 canvas.tabIndex=0
 canvas.title='Drag to rotate. Arrow keys turn the piece. Home resets the view.'
 button.type='button'
 button.hidden=true
 button.style.cssText='position:absolute;right:5px;top:5px;display:grid;place-items:center;width:28px;height:28px;min-height:0;margin:0;padding:0;border:1px solid #ffd8ad59;border-radius:5px;color:#f6d3af;background:#21181bc9;cursor:pointer'
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" style="width:17px;height:17px" aria-hidden="true"><path d="m2 8 10-5 10 5-10 5zM2 16l10 5 10-5M2 16l5-2.5m10 0 5 2.5"/></svg>'
 frame.append(canvas,button);host.append(frame)
 let body,crown,baseWidth,offset=0,target=0,drag,request=0,disposed=false
 let yaw=Math.PI-.38,pitch=.53,brightness=1
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function queue(){
  if(!disposed&&!request)request=requestAnimationFrame(draw)
 }
 const observer=new ResizeObserver(queue)
 observer.observe(frame)
 function draw(){
  request=0
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ratio=Math.min(2,Math.sqrt(500000/(w*h)))
  const width=Math.round(w*ratio),height=Math.round(h*ratio)
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  ctx.setTransform(width/w,0,0,height/h,0,0)
  ctx.clearRect(0,0,w,h)
  if(!body)return
  offset+=.24*(target-offset)
  if(reduced.matches||Math.abs(target-offset)<.004)offset=target
  else queue()
  const travel=baseWidth*.32,lift=offset*travel
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),s=Math.sin(pitch)
  // Camera coordinates, +Z toward the eye and +Y up.
  function project([x,y,z],gap=0){
   const r=b*x-a*y
   return [a*x+b*y,c*(z+gap)-s*r,s*(z+gap)+c*r]
  }
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
  let highest=-Infinity,lowest=Infinity
  const faces=[]
  let rimPoints
  function add({points,indices,base,panel}){
   const projected=points.map(p=>project(p,panel?0:lift))
   if(panel)rimPoints=projected.filter((_,i)=>points[i][2]===0)
   for(const [x,y] of projected){
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.max(top,y);bottom=Math.min(bottom,y)
    // Reserve the full travel for both positions so lifting a crown
    // keeps the same scale even in the small piece inspector.
    highest=Math.max(highest,panel?y:y+c*(travel-lift))
    lowest=Math.min(lowest,panel?y:y-c*lift)
   }
   for(let i=0;i<indices.length;i+=3){
    const j=indices[i],k=indices[i+1],m=indices[i+2]
    const p=projected[j],q=projected[k],r=projected[m]
    const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2]
    const u=r[0]-p[0],v=r[1]-p[1],t=r[2]-p[2]
    const nz=x*v-y*u
    if(nz<=0)continue
    const nx=y*t-z*v,ny=z*u-x*t,l=Math.hypot(nx,ny,nz)
    const key=Math.max(0,(-.56*nx+.72*ny+.41*nz)/l)
    const rim=Math.max(0,(.86*nx+.49*ny)/l)
    const gain=(.52+.58*key+.13*rim)*brightness
    const fill=color(base,gain,10*rim+3)
    const level=(points[j][2]+points[k][2]+points[m][2])/3
    faces.push({p,q,r,fill,level,panel})
   }
  }
  add(body)
  if(crown)add(crown)
  const scale=Math.min(w*.84/(right-left),h*.8/(highest-lowest))
  const x0=w/2-(left+right)*scale/2,y0=h*.48+(top+bottom)*scale/2
  ctx.save()
  ctx.translate(w/2,y0-bottom*scale+4)
  const shadow=ctx.createRadialGradient(0,0,0,0,0,1)
  shadow.addColorStop(0,'#10080bb0');shadow.addColorStop(1,'#10080b00')
  ctx.scale((right-left)*scale*.61,h*.095)
  ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2)
  ctx.restore()
  ctx.setTransform(scale*width/w,0,0,-scale*height/h,x0*width/w,y0*height/h)
  ctx.lineJoin='round'
  ctx.lineWidth=1.15/scale
  // The slab and each crown band are convex. Bands occupy disjoint Z
  // intervals, so the order along any viewing ray follows their Z values.
  // This also handles the underside and the ledges of twisted tiers.
  faces.sort((x,y)=>s*(x.level-y.level))
  let guide=lift>0&&crown,ink=s>0
  function border(){
   ctx.beginPath()
   for(const [x,y] of rimPoints)ctx.lineTo(x,y)
   ctx.closePath();ctx.strokeStyle='#f8d8b05e';ctx.lineWidth=.72/scale;ctx.stroke()
   ctx.lineWidth=1.15/scale;ink=false
  }
  for(const {p,q,r,fill,panel} of faces){
   if(ink&&!panel)border()
   if(guide&&panel===(s<0)){
    ctx.save()
    ctx.strokeStyle='#ffe2bd99';ctx.lineWidth=1/scale
    ctx.setLineDash([3/scale,3/scale])
    ctx.beginPath()
    for(const v of crown.points){
     if(v[2]!==0)break
     const [x,y]=project(v)
     ctx.lineTo(x,y)
    }
    ctx.closePath();ctx.stroke()
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,c*lift);ctx.stroke()
    ctx.restore()
    guide=false
   }
   ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(r[0],r[1]);ctx.closePath()
   ctx.fillStyle=ctx.strokeStyle=fill
   ctx.fill();ctx.stroke()
  }
  if(ink)border()
 }
 function reset(){yaw=Math.PI-.38;pitch=.53;queue()}
 canvas.onpointerdown=e=>{
  if(drag||!e.isPrimary||e.button!==0)return
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,yaw,pitch}
  canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'
 }
 canvas.onpointermove=e=>{
  if(e.pointerId!==drag?.id||!canvas.clientWidth||!canvas.clientHeight)return
  yaw=drag.yaw+(e.clientX-drag.x)*Math.PI/canvas.clientWidth
  pitch=elevation(drag.pitch+(e.clientY-drag.y)*Math.PI/canvas.clientHeight)
  queue()
 }
 canvas.onlostpointercapture=()=>{drag=null;canvas.style.cursor='grab'}
 canvas.ondblclick=reset
 canvas.onkeydown=e=>{
  if(e.key==='Home')reset()
  else if(e.key==='ArrowLeft')yaw-=.16
  else if(e.key==='ArrowRight')yaw+=.16
  else if(e.key==='ArrowUp')pitch=elevation(pitch+.13)
  else if(e.key==='ArrowDown')pitch=elevation(pitch-.13)
  else return
  e.preventDefault();queue()
 }
 function separate(on){
  target=Number(on)
  button.setAttribute('aria-pressed',String(on))
  button.title=on?'Seat crown':'Lift crown'
  button.setAttribute('aria-label',button.title)
  button.style.background=on?'#874536':'#21181bc9'
  queue()
 }
 button.onclick=()=>separate(!target)
 separate(false)
 function update(model,doc,id=1){
  const face=model?.faces[id-1],cap=model?.caps?.[id-1]
  if(!face){
   body=crown=null;button.hidden=true;canvas.tabIndex=-1
   canvas.removeAttribute('aria-label');offset=0;separate(false);return
  }
  canvas.tabIndex=0
  body=part(face.flat,solidColor(face,doc.palette,doc.colors),true)
  crown=cap?part(cap.flat,doc.crownColor):null
  baseWidth=2*Math.max(...face.outline.map(([x,y])=>Math.hypot(x,y)))
  brightness=.76+.42*(doc.light??.6)
  button.hidden=!crown
  if(!crown){offset=0;separate(false)}
  canvas.setAttribute('aria-label',faceID(id)+(crown?' with crown':'')+'. Drag or use arrow keys to rotate. Home resets.')
  queue()
 }
 function dispose(){
  disposed=true
  observer.disconnect();cancelAnimationFrame(request)
  frame.remove()
 }
 return {update,dispose}
}
