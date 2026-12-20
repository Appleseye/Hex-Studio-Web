// A design carries just the cropped luminance samples. Frame coordinates are
// in layout units, with +Y up. Changing physical scale never moves the image.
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
 const {w,h,pixels,frame,...extra}=value
 if(Object.keys(extra).length||![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=imageEdge)||
    !Array.isArray(frame)||frame.length!==4||!frame.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)||
    frame[2]<.001||frame[3]<.001||typeof pixels!=='string'||pixels.length!==4*Math.ceil(w*h/3))return false
 try{
  const bytes=atob(pixels)
  return bytes.length===w*h&&btoa(bytes)===pixels
 }catch{return false}
}
export function imageSampler(image){
 if(fields.has(image))return fields.get(image)
 const {w,h,frame:[left,top,width,height]}=image
 const bytes=atob(image.pixels)
 const read=(x,y)=>{
  const u=Math.max(0,Math.min(w-1,(x-left)*w/width-.5))
  const v=Math.max(0,Math.min(h-1,(top-y)*h/height-.5))
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  const row=r=>bytes.charCodeAt(r*w+i)*(1-a)+bytes.charCodeAt(r*w+Math.min(w-1,i+1))*a
  return (row(j)*(1-b)+row(Math.min(h-1,j+1))*b)/255
 }
 fields.set(image,read)
 return read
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
