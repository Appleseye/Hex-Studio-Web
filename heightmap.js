// Brightness, relative depth (near = high), subject coverage (white =
// selected) and local sculpting share a frame in layout units, with +Y up.
import {localLight,reliefBands} from './photo-filter.js'
export const imageEdge=384
export const imageOf=d=>d.image??d.relief?.image
const fields=new WeakMap()
export function encodePixels(bytes){
 let binary=''
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(binary)
}
export function validImage(value){
 if(!value||typeof value!=='object')return false
 const {w,h,pixels,depth,depthVersion,alternateDepth,leveled,mask,detail,frame,...extra}=value
 if(depthVersion!==undefined&&(depthVersion!==2||!depth))return false
 if(alternateDepth!==undefined&&depthVersion!==2)return false
 if(leveled!==undefined&&(leveled!==true||!alternateDepth))return false
 if(Object.keys(extra).length||![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=imageEdge)||
    !Array.isArray(frame)||frame.length!==4||!frame.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)||
    frame[2]<.001||frame[3]<.001)return false
 const validPlane=encoded=>{
  if(typeof encoded!=='string'||encoded.length!==4*Math.ceil(w*h/3))return false
  try{
   const bytes=atob(encoded)
   return bytes.length===w*h&&btoa(bytes)===encoded
  }catch{return false}
 }
 return validPlane(pixels)&&[depth,alternateDepth,mask,detail].every(p=>p===undefined||validPlane(p))
}
// Keep the active plane in depth. Every consumer, from the brush to the
// section mesher, uses the same data. Switching back is byte-for-byte exact.
export function levelTerrain(image,enabled){
 if(!image.alternateDepth||!!image.leveled===enabled)return image
 const next={...image,depth:image.alternateDepth,alternateDepth:image.depth}
 if(enabled)next.leveled=true
 else delete next.leveled
 return next
}
// Blend before contrast, inversion and height quantization. This also works
// on the mean of each plane for the same tile footprint in the import dialog.
export const defaultDepthShare=85
// The original refined 1% blend is the reference for new pictures.
// Keep a saved blend's light contribution until the user resets it.
export const detailReference=1
export const newPhotoGain=175
export const gainKeys=['photoGain','formGain','structureGain','textureGain']
export const gainLimit=k=>k==='photoGain'?400:200
export const gainLevel=(k,settings,mix)=>settings[k]??(k==='photoGain'?Math.round((100-mix)/.99):100)
// Above the old slider's endpoint, preserve the full response through
// 80% of available travel, then approach the limit smoothly. The knee
// never reduces an already-present feature when the user adds detail.
function extendLight(shape,detail,scale){
 if(scale<=1||!detail)return shape+scale*detail
 const room=detail>0?1-shape:shape
 const amount=Math.abs(detail),knee=Math.max(amount,.8*room)
 const target=amount*scale
 if(target<=knee)return shape+scale*detail
 const span=room-knee
 if(span<=0)return shape+detail
 return shape+Math.sign(detail)*(knee+span*(target-knee)/(span+target-knee))
}
export function mixValue(brightness,depth,mix=0,accent=128/255,contours=false,gains,form,broad=128/255){
 if(mix===0)return brightness
 if(mix===100)return depth
 const weight=mix/100
 if(contours){
  const light=gains?.photoGain===undefined?1-weight:.99
  const base=depth+light*(accent-128/255)
  if(!gains)return base
  if(form===undefined)form=depth
  if(gains.photoGain!==undefined&&gains.photoGain!==100){
   const shape=depth+((gains.formGain??100)-100)*.01*(form-.5)
     +((gains.structureGain??100)-100)*.01*(depth-form)
   const detail=light*((accent-128/255)+((gains.structureGain??100)-100)*.01*(broad-128/255)
     +((gains.textureGain??100)-100)*.01*(accent-broad))
   return extendLight(shape,detail,gains.photoGain/100)
  }
  // Differences keep the reference bit-for-bit identical. With every
  // gain muted, the result is a plane at the midpoint of the height range.
  return base+((gains.formGain??100)-100)*.01*(form-.5)
    +((gains.structureGain??100)-100)*.01*(depth-form+light*(broad-128/255))
    +((gains.textureGain??100)-100)*.01*light*(accent-broad)
 }
 return brightness+(depth-brightness)*mix/100+2*weight*(1-weight)*(accent-128/255)
}

// Access an existing pixel directly. Filtering a crop one pixel at a
// time needs no coordinate conversion or neighboring pixel lookups.
export function pixelSignal(image,d){
 const light=decoded(image,'pixels')
 const depth=d.depthMix&&decoded(image,'depth')
 const blend=d.refinePhoto&&depth&&d.depthMix!==100
 const accent=blend?localLight(image):null
 const contours=image.depthVersion===2&&d.refinePhoto
 const bands=blend&&contours&&reliefBands(image)
 return i=>mixValue(light.charCodeAt(i)/255,depth?depth.charCodeAt(i)/255:0,d.depthMix,accent?accent.charCodeAt(i)/255:undefined,contours,
  d,bands?bands.form.charCodeAt(i)/255:undefined,bands?bands.broad.charCodeAt(i)/255:undefined)
}
export function pixelTone(image,d){
 const signal=pixelSignal(image,d)
 const mask=image.mask&&decoded(image,'mask'),detail=image.detail&&decoded(image,'detail')
 return i=>toneValue(d,signal(i),
  mask?mask.charCodeAt(i)/255:0,detail?detail.charCodeAt(i)/255:128/255)
}

