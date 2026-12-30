import {layoutId} from './settings.js'
import {screenCell} from './grid.js'
import {freeRelief,freeField,inRange,tileLimit} from './free-field.js'
import {scatterExtent} from './scatter.js'
import {gradientPalette,validate,ranges} from './model.js'
import {validImage,gainKeys} from './heightmap.js'
import {sectionLimit,sectionAddress} from './section-config.js'
import {imageGeometry} from './image-geometry.js'
import {chooseSurface} from './photo-mode.js'

// Only carry settings into a new import. The previous photo, brush
// history and tile addresses can be much larger than the new crop.
export function imageSeed({tiles,image,relief,omitted,...settings}){
 if(relief)settings.relief={seed:relief.seed,regularity:relief.regularity}
 return settings
}

// Grow across actual shared edges, even for mixed tilings. Pick the next
// boundary cell by rectangular distance so the visible mosaic follows the crop.
function grow(d,count,ratio){
 // Center on a vertex when a square grid has an even side count. Starting
 // on a tile here would turn a 10 x 10 image into a clipped 11 x 11.
 const cols=Math.round(Math.sqrt(count*ratio)),rows=Math.round(Math.sqrt(count/ratio))
 const dx=d.layout==='square'&&cols%2===0 ? .5 : 0
 const dy=d.layout==='square'&&rows%2===0 ? .5 : 0
 const {center,shape}=imageGeometry(d)
 // The two Voronoi generators have finite addressable fields. Stop at
 // the first long edge instead of stretching a wide crop into a square.
 const radius=d.sections&&d.layout==='voronoi'?(d.relief?scatterExtent-1:200):Infinity
 const pending=[],seen=new Set(),tiles=[]
 // Preserve insertion order when scores tie, including the tile IDs
 // and edge choices of older designs. The frontier can be hundreds of
 // tiles across on a large print, so keep it in a binary min-heap.
 const before=(a,b)=>a.score<b.score||a.score===b.score&&a.order<b.order
 function offer(q,r){
  const t={q:q||0,r:r||0},k=2*q+65536*r
  if(seen.has(k)||!(d.sections?sectionAddress(t,d.relief?.field,d.layout):inRange(t,d.relief?.field)))return
  seen.add(k)
  const [x,y]=center(t),u=Math.abs(x-dx)/ratio,v=Math.abs(y-dy)
  if(Math.max(u,v)*Math.max(1,ratio)>radius)return
  const next={t,score:Math.max(u,v)+.0001*(u+v),order:seen.size}
  let i=pending.length
  while(i){
   const parent=(i-1)>>1
   if(!before(next,pending[parent]))break
   pending[i]=pending[parent]
   i=parent
  }
  pending[i]=next
 }
 function take(){
  const first=pending[0],last=pending.pop()
  if(pending.length){
   let i=0
   for(let j=1;j<pending.length;j=i*2+1){
    if(j+1<pending.length&&before(pending[j+1],pending[j]))j++
    if(!before(pending[j],last))break
    pending[i]=pending[j]
    i=j
   }
   pending[i]=last
  }
  return first
 }
 const first=screenCell(0,0,1,d.layout,d)
 offer(first.q,first.r)
 while(tiles.length<count){
  const best=take()
  if(!best&&Number.isFinite(radius)&&tiles.length>=16)break
  if(!best)throw Error('Try a smaller tile count or a less elongated crop.')
  const {t}=best
  tiles.push(t)
  for(const offset of shape(t).offsets){
   if(offset)offer(t.q+offset[0],t.r+offset[1])
  }
 }
 return tiles
}

export function extent(d){
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
 const {center,shape}=imageGeometry(d)
 for(const t of d.tiles){
  const [x,y]=center(t)
  for(const [u,v] of shape(t).points){
   left=Math.min(left,x+u);right=Math.max(right,x+u)
   top=Math.max(top,y+v);bottom=Math.min(bottom,y+v)
  }
 }
 return {left,right,top,bottom}
}
function fitFrame(d,ratio,bounds=extent(d)){
 const {left,right,top,bottom}=bounds
 // Preserve the crop's aspect. Only the outermost cells extend past the
 // image, where the sampler continues the edge instead of adding a dark rim.
 const w=Math.min(right-left,(top-bottom)*ratio),h=w/ratio
 return [(left+right-w)/2,(top+bottom+h)/2,w,h]
}

// Whole squares cannot stretch independently. Choose a nearby grid of
// complete rows, favouring an exact aspect ratio within 20% of the count.
export function squareDimensions(count,ratio,limit){
 let best=Infinity,grid
 for(let rows=1;rows<=Math.ceil(Math.sqrt(limit/ratio))+1;rows++){
  const ideal=ratio*rows
  for(let cols=Math.max(1,Math.floor(ideal));cols<=Math.ceil(ideal);cols++){
   const n=cols*rows
   if(n<16||n>limit)continue
   const error=Math.abs(Math.log(cols/rows/ratio)),diff=Math.abs(n/count-1)
   const score=diff+error*5-(error<1e-9&&diff<=.2+1e-9?1:0)
   if(score<best){best=score;grid={cols,rows}}
  }
 }
 return grid
}

