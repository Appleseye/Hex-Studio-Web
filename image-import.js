import {imageEdge,imageOf,encodePixels,levelTerrain,toneValue,mixValue,defaultDepthShare,detailReference,gainKeys,newPhotoGain} from './heightmap.js'
import {importBands,showBandBase} from './band-controls.js'
import {photoDepth} from './photo-depth.js'
import {imageSeed} from './image-design.js'
import {reuseSamples} from './image-preview.js'
import {filterSubject} from './subject-cutout.js'
import {layoutId} from './settings.js'
import {blend,palettes,clamp,primeSectionSamples} from './model.js'
import {freeField,tileLimit} from './free-field.js'
import {isSection,sectionLimit} from './section-config.js'
import {parseInches,inches as displayInches} from './units.js'

function surface(w,h){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 return canvas
}
// Retain only the last committed colour crop in this tab. It never
// enters a saved design or worker message for geometry or exports.
let recent
function colorRegion(source,crop){
 const {w,h,x,y}=crop
 const scale=Math.min(1,768/Math.max(w,h))
 const canvas=surface(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)))
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
 return canvas
}
function rememberCrop(image,source,crop){
 const canvas=colorRegion(source,crop)
 recent={canvas,pixels:image.pixels,w:image.w,h:image.h}
}
export function colorCrop(image){
 if(recent&&image.w===recent.w&&image.h===recent.h&&image.pixels===recent.pixels)return recent.canvas
}
export function depthInput(image){
 const source=colorCrop(image)??fromCrop(image)
 return {source,planes:map=>{
  const ctx=surface(image.w,image.h).getContext('2d')
  ctx.imageSmoothingQuality='high'
  function plane(canvas){
   ctx.drawImage(canvas,0,0,image.w,image.h)
   const pixels=ctx.getImageData(0,0,image.w,image.h).data
   return encodePixels(Uint8Array.from({length:image.w*image.h},(_,i)=>pixels[i*4]))
  }
  return {depth:plane(map),alternateDepth:plane(map.terrain),depthVersion:map.depthVersion}
 }}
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

function cropSize(w,h){
 const k=imageEdge/Math.max(w,h)
 return [Math.max(1,Math.round(k*w)),Math.max(1,Math.round(k*h))]
}

// Reusing a saved crop should not change its heights just because this
// tab also retains a differently sized colour copy for depth estimation.
// Only skip resampling if the entire source fits the original pixel grid.
export function savedCropRaster(image,source,{w,h}){
 if(Math.abs(w-source.width)>.001||Math.abs(h-source.height)>.001)return
 const [width,height]=cropSize(w,h)
 // Rounding the retained 768 px preview and then the 384 px map can
 // change the short axis by one. The saved plane is authoritative.
 if(Math.abs(width-image.w)>1||Math.abs(height-image.h)>1)return
 const {frame,...raster}=levelTerrain(image,false)
 return raster
}

export function sampleCrop(source,{x,y,w,h},depth,layers={},focused=false,previous){
 const canvas=previous?surface(previous.w,previous.h):surface(...cropSize(w,h))
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.imageSmoothingQuality='high'
 const bytes=new Uint8Array(canvas.width*canvas.height)
 const raster={w:canvas.width,h:canvas.height}
 if(previous){
  // A depth refresh cannot reposition adaptive seeds or resample a brush.
  for(const name of ['pixels','mask','detail'])if(previous[name])raster[name]=previous[name]
 }else{
  ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
  const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data
  for(let i=0,j=0;i<bytes.length;i++,j+=4)bytes[i]=Math.round(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2])
  raster.pixels=encodePixels(bytes)
 }
 if(depth?.depthVersion)raster.depthVersion=depth.depthVersion
 for(const [key,plane] of Object.entries({depth,alternateDepth:depth?.terrain,...layers})){
  if(!plane||previous&&(key==='mask'||key==='detail'))continue
  const u=plane.width/source.width,v=plane.height/source.height
  if(focused&&(key==='depth'||key==='alternateDepth'))ctx.drawImage(plane,0,0,canvas.width,canvas.height)
  else ctx.drawImage(plane,x*u,y*v,w*u,h*v,0,0,canvas.width,canvas.height)
  const map=ctx.getImageData(0,0,canvas.width,canvas.height).data
  for(let i=0;i<bytes.length;i++)bytes[i]=map[4*i]
  raster[key]=encodePixels(bytes)
 }
 return raster
}

