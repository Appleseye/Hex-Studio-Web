import {imageSampler,maskSampler,detailSampler,toneValue,pixelTone} from './heightmap.js'
import {soften} from './photo-filter.js'
import {sculptPatch} from './sculpted.js'
import {adaptiveBevel,sculptDefaults} from './photo-mode.js'

// Keep one filtered raster per source. A section's physical sample spacing
// matters, but changing its height range or palette reuses this field.
const filtered=new WeakMap()
function cachedField(d,image,count,steps){
 const key=[image.w,image.h,...image.frame,image.pixels,image.depth,image.depthVersion,image.mask,image.detail,
  d.depthMix,d.photoGain,d.formGain,d.structureGain,d.textureGain,d.contrast,d.inverted,d.subjectLift,d.background,count,steps,d.refinePhoto,
  d.sections&&d.width,d.sections&&d.surfaceStep]
 const old=filtered.get(image)
 if(old&&key.every((v,i)=>v===old.key[i]))return old.read
 const read=field(d,image,count,steps)
 filtered.set(image,{key,read})
 return read
}

// Filter the photograph once in its own frame. A separate blur inside each
// polygon would leave a crease at every seam, especially in mixed tilings.
function field(d,image,count,steps){
 const {w,h,frame:[,,width,height]}=image
 if(w<=3&&h<=3)return directField(d,image)
 const tone=pixelTone(image,d)
 if(d.refinePhoto){
  // The same filtered field feeds the studio, square plate grids and
  // polygon meshes. Never restart the filter at tile or plate boundaries.
  const values=new Float32Array(w*h)
  for(let i=0;i<values.length;i++)values[i]=tone(i)
  const pitch=(d.surfaceStep||2)/d.width
  const facePitch=Math.sqrt(w*h/count)/steps
  const rx=d.sections?pitch*w/width:facePitch,ry=d.sections?pitch*h/height:facePitch
  const radius=n=>Math.max(1,.55*n)
  soften(values,w,h,radius(rx),radius(ry),2)
  return interpolator(image,w,h,values)
 }
 // Average fine detail below the mesh pitch before interpolating. Use
 // pixel centres, with the same +Y convention as the height controls.
 const pitch=Math.max(1,Math.sqrt(w*h/count)/(1.4*steps))
 const cols=Math.ceil(w/pitch),rows=Math.ceil(h/pitch)
 const samples=new Float64Array(cols*rows)
 const weights=new Uint32Array(samples.length)
 for(let j=0;j<h;j++){
  const row=cols*Math.floor((j+.5)*rows/h)
  for(let i=0;i<w;i++){
   const at=row+Math.floor((i+.5)*cols/w)
   samples[at]+=tone(j*w+i)
   weights[at]++
  }
 }
 for(let i=0;i<samples.length;i++)samples[i]/=weights[i]
 return interpolator(image,cols,rows,samples)
}

function interpolator({frame:[left,top,width,height]},cols,rows,samples){
 // Cubic B-spline weights are non-negative and sum to one. Even sharp
 // brush marks cannot overshoot the selected height range.
 function spline(a,b,c,d,t){
  const u=1-t
  return (a*u**3+b*(4-6*t*t+3*t**3)+c*(4-6*u*u+3*u**3)+d*t**3)/6
 }
 function row(r,a,i,b,c,wa,wi,wb,wc){
  return (samples[r+a]*wa+samples[r+i]*wi+samples[r+b]*wb+samples[r+c]*wc)/6
 }
 return (x,y)=>{
  const u=Math.max(0,Math.min(cols-1,(x-left)*cols/width-.5))
  const v=Math.max(0,Math.min(rows-1,(top-y)*rows/height-.5))
  const i=Math.floor(u),j=Math.floor(v)
  const a=Math.max(0,i-1),b=Math.min(cols-1,i+1),c=Math.min(cols-1,i+2)
  // The four adjacent rows share their horizontal weights. Keep the
  // same evaluation order as spline so print geometry stays identical.
  const f=u-i,g=1-f,wa=g**3,wc=f**3,wi=4-6*f*f+3*wc,wb=4-6*g*g+3*wa
  return spline(
   row(Math.max(0,j-1)*cols,a,i,b,c,wa,wi,wb,wc),
   row(j*cols,a,i,b,c,wa,wi,wb,wc),
   row(Math.min(rows-1,j+1)*cols,a,i,b,c,wa,wi,wb,wc),
   row(Math.min(rows-1,j+2)*cols,a,i,b,c,wa,wi,wb,wc),v-j)
 }
}

