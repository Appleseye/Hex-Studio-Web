import {navigation} from './navigation.js'
import {scatterExtent} from './scatter.js'
import {inRange,tileLimit} from './free-field.js'
import {sectionAddress,sectionLimit} from './section-config.js'
import {boundsOf} from './section-bounds.js'
import {periodic} from './periodic.js'
import {stripHeight,stripDown,stripXY,weaveKind,weaveOffsets,key,xy,clamp,profile,neighborOffsets} from './model.js'
const draws=tool=>tool==='Draw'||tool==='Wide draw'
const erases=tool=>tool==='Erase'||tool==='Wide erase'
const allowed=(t,s)=>s?.sections?sectionAddress(t,s.relief?.field,s.layout):inRange(t,s?.relief?.field)
// A dense image has more corners than can safely be passed to Math.min
// in one call. Keep only four running bounds in both viewports.
export function mosaicBounds(parts,includeShape=true){
 if(!parts.length)return {left:0,back:0,sx:50,sy:50}
 if(includeShape){
  const {left,top:back,width:sx,height:sy}=boundsOf(parts)
  return {left,back,sx,sy}
 }
 let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity
 for(const {x,y} of parts){
  left=Math.min(left,x);right=Math.max(right,x)
  front=Math.min(front,y);back=Math.max(back,y)
 }
 return {left,back,sx:right-left,sy:back-front}
}
// Expand by one shared edge, even for mixed polygons and painted cells.
// The hover preview and the committed stroke must agree at the field boundary.
export function tileBrush(settings,tool,cells){
 if(tool!=='Wide draw'&&tool!=='Wide erase')return cells
 const result=new Map(),field=settings.relief?.field
 const grid=field&&periodic(settings.layout,settings)
 for(const t of cells){
  result.set(key(t),t)
  for(const offset of neighborOffsets(settings,t,profile(settings.layout,t,1,settings))){
   if(!offset)continue
   const b={q:t.q+offset[0],r:t.r+offset[1]}
   if(allowed(b,settings)&&(!grid||grid.enabled(b)))result.set(key(b),b)
  }
 }
 return [...result.values()]
}
// Canvas Y increases downwards. Painting already flips the model's Y.
export function screenCell(dx,dy,unit,layout,settings){
 return pick(dx,dy,unit,layout,periodic(layout,settings))
}
function pick(dx,dy,unit,layout,motif){
 if(motif)return motif.hit(dx/unit,-dy/unit)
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
// Keep a moving brush on its own layer. Hovering or dragging shouldn't
// regenerate a single cell, including when zoomed far out on the grid.
function densityOverlay(canvas){
 let layer,frame,request
 function hide(){
  if(frame)cancelAnimationFrame(frame)
  frame=request=null
  if(layer&&!layer.hidden){
   layer.hidden=true
   canvas.style.removeProperty('cursor')
  }
 }
 function render(){
  frame=null
  const {u,v,radius,mode,trace,targets}=request
  if(!layer){
   layer=document.createElement('canvas')
   layer.setAttribute('aria-hidden','true')
   layer.style.cssText='position:absolute;inset:0;pointer-events:none'
   canvas.after(layer)
  }
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return hide()
  const ratio=Math.min(2,devicePixelRatio)
  const width=Math.floor(w*ratio),height=Math.floor(h*ratio)
  if(layer.width!==width||layer.height!==height){
   layer.width=width;layer.height=height
   layer.style.width=w+'px';layer.style.height=h+'px'
  }
  layer.hidden=false
  canvas.style.cursor='none'
  const pen=layer.getContext('2d')
  pen.setTransform(width/w,0,0,height/h,0,0)
  pen.clearRect(0,0,w,h)
  const color=mode==='more'?'#ff966c':mode==='less'?'#65dac7':'#fff1d3'
  pen.lineCap=pen.lineJoin='round'
  if(trace){
   pen.strokeStyle=color+'24';pen.lineWidth=2*radius;pen.stroke(trace)
   pen.strokeStyle=color+'17';pen.lineWidth=radius;pen.stroke(trace)
  }
  pen.beginPath();pen.arc(u,v,radius,0,2*Math.PI)
  pen.fillStyle=color+'16';pen.fill()
  if(mode==='reset'){
   pen.moveTo(u-4,v);pen.arc(u,v,4,Math.PI,-.4*Math.PI,true)
   pen.moveTo(u-6,v-2);pen.lineTo(u-4,v);pen.lineTo(u-2,v-2)
  }else{
   pen.moveTo(u-4,v);pen.lineTo(u+4,v)
   if(mode==='more'){pen.moveTo(u,v-4);pen.lineTo(u,v+4)}
  }
  pen.strokeStyle='#160e17bc';pen.lineWidth=3.5;pen.stroke()
  pen.strokeStyle=color;pen.lineWidth=1.7;pen.stroke()
  if(targets?.length){
   pen.beginPath()
   for(const [a,b] of targets){pen.moveTo(a+3,b);pen.arc(a,b,3,0,2*Math.PI)}
   pen.strokeStyle='#26171f';pen.lineWidth=3;pen.stroke()
   pen.fillStyle=color;pen.fill()
  }
 }
 return {hide,show:(p,radius,mode,trace,targets)=>{
  request={...p,radius,mode,trace,targets}
  if(!frame)frame=requestAnimationFrame(render)
 }}
}

export function grid(canvas,stroke,apply,hover,commitDensity){
 const ctx=canvas.getContext('2d')
 let unit=50,x=0,y=0,drag,tool='Draw',parts=[],selected,layout,settings,framed
 const ink=densityOverlay(canvas)
 let reference
 let density={radius:1.5,mode:'more',strength:1}
 function cancelDensity(){
  if(drag?.tool==='Density')drag=null
  ink.hide()
 }
 const w=()=>canvas.clientWidth,h=()=>canvas.clientHeight
 let minFitUnit=minGridUnit,byKey,miniature,scheduled
 function index(){
  if(!byKey)byKey=new Map(parts.map(t=>[key(t),t]))
  return byKey
 }
 function requestPaint(){
  if(!settings?.sections&&parts.length<=256)return paint()
  scheduled??=requestAnimationFrame(()=>{scheduled=null;paint()})
 }
 // At extreme zoom on large displays keep the visible area inside the
 // scatter and the working set small enough to reuse the same faces.
 function minZoom(){
  if(settings?.sections)return minFitUnit
  // Let large imports fit on a phone without drawing an unbounded grid.
  // Keep the original zoom floor for ordinary sketches.
  const floor=settings?.image||settings?.relief?.image?Math.max(3,Math.sqrt(w()*h()/18000)):minGridUnit
  const normal=settings?.relief?.field!==3?floor:
   Math.max(floor,Math.max(w(),h())/(2*scatterExtent-8),Math.sqrt(w()*h()/17000))
  return minFitUnit<minGridUnit?Math.min(normal,minFitUnit):normal
 }
 function fit(){
  cancelDensity()
  if(!w()||!h())return
  if(!parts.length){framed=null;minFitUnit=minGridUnit;unit=48;x=y=0;return paint()}
  const full=settings.sections||!!periodic(layout,settings)||layout==='weave'
  const {left,back,sx,sy}=mosaicBounds(parts,full),scale=settings.width
  const compact=getComputedStyle(canvas.closest('#stage').querySelector('[data-mode="Split"]')).display==='none'
  const extra=settings?.relief?.image?35:0
  const margin=settings?.relief?.field?(compact?192:224)+extra:(compact?98:155)
  const fitted=Math.min(85,Math.max(w()*.28,w()-(compact?24:115))/(sx/scale+1.2),
   Math.max(h()*.28,h()-margin)/(sy/scale+1.2))
  minFitUnit=Math.min(minGridUnit,fitted*.8)
  unit=Math.max(minZoom(),fitted)
  x=-(left+sx/2)*unit/scale;y=(back-sy/2)*unit/scale
  if(settings?.relief?.field)y+=(compact?58:64)+extra/2
  paint()
  framed={x,y,unit,w:w(),h:h()}
 }
 let cursor,previewKey,cachedUnit,paths
 let backdrop
 function preview(p){
  const t=p&&cell(p.u,p.v),id=t?key(t):undefined
  cursor=p
  if(id!==previewKey)requestPaint()
 }
 function paint(){
  if(!w()||!h())return
  if(scheduled!=null){cancelAnimationFrame(scheduled);scheduled=null}
  if(settings?.relief?.field===3){
   const scale=Math.max(unit,minZoom())
   const overview=settings.sections||minFitUnit<minGridUnit
   const bound=length=>Math.max(0,(scatterExtent+2)*scale-(overview?0:length/2))
   x=clamp(x*scale/unit,-bound(w()),bound(w()))
   y=clamp(y*scale/unit,-bound(h()),bound(h()))
   unit=scale
  }
  const target=cursor&&cell(cursor.u,cursor.v)
  previewKey=target?key(target):undefined
  const valid=target&&allowed(target,settings)
  const footprint=valid?tileBrush(settings,tool,[target]):[]
  const brush=valid&&erases(tool)?new Set(footprint.map(key)):null
  const ratio=Math.min(2,devicePixelRatio)
  const width=Math.floor(w()*ratio),height=Math.floor(h()*ratio)
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height)
  ctx.lineWidth=1;ctx.lineJoin='miter'
  ctx.scale(width/w(),height/h())
  ctx.translate(w()/2+x,h()/2+y)
  function outline(points,scale=1){
   const p=new Path2D()
   for(const [a,b] of points)p.lineTo(a*scale,-b*scale)
   p.closePath();return p
  }
  const motif=periodic(layout,settings)
  function motifPath(t){
   const face=motif.faces[motif.index(t)]
   if(!paths.has(face))paths.set(face,outline(face.points,unit))
   return paths.get(face)
  }
  function drawField(pen){
   pen.strokeStyle='#39313a'
   motif.nearby(-x/unit,y/unit,w()/2/unit+2,h()/2/unit+2,t=>{
    if(!allowed(t,settings))return
    const [u,v]=motif.position(t)
    pen.save();pen.translate(u*unit,-v*unit);pen.stroke(motifPath(t));pen.restore()
   })
  }
  const path=(q,r=0)=>outline(profile(layout,{q,r},unit,settings).points)
  const tri=layout==='triangle',primary=!motif&&path(0),small=!motif&&path(layout==='mixed'?.5:1)
  const weave=layout==='weave'?[path(1,-1),primary,path(1,1)]:null
  const strip=layout==='strip'?[primary,path(0,1),path(1,1)]:null
  const stripPath=t=>strip[t.r%2===0?0:stripDown(t)?1:2]
  // At wide zoom, redrawing thousands of stationary polygons for every
  // hover is costly. Cache just the empty outlines at native resolution.
  const cacheGrid=settings?.relief?.field===3&&unit<32&&width*height<=9000000
  if(!cacheGrid)backdrop=null
  // At overview scale the empty field would often require calculating
  // hundreds of thousands of invisible cells outside the drawing.
  const dense=(settings?.sections||unit<minGridUnit)&&w()*h()>(motif?.dynamic?3600:18000)*unit*unit
  if(motif){
   // A continuous grid computes faces on demand. Reuse paths while their
   // faces are cached without pinning old geometry after a local edit.
   if(unit!==cachedUnit){cachedUnit=unit;paths=new WeakMap()}
   if(dense)backdrop=null
   else if(cacheGrid){
    const layer=backdrop?.layer??document.createElement('canvas')
    const transform=ctx.getTransform()
    if(backdrop?.motif!==motif||backdrop.unit!==unit||backdrop.x!==x||backdrop.y!==y||
       layer.width!==width||layer.height!==height||backdrop.w!==w()||backdrop.h!==h()){
     if(layer.width!==width)layer.width=width
     if(layer.height!==height)layer.height=height
     const pen=layer.getContext('2d')
     pen.resetTransform();pen.clearRect(0,0,width,height)
     pen.setTransform(transform)
     drawField(pen)
     backdrop={motif,layer,unit,x,y,w:w(),h:h()}
    }
    ctx.resetTransform();ctx.drawImage(layer,0,0);ctx.setTransform(transform)
   }else drawField(ctx)
  }else if(dense){
   backdrop=null
  }else if(strip){
   ctx.strokeStyle='#39313a'
   const range=settings?.sections?4096:200
   const firstRow=Math.max(-range,Math.floor((-h()-2*y-4*unit)/(unit*stripHeight)))
   const firstCol=Math.max(-range,Math.floor((-w()-2*x-2*unit)/unit))
   for(let r=firstRow;r<=range&&r*unit*stripHeight/2+y<=h()/2+2*unit;r++){
    for(let q=firstCol;q<=range&&q*unit/2+x<=w()/2+unit;q++){
     const t={q,r}
     if(Math.abs(q*unit/2+x)>w()/2+unit||(!(r%2)&&!stripDown(t)))continue
     const [u,v]=stripXY(t,unit)
     ctx.save();ctx.translate(u,-v);ctx.stroke(stripPath(t));ctx.restore()
    }
   }
  }else if(weave){
   ctx.strokeStyle='#39313a'
   const range=settings?.sections?4096:200
   const firstRow=Math.max(-range,Math.floor((-h()/2-y-unit)*Math.sqrt(3)/unit))
   const firstCol=Math.max(-range,Math.floor((-w()/2-x-unit)/(2*unit))*2)
   for(let r=firstRow;r<=range&&r*unit/Math.sqrt(3)+y<h()/2+unit;r++){
    for(let q=firstCol+Math.abs(r%2);q<=range&&q*unit+x<=w()/2+unit;q+=2){
     if(Math.abs(q*unit+x)>w()/2+unit)continue
     ctx.save();ctx.translate(q*unit,r*unit/Math.sqrt(3));ctx.stroke(weave[1+weaveKind(r)]);ctx.restore()
    }
   }
  }else{
   ctx.strokeStyle='#39313a'
   const range=settings?.sections?4096:200,dx=unit*(tri?.5:layout?1:Math.sqrt(3)/2)
   for(const offset of layout==='mixed'?[0,.5]:[0]){
    const firstCol=Math.max(-range,Math.floor((-w()/2-x-unit)/dx))
    for(let q=firstCol+offset;q<=range&&q*dx+x<=w()/2+unit;q++){
     const u=q*dx
     if(Math.abs(u+x)>w()/2+unit)continue
     const shift=layout?0:q/2,dy=tri?unit*Math.sqrt(3)/2:unit
     const a=Math.max(-range,Math.floor((-h()/2-y)/dy-shift)-1),b=Math.min(range,Math.ceil((h()/2-y)/dy-shift))
     for(let r=a+offset;r<=Math.min(range,b+offset);r++){
      const inverted=tri&&(q+r)%2
      ctx.save();ctx.translate(u,tri?(r+(inverted?1:2)/3)*dy:(r+shift)*unit);ctx.stroke(inverted||offset?small:primary);ctx.restore()
     }
    }
   }
  }
  const limit=settings?.sections?sectionLimit:tileLimit
  if(footprint.length&&draws(tool)&&parts.length<limit){
   const used=index()
   let room=limit-used.size
   for(const t of footprint){
    if(used.has(key(t)))continue
    if(room--<=0)break
    const [u,v]=xy(t,unit,layout,settings)
    const shape=motif?motifPath(t):path(t.q,t.r)
    ctx.save();ctx.translate(u,-v)
    ctx.fillStyle='rgba(255,173,130,.32)';ctx.fill(shape)
    ctx.lineWidth=clamp(unit*.035,1,2);ctx.lineJoin='round'
    ctx.strokeStyle='#ffbd98';ctx.stroke(shape)
    ctx.restore()
   }
  }
  ctx.font='bold '+clamp(unit*.24,10,19)+'px Space';ctx.textAlign='center';ctx.textBaseline='middle'
  const outlines=new Path2D(),erasing=new Path2D()
  // Position everything from the resolved polygons. In particular, a
  // zoom or hover must not recompute the entire irregular field.
  const factor=unit/(settings?.width||1)
  const halfW=w()/2+3*unit,halfH=h()/2+3*unit
  const visible=t=>Math.abs(t.x*factor+x)<halfW&&Math.abs(y-t.y*factor)<halfH
  const mini=parts.length>256&&unit<18
  const tracing=tool==='Density'&&reference&&settings?.relief?.image
  if(mini){
   // Store paths in layout units to reuse them throughout a gesture.
   const append=(p,t)=>{
    const k=1/settings.width
    for(let i=0;i<t.n;i++){
     const a=(t.x+t.points[i][0])*k,b=-(t.y+t.points[i][1])*k
     if(i)p.lineTo(a,b);else p.moveTo(a,b)
    }
    p.closePath()
   }
   if(!miniature){
    const fills=new Map(),edges=new Path2D()
    for(const t of parts){
     let path=fills.get(t.color)
     if(!path){path=new Path2D();fills.set(t.color,path)}
     append(path,t);append(edges,t)
    }
    miniature={fills,edges}
   }
   const renderTiles=pen=>{
    pen.scale(unit,unit)
    for(const [color,path] of miniature.fills){pen.fillStyle=color;pen.fill(path)}
    pen.strokeStyle='#181319';pen.lineWidth=Math.min(.16,clamp(unit/14,.36,1)/unit)
    pen.stroke(miniature.edges)
   }
   ctx.save()
   // Keep the tiny polygons off the pointer-move path. Cache the visible
   // frame only, with a cap on backing-store size for high-DPI displays.
   if(parts.length>1024&&width*height<=4000000){
    const transform=ctx.getTransform()
    const stamp=[unit,width,height,transform.a,transform.d,transform.e,transform.f].join('/')
    if(miniature.stamp!==stamp){
     const layer=miniature.layer??=document.createElement('canvas')
     if(layer.width!==width)layer.width=width
     if(layer.height!==height)layer.height=height
     const pen=layer.getContext('2d')
     pen.resetTransform();pen.clearRect(0,0,width,height);pen.setTransform(transform)
     renderTiles(pen)
     miniature.stamp=stamp
    }
    ctx.resetTransform();ctx.drawImage(miniature.layer,0,0)
   }else renderTiles(ctx)
   ctx.restore()
   if(brush)for(const id of brush){
    const t=index().get(id)
    if(t)erasing.addPath(outline(t.points,factor),{e:t.x*factor,f:-t.y*factor})
   }
   if(selected?.size)for(const id of selected){
    const t=index().get(id)
    if(t&&!brush?.has(id))outlines.addPath(outline(t.points,factor),{e:t.x*factor,f:-t.y*factor})
   }
   ctx.fillStyle='#b51f3aeb';ctx.fill(erasing)
  }else for(const t of parts){
   if(!visible(t))continue
   const u=t.x*factor,v=t.y*factor
   const hex=motif?.dynamic?outline(t.points,factor):motif?motifPath(t):strip?stripPath(t):weave?weave[1+weaveKind(t.r)]:(tri?(t.q+t.r)%2:!Number.isInteger(t.q))?small:primary
   ctx.save();ctx.translate(u,-v);ctx.fillStyle=t.color;ctx.fill(hex)
   const span=motif?.dynamic?t.flat*factor:unit
   ctx.lineWidth=clamp(span/14,.38,1)
   ctx.strokeStyle='#181319';ctx.stroke(hex)
   if(brush?.has(key(t))){
    ctx.fillStyle='#b51f3aeb';ctx.fill(hex)
    erasing.addPath(hex,{e:u,f:-v})
   }else if(selected?.has(key(t)))outlines.addPath(hex,{e:u,f:-v})
   const label=unit>=21&&span>=18+4*Math.floor(Math.log10(t.i+1))&&tool!=='Density'
   const mark=t.height!=null&&span>=14
   if(mark||label){
    const light=[1,3,5].reduce((sum,j,i)=>{
     const v=parseInt(t.color.slice(j,j+2),16)/255
     return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    },0)
    ctx.fillStyle=!brush?.has(key(t))&&light>.179?'#090607':'white'
    if(label){
     if(motif?.dynamic)ctx.font='bold '+clamp(span*.29,10,19)+'px Space'
     ctx.fillText(t.i+1,0,0,span*(hex===small?.35:.8))
    }
    if(mark)ctx.fillRect(-2,span*(t.n===3?.15:hex===small?.2:.3),4,4)
   }
   ctx.restore()
  }
  if(tracing){
   const [l,t,sx,sy]=settings.relief.image.frame
   ctx.save()
   ctx.globalAlpha=.87
   ctx.drawImage(reference,l*unit,-t*unit,sx*unit,sy*unit)
   ctx.globalAlpha=1
   ctx.strokeStyle='#17141ba0'
   ctx.lineWidth=clamp(unit/24,.45,1)
   if(mini){
    ctx.scale(unit,unit);ctx.lineWidth/=unit
    ctx.stroke(miniature.edges)
   }else for(const t of parts){
    if(!visible(t))continue
    ctx.save();ctx.translate(t.x*factor,-t.y*factor);ctx.stroke(outline(t.points,factor));ctx.restore()
   }
   ctx.restore()
  }
  // Stroke once above all fills so neighboring tiles cannot cover half an edge.
  ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='#fff';ctx.stroke(outlines)
  ctx.strokeStyle='#ffad98';ctx.stroke(erasing)
  // Only the density tool shows manual edits. A removed generator has
  // no tile of its own, so mark its original location in the larger cell.
  if(tool==='Density'&&motif?.dynamic&&settings.relief.paint.length){
   ctx.lineWidth=1.4
   for(const [q,r,value] of settings.relief.paint){
    const [a,b]=motif.fixed({q,r})
    const u=a*unit,v=-b*unit
    if(Math.abs(u+x)>w()/2+6||Math.abs(v+y)>h()/2+6)continue
    // The mark grows on each pass, even if this particular point hasn't
    // crossed the threshold for a split or merge yet.
    ctx.beginPath();ctx.arc(u,v,Math.min(1.4+1.8*Math.sqrt(Math.abs(value)),unit*.14),0,Math.PI*2)
    ctx.fillStyle=value>0?'#ffac84':'#83dbc7'
    ctx.fill();ctx.strokeStyle='#23181a';ctx.stroke()
   }
  }
 }
 // A pointer move can request the same expensive Voronoi hit for the
 // preview, its repaint, and the tooltip. Cache just that single sample.
 let lastPick
 function cell(u,v){
  const dx=u-w()/2-x,dy=v-h()/2-y
  if(lastPick&&lastPick.dx===dx&&lastPick.dy===dy&&lastPick.unit===unit)return lastPick.t
  const t=screenCell(dx,dy,unit,layout,settings)
  lastPick={dx,dy,unit,t}
  return t
 }
 // Snapshot coordinates during dispatch. Cached event offsets can change
 // after dispatch or pointer capture, especially during multi-touch.
 function point(e){
  const rect=canvas.getBoundingClientRect()
  return {u:(e.clientX-rect.left)*w()/rect.width,v:(e.clientY-rect.top)*h()/rect.height}
 }
 // The highlight uses the very same hit test as the stroke. Fine snaps
 // to one site even when the pointer is between potential split points.
 function cursorInk(p,brush,trace){
  const dots=[],u=w()/2+x,v=h()/2+y
  const field=periodic(layout,settings)
  field?.brushSites?.((p.u-u)/unit,(v-p.v)/unit,brush.radius,t=>dots.push([u+t.x*unit,v-t.y*unit]))
  ink.show(p,unit*brush.radius,brush.mode,trace,dots)
 }
 const reverse=mode=>mode==='more'?'less':mode==='less'?'more':mode
 // Capture world coordinates while the pointer transform is fixed. Do not
 // paint the line between an exit from the canvas and a later re-entry.
 function dab(u,v,final=false){
  const {points,trace,brush}=drag
  const a=(u-w()/2-x)/unit,b=(h()/2+y-v)/unit
  const prev=points.at(-1)
  if(!prev||drag.outside){
   trace.moveTo(u,v)
   points.push([a,b])
   drag.outside=false
  }else{
   const dx=a-prev[0],dy=b-prev[1]
   const distance=Math.hypot(dx,dy),pitch=Math.min(.12,brush.radius/3)
   // A high-polling pen can deliver hundreds of nearly coincident points.
   // Sample by distance and always include the final tip on release.
   if(final||distance>=pitch*.5){
    const steps=Math.ceil(distance/pitch)
    for(let i=1;i<=steps;i++)points.push([prev[0]+dx*i/steps,prev[1]+dy*i/steps])
   }
  }
  trace.lineTo(u,v)
  cursorInk({u,v},brush,trace)
 }
 function move({u,v},final=false){
  if(drag.tool!=='Pan'&&(u<0||v<0||u>=w()||v>=h())){
   drag.outside=true
   return
  }
  if(drag.tool==='Density'){dab(u,v,final);drag.x=u;drag.y=v;return}
  if(drag.outside){drag.x=u;drag.y=v;drag.outside=false}
  const dx=u-drag.x,dy=v-drag.y
  if(drag.tool==='Pan'){x+=dx;y+=dy;requestPaint()}
  else{
   const cells=[],motif=periodic(layout,settings)
   const halfW=w()/2,halfH=h()/2
   const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)*(motif?.detailCount?24:3)/unit))
   for(let i=drag.seen.size||(!dx&&!dy)?1:0;i<=steps;i++){
    const t=pick(drag.x+i*dx/steps-halfW-x,drag.y+i*dy/steps-halfH-y,unit,layout,motif)
    if(t&&allowed(t,settings)){
     const id=key(t)
     if(!drag.seen.has(id)){drag.seen.add(id);cells.push(t)}
    }
   }
   if(cells.length)apply(drag.tool,tileBrush(settings,drag.tool,cells))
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
   if(touches.size>1){drag=null;ink.hide();preview();return}
  }
  if(drag)return
  hover();canvas.setPointerCapture(e.pointerId)
  const pan=e.button===1||e.shiftKey
  const action=pan?'Pan':tool==='Density'?tool:e.button===2?(tool==='Wide draw'||tool==='Wide erase'?'Wide erase':'Erase'):tool
  drag={id:e.pointerId,x:p.u,y:p.v,seen:new Set(),tool:action}
  if(action==='Density'){
   drag.brush=e.button===2?{...density,mode:'reset'}:
    e.altKey?{...density,mode:reverse(density.mode)}:density
   drag.points=[];drag.trace=new Path2D()
   dab(p.u,p.v)
   return
  }
  ink.hide()
  if(action==='Pan'){preview();return}
  stroke(e.ctrlKey||e.metaKey)
  if(e.pointerType==='touch'&&(draws(tool)||erases(tool)))preview(p)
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
    if(tool==='Density'){
     if(e.shiftKey)ink.hide()
     else cursorInk(p,e.altKey?{...density,mode:reverse(density.mode)}:density)
     return
    }
    preview(!e.shiftKey&&(draws(tool)||erases(tool))?p:null)
    const t=cell(p.u,p.v)
    hover(t?key(t):undefined,e)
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
   if(drag.tool==='Density'){
    // A second finger or canceled pointer must leave no partial edits.
    move(touches.get(e.pointerId)??point(e),true)
    const {points,brush}=drag
    touches.delete(e.pointerId)
    cancelDensity()
    commitDensity(points,brush)
    return
   }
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
  if(drag?.id===e.pointerId){ink.hide();drag=null}
 }
 canvas.onpointerleave=()=>{preview();hover();if(!drag)ink.hide()}
 canvas.oncontextmenu=e=>e.preventDefault()
 function zoom(f,u=w()/2,v=h()/2){
  cancelDensity()
  const next=clamp(unit*f,minZoom(),settings?.relief?.field===3?680:190)
  x+=(u-w()/2-x)*(1-next/unit);y+=(v-h()/2-y)*(1-next/unit)
  unit=next;requestPaint()
 }
 navigation(canvas,(dx,dy)=>{cancelDensity();x+=dx;y+=dy;requestPaint()},null,(f,e)=>{
  const {u,v}=point(e)
  zoom(f,u,v)
 })
 canvas.onwheel=e=>{e.preventDefault();const {u,v}=point(e);if(e.deltaY>0&&unit<=minZoom())return;zoom(Math.exp(-e.deltaY*.0015),u,v)}
 // Refit on a viewport resize only while the drawing is still framed by Fit.
 // A manual pan or zoom should keep its position when the tool palette opens.
 new ResizeObserver(()=>{
  if(w()&&h()&&framed&&framed.x===x&&framed.y===y&&framed.unit===unit&&
     (framed.w!==w()||framed.h!==h())&&(settings?.relief?.field||settings?.sections||minFitUnit<minGridUnit))return fit()
  cancelDensity();paint()
 }).observe(canvas)
 return {
  fit,zoom,
  trace:canvas=>{reference=canvas;paint()},
  tracing:image=>!!reference&&image?.pixels===settings?.relief?.image?.pixels,
  setBrush:({radius,mode,strength})=>{
   if(!Number.isFinite(radius)||radius<=0)return
   if(radius===density.radius&&mode===density.mode&&strength===density.strength)return
   cancelDensity()
   density={radius,mode,strength}
  },
  setTool:v=>{
   const redraw=tool==='Density'||v==='Density'
   cancelDensity();drag=null;tool=v;preview();hover()
   if(redraw)paint()
  },
  update:(data,k,visible=true)=>{
   if(settings!==data)lastPick=null
   if(reference&&settings?.relief?.image?.pixels!==data.relief?.image?.pixels)reference=null
   if(layout!==data.layout||settings?.relief!==data.relief){
    cancelDensity();drag=null;cursor=null
   }
   if(parts!==data.parts){byKey=null;miniature=null}
   settings=data;layout=data.layout;parts=data.parts;selected=k
   if(visible)requestPaint()
  }
 }
}
