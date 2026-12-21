// The crop can include an aligned relative depth map (near = high).
// Both maps share a single frame in layout units, with +Y up.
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
 const {w,h,pixels,depth,frame,...extra}=value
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
 return validPlane(pixels)&&(depth===undefined||validPlane(depth))
}
// Blend before contrast, inversion and height quantization. This also works
// on the mean of each plane for the same tile footprint in the import dialog.
export const mixValue=(brightness,depth,mix=0)=>mix===0?brightness:mix===100?depth:brightness+(depth-brightness)*mix/100

export function imageSampler(image,mix=0){
 // Keep one pair of decoded planes across all slider positions. The density
 // field reads brightness alone, even when depth sets the tile heights.
 let planes=fields.get(image)
 if(!planes){
  planes={light:atob(image.pixels)}
  fields.set(image,planes)
 }
 if(mix)planes.depth??=atob(image.depth)
 const {light,depth}=planes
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
  return mixValue(sample(light),sample(depth),mix)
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
export function toneValue(d,value){
 const f=(value-.5)*(d.contrast??100)/100+.5
 return Math.max(0,Math.min(1,d.inverted?1-f:f))
}