function decoded(image,name){
 // Decode only the plane that changed since the last brush stroke.
 let planes=fields.get(image)
 if(!planes)fields.set(image,planes={})
 const source=image[name]
 if(planes[name]?.source!==source){
  const bytes=atob(source)
  // 128 is neutral. Keep the two ends symmetric before interpolation.
  planes[name]={source,bytes:name==='detail'?bytes.replaceAll('\x00','\x01'):bytes}
 }
 return planes[name].bytes
}
export function imageSampler(image,mix=0,refine=false,gains){
 const accent=refine&&mix>0&&mix<100?localLight(image):null
 const bands=gains&&refine&&mix>0&&mix<100&&reliefBands(image)
 return sampler(image,decoded(image,'pixels'),mix&&decoded(image,'depth'),mix,accent,refine&&image.depthVersion===2,gains,bands)
}
export function bandSamplers(image){
 const bands=reliefBands(image)
 return bands?[sampler(image,bands.form),sampler(image,bands.broad)]:[]
}
// Taper only after averaging each layer over a tile. Doing this per
// sample would give high gains different heights in the three previews.
export function tileSignal(image,d){
 const read=imageSampler(image,d.depthMix,d.refinePhoto,d)
 if(image.depthVersion!==2||!d.refinePhoto||!d.depthMix||d.depthMix===100||!(d.photoGain>100))
  return (x,y,points,unit)=>cellValue(read,x,y,points,unit,image.depthVersion===2&&d.refinePhoto)
 const depth=imageSampler(image,100),accent=accentSampler(image)
 const [form,broad]=bandSamplers(image)
 return (x,y,points,unit)=>mixValue(0,cellValue(depth,x,y,points,unit),d.depthMix,
  accent?cellValue(accent,x,y,points,unit):undefined,true,d,cellValue(form,x,y,points,unit),cellValue(broad,x,y,points,unit))
}
export function accentSampler(image){
 const bytes=localLight(image)
 if(bytes)return sampler(image,bytes)
}
export function maskSampler(image){
 if(image?.mask)return sampler(image,decoded(image,'mask'))
}
export function detailSampler(image){
 if(image?.detail)return sampler(image,decoded(image,'detail'))
}
function sampler(image,light,depth,mix=0,accent,contours=false,gains,bands){
 const {w,h,frame:[left,top,width,height]}=image
 return (x,y)=>{
  const u=Math.max(0,Math.min(w-1,(x-left)*w/width-.5))
  const v=Math.max(0,Math.min(h-1,(top-y)*h/height-.5))
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  const next=Math.min(w-1,i+1),topRow=j*w,bottomRow=Math.min(h-1,j+1)*w
  const sample=bytes=>((bytes.charCodeAt(topRow+i)*(1-a)+bytes.charCodeAt(topRow+next)*a)*(1-b)+
   (bytes.charCodeAt(bottomRow+i)*(1-a)+bytes.charCodeAt(bottomRow+next)*a)*b)/255
  if(mix===0)return sample(light)
  if(mix===100)return sample(depth)
  return mixValue(sample(light),sample(depth),mix,accent?sample(accent):undefined,contours,gains,
   bands?sample(bands.form):undefined,bands?sample(bands.broad):undefined)
 }
}
// Integrate over a fan of triangles with three weighted sample positions
// per triangle. Long sides on irregular cells contribute their actual area.
export function cellValue(read,x,y,points,unit=1,unbounded=false){
 let sum=0,area=0
 for(let i=0;i<points.length;i++){
  const [a,b]=points[i],[u,v]=points[(i+1)%points.length],weight=a*v-b*u
  const sample=(s,t)=>read(x+(s*a+t*u)/(6*unit),y+(s*b+t*v)/(6*unit))
  sum+=weight*(sample(4,1)+sample(1,4)+sample(1,1))
  area+=3*weight
 }
 // A boosted band can exceed the range. Let toneValue apply contrast
 // and clamp after averaging, just as the cached section sampler does.
 return unbounded?sum/area:Math.max(0,Math.min(1,sum/area))
}
// Tonal edits affect heights only. Density always follows the source so
// adjusting contrast or reversing the relief cannot invalidate cell IDs.
export function toneValue(d,value,maskFraction=0,detail=128/255){
 const f=(value-.5)*(d.contrast??100)/100+.5
 const tone=Math.max(0,Math.min(1,d.inverted?1-f:f))
 // Bound the lifted subject before weighting it by coverage. A sliver of
 // subject on a bright tile must not raise the entire background.
 const subject=Math.max(0,Math.min(1,tone+(d.subjectLift??0)/100))
 const background=tone*((d.background??100)/100)
 const isolated=background+(subject-background)*maskFraction
 // Apply the brush last, so inverting the picture never reverses the
 // tools. Ignore interpolation noise at neutral, especially at step ties.
 const offset=(Math.max(1,detail*255)-128)/127
 return Math.abs(offset)<1e-12?isolated:Math.max(0,Math.min(1,isolated+offset))
}
