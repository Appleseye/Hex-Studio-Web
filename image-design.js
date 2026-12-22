import {layoutId} from './settings.js'
import {screenCell} from './grid.js'
import {freeRelief,inRange,tileLimit} from './free-field.js'
import {key,neighborOffsets,profile,xy,gradientPalette,validate} from './model.js'
import {validImage} from './heightmap.js'

// Grow across actual shared edges, even for mixed tilings. Pick the next
// boundary cell by rectangular distance so the visible mosaic follows the crop.
function grow(d,count,ratio){
 // Center on a vertex when a square grid has an even side count. Starting
 // on a tile here would turn a 10 x 10 image into a clipped 11 x 11.
 const cols=Math.round(Math.sqrt(count*ratio)),rows=Math.round(Math.sqrt(count/ratio))
 const dx=d.layout==='square'&&cols%2===0 ? .5 : 0
 const dy=d.layout==='square'&&rows%2===0 ? .5 : 0
 const pending=new Map(),seen=new Set(),tiles=[]
 function offer(q,r){
  const t={q:q||0,r:r||0},k=key(t)
  if(seen.has(k)||!inRange(t,d.relief?.field))return
  seen.add(k)
  const [x,y]=xy(t,1,d.layout,d),u=Math.abs(x-dx)/ratio,v=Math.abs(y-dy)
  pending.set(k,{t,score:Math.max(u,v)+.0001*(u+v)})
 }
 const first=screenCell(0,0,1,d.layout,d)
 offer(first.q,first.r)
 while(tiles.length<count){
  let best
  for(const next of pending.values())if(!best||next.score<best.score)best=next
  if(!best)throw Error('Try a smaller tile count or a less elongated crop.')
  const {t}=best
  pending.delete(key(t))
  tiles.push(t)
  for(const offset of neighborOffsets(d,t,profile(d.layout,t,1,d))){
   if(offset)offer(t.q+offset[0],t.r+offset[1])
  }
 }
 return tiles
}

export function extent(d){
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
 for(const t of d.tiles){
  const [x,y]=xy(t,1,d.layout,d)
  for(const [u,v] of profile(d.layout,t,1,d).points){
   left=Math.min(left,x+u);right=Math.max(right,x+u)
   top=Math.max(top,y+v);bottom=Math.min(bottom,y+v)
  }
 }
 return {left,right,top,bottom}
}
function fitFrame(d,ratio){
 const {left,right,top,bottom}=extent(d)
 // Preserve the crop's aspect. Only the outermost cells extend past the
 // image, where the sampler continues the edge instead of adding a dark rim.
 const w=Math.min(right-left,(top-bottom)*ratio),h=w/ratio
 return [(left+right-w)/2,(top+bottom+h)/2,w,h]
}

export function imageDesign(current,raster,{layout=layoutId(current),count=256,bias=100,contrast=100,inverted=false,depthMix=0,subjectLift,background}={}){
 if(!validImage({...raster,frame:[0,0,1,1]}))throw Error('Check the image crop and its saved edits.')
 const ratio=raster.w/raster.h
 if(!Number.isInteger(count)||count<1||count>tileLimit||!Number.isFinite(ratio)||ratio<=0)throw Error('Check the tile count and crop.')
 const adaptive=layout==='adaptive',same=layout===layoutId(current)
 // Keep build settings and compatible palettes without importing study
 // overrides, legacy sizing or a previous image's points.
 const d={...current,pattern:'Image',name:'Image relief',step:0,contrast,inverted,tiles:[]}
 delete d.curvature
 for(const k of ['layout','relief','image','seed','irregularity','increment','levels','printSize','subjectLift','background'])delete d[k]
 if(subjectLift!==undefined)d.subjectLift=subjectLift
 if(background!==undefined)d.background=background
 if(raster.depth!==undefined||depthMix!==0)d.depthMix=depthMix
 else delete d.depthMix
 d.schema_version=layout==='hex'?1:2
 if(layout!=='hex')d.layout=adaptive?'voronoi':layout
 if(!same)d.width=d.layout==='mixed'?96:d.layout==='voronoi'?64:48
 if(layout==='voronoi'&&same){d.seed=current.seed;d.irregularity=current.irregularity}
 if(!gradientPalette(d.palette))d.palette='Silver'
 d.wood=''
 if(d.maximum===d.minimum){
  d.maximum=Math.min(1000,d.minimum+25.4)
  if(d.maximum===d.minimum)d.minimum-=25.4
 }
 const aspect=Math.max(1/8,Math.min(8,ratio))
 if(adaptive){
  const {seed,regularity}=current.relief??{}
  // The density field needs its mapping BEFORE picking addresses. Estimate
  // its span, measure the first pass, then lock the frame for all later edits.
  const w=Math.sqrt(count*aspect*.9),h=w/aspect
  const map=frame=>({...freeRelief('Image',bias,seed,regularity),image:{...raster,frame}})
  d.relief=map([-w/2,h/2,w,h])
  d.tiles=grow(d,count,aspect)
  d.relief=map(fitFrame(d,ratio))
 }
 d.tiles=grow(d,count,aspect)
 if(!adaptive)d.image={...raster,frame:fitFrame(d,ratio)}
 return validate(d)
}
