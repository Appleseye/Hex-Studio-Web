import {imageEdge,imageOf,encodePixels,toneValue,mixValue} from './heightmap.js'
import {photoDepth} from './photo-depth.js'
import {layoutId} from './settings.js'
import {blend,palettes,clamp} from './model.js'
import {tileLimit} from './free-field.js'

function surface(w,h){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 return canvas
}
export function fromCrop({w,h,pixels}){
 const canvas=surface(w,h),ctx=canvas.getContext('2d')
 const bytes=atob(pixels),raw=ctx.createImageData(w,h)
 for(let i=0;i<bytes.length;i++){
  raw.data.fill(bytes.charCodeAt(i),4*i,4*i+3)
  raw.data[4*i+3]=255
 }
 ctx.putImageData(raw,0,0)
 return canvas
}
async function decode(file){
 if(!file||file.size>32*1024*1024)throw Error('Choose a JPG, PNG or WebP up to 32 MB.')
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer())
 const tag=String.fromCharCode(...bytes)
 if(!(tag.startsWith('\xff\xd8\xff')||tag.startsWith('\x89PNG\r\n\x1a\n')||tag.startsWith('RIFF')&&tag.slice(8)==='WEBP'))
  throw Error('Choose a JPG, PNG or WebP image.')
 const url=URL.createObjectURL(file)
 try{
  const img=new Image()
  img.src=url
  await img.decode()
  if(img.naturalHeight*img.naturalWidth>64000000)throw Error()
  const k=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=surface(Math.max(1,Math.round(k*img.naturalWidth)),Math.max(1,Math.round(k*img.naturalHeight)))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='black';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  return canvas
 }catch{throw Error('Cannot read that image. Try a smaller JPG, PNG or WebP up to 64 megapixels.')}
 finally{URL.revokeObjectURL(url)}
}

export function sampleCrop(source,{x,y,w,h},depth,layers={}){
 const k=imageEdge/Math.max(w,h)
 const canvas=surface(Math.max(1,Math.round(k*w)),Math.max(1,Math.round(k*h)))
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
 const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data
 const bytes=new Uint8Array(rgba.length/4)
 for(let i=0,j=0;i<bytes.length;i++,j+=4)bytes[i]=Math.round(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2])
 const raster={w:canvas.width,h:canvas.height,pixels:encodePixels(bytes)}
 for(const [key,plane] of Object.entries({depth,...layers})){
  if(!plane)continue
  const u=plane.width/source.width,v=plane.height/source.height
  ctx.drawImage(plane,x*u,y*v,w*u,h*v,0,0,canvas.width,canvas.height)
  const map=ctx.getImageData(0,0,canvas.width,canvas.height).data
  for(let i=0;i<bytes.length;i++)bytes[i]=map[4*i]
  raster[key]=encodePixels(bytes)
 }
 return raster
}