export const sourceFor=mix=>mix===100?'depth':mix?'blend':'brightness'
export const depthHint='Try Depth for buildings and portraits. Runs locally · 42 MB on first use.'
export const terrainHint='Removes the overall slope to reveal hills and pits. Real slopes can flatten too.'
export const stageText=stage=>({
 mapping:'Finishing tile layout…',estimating:'Estimating depth…',preparing:'Preparing model…',
 'estimating-2':'Estimating depth with 2 threads…','estimating-4':'Estimating depth with 4 threads…'
})[stage]||'Loading depth model…'
export const depthError='Couldn’t estimate depth. Try again or use Brightness.'
export function imageImport(worker,current,edit,commit,inches=()=>false){
 const $=id=>document.getElementById(id)
 const dialog=$('imageDialog'),canvas=$('imageCanvas'),ctx=canvas.getContext('2d')
 const amount=$('imageAmount'),count=$('imageCount'),layout=$('imageLayout')
 const zoom=$('imageZoom'),contrast=$('imageContrast'),invert=$('imageInvert'),ratio=$('imageRatio')
 const create=$('makeImage'),editor=$('imageEditor'),input=$('imageFile'),tip=$('imageTip')
 for(const b of $('layouts').querySelectorAll('[data-layout]'))layout.add(new Option(b.querySelector('span').textContent,b.dataset.layout))
 const sections=$('imageSections'),sectionHint=$('imageSectionTip')
 const widthInput=$('imageWidth'),heightInput=$('imageHeight'),dimensionNote=$('imageDimensions')
 const custom=()=>ratio.value==='custom'
 function dimensions(){
  if(!custom())return
  const mm=el=>inches()?25.4*parseInches(el.value):Number(el.value.trim())
  const size=[mm(widthInput),mm(heightInput)]
  if(size.some(x=>!Number.isFinite(x)||x<=0))return null
  return size[0]/size[1]>=.125&&size[0]/size[1]<=8?size:null
 }
 function describeSize(){
  if(!custom())return
  const size=dimensions()
  for(const el of [widthInput,heightInput])el.setAttribute('aria-invalid',String(!size))
  if(!size){
   dimensionNote.textContent='Enter positive sizes. The long side can be up to 8× the short side.'
   return
  }
  if(!result){
   dimensionNote.textContent='Whole tiles will fit inside these dimensions.'
   return
  }
  const {cut,bounds}=result.faces
  if(cut?.error){dimensionNote.textContent='';return}
  const {left,right,top,bottom}=cut?.bounds??bounds
  const w=(right-left)*result.doc.width,h=(top-bottom)*result.doc.width
  const fmt=x=>inches()?displayInches(x):+x.toFixed(2)
  const exact=Math.abs(w-size[0])+Math.abs(h-size[1])<.001
  const squares=!cut&&layout.value==='square'?' · '+Math.round(right-left)+' × '+Math.round(top-bottom)+' tiles':''
  dimensionNote.textContent='Actual size '+fmt(w)+' × '+fmt(h)+(inches()?' in':' mm')+squares+
   (exact||cut?'':'. Whole tiles leave room on one side.')
 }
 function budget(){
  count.max=sections.checked?sectionLimit:tileLimit
  amount.max=Math.ceil(Math.sqrt(count.max)*100)/100
  count.labels[0].textContent=sections.checked||custom()?'Tile target':'Tiles'
  sectionHint.hidden=!sections.checked
  sectionHint.textContent=(custom()?'':'Starts at '+(inches()?'24 in':'609.6 mm')+' on the long side. ')+'Up to 32,400 tiles.'
  $('imageAdaptive').textContent='Detail attracts more tiles. Leave room below '+(sections.checked?'32,400':'2,048')+' to add density in Draw.'
 }
 let source,crop,drag,result,view='tiles',timer,revision=0,readId=0,working=false,queued=false,loading=false
 const level=$('imageLevel')
 const mix=$('imageMix'),sources=$('imageSources'),status=$('depthStatus')
 let depth,task,mode='brightness',stage,failed=false
 let focusMap,focusId
 let layers={},adjust={},subjectOnly=false,exact,cachedCrop,frameId,layoutCache
 let gains={},finishMapping,mappingBasis
 const share=()=>mode==='depth'?100:mode==='blend'?+mix.value:0
 const tone=()=>({...adjust,...(activeMap()?.depthVersion===2?gains:{}),refinePhoto:true,depthMix:share(),contrast:+contrast.value,inverted:invert.checked})
 const cropId=()=>[crop.x,crop.y,crop.w,crop.h].join('/')
 const activeMap=()=>focusId&&cropId()===focusId?focusMap:depth
 function recolor(){view='tiles';nextFrame()}
 const syncGains=importBands($('imageBandFields'),(k,value)=>{
  gains[k]=value;recolor()
 })
 $('resetImageBands').onclick=()=>{
  mix.value=detailReference;gains={};view='tiles'
  sync();draw()
 }
 // A new depth estimate or mask leaves the tile positions unchanged.
 // Reuse the addresses and any packed adaptive polygons for those edits.
 // This cache lives only while the current image dialog is open.
 const basis=()=>[cropId(),layout.value,count.value,sections.checked,adjust.bias,dimensions()?.join('/')].join(':')
 // Store brush layers in the source frame, so panning/zooming never
 // stretches the selection. Use the exact edited bytes at the same crop.
 function refine(kind){
  if(!result||task||loading)return
  const image=imageOf(result.doc)
  edit(image,{...tone(),subjectOnly},kind,{source,planes:map=>{
   const {depth,alternateDepth,depthVersion}=sampleCrop(source,crop,map,{},false,image)
   return {depth,alternateDepth,depthVersion}
  }},(next,params,map,only)=>{
   subjectOnly=only
   if(map)depth=map
   adjust=params
   // The editor returns the current crop, including any newly estimated
   // depth. Keep its exact pixels until the crop or the depth map changes.
   const {frame,...raster}=levelTerrain(next,false)
   cachedCrop={id:cropId(),depth:activeMap(),raster}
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
   view='tiles';schedule(0)
  })
 }
 $('importSubject').onclick=()=>refine('subject')
 $('importSculpt').onclick=()=>refine('sculpt')
 function stopDepth(){
  task?.abort()
  task=null
 }
 async function chooseSource(next,focus=false,refine=false){
  mode=next;failed=false
  if(!focus&&!refine)view='tiles'
  if(next==='brightness'){
   stopDepth()
   if(queued&&!working){queued=false;dispatch()}
  }
  if(next==='brightness'||depth&&!focus&&!refine||task){sync();draw();return}
  const job=task=new AbortController()
  const id=focus?cropId():null
  job.crop=id
  stage=working?'mapping':'loading';sync();draw()
  let timeout
  try{
   // The mapping worker and the depth model both need large temporary
   // buffers. Finish the current map, then defer newer edits until depth
   // settles. Never wait on a worker task which is itself waiting for us.
   if(working){
    await working
    if(job!==task)return
    stage='loading';sync()
   }
   timeout=setTimeout(()=>job.abort(),120000)
   const map=await photoDepth(focus?colorRegion(source,crop):source,job.signal,step=>{if(task===job){stage=step;sync()}},focus||refine)
   if(job!==task)return
   if(focus){focusId=id;focusMap=map}
   else depth=map
   task=null;schedule(0)
  }catch(e){
   if(job!==task)return
   console.warn('Depth unavailable at '+stage,e.message)
   if(!depth)mode='brightness'
   failed=true;task=null
   if(queued){queued=false;dispatch()}
   sync();draw()
  }finally{clearTimeout(timeout)}
 }
 for(const b of sources.children)b.onclick=()=>chooseSource(b.dataset.source)
 $('refineDepth').onclick=()=>chooseSource(mode,false,true)
 $('focusDepth').onclick=()=>{
  if(focusId===cropId()){
   focusId=focusMap=null;failed=false;schedule(0)
  }else chooseSource(mode,true)
 }
 mix.oninput=recolor
 level.onchange=()=>{
  if(view==='crop')view='tiles'
  schedule(0)
 }
 function error(text=''){
  $('imageError').textContent=text
  $('imageError').hidden=!text
 }
 function sync(){
  create.disabled=!result||loading||!!task||!count.validity.valid||!count.value||dimensions()===null
  $('importSubject').disabled=$('importSculpt').disabled=create.disabled
  if(result?.faces.cut?.error)create.disabled=true
  $('importSubject').textContent=layers.mask?'Edit subject':'Isolate subject'
  create.textContent=loading?'Reading…':task?'Estimating depth…':!result&&working?'Mapping…':'Create new relief'
  for(const b of sources.children)b.setAttribute('aria-pressed',String(b.dataset.source===mode))
  const bands=mode==='blend'&&activeMap()?.depthVersion===2&&!task
  $('imageMixRow').hidden=mode!=='blend'||!depth||!!task||bands
  $('imageBands').hidden=!bands
  if(bands){
   syncGains(gains,+mix.value)
   showBandBase($('imageBandBase'),$('resetImageBands'),+mix.value,gains)
  }
  const focused=!!focusId&&cropId()===focusId
  $('imageLevelRow').hidden=mode==='brightness'||!activeMap()?.terrain
  level.disabled=!!task||loading
  $('showDepthMap').hidden=mode==='brightness'||!depth
  $('refineDepth').hidden=mode==='brightness'||!depth?.canRefine||focused||!crop||crop.w<source.width-.01||crop.h<source.height-.01
  $('refineDepth').disabled=!!task||loading||!result
  $('focusDepth').hidden=mode==='brightness'||!depth||!crop||!source||
   crop.w>=source.width-.01&&crop.h>=source.height-.01
  $('focusDepth').disabled=!!task||loading||!result
  $('focusDepth').textContent=focused?'Use full photo depth':'Estimate depth for this crop'
  $('mixText').textContent=mix.value+'%'
  status.setAttribute('aria-busy',String(!!task))
  status.textContent=task?stageText(stage)+' Select Brightness to cancel.':failed?depthError:
   !depth?depthHint:mode!=='brightness'&&level.checked&&activeMap()?.terrain?terrainHint:
   bands?'Raise Photo detail to bring out texture. Bright reflections may also rise.':
   mode==='blend'?mix.value+'% depth · Original blend':
   mode==='depth'?(invert.checked?'Farther':'Nearer')+' surfaces rise. Depth is estimated from the photo.':
   invert.checked?'Darker areas rise, including shadows.':'Lighter areas rise, including reflections and highlights.'
  $('imageAdaptive').hidden=layout.value!=='adaptive'
  for(const el of [amount,zoom,contrast,mix])el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%')
  amount.setAttribute('aria-valuetext',count.value+' tiles')
  $('zoomText').textContent=zoom.value+'%'
  $('contrastText').textContent=contrast.value+'%'
  const labels=mode==='brightness'?['White rises · Black recedes','Black rises · White recedes']:
   level.checked&&activeMap()?.terrain?['High ground rises','Low ground rises']:
   mode==='blend'&&activeMap()?.depthVersion!==2?['Near and light rise','Far and dark rise']:
   ['Near rises · Far recedes','Far rises · Near recedes']
  $('imagePolarity').textContent=labels[+invert.checked]
 }
 function frame(){
  const size=dimensions()
  if(size===null)return
  const a=size?size[0]/size[1]:+ratio.value||clamp(source.width/source.height,1/8,8)
  const w=Math.min(source.width,source.height*a)*100/+zoom.value,h=w/a
  const cx=crop?crop.x+crop.w/2:source.width/2,cy=crop?crop.y+crop.h/2:source.height/2
  crop={w,h,x:clamp(cx-w/2,0,source.width-w),y:clamp(cy-h/2,0,source.height-h)}
 }
 function size(w,h,owner){
  const parent=canvas.parentElement
  const k=Math.min(parent.clientWidth/w,parent.clientHeight/h)
  const px=Math.min(2,window.devicePixelRatio||1)
  canvas.style.width=w*k+'px';canvas.style.height=h*k+'px'
  const width=owner?.width??Math.max(1,Math.round(px*w*k)),height=owner?.height??Math.max(1,Math.round(px*h*k))
  if(canvas.width!==width)canvas.width=width
  if(canvas.height!==height)canvas.height=height
  ctx.resetTransform()
  if(!owner)ctx.clearRect(0,0,width,height)
  return k*px
 }
 function nextFrame(){
  if(!frameId)frameId=requestAnimationFrame(()=>{frameId=0;sync();draw()})
 }
 function draw(){
  if(!dialog.open||!source)return
  const show=view==='tiles'&&result&&!drag&&!task
  for(const thumb of sources.querySelectorAll('canvas'))thumb.hidden=!depth
  $('showCrop').setAttribute('aria-pressed',String(view==='crop'))
  $('showTiles').setAttribute('aria-pressed',String(view==='tiles'))
  $('showDepthMap').setAttribute('aria-pressed',String(view==='depth'))
  canvas.classList.toggle('mosaic',!!show)
  tip.textContent=show?result.doc.tiles.length.toLocaleString('en-US')+' tiles · Top view':task?'Estimating depth…':drag?'Release to update':view==='tiles'?'Mapping tiles…':+zoom.value>100?'Drag to position':'Zoom or crop to reposition'
  if(show&&result.doc.tiles.length!==+count.value)tip.textContent=result.doc.tiles.length.toLocaleString('en-US')+
   (layout.value==='square'?' tiles · Whole rows':' tiles · Maximum for this crop')
  if(!show){
   const {x,y,w,h}=crop
   size(w,h)
   if(view==='depth'&&activeMap()){
    const map=activeMap(),leveled=level.checked&&map.terrain
    const plane=leveled||map,u=plane.width/source.width,v=plane.height/source.height
    if(focusId===cropId())ctx.drawImage(plane,0,0,canvas.width,canvas.height)
    else ctx.drawImage(plane,x*u,y*v,w*u,h*v,0,0,canvas.width,canvas.height)
    if(!task&&!drag)tip.textContent=leveled?'Lighter = higher · Before edits':'Lighter = closer · Before edits'
   }else ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
   return
  }
  const {bounds:{left:l,bottom:b,right:r,top:t},owner,values,paths,cut}=result.faces
  if(cut)tip.textContent=cut.error?'Edit subject to adjust the selection':
   cut.count.toLocaleString('en-US')+' of '+result.doc.tiles.length.toLocaleString('en-US')+' tiles · Subject only'+
   (cut.loose?' · '+cut.loose+' detached':'')
  const k=size(r-l,t-b,owner)
  const settings=tone()
  const contours=activeMap()?.depthVersion===2
  const [form,broad]=result.faces.layers
  const lookup=result.lookup
  function light(i,weight){
   const j=4*i
   const f=mixValue(values[j],values[j+1],weight,result.faces.accents?.[i],contours,settings,form?.[i],broad?.[i])
   return Math.round(255*toneValue(settings,f,values[j+2],values[j+3]))
  }
  let paintedWeight
  function paint(c,scale,weight,lines){
   if(owner){
    const {pixels,width,height}=owner
    const patch=lines?result.art:c.createImageData(c.canvas.width,c.canvas.height)
    const out=lines?result.words:new Uint32Array(patch.data.buffer)
    const {colors,edge,palette,outline}=result
    if(weight!==paintedWeight)for(let i=1;i<colors.length;i++){
     if(cut?.error||cut?.flags[i-1]){colors[i]=edge[i]=0;continue}
     const slot=light(i-1,weight)
     colors[i]=palette[slot];edge[i]=outline[slot]
    }
    paintedWeight=weight
    if(lines){
     for(let i=0;i<pixels.length;i++){
      const id=pixels[i]
      out[i]=id&32768?edge[id&32767]:colors[id]
     }
    }else{
     for(let y=0;y<patch.height;y++){
      const row=Math.floor((y+.5)*height/patch.height)*width
      for(let x=0;x<patch.width;x++){
       const id=pixels[row+Math.floor((x+.5)*width/patch.width)]
       out[y*patch.width+x]=colors[id&32767]
      }
     }
    }
    c.putImageData(patch,0,0)
    return
   }
   c.setTransform(scale,0,0,-scale,-l*scale,t*scale)
   c.lineWidth=.6/scale
   c.strokeStyle='#27181a75'
   for(let i=0;i<paths.length;i++){
    if(cut?.error||cut?.flags[i])continue
    c.fillStyle=lookup[light(i,weight)]
    c.fill(paths[i])
    if(!lines)c.strokeStyle=c.fillStyle
    c.stroke(paths[i])
   }
  }
  paint(ctx,k,share(),true)
  // The active thumbnail can use the same color table as the main view.
  if(depth)for(const button of [sources.querySelector('[aria-pressed=true]'),...sources.querySelectorAll('[aria-pressed=false]')]){
   const thumb=button.firstElementChild,s=Math.min(148/(r-l),104/(t-b))
   const weight=button.dataset.source==='brightness'?0:button.dataset.source==='depth'?100:+mix.value
   const key=[revision,settings.contrast,settings.inverted,weight,
    weight&&weight!==100?gainKeys.map(k=>settings[k]??'').join('/'):''].join('/')
   if(thumb.dataset.preview===key)continue
   thumb.dataset.preview=key
   thumb.width=Math.ceil((r-l)*s);thumb.height=Math.ceil((t-b)*s)
   paint(thumb.getContext('2d'),s,weight,false)
  }
 }
 // Coalesce edits while a large adaptive field is running. A result from
 // an older crop or a closed dialog must never become the accepted design.
 function dispatch(){
  if(working||task){queued=true;return}
  if(!dialog.open||!source||!count.validity.valid||!count.value||dimensions()===null)return
  try{
   const id=cropId(),map=activeMap()
   if(cachedCrop?.id!==id||cachedCrop.depth!==map){
    const previous=cachedCrop?.id===id?cachedCrop.raster:undefined
    const raster=sampleCrop(source,crop,map,layers,id===focusId,previous)
    if(exact?.id===id)Object.assign(raster,exact.planes)
    cachedCrop={id,depth:map,raster}
   }
   const options={layout:layout.value,count:+count.value,sections:sections.checked,size:dimensions(),subjectOnly,
    photoMode:$('imageSurfaceRow').hidden?undefined:$('imageSurface').value,...adjust}
   const resolution=Math.min(960,Math.round(Math.max(canvas.width,canvas.height)*1.2))
   mappingBasis=basis()
   const prior=layoutCache?.samples.image
   const reuse=layoutCache?.key===mappingBasis&&prior.pixels===cachedCrop.raster.pixels&&
    prior.w===cachedCrop.raster.w&&prior.h===cachedCrop.raster.h?layoutCache:undefined
   layoutCache=null
   working=new Promise(done=>{finishMapping=done})
   const transfer=[]
   if(reuse?.geometry)transfer.push(reuse.geometry.buffer)
   if(reuse?.owner)transfer.push(reuse.owner.pixels.buffer)
   const raster=levelTerrain(cachedCrop.raster,level.checked)
   if(reuse)reuse.samples=reuseSamples(reuse.samples,raster,transfer)
   worker.postMessage({mode:'image',id:revision,d:imageSeed(current()),photo:{raster,options,resolution,reuse}},transfer)
  }catch{mappingDone();error('Could not map this crop. Try another image.')}
  sync()
 }
 function schedule(wait=100){
  if(task?.crop&&task.crop!==cropId())stopDepth()
  revision++;queued=false;clearTimeout(timer);result=null;error()
  describeSize();sync();draw()
  if(dimensions()===null){tip.textContent='Check dimensions';return}
  if(!count.validity.valid||!count.value){
   tip.textContent='Enter 16 to '+count.max+' tiles'
   return
  }
  timer=setTimeout(dispatch,wait)
 }
 function mappingDone(){
  working=false
  finishMapping?.()
  finishMapping=null
 }
 function receive(data){
  mappingDone()
  if(queued){queued=false;dispatch();return}
  // A pan changes the crop before the release event schedules a new job.
  // Never publish the old geometry under the new coordinates.
  if(!dialog.open||data.id!==revision||mappingBasis!==basis())return
  if(data.error){error(custom()?data.error.replace(/^Error: /,''):'Could not map this crop. Try a different tile count.');tip.textContent=''}
  else{
   result=data
   if(result.faces.cut?.error)error(result.faces.cut.error)
   const image=imageOf(result.doc),{values,accents,layers}=result.faces
   if(result.faces.geometry||!result.doc.relief)layoutCache={key:mappingBasis,frame:image.frame,
    tiles:result.doc.tiles,geometry:result.faces.geometry,owner:result.faces.owner,samples:{image,values,accents,layers}}
   result.lookup=Array.from({length:256},(_,i)=>blend(palettes[result.doc.palette],i/255))
   const {owner,paths}=result.faces
   if(owner){
    const {width,height}=owner
    result.art=ctx.createImageData(width,height)
    result.words=new Uint32Array(result.art.data.buffer)
    result.colors=new Uint32Array(result.doc.tiles.length+1)
    result.edge=new Uint32Array(result.colors.length)
    // Uint32 views use the same native byte order as the canvas buffer.
    const swatch=shade=>{
     const bytes=new Uint8ClampedArray(256*4)
     result.lookup.forEach((color,i)=>{
      for(let k=0;k<3;k++)bytes[4*i+k]=shade*parseInt(color.slice(1+2*k,3+2*k),16)
      bytes[4*i+3]=255
     })
     return new Uint32Array(bytes.buffer)
    }
    result.palette=swatch(1);result.outline=swatch(.82)
   }else result.faces.paths=paths.map(points=>{
    const path=new Path2D()
    for(const [x,y] of points)path.lineTo(x,y)
    path.closePath()
    return path
   })
   describeSize();draw()
  }
  sync()
 }
 function load(image,reuse=false){
  stopDepth();failed=false
  focusId=focusMap=null
  const previous=reuse&&imageOf(current())
  subjectOnly=!!(previous?.mask&&current().omitted)
  layers={};exact=null;adjust={};cachedCrop=null;layoutCache=null
  for(const k of ['mask','detail'])if(previous?.[k])layers[k]=fromCrop({...previous,pixels:previous[k]})
  if(previous?.mask)adjust={subjectLift:current().subjectLift??0,background:current().background??100}
  level.checked=!!previous?.leveled
  const original=previous?.depth&&levelTerrain(previous,false)
  depth=original?fromCrop({...original,pixels:original.depth}):null
  if(depth){
   depth.depthVersion=original.depthVersion
   if(original.alternateDepth)depth.terrain=fromCrop({...original,pixels:original.alternateDepth})
  }
  mode=depth?sourceFor(current().depthMix):'brightness'
  mix.value=mode==='blend'?current().depthMix:depth&&!depth.depthVersion?defaultDepthShare:detailReference
  gains=previous?.depth?{}:{photoGain:newPhotoGain}
  if(previous?.depthVersion===2)for(const k of gainKeys)if(current()[k]!=null)gains[k]=current()[k]
  source=image;crop=drag=null
  $('imageStart').hidden=true
  editor.hidden=create.hidden=false
  zoom.value=100;ratio.value='0';$('customImageSize').hidden=true;budget()
  widthInput.value=inches()?'24':'600'
  heightInput.value=inches()?'18':'450'
  for(const el of dialog.querySelectorAll('.imageUnit'))el.textContent=inches()?'in':'mm'
  for(const el of [widthInput,heightInput])el.inputMode=inches()?'text':'decimal'
  if(source.width/source.height>8||source.height/source.width>8)ratio.options[0].textContent='Fit · max 8 ∶ 1'
  else ratio.options[0].textContent='Original'
  contrast.value=reuse?current().contrast??100:100
  invert.checked=reuse&&!!current().inverted
  view='tiles'
  frame()
  const raster=previous&&savedCropRaster(previous,source,crop)
  if(raster)cachedCrop={id:cropId(),depth,raster}
  schedule(0)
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
  $('imageSectionsRow').hidden=d.method==='cnc'||d.method==='panel'
  $('imageSurfaceRow').hidden=$('imageSectionsRow').hidden
  $('imageSurface').value='sculpted'
  sections.checked=isSection(d);budget()
  const total=d.tiles.length+(d.omitted?.length??0)
  count.value=image&&total>=16?total:256
  amount.value=Math.sqrt(+count.value)
  $('imageReuse').hidden=!image
  editor.hidden=create.hidden=true
  $('imageStart').hidden=false
  loading=false;error();sync()
  dialog.showModal()
 }
 function release(){
  stopDepth();depth=null
  focusId=focusMap=null
  layers={};exact=null;adjust={};cachedCrop=null;layoutCache=null
  cancelAnimationFrame(frameId);frameId=0
  revision++;readId++;queued=false
  clearTimeout(timer)
  source=crop=drag=result=null
  canvas.width=canvas.height=1
 }
 dialog.onclose=release
 $('imageClose').onclick=$('imageCancel').onclick=()=>dialog.close()
 $('imageChoose').onclick=$('imageReplace').onclick=()=>input.click()
 $('imageReuse').onclick=()=>{
  readId++;loading=false
  const image=imageOf(current())
  load(colorCrop(image)??fromCrop(image),true)
 }
 input.onchange=()=>{choose(input.files[0]);input.value=''}
 dialog.ondragover=e=>{e.preventDefault();dialog.classList.add('over')}
 dialog.ondragleave=e=>{if(!dialog.contains(e.relatedTarget))dialog.classList.remove('over')}
 dialog.ondrop=e=>{e.preventDefault();dialog.classList.remove('over');choose(e.dataTransfer.files[0])}
 $('showCrop').onclick=()=>{view='crop';draw()}
 $('showTiles').onclick=()=>{view='tiles';draw()}
 $('showDepthMap').onclick=()=>{view='depth';draw()}
 layout.onchange=()=>{view='tiles';schedule(0)}
 $('imageSurface').onchange=()=>schedule(0)
 sections.onchange=()=>{
  budget()
  count.value=clamp(+count.value,16,+count.max)
  amount.value=Math.sqrt(+count.value)
  view='tiles';schedule(0)
 }
 amount.oninput=()=>{count.value=Math.min(+count.max,Math.round((+amount.value)**2));view='tiles';schedule()}
 count.oninput=()=>{amount.value=Math.sqrt(+count.value);view='tiles';schedule(180)}
 count.onchange=()=>{if(!count.value||!count.validity.valid){count.value=clamp(Math.round(+count.value),16,+count.max);count.oninput()}}
 zoom.oninput=()=>{frame();schedule()}
 ratio.onchange=()=>{
  $('customImageSize').hidden=!custom()
  budget();frame();schedule()
 }
 widthInput.oninput=heightInput.oninput=()=>{frame();schedule(220)}
 contrast.oninput=invert.onchange=recolor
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
  if(result&&(crop.x!==drag.origin.x||crop.y!==drag.origin.y)){
   result=null;sync()
  }
  nextFrame()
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
  const image=imageOf(doc)
  if(!colorCrop(image))rememberCrop(image,source,crop)
  if(result.faces.geometry)freeField(doc.relief).hydrate(doc.tiles,result.faces.geometry)
  const actual=result.faces.cut?filterSubject(doc,result.faces.cut.flags):doc
  primeSectionSamples(actual,result.faces)
  dialog.close()
  commit(actual)
 }
 function fail(){
  if(!working)return
  stopDepth();mappingDone();queued=false
  if(dialog.open){error('Tile mapping stopped. Try a smaller crop or reload the page.');sync()}
 }
 return {open,receive,fail}
}
