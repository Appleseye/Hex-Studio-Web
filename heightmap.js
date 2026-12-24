// Brightness, relative depth (near = high), subject coverage (white =
// selected) and local sculpting share a frame in layout units, with +Y up.
import {localLight} from './photo-filter.js'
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
 const {w,h,pixels,depth,depthVersion,mask,detail,frame,...extra}=value
 if(depthVersion!==undefined&&(depthVersion!==2||!depth))return false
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
 return validPlane(pixels)&&[depth,mask,detail].every(p=>p===undefined||validPlane(p))
}
// Blend before contrast, inversion and height quantization. This also works
// on the mean of each plane for the same tile footprint in the import dialog.
export const defaultDepthShare=85
export function mixValue(brightness,depth,mix=0,accent=128/255,contours=false){
 if(mix===0)return brightness
 if(mix===100)return depth
 const weight=mix/100
 // New refined blends interpolate between depth and a detail-enhanced
 // copy of that same surface. Never add broad lighting a second time.
 if(contours)return depth+(1-weight)*(accent-128/255)
 return brightness+(depth-brightness)*mix/100+2*weight*(1-weight)*(accent-128/255)
}

// Access an existing pixel directly. Filtering a crop one pixel at a
// time needs no coordinate conversion or neighboring pixel lookups.
export function pixelTone(image,d){
 const light=decoded(image,'pixels')
 const depth=d.depthMix&&decoded(image,'depth')
 const accent=d.refinePhoto&&depth&&d.depthMix!==100?localLight(image):null
 const mask=image.mask&&decoded(image,'mask'),detail=image.detail&&decoded(image,'detail')
 const contours=image.depthVersion===2&&d.refinePhoto
 return i=>toneValue(d,mixValue(light.charCodeAt(i)/255,depth?depth.charCodeAt(i)/255:0,d.depthMix,accent?accent.charCodeAt(i)/255:undefined,contours),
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
export function imageSampler(image,mix=0,refine=false){
 const accent=refine&&mix>0&&mix<100?localLight(image):null
 return sampler(image,decoded(image,'pixels'),mix&&decoded(image,'depth'),mix,accent,refine&&image.depthVersion===2)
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
function sampler(image,light,depth,mix=0,accent,contours=false){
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
  return mixValue(sample(light),sample(depth),mix,accent?sample(accent):undefined,contours)
 }
}
// Integrate over a fan of triangles with three weighted sample positions
// per triangle. Long sides on irregular cells contribute their actual area.
export function cellValue(read,x,y,points,unit=1){
 let sum=0,area=0
 for(let i=0;i<points.length;i++){
  const [a,b]=points[i],[u,v]=points[(i+1)%points.length],weight=a*v-b*u
  const sample=(s,t)=>read(x+(s*a+t*u)/(6*unit),y+(s*b+t*v)/(6*unit))
  sum+=weight*(sample(4,1)+sample(1,4)+sample(1,1))
  area+=3*weight
 }
 return Math.max(0,Math.min(1,sum/area))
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
