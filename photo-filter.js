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
 const base=plane=>soften(Float32Array.from(plane,c=>c.charCodeAt(0)),w,h,radius)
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
