import {imageOf,encodePixels,toneValue,pixelSignal,levelTerrain} from './heightmap.js'
import {clamp,key} from './model.js'
import {brushStroke} from './photo-brush.js'
import {subjectMask} from './subject-mask.js'
import {cropToSubject} from './subject-cutout.js'
import {photoDepth} from './photo-depth.js'

const $=id=>document.getElementById(id)
function decode(encoded){
 if(!encoded)return
 const bytes=atob(encoded),out=new Uint8Array(bytes.length)
 for(let i=0;i<out.length;i++)out[i]=bytes.charCodeAt(i)
 return out
}
const labels={
 pick:'Tap the subject to replace the selection.',
 add:'Paint over areas to include them.',
 erase:'Brush away unwanted areas.',
 raise:'Paint to raise the surface. Lift and repeat to build up.',
 lower:'Paint to lower the surface. Lift and repeat to deepen.',
 restore:'Brush back to the original surface, keeping the selection.'
}

// A temporary draft keeps several brush passes inside one studio undo.
// Edits use crop coordinates. The tile sampler handles any layout or scale.
export function photoEditor(){
 const dialog=$('photoEditor'),pad=$('photoPad'),canvas=$('photoBrush'),ctx=canvas.getContext('2d')
 const cursor=$('photoCursor'),size=$('photoSize'),force=$('photoForce')
 const lift=$('photoLift'),background=$('photoBackground'),limit=$('photoLimit')
 const subjectOnly=$('photoSubjectOnly')
 const tools=[...dialog.querySelectorAll('[data-paint]')]
 let image,tone,apply,estimate,light,depth,state,rgba,undo,redo,job,stroke,view,tool,frame,aim,slider,dirty
 const save=()=>{
  undo.push(state)
  if(undo.length>24)undo.shift()
  redo=[]
 }
 function change(updates){
  save()
  state={...state,...updates}
  sync()
 }
 function replay(from,to){
  if(!from.length||stroke||job)return
  slider=null;to.push(state);state=from.pop()
  sync()
 }
 $('photoUndo').onclick=()=>replay(undo,redo)
 $('photoRedo').onclick=()=>replay(redo,undo)
 function draw(){
  frame=null
  if(!dialog.open)return
  const {mask,detail}=state,selection=view==='selection'
  const options={...tone,subjectLift:mask?state.subjectLift:0,background:mask?state.background:100}
  // Shade the depth field itself, without tying the brush to tile boundaries.
  const {w,h}=image,out=rgba.data
  const [x0,y0,x1,y1]=dirty
  dirty=null
  const heights=selection?null:previewHeights
  const signal=heights&&pixelSignal(image,options)
  for(let y=y0;y<y1;y++)for(let i=y*w+x0;i<y*w+x1;i++){
   const p=i*4,a=mask?mask[i]/255:0
   if(selection){
    const v=light[i]*(mask ? .47+.53*a : 1)
    out[p]=v*(1-.3*a)+6
    out[p+1]=v*(1-.27*a)+74*a+5
    out[p+2]=v*(1-.27*a)+56*a+9
   }else{
    const f=signal(i)
    heights[i]=toneValue(options,f,a,detail?detail[i]/255:undefined)
   }
   out[p+3]=!selection&&state.subjectOnly&&a<.5?0:255
  }
  if(heights)for(let y=y0;y<y1;y++)for(let i=y*w+x0;i<y*w+x1;i++){
   const a=heights[i],slope=(i%w?heights[i-1]-a:0)+(i>=w?heights[i-w]-a:0)
   const v=clamp(a+.15*Math.tanh(slope*5),0,1),p=4*i
   out[p]=49+198*v;out[p+1]=33+183*v;out[p+2]=38+141*v
  }
  ctx.putImageData(rgba,0,0,x0,y0,x1-x0,y1-y0)
 }
 let previewHeights
 // Each changed height also affects shading one pixel to the right
 // and below. Merge adjacent brush segments until the next animation frame.
 function queue(x=0,y=0,right=image.w,bottom=image.h){
  if(dirty){
   dirty[0]=Math.min(x,dirty[0]);dirty[1]=Math.min(y,dirty[1])
   dirty[2]=Math.max(right,dirty[2]);dirty[3]=Math.max(bottom,dirty[3])
  }else dirty=[x,y,right,bottom]
  if(!frame)frame=requestAnimationFrame(draw)
 }
 function fit(){
  if(!dialog.open||!image)return
  const scale=Math.min(pad.clientWidth/image.w,pad.clientHeight/image.h)
  canvas.style.width=scale*image.w+'px'
  canvas.style.height=scale*image.h+'px'
  cursor.hidden=true
 }
 new ResizeObserver(fit).observe(pad)
 function updateSliders(){
  for(const el of [size,force,lift,background]){
   el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%')
   $(el.id+'Text').textContent=(el===lift&&+el.value>0?'+':'')+el.value+'%'
  }
 }
 function sync(redraw=true){
  const adjust=!!state.mask
  for(const b of tools)b.setAttribute('aria-pressed',String(b.dataset.paint===tool))
  for(const b of $('photoViews').children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
  $('photoLegend').textContent=view==='selection'?(adjust?'Mint · selected':'Grayscale crop'):
   state.subjectOnly?'Checkerboard · omitted':'Light · high     Dark · low'
  canvas.classList.toggle('cutout',state.subjectOnly&&view==='relief')
  $('photoCut').hidden=!adjust
  $('photoBackgroundRow').hidden=subjectOnly.checked=state.subjectOnly
  subjectOnly.disabled=!!job||!!stroke
  $('photoAdjustment').hidden=!adjust
  $('removeSelection').disabled=!adjust||!!job
  $('clearDetail').disabled=!state.detail||!!job
  $('photoSizeRow').hidden=tool==='pick'
  $('photoForceRow').hidden=!['raise','lower'].includes(tool)
  $('limitStrokes').hidden=!adjust||!['raise','lower'].includes(tool)
  $('brushGuide').textContent=labels[tool]
  $('photoUndo').disabled=!undo.length||!!job
  $('photoRedo').disabled=!redo.length||!!job
  $('applyPhotoEdit').disabled=!!job||!!stroke
  $('autoSubject').textContent=job?'Cancel estimation':adjust?'Reselect automatically':'Select automatically'
  for(const el of [...tools,lift,background])el.disabled=!!job
  lift.value=state.subjectLift;background.value=state.background
  updateSliders()
  cursor.hidden=true
  if(redraw)queue()
 }
 function selectTool(next){
  tool=next
  view=['raise','lower','restore'].includes(tool)?'relief':'selection'
  sync()
 }
 for(const b of tools)b.onclick=()=>selectTool(b.dataset.paint)
 for(const b of $('photoViews').children)b.onclick=()=>{view=b.dataset.view;sync()}
 size.oninput=force.oninput=updateSliders
 subjectOnly.onchange=()=>{
  status('');view='relief'
  change({subjectOnly:subjectOnly.checked})
 }
 for(const el of [lift,background]){
  el.oninput=()=>{
   if(slider!==el)save()
   slider=el
   state={...state,subjectLift:+lift.value,background:+background.value}
   view='relief';sync()
  }
  el.onchange=el.onblur=()=>{slider=null}
 }
 function stop(){
  job?.abort();job=null
 }
 function status(text,reveal=false){
  $('photoStatus').textContent=text
  if(reveal)$('photoStatus').scrollIntoView({block:'nearest'})
 }
 async function auto(seed){
  if(job){stop();status('Use Add to select by hand.');sync();return}
  let note=''
  if(!depth){
   const action=job=new AbortController()
   const timeout=setTimeout(()=>action.abort(),120000)
   status('Estimating depth on this device. First use loads about 42 MB.')
   sync()
   try{
    const map=await photoDepth(estimate.source,action.signal,step=>{
     if(job===action&&step==='estimating')status('Finding depth in the photo…')
    })
    if(job!==action)return
    image={...image,...estimate.planes(map)}
    depth=decode(image.depth)
    estimate.map=map
   }catch{
    if(job!==action)return
    note='Depth unavailable. Selection uses brightness. '
   }finally{clearTimeout(timeout)}
   job=null
  }
  // Foreground selection follows the camera, even on a leveled landscape.
  const mask=subjectMask(levelTerrain(image,false),seed)
  if(mask.every(x=>x>=128))note+='The full image is selected. Use Remove to refine it.'
  status(note)
  view='selection';tool='add'
  change({mask})
 }
 $('autoSubject').onclick=()=>auto()
 $('removeSelection').onclick=()=>{
  status('');view='selection'
  change({mask:null,subjectOnly:false,subjectLift:0,background:0})
 }
 $('clearDetail').onclick=()=>{view='relief';change({detail:null})}
 function point(e){
  const r=canvas.getBoundingClientRect()
  return [clamp((e.clientX-r.left)/r.width,0,1)*image.w,clamp((e.clientY-r.top)/r.height,0,1)*image.h]
 }
 function showCursor(x,y){
  aim=[x,y]
  const scale=canvas.clientWidth/image.w
  const px=tool==='pick'?14:Math.max(2,Math.min(image.w,image.h)*size.value/100)*scale
  cursor.style.cssText='width:'+px+'px;height:'+px+'px;left:'+(canvas.offsetLeft+x*scale)+'px;top:'+(canvas.offsetTop+y*scale)+'px'
  cursor.hidden=!!job
 }
 function paint(x,y,id){
  if(job||stroke)return
  if(tool==='pick'){auto({x:x/image.w,y:y/image.h});return}
  status('')
  const selection=tool==='add'||tool==='erase',field=selection?'mask':'detail'
  if(tool==='erase'&&!state.mask){status('Select an area first.');return}
  if(tool==='restore'&&!state.detail){status('No depth strokes to restore yet.');return}
  const before=state[field]??new Uint8Array(image.w*image.h).fill(selection?0:128)
  const path=brushStroke(image,before,tool,+size.value,+force.value,tool!=='restore'&&limit.checked?state.mask:null)
  if(id!=null)stroke={id,path,x,y,radius:Math.max(1,Math.min(image.w,image.h)*size.value/200)}
  view=selection?'selection':'relief'
  change({[field]:path(x,y)})
  showCursor(x,y)
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||job||stroke)return
  canvas.setPointerCapture(e.pointerId)
  paint(...point(e),e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(!e.isPrimary)return
  const p=point(e)
  if(stroke?.id===e.pointerId){
   const [x,y]=p,r=stroke.radius
   stroke.path(x,y)
   queue(Math.max(0,Math.floor(Math.min(stroke.x,x)-r)),Math.max(0,Math.floor(Math.min(stroke.y,y)-r)),
    Math.min(image.w,Math.ceil(Math.max(stroke.x,x)+r)+1),Math.min(image.h,Math.ceil(Math.max(stroke.y,y)+r)+1))
   stroke.x=x;stroke.y=y
  }
  showCursor(...p)
 }
 canvas.onpointerleave=()=>{cursor.hidden=true}
 canvas.onlostpointercapture=e=>{
  if(stroke?.id!==e.pointerId||!dialog.open)return
  stroke=null
  sync(false)
 }
 canvas.onkeydown=e=>{
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(dir){
   e.preventDefault()
   const step=e.shiftKey?10:1
   showCursor(clamp(aim[0]+dir[0]*step,0,image.w),clamp(aim[1]+dir[1]*step,0,image.h))
  }else if(e.key===' '||e.key==='Enter'){
   e.preventDefault()
   if(!e.repeat)paint(...aim)
  }
 }
 dialog.onkeydown=e=>{
  if(!(e.ctrlKey||e.metaKey))return
  const k=e.key.toLowerCase()
  if(k==='z'||k==='y'){
   e.preventDefault()
   $(k==='y'||e.shiftKey?'photoRedo':'photoUndo').click()
  }
 }
 $('closePhotoEdit').onclick=$('cancelPhotoEdit').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  stop()
  cancelAnimationFrame(frame);frame=dirty=null
  image=tone=apply=estimate=light=depth=state=rgba=undo=redo=stroke=slider=previewHeights=null
  canvas.width=canvas.height=1
 }
 $('applyPhotoEdit').onclick=()=>{
  const updated={...image}
  const {mask,detail,subjectLift,background}=state
  if(mask?.some(Boolean))updated.mask=encodePixels(mask)
  else delete updated.mask
  if(state.subjectOnly&&!updated.mask){
   status('Use Add to select a subject or turn off Print subject only.',true)
   return
  }
  if(detail?.some(x=>x!==128))updated.detail=encodePixels(detail)
  else delete updated.detail
  const params=updated.mask?{subjectLift,background}:{}
  const issue=apply(updated,params,estimate.map,state.subjectOnly)
  if(issue){status(issue,true);return}
  dialog.close()
 }
 return (input,settings,kind,source,onApply)=>{
  image=input;tone=settings;apply=onApply;estimate=source
  light=decode(input.pixels);depth=decode(input.depth)
  state={mask:decode(input.mask),detail:decode(input.detail),subjectLift:settings.subjectLift??0,background:input.mask?settings.background??100:0,
   subjectOnly:!!(input.mask&&(settings.omitted||settings.subjectOnly))}
  undo=[];redo=[];aim=[input.w/2,input.h/2]
  canvas.width=input.w;canvas.height=input.h
  previewHeights=new Float32Array(input.w*input.h)
  rgba=ctx.createImageData(input.w,input.h)
  limit.checked=true
  status('')
  dialog.showModal();fit()
  selectTool(kind==='subject'?'add':'raise')
  $('photoPanel').scrollTop=0
  if(kind==='subject'&&!state.mask)auto()
 }
}