// On dense imports, estimate the initial crop from the raw sites. Solving
// every corner twice would discard an entire field as soon as we frame it.
function denseFrame(relief,count,ratio){
 const field=freeField(relief),scores=[]
 const r=Math.min(scatterExtent-1,.85*Math.max(...relief.image.frame.slice(2))+2)
 field.unrelaxed(0,0,r,t=>{
  const [x,y]=field.fixed(t)
  const v=Math.max(Math.abs(x)/ratio,Math.abs(y))
  if(v*Math.max(1,ratio)<=r)scores.push(v)
 })
 scores.sort((a,b)=>a-b)
 const half=scores[Math.min(count,scores.length)-1]
 return [-half*ratio,half,2*half*ratio,2*half]
}

export function imageDesign(current,raster,options,reuse){
 return imageLayout(current,raster,options,reuse).doc
}
export function imageLayout(current,raster,{layout=layoutId(current),count=256,bias=100,contrast=100,inverted=false,depthMix=0,subjectLift,background,sections=false,size,photoMode}={},reuse){
 if(!validImage({...raster,frame:[0,0,1,1]}))throw Error('Check the image crop and its saved edits.')
 const limit=sections?sectionLimit:tileLimit
 if(size&&(!Array.isArray(size)||size.length!==2||!size.every(n=>Number.isFinite(n)&&n>0)))throw Error('Check the print dimensions.')
 const ratio=size?size[0]/size[1]:raster.w/raster.h
 if(size&&(ratio<.125||ratio>8))throw Error('Choose a crop between 1:8 and 8:1.')
 if(sections&&(current.method==='panel'||current.method==='cnc'))throw Error('Choose 3D print for sections.')
 if(!Number.isInteger(count)||count<1||count>limit||!Number.isFinite(ratio)||ratio<=0)throw Error('Check the tile count and crop.')
 const adaptive=layout==='adaptive',same=layout===layoutId(current)
 // Keep build settings and compatible palettes without importing study
 // overrides, legacy sizing or a previous image's points.
 const d={...current,pattern:'Image',name:'Image relief',step:0,contrast,inverted,refinePhoto:true,tiles:[]}
 for(const k of gainKeys)delete d[k]
 if(sections)Object.assign(d,{sections:true,surfaceStep:2,curvature:100,bevel_enabled:false,minimum:12.7,maximum:25.4})
 else{delete d.curvature;delete d.sections;delete d.surfaceStep}
 for(const k of ['layout','relief','image','omitted','seed','irregularity','increment','levels','printSize','subjectLift','background','photoMode','bend','tilt','abstraction'])delete d[k]
 if(photoMode)chooseSurface(d,photoMode)
 if(subjectLift!==undefined)d.subjectLift=subjectLift
 if(background!==undefined)d.background=background
 if(raster.depth!==undefined||depthMix!==0)d.depthMix=depthMix
 else delete d.depthMix
 d.schema_version=layout==='hex'?1:2
 if(layout!=='hex')d.layout=adaptive?'voronoi':layout
 if(!same||current.sections&&!sections)d.width=d.layout==='mixed'?96:d.layout==='voronoi'?64:48
 if(layout==='voronoi'&&same){d.seed=current.seed;d.irregularity=current.irregularity}
 if(!gradientPalette(d.palette))d.palette='Silver'
 d.wood=''
 if(d.maximum===d.minimum){
  d.maximum=Math.min(1000,d.minimum+25.4)
  if(d.maximum===d.minimum)d.minimum-=25.4
 }
 let aspect=Math.max(1/8,Math.min(8,ratio))
 if(size&&layout==='square'){
  const {cols,rows}=squareDimensions(count,ratio,limit)
  count=cols*rows
  aspect=cols/rows
 }
 if(adaptive){
  const {seed,regularity}=current.relief??{}
  // The density field needs its mapping BEFORE picking addresses. Estimate
  // its span, measure the first pass, then lock the frame for all later edits.
  const w=Math.sqrt(count*aspect*.9),h=w/aspect
  const map=frame=>({...freeRelief('Image',bias,seed,regularity),image:{...raster,frame}})
  if(reuse){
   d.relief=map(reuse.frame)
   d.tiles=reuse.tiles
   freeField(d.relief).hydrate(d.tiles,reuse.geometry)
  }else{
   d.relief=map([-w/2,h/2,w,h])
   if(count>tileLimit)d.relief=map(denseFrame(d.relief,count,aspect))
   else{
    d.tiles=grow(d,count,aspect)
    d.relief=map(fitFrame(d,ratio))
   }
  }
 }
 if(!reuse)d.tiles=grow(d,count,aspect)
 else if(!adaptive)d.tiles=reuse.tiles
 const bounds=extent(d)
 if(!adaptive)d.image={...raster,frame:fitFrame(d,ratio,bounds)}
 const w=bounds.right-bounds.left,h=bounds.top-bounds.bottom
 if(size){
  d.width=Math.min(size[0]/w,size[1]/h)
  if(d.width<ranges(d).width[0])throw Error('Increase the print size or reduce the tile count.')
  if(d.width>ranges(d).width[1])throw Error('Reduce the print size or increase the tile count.')
 }else if(sections)d.width=609.6/Math.max(w,h)
 return {doc:validate(d),bounds}
}
