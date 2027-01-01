import * as T from 'three'

// Grid distances, meshes and the assembly use the same millimeter coordinates.
export const gridScale=inch=>inch?
 {minor:12.7,major:76.2,step:3,unit:'in',note:'½ in grid · 3 in bold'}:
 {minor:10,major:60,step:60,unit:'mm',note:'10 mm grid · 60 mm bold'}

// Find the exposed edges of the projected box. Labels have a single run per
// axis even when two planes share it. Distances start at the back left corner.
export function gridMarks(camera,w,h,origin,extent,planes,scale,blocked=[]){
 const project=p=>{
  p.project(camera)
  return new T.Vector2(w*(1+p.x)/2,h*(1-p.y)/2)
 }
 const zero=project(origin.clone())
 const axes=[new T.Vector3(1,0,0),new T.Vector3(0,-1,0),new T.Vector3(0,0,1)]
 const ends=axes.map((v,i)=>project(origin.clone().addScaledVector(v,extent.getComponent(i))).sub(zero))
 const marks=[]
 const valid=(x,y,r)=>x>r+5&&x<w-r-5&&y>18&&y<h-22&&
  blocked.every(b=>x+r<b.left||x-r>b.right||y+9<b.top||y-9>b.bottom)&&
  marks.every(p=>Math.abs(x-p.x)>p.r+r+6||Math.abs(y-p.y)>19)
 for(const [i,axis] of ['X','Y','Z'].entries()){
  const delta=ends[i],length=delta.length(),mm=extent.getComponent(i)
  const pitch=length*scale.major/mm
  if(length<24||pitch<1)continue
  const normal=new T.Vector2(-delta.y,delta.x).normalize()
  const dots=ends.map(v=>v.dot(normal))
  const stride=2**Math.max(0,Math.ceil(Math.log2(46/pitch)))
  const limit=Math.floor((mm+.0001)/scale.major)
  const dir=delta.clone().normalize()
  let best=[],priority=0
  for(const [a,b,name] of [[0,1,'xy'],[0,2,'xz'],[1,2,'yz']]){
   if(!planes[name]||i!==a&&i!==b)continue
   const j=i===a?b:a,k=3-i-j
   for(const edge of [1,0]){
    const sign=(edge?1:-1)*Math.sign(dots[j])
    // A ruler belongs outside the silhouette, never on top of the work.
    const exposed=Math.abs(dots[j])-Math.max(0,sign*dots[k])
    if(exposed<10||sign*dots[k]>3)continue
    const start=zero.clone().addScaledVector(ends[j],edge)
    const out=normal.clone().multiplyScalar(sign)
    const score=Math.min(1,exposed/40)*(edge?1:.92)*(name==='xy'?1:.95)
    const row=[]
    for(let n=0;n<=limit;n+=stride){
     const p=start.clone().addScaledVector(dir,n*pitch)
     const first=!row.length,value=String(n*scale.step)
     const text=first?axis+' '+value+(scale.unit==='in'?'″':' mm'):value,r=text.length*3.2+2
     const distance=12+Math.abs(out.x)*r
     // Near a corner, slide a tick caption a few pixels along its baseline.
     // Keep the leader attached to its original grid intersection.
     for(const shift of [0,12,-12,24,-24]){
      const x=p.x+out.x*distance+dir.x*shift,y=p.y+out.y*distance+dir.y*shift
      if(p.x<1||p.x>w-1||p.y<1||p.y>h-1||!valid(x,y,r))continue
      if(row.some(m=>Math.abs(x-m.x)<r+m.r+6&&Math.abs(y-m.y)<19))continue
      row.push({x,y,r,text,p,out,first,score,axis,n,shift})
      break
     }
    }
    const weight=score*Math.min(3,row.length)
    if(weight>priority){best=row;priority=weight}
   }
  }
  marks.push(...best)
 }
 return marks
}

export function gridRuler(host){
 // Headless projection tests can run the same model and camera with no DOM.
 if(!host?.closest||!globalThis.document?.createElement){
  const noop=()=>{}
  return {draw:noop,motion:noop,tint:noop,show:noop,units:noop,dispose:noop}
 }
 const canvas=document.createElement('canvas')
 canvas.className='gridRuler'
 canvas.setAttribute('aria-hidden','true')
 canvas.hidden=true
 host.append(canvas)
 const common='#modes,#views,#viewMenu,#backdropButton,#surfaces,#hint,#jointStatus,#densityDock,#fullHint,#printAlert,#keyPreview'
 const poly='#polyStage .glass,#polyCue,#polyCamera,#polyModes,#polyTime,#polySpread,#polySnapHint,#polySnapPress,#polySnapControls'
 let enabled=true,light=false,scale=gridScale(false),settle
 function draw(camera,w,h,origin,extent,guides){
  const {xy,xz,yz}=guides
  if(!enabled||!(xy.visible||xz.visible||yz.visible)){
   if(!canvas.hidden)canvas.hidden=true
   return
  }
  if(canvas.hidden)canvas.hidden=false
  const rect=host.getBoundingClientRect(),blocked=[]
  // Camera and background controls can move between the two workspaces.
  const solid=host.closest('#polyStage')
  const stage=host.closest('#stage')||solid
  if(solid){
   // Keep the axis indicator legible in the corner of the viewport.
   const edge=Math.min(w,h)<420?91:125
   blocked.push({left:0,right:edge,top:0,bottom:edge+58})
  }
  for(const control of stage?.querySelectorAll(solid?common+','+poly:common)??[]){
   const b=control.getBoundingClientRect()
   if(b.width&&b.height)blocked.push({left:b.left-rect.left-4,right:b.right-rect.left+4,top:b.top-rect.top-4,bottom:b.bottom-rect.top+4})
  }
  const ratio=Math.min(globalThis.devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio)
  if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio)
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 11px Space, system-ui, sans-serif'
  for(const {x,y,text,p,out,first,score,shift} of gridMarks(camera,w,h,origin,extent,{xy:xy.visible,xz:xz.visible,yz:yz.visible},scale,blocked)){
   ctx.globalAlpha=score*(first?.94:.73)
   const ink=first?(light?'#873919':'#ffc099'):(light?'#382f32':'#fce8da')
   ctx.strokeStyle=ink;ctx.lineWidth=1.35
   ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+5*out.x,p.y+5*out.y)
   if(shift)ctx.lineTo(x-out.x*(8+Math.abs(out.x)*text.length*3.2),y-out.y*(8+Math.abs(out.x)*text.length*3.2))
   ctx.stroke()
   ctx.lineJoin='round';ctx.lineWidth=3
   ctx.strokeStyle=light?'#fff4e4a8':'#1e101ac2'
   ctx.strokeText(text,x,y);ctx.fillStyle=ink;ctx.fillText(text,x,y)
  }
 }
 function motion(){
  if(canvas.hidden)return
  if(!settle)canvas.classList.add('moving')
  clearTimeout(settle)
  settle=setTimeout(()=>{canvas.classList.remove('moving');settle=null},150)
 }
 function dispose(){
  clearTimeout(settle)
  canvas.remove()
 }
 return {draw,motion,dispose,tint:v=>light=v,show:v=>enabled=v,units:v=>scale=v}
}
