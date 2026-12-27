// Separable box passes approximate a Gaussian. Keep costs linear even when
// the image is much finer than the requested spacing on the finished piece.
export function soften(values,w,h,rx,ry=rx,passes=3){
 const tmp=new Float32Array(w*h)
 function blur(src,dst,lines,length,stride,spacing,r){
  r=Math.min(length-1,Math.max(0,r))
  if(!r){dst.set(src);return}
  const width=2*r+1
  // Fractional outer taps keep the filter continuous while resizing.
  const edge=r-Math.floor(r)
  r=Math.floor(r)
  for(let line=0;line<lines;line++){
   const start=line*spacing
   let sum=src[start]*(r+1)
   for(let j=1;j<=r;j++)sum+=src[start+j*stride]
   for(let j=0;j<length;j++){
    const right=src[start+Math.min(length-1,j+r+1)*stride]
    const extra=edge?edge*(src[start+Math.max(0,j-r-1)*stride]+right):0
    dst[start+j*stride]=(sum+extra)/width
    sum+=right-src[start+Math.max(0,j-r)*stride]
   }
  }
 }
 for(let i=0;i<passes;i++){
  blur(values,tmp,h,w,1,w,rx)
  blur(tmp,values,w,h,w,1,ry)
 }
 return values
}

const accents=new WeakMap()
// Recover fine lighting variation lost in the depth estimate. Ignore
// detail the depth map already contains, and attenuate the correction
// along silhouettes so bright backgrounds don't emboss an outline.
export function localLight(image){
 const {w,h,pixels,depth,depthVersion}=image
 if(!depth||Math.max(w,h)<8)return
 const old=accents.get(image)
 if(old&&old.w===w&&old.h===h&&old.pixels===pixels&&old.depth===depth&&old.depthVersion===depthVersion)return old.bytes
 const light=atob(pixels),near=atob(depth)
 const radius=Math.max(1,Math.max(w,h)/(depthVersion===2?90:40))
 function base(plane){
  // A string iterator creates an intermediate list of single-character
  // strings. These decoded planes contain one byte per code unit.
  const values=new Float32Array(w*h)
  for(let i=0;i<values.length;i++)values[i]=plane.charCodeAt(i)
  return soften(values,w,h,radius)
 }
 const broadLight=base(light),broadDepth=base(near)
 let bytes=''
 const chunk=new Uint8Array(8192)
 for(let i=0;i<light.length;i++){
  const dz=near.charCodeAt(i)-broadDepth[i],dl=light.charCodeAt(i)-broadLight[i]
  const missing=dl>0?Math.max(0,dl-Math.max(0,dz)):Math.min(0,dl-Math.min(0,dz))
  // A shadow or reflection can be much stronger than the geometry.
  // Suppress large brightness jumps and avoid outlining depth steps.
  const signal=depthVersion===2?missing/(1+(dl/36)**2)/(1+(dz/10)**2):
    52*Math.tanh(missing/52)/(1+(dz/30)**2)
  // The maximum extra weight is twice the depth contribution.
  // Bound each correction before resampling to avoid clipped highlights.
  const z=near.charCodeAt(i)
  const offset=Math.max(-Math.floor(z/2),Math.min(Math.floor((255-z)/2),Math.round(signal)))
  const j=i%chunk.length
  chunk[j]=128+offset
  if(j===chunk.length-1||i===light.length-1)bytes+=String.fromCharCode(...chunk.subarray(0,j+1))
 }
 accents.set(image,{w,h,pixels,depth,depthVersion,bytes})
 return bytes
}

// Separate broad depth and the coarser part of localLight once per crop.
// The mixer takes differences against the original planes, so the bands
// sum back to the original signal without rounding each residual to bytes.
const bands=new WeakMap()
export function reliefBands(image){
 const {w,h,pixels,depth,depthVersion}=image
 if(depthVersion!==2||!depth)return
 const old=bands.get(image)
 if(old&&old.w===w&&old.h===h&&old.pixels===pixels&&old.depth===depth&&old.depthVersion===depthVersion)return old.value
 const near=atob(depth),light=localLight(image),n=w*h,side=Math.max(w,h)
 const mean=new Float32Array(n),square=new Float32Array(n)
 for(let i=0;i<n;i++){
  const z=near.charCodeAt(i)
  mean[i]=z;square[i]=z*z
 }
 const radius=Math.max(1,side/32)
 soften(mean,w,h,radius)
 soften(square,w,h,radius)
 const out=new Uint8ClampedArray(n)
 for(let i=0;i<n;i++){
  // Local variance E[z²] − E[z]² controls how far to move toward
  // the mean. Strong depth edges stay with the large-scale form.
  const variance=Math.max(0,square[i]-mean[i]*mean[i]),z=near.charCodeAt(i)
  out[i]=z+(mean[i]-z)/(1+variance/(18*18))**2
 }
 function bytes(){
  let s=''
  for(let i=0;i<n;i+=8192)s+=String.fromCharCode(...out.subarray(i,i+8192))
  return s
 }
 const form=bytes()
 if(light){
  // Reuse both work buffers at a smaller scale. Fade the smoothed
  // light back to neutral at silhouettes to avoid borrowing an outline.
  for(let i=0;i<n;i++){
   mean[i]=near.charCodeAt(i)
   square[i]=light.charCodeAt(i)-128
  }
  const fine=Math.max(.5,side/240)
  soften(mean,w,h,fine)
  soften(square,w,h,fine)
  for(let i=0;i<n;i++){
   const delta=(mean[i]-near.charCodeAt(i))/10
   out[i]=128+square[i]/(1+delta*delta)**2
  }
 }else out.fill(128)
 const value={form,broad:bytes()}
 bands.set(image,{w,h,pixels,depth,depthVersion,value})
 return value
}