export const sourceFor=mix=>mix===100?'depth':mix?'blend':'brightness'
export const depthHint='Depth runs on this device. First use loads about 42 MB.'
export const stageText=stage=>stage==='estimating'?'Estimating depth…':stage==='preparing'?'Preparing model…':'Loading depth model…'
export const depthError='Couldn’t estimate depth. Try again or use Brightness.'
export function imageImport(worker,current,edit,commit){
 const $=id=>document.getElementById(id)
 const dialog=$('imageDialog'),canvas=$('imageCanvas'),ctx=canvas.getContext('2d')
 const amount=$('imageAmount'),count=$('imageCount'),layout=$('imageLayout')
 const zoom=$('imageZoom'),contrast=$('imageContrast'),invert=$('imageInvert'),ratio=$('imageRatio')
 const create=$('makeImage'),editor=$('imageEditor'),input=$('imageFile'),tip=$('imageTip')
 for(const b of $('layouts').querySelectorAll('[data-layout]'))layout.add(new Option(b.querySelector('span').textContent,b.dataset.layout))
 count.max=tileLimit
 amount.max=Math.ceil(Math.sqrt(tileLimit)*100)/100
 let source,crop,drag,result,tiles=true,timer,revision=0,readId=0,working=false,queued=false,loading=false
 const mix=$('imageMix'),sources=$('imageSources'),status=$('depthStatus')
 let depth,task,mode='brightness',stage,failed=false
 let layers={},adjust={},exact
 const share=()=>mode==='depth'?100:mode==='blend'?+mix.value:0
 const tone=()=>({...adjust,depthMix:share(),contrast:+contrast.value,inverted:invert.checked})
 const cropId=()=>[crop.x,crop.y,crop.w,crop.h].join('/')
 // Store brush layers in the source frame, so panning/zooming never
 // stretches the selection. Use the exact edited bytes at the same crop.
 function refine(kind){
  if(!result||task||loading)return
  const image=imageOf(result.doc)
  edit(image,tone(),kind,{source,plane:map=>sampleCrop(source,crop,map).depth},(next,params,map)=>{
   if(map)depth=map
   adjust=params
   exact={id:cropId(),planes:{}}
   for(const k of ['mask','detail']){
    if(!next[k]){delete layers[k];continue}
    exact.planes[k]=next[k]
    if(next[k]===image[k])continue
    const scale=Math.min(2048/Math.max(source.width,source.height),next.w/crop.w)
    if(!layers[k]){
     const layer=layers[k]=surface(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)))
     const g=layer.getContext('2d')
     g.fillStyle=k==='detail'?'#808080':'black'
     g.fillRect(0,0,layer.width,layer.height)
    }
    const layer=layers[k],u=layer.width/source.width,v=layer.height/source.height
    layer.getContext('2d').drawImage(fromCrop({...next,pixels:next[k]}),crop.x*u,crop.y*v,crop.w*u,crop.h*v)
   }
   tiles=true;schedule(0)
  })
 }
 $('importSubject').onclick=()=>refine('subject')
 $('importSculpt').onclick=()=>refine('sculpt')
 function stopDepth(){
  task?.abort()
  task=null
 }
 async function chooseSource(next){
  mode=next;tiles=true;failed=false
  if(next==='brightness')stopDepth()
  if(next==='brightness'||depth||task){sync();draw();return}
  const job=task=new AbortController()
  stage='loading';sync();draw()
  const timeout=setTimeout(()=>job.abort(),120000)
  try{
   const map=await photoDepth(source,job.signal,step=>{if(task===job){stage=step;sync()}})
   if(job!==task)return
   depth=map;task=null;schedule(0)
  }catch(e){
   if(job!==task)return
   console.warn('Depth unavailable at '+stage,e.message)
   mode='brightness';failed=true;task=null;sync();draw()
  }finally{clearTimeout(timeout)}
 }
 for(const b of sources.children)b.onclick=()=>chooseSource(b.dataset.source)
 mix.oninput=()=>{tiles=true;sync();draw()}
 function error(text=''){
  $('imageError').textContent=text
  $('imageError').hidden=!text
 }
 function sync(){
  create.disabled=!result||loading||!!task||!count.validity.valid||!count.value
  $('importSubject').disabled=$('importSculpt').disabled=create.disabled
  $('importSubject').textContent=layers.mask?'Edit subject':'Isolate subject'
  create.textContent=loading?'Reading…':task?'Estimating depth…':!result&&working?'Mapping…':'Create new relief'
  for(const b of sources.children)b.setAttribute('aria-pressed',String(b.dataset.source===mode))
  $('imageMixRow').hidden=mode!=='blend'
  $('mixText').textContent=mix.value+'%'
  status.setAttribute('aria-busy',String(!!task))
  status.textContent=task?stageText(stage)+' Select Brightness to cancel.':failed?depthError:
   !depth?depthHint:mode==='blend'?mix.value+'% depth · '+(100-mix.value)+'% brightness':
   mode==='depth'?(invert.checked?'Farther':'Nearer')+' surfaces rise. Depth is estimated from the photo.':
   invert.checked?'Darker areas rise, including shadows.':'Lighter areas rise, including reflections and highlights.'
  $('imageAdaptive').hidden=layout.value!=='adaptive'
  for(const el of [amount,zoom,contrast,mix])el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%')
  amount.setAttribute('aria-valuetext',count.value+' tiles')
  $('zoomText').textContent=zoom.value+'%'
  $('contrastText').textContent=contrast.value+'%'
  const labels=mode==='depth'?['Near rises · Far recedes','Far rises · Near recedes']:mode==='blend'?['Near and light rise','Far and dark rise']:['White rises · Black recedes','Black rises · White recedes']
  $('imagePolarity').textContent=labels[+invert.checked]
 }
 function frame(){
  const a=+ratio.value||clamp(source.width/source.height,1/8,8)
  const w=Math.min(source.width,source.height*a)*100/+zoom.value,h=w/a
  const cx=crop?crop.x+crop.w/2:source.width/2,cy=crop?crop.y+crop.h/2:source.height/2
  crop={w,h,x:clamp(cx-w/2,0,source.width-w),y:clamp(cy-h/2,0,source.height-h)}
 }
 function size(w,h){
  const parent=canvas.parentElement
  const k=Math.min(parent.clientWidth/w,parent.clientHeight/h)
  const px=Math.min(2,window.devicePixelRatio||1)
  canvas.style.width=w*k+'px';canvas.style.height=h*k+'px'
  canvas.width=Math.max(1,Math.round(px*w*k));canvas.height=Math.max(1,Math.round(px*h*k))
  return k*px
 }
 function draw(){
  if(!dialog.open||!source)return
  const show=tiles&&result&&!drag&&!task
  for(const thumb of sources.querySelectorAll('canvas'))thumb.hidden=!depth
  $('showCrop').setAttribute('aria-pressed',String(!tiles))
  $('showTiles').setAttribute('aria-pressed',String(tiles))
  canvas.classList.toggle('mosaic',!!show)
  tip.textContent=show?result.faces.length+' tiles · Top view':task?'Estimating depth…':drag?'Release to update':tiles?'Mapping tiles…':+zoom.value>100?'Drag to position':'Zoom or crop to reposition'
  if(!show){
   const {x,y,w,h}=crop
   size(w,h)
   ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
   return
  }
  let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity
  for(const face of result.faces)for(const [x,y] of face.points){
   l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
  }
  const k=size(r-l,t-b)
  const settings=tone()
  function paint(c,scale,weight,lines){
   c.setTransform(scale,0,0,-scale,-l*scale,t*scale)
   c.lineWidth=.6/scale
   c.strokeStyle='#27181a75'
   for(const {points,value,depth,mask,detail} of result.faces){
    c.beginPath()
    for(const [x,y] of points)c.lineTo(x,y)
    c.closePath()
    c.fillStyle=blend(palettes[result.doc.palette],toneValue(settings,mixValue(value,depth,weight),mask,detail))
    c.fill()
    if(!lines)c.strokeStyle=c.fillStyle
    c.stroke()
   }
  }
  paint(ctx,k,share(),true)
  if(depth)for(const button of sources.children){
   const thumb=button.firstElementChild,s=Math.min(148/(r-l),104/(t-b))
   const weight=button.dataset.source==='brightness'?0:button.dataset.source==='depth'?100:+mix.value
   const key=[revision,settings.contrast,settings.inverted,weight].join('/')
   if(thumb.dataset.preview===key)continue
   thumb.dataset.preview=key
   thumb.width=Math.ceil((r-l)*s);thumb.height=Math.ceil((t-b)*s)
   paint(thumb.getContext('2d'),s,weight,false)
  }
 }
 // Coalesce edits while a large adaptive field is running. A result from
 // an older crop or a closed dialog must never become the accepted design.
 function dispatch(){
  if(working){queued=true;return}
  if(!dialog.open||!source||!count.validity.valid||!count.value)return
  try{
   const raster=sampleCrop(source,crop,depth,layers)
   if(exact?.id===cropId())Object.assign(raster,exact.planes)
   const options={layout:layout.value,count:+count.value,...adjust}
   working=true
   worker.postMessage({mode:'image',id:revision,d:current(),photo:{raster,options}})
  }catch{working=false;error('Could not map this crop. Try another image.')}
  sync()
 }
 function schedule(wait=100){
  revision++;queued=false;clearTimeout(timer);result=null;error()
  sync();draw()
  if(!count.validity.valid||!count.value){
   tip.textContent='Enter 16 to '+tileLimit+' tiles'
   return
  }
  timer=setTimeout(dispatch,wait)
 }
 function receive(data){
  working=false
  if(queued){queued=false;dispatch();return}
  if(!dialog.open||data.id!==revision)return
  if(data.error){error('Could not map this crop. Try a different tile count.');tip.textContent=''}
  else{result=data;draw()}
  sync()
 }
 function load(image,reuse=false){
  stopDepth();failed=false
  const previous=reuse&&imageOf(current())
  layers={};exact=null;adjust={}
  for(const k of ['mask','detail'])if(previous?.[k])layers[k]=fromCrop({...previous,pixels:previous[k]})
  if(previous?.mask)adjust={subjectLift:current().subjectLift??0,background:current().background??100}
  depth=previous?.depth?fromCrop({...previous,pixels:previous.depth}):null
  mode=depth?sourceFor(current().depthMix):'brightness'
  mix.value=mode==='blend'?current().depthMix:60
  source=image;crop=drag=null
  $('imageStart').hidden=true
  editor.hidden=create.hidden=false
  zoom.value=100;ratio.value='0'
  if(source.width/source.height>8||source.height/source.width>8)ratio.options[0].textContent='Fit · max 8 ∶ 1'
  else ratio.options[0].textContent='Original'
  contrast.value=reuse?current().contrast??100:100
  invert.checked=reuse&&!!current().inverted
  tiles=true
  frame();schedule(0)
  editor.querySelector('.imageParams').scrollTop=0
  $('showTiles').focus({preventScroll:true})
 }
 async function choose(file){
  if(!file)return
  const id=++readId
  loading=true;sync();error()
  try{
   const image=await decode(file)
   if(id===readId)load(image)
  }catch(e){if(id===readId)error(e.message)}
  finally{if(id===readId){loading=false;sync()}}
 }
 function open(){
  const d=current(),image=imageOf(d)
  layout.value=layoutId(d)
  count.value=image&&d.tiles.length>=16?d.tiles.length:256
  amount.value=Math.sqrt(+count.value)
  $('imageReuse').hidden=!image
  editor.hidden=create.hidden=true
  $('imageStart').hidden=false
  loading=false;error();sync()
  dialog.showModal()
 }
 function release(){
  stopDepth();depth=null
  layers={};exact=null;adjust={}
  revision++;readId++;queued=false
  clearTimeout(timer)
  source=crop=drag=result=null
  canvas.width=canvas.height=1
 }
 dialog.onclose=release
 $('imageClose').onclick=$('imageCancel').onclick=()=>dialog.close()
 $('imageChoose').onclick=$('imageReplace').onclick=()=>input.click()
 $('imageReuse').onclick=()=>{readId++;loading=false;load(fromCrop(imageOf(current())),true)}
 input.onchange=()=>{choose(input.files[0]);input.value=''}
 dialog.ondragover=e=>{e.preventDefault();dialog.classList.add('over')}
 dialog.ondragleave=e=>{if(!dialog.contains(e.relatedTarget))dialog.classList.remove('over')}
 dialog.ondrop=e=>{e.preventDefault();dialog.classList.remove('over');choose(e.dataTransfer.files[0])}
 $('showCrop').onclick=()=>{tiles=false;draw()}
 $('showTiles').onclick=()=>{tiles=true;draw()}
 layout.onchange=()=>{tiles=true;schedule(0)}
 amount.oninput=()=>{count.value=Math.round((+amount.value)**2);tiles=true;schedule()}
 count.oninput=()=>{amount.value=Math.sqrt(+count.value);tiles=true;schedule(180)}
 count.onchange=()=>{if(!count.value||!count.validity.valid){count.value=clamp(Math.round(+count.value),16,tileLimit);count.oninput()}}
 zoom.oninput=ratio.onchange=()=>{frame();schedule()}
 contrast.oninput=invert.onchange=()=>{tiles=true;sync();draw()}
 function shift(x,y){
  crop.x=clamp(x,0,source.width-crop.w)
  crop.y=clamp(y,0,source.height-crop.h)
 }
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!source||crop.w>=source.width&&crop.h>=source.height)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:{...crop}}
  draw()
 }
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  shift(drag.origin.x-(e.clientX-drag.x)*crop.w/canvas.clientWidth,drag.origin.y-(e.clientY-drag.y)*crop.h/canvas.clientHeight)
  draw()
 }
 canvas.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null;schedule(0)
 }
 canvas.onkeydown=e=>{
  if(!source)return
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!dir)return
  e.preventDefault()
  const step=e.shiftKey ? .1 : .02
  shift(crop.x+dir[0]*crop.w*step,crop.y+dir[1]*crop.h*step);schedule()
 }
 new ResizeObserver(draw).observe(canvas.parentElement)
 create.onclick=()=>{
  if(!result||create.disabled)return
  const doc={...result.doc,...tone()}
  if(!depth)delete doc.depthMix
  dialog.close()
  commit(doc)
 }
 return {open,receive}
}