// Give the maker a preview of the exact retained tile IDs. This is a
// deliberate outline edit, separate from locally flattening the background.
export function previewTrim(d,data,commit){
 const dialog=$('trimDialog'),result=cropToSubject(d)
 const {removed=0,loose=0,doc}=result,ids=new Set(doc?.tiles.map(key))
 const canvas=$('trimPreview'),ctx=canvas.getContext('2d')
 ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height)
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity,pinned=0
 const paths=data.parts.map(t=>{
  const path=new Path2D()
  for(const [a,b] of t.points){
   const x=t.x+a,y=t.y+b
   path.lineTo(x,y)
   left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y)
  }
  path.closePath()
  const keep=ids.has(key(t))
  if(!keep&&t.height!=null)pinned++
  return {path,keep}
 })
 const scale=Math.min(908/(right-left),594/(top-bottom))
 if(paths.length){
  ctx.setTransform(scale,0,0,-scale,480-scale*(left+right)/2,320+scale*(top+bottom)/2)
  ctx.lineWidth=1.5/scale
  for(const {path,keep} of paths){
   if(keep){ctx.fillStyle='#eec59c';ctx.fill(path)}
   ctx.strokeStyle=keep?'#603f38':'#846969'
   ctx.stroke(path)
  }
 }
 $('trimSummary').textContent=result.error||('Keep '+ids.size+' of '+d.tiles.length+' tiles')
 $('trimNote').textContent=result.error?'Use Add to extend the selected area.':
  removed?'Filled tiles form the largest connected group with at least half of each tile selected. Remove '+removed+' outlined tiles'+(loose?' including '+loose+' detached tiles':'')+'.'+
  (pinned?' This removes '+pinned+' custom heights.':'')+' IDs will be renumbered. Check joint fit in Export.':'All tiles already fit the selection.'
 $('applyTrim').disabled=!removed
 $('applyTrim').onclick=()=>{dialog.close();commit(doc)}
 $('cancelTrim').onclick=$('closeTrim').onclick=()=>dialog.close()
 dialog.onclose=()=>{$('applyTrim').onclick=null}
 dialog.showModal()
}
