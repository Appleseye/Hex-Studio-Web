import {imageLayout,extent} from './image-design.js'
import {printSubject} from './subject-cutout.js'
import {imageGeometry} from './image-geometry.js'
import {packField} from './free-field.js'
import {imageOf,imageSampler,maskSampler,detailSampler,accentSampler,cellValue,bandSamplers} from './heightmap.js'

// One ID per preview pixel. Rasterize the convex outlines in the worker
// once, then recolor on the main thread without retracing thousands of
// polygons when the user moves Contrast or Depth share. Zero is empty.
export function ownership({left,right,bottom,top},resolution){
 const scale=resolution/Math.max(right-left,top-bottom)
 const width=Math.max(1,Math.round((right-left)*scale)),height=Math.max(1,Math.round((top-bottom)*scale))
 const pixels=new Uint16Array(width*height)
 // Work in the same pixel coordinates on both sides of an edge. Shared
 // vertices can otherwise fall just above / below a scanline halfway
 // through a pixel, exposing the background as a one-pixel crack.
 const xs=[],ys=[],snap=v=>Math.round(v*1e7)/1e7
 function fill(id,x,y,points){
  let lo=height,hi=0
  for(let i=0;i<points.length;i++){
   const p=points[i]
   xs[i]=snap((x+p[0]-left)*scale)
   const value=ys[i]=snap((top-y-p[1])*scale)
   if(value<lo)lo=value
   if(value>hi)hi=value
  }
  for(let row=Math.max(0,Math.ceil(lo-.5));row<height&&row+.5<hi;row++){
   const v=row+.5
   let start=width,end=0
   for(let a=points.length-1,b=0;b<points.length;a=b++){
    if((ys[a]<=v)!==(ys[b]<=v)){
     const u=snap(xs[a]+(v-ys[a])*(xs[b]-xs[a])/(ys[b]-ys[a]))
     start=Math.min(start,u)
     end=Math.max(end,u)
    }
   }
   const index=width*row
   if(start<end)pixels.fill(id,index+Math.max(0,Math.ceil(start-.5)),index+Math.min(width,Math.ceil(end-.5)))
  }
 }
 return {fill,owner:{width,height,pixels}}
}

// Keep the last map only while the import dialog still has the same
// geometry. Transfer the sampled planes back to the worker without
// sending the old image strings or duplicating the buffers.
export function reuseSamples({image,values,accents,layers},raster,transfer){
 if(image.w!==raster.w||image.h!==raster.h||image.pixels!==raster.pixels||
    image.depth!==raster.depth||image.depthVersion!==raster.depthVersion)return
 transfer.push(values.buffer)
 if(accents)transfer.push(accents.buffer)
 for(const layer of layers)transfer.push(layer.buffer)
 return {values,accents,layers,maskChanged:image.mask!==raster.mask,detailChanged:image.detail!==raster.detail}
}

export function imagePreview(d,{raster,options,resolution=768,reuse}){
 const {doc,bounds}=imageLayout(d,raster,options,reuse)
 const image=imageOf(doc),prior=reuse?.samples
 const read=!prior&&imageSampler(image),depth=!prior&&image.depth&&imageSampler(image,100)
 const updateMask=!prior||prior.maskChanged,updateDetail=!prior||prior.detailChanged
 const mask=updateMask&&maskSampler(image),detail=updateDetail&&detailSampler(image)
 const {center,shape}=imageGeometry(doc)
 const n=doc.tiles.length
 const size=Math.max(384,Math.min(1024,Math.round(resolution)))
 const previous=reuse?.owner
 const keep=previous&&Math.max(previous.width,previous.height)===size
 const dense=n>768&&!keep?ownership(bounds,size):null
 const values=prior?.values??new Float32Array(n*4),paths=dense||keep?null:[]
 const accent=!prior&&accentSampler(image),accents=prior?prior.accents:accent?new Float32Array(n):null
 const bands=prior?[]:bandSamplers(image),layers=prior?.layers??bands.map(()=>new Float32Array(n))
 if(!keep||updateMask||updateDetail)for(let i=0;i<n;i++){
  const tile=doc.tiles[i],[x,y]=center(tile)
  const {points}=shape(tile)
  if(read)values[4*i]=cellValue(read,x,y,points)
  if(depth)values[4*i+1]=cellValue(depth,x,y,points)
  if(updateMask)values[4*i+2]=mask?cellValue(mask,x,y,points):0
  if(updateDetail)values[4*i+3]=detail?cellValue(detail,x,y,points):128/255
  if(accent)accents[i]=cellValue(accent,x,y,points)
  for(let b=0;b<bands.length;b++)layers[b][i]=cellValue(bands[b],x,y,points)
  if(dense)dense.fill(i+1,x,y,points)
  else if(paths)paths.push(points.map(([a,b])=>[a+x,b+y]))
 }
 const owner=keep?previous:dense?.owner,transfer=[values.buffer]
 if(accents)transfer.push(accents.buffer)
 for(const layer of layers)transfer.push(layer.buffer)
 if(dense){
  // Keep the outline flag in the spare high bit. Draw subtle borders
  // without washing out small cells when zoomed out.
  const {pixels,width}=owner
  for(let i=pixels.length-1;i>=0;i--){
   const id=pixels[i]
   if(id&&(i%width&&id!==pixels[i-1]||i>=width&&id!==pixels[i-width]))pixels[i]|=32768
  }
 }
 if(owner)transfer.push(owner.pixels.buffer)
 const geometry=reuse?.geometry??(doc.relief?.field&&n>=400?packField(doc.relief,doc.tiles):undefined)
 if(geometry)transfer.push(geometry.buffer)
 // Preserve all preview IDs so a mask edit can reuse the full field.
 let cut
 if(options?.subjectOnly){
  const {doc:kept,error,flags,loose}=printSubject(doc,values)
  if(error)cut={error}
  else{
   cut={flags,count:kept.tiles.length,loose,bounds:extent(kept)}
   transfer.push(flags.buffer)
  }
 }
 return {doc,faces:{values,accents,layers,bounds,paths,owner,geometry,cut},transfer}
}