// Subdivide every triangle of the centre fan on the same barycentric
// lattice. Ring k has n*k vertices, sharing the spokes and wraparound.
function topology(n,steps){
 const triangles=[],rim=[]
 let start=1,prev=0
 for(let k=1;k<=steps;k++){
  for(let i=0;i<n*k;i++){
   const j=i-Math.floor(i/k)
   const a=k===1?0:prev+j%(n*(k-1)),b=start+i,c=start+(i+1)%(n*k)
   triangles.push([a,b,c])
   if(i%k<k-1)triangles.push([a,c,prev+(j+1)%(n*(k-1))])
   if(k===steps)rim.push(b)
  }
  prev=start
  start+=n*k
 }
 return {triangles,rim}
}

export function photoSampler(d,image,subdivisions,cache){
 const count=Math.max(1,d.tiles.length)
 // Keep the large-mosaic work bounded. A 2,048-hex image uses just
 // 37 samples per face. A small study gets up to 24 per edge.
 const steps=subdivisions??Math.max(3,Math.min(24,Math.floor(Math.sqrt(24576/count))))
 const read=d.sections?sectionField(d,image):cachedField(d,image,count,steps),patterns=new Map()
 const {minimum,maximum,width}=d,amount=d.curvature/100
 const sculpted=d.photoMode==='sculpted'
 const workspace=sculpted&&d.layout==='voronoi'?[]:null
 const tilt=(d.tilt??sculptDefaults.tilt)/100,bend=(d.bend??sculptDefaults.bend)/100
 const simplify=(d.abstraction??sculptDefaults.abstraction)/100
 // Reuse the fitted coefficients while editing tilt, bend, bevel or the
 // height range. The cached cells are invalidated on any footprint edit.
 if(sculpted&&cache&&(cache.field!==read||cache.width!==width)){
  cache.field=read;cache.width=width;cache.patches=[]
 }
 return t=>{
  const {n,flat,h}=t
  if(!patterns.has(n))patterns.set(n,topology(n,steps))
  const bevel=sculpted?adaptiveBevel(d,flat):null
  let patch
  if(sculpted&&t.height==null){
   patch=cache?.patches[t.i]??sculptPatch(t,read,width,workspace)
   if(cache)cache.patches[t.i]=patch
  }
  const inset=bevel?bevel.width:d.bevel_enabled&&d.bevel_width<flat/2&&d.bevel_height<h?d.bevel_width:0
  const scale=(1-2*inset/flat)/steps,points=new Array(1+n*steps*(steps+1)/2)
  let at=0
  let low=Infinity,high=-Infinity
  function add(x,y){
   let z=h
   if(t.height==null){
    const value=patch?h+(maximum-minimum)*patch(x,y,tilt,bend,simplify):
     minimum+(maximum-minimum)*read((t.x+x)/width,(t.y+y)/width)
    z=Math.max(minimum,Math.min(maximum,amount===1?value:h+amount*(value-h)))
   }
   points[at++]=[x,y,z]
   low=Math.min(low,z)
   high=Math.max(high,z)
  }
  add(0,0)
  for(let k=1;k<=steps;k++)for(let side=0;side<n;side++){
   const [x,y]=t.points[side],[a,b]=t.points[(side+1)%n]
   for(let j=0;j<k;j++)add(scale*((k-j)*x+j*a),scale*((k-j)*y+j*b))
  }
  const {triangles,rim}=patterns.get(n)
  const face={triangles,rim,points,low,high}
  if(bevel)face.bevel=bevel
  return face
 }
}

// Keep the full edited height map available independently of cell count.
// Sample at exact image coordinates, including on both sides of a print seam.
export function sectionField(d,image){
 return d.refinePhoto?cachedField(d,image,1,1):directField(d,image)
}
function directField(d,image){
 const read=imageSampler(image,d.depthMix,d.refinePhoto,d),mask=maskSampler(image),detail=detailSampler(image)
 return (x,y)=>toneValue(d,read(x,y),mask?.(x,y),detail?.(x,y))
}
