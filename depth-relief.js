// Relative inverse depth has no physical scale. Nearby ground can occupy
// most of its numerical range even when a building fills the picture.
// Allocate more of the available relief to well represented depth bands.
// This is one increasing curve over the whole image: no seams or local
// histogram equalisation, and different paint colours cannot move a wall.
export function reliefCurve(field,w,h){
 const bins=512,counts=new Float64Array(bins)
 for(let y=0,i=0;y<h;y++){
  const v=2*(y+.5)/h-1
  for(let x=0;x<w;x++,i++){
   const u=2*(x+.5)/w-1
   // Prefer the middle of the composition, but retain peripheral objects.
   // Do not devote half the range to a perfectly flat sky.
   const z=field[i]
   const weight=(.2+(1-u*u)*(1-v*v))*Math.min(1,z*40,(1-z)*40)
   counts[Math.min(bins-1,Math.floor(z*bins))]+=weight
  }
 }
 const density=new Float64Array(bins),curve=new Float64Array(bins+1)
 let total=0
 // Smooth the histogram before integrating. Limit the gain even for
 // almost constant planes, so noise cannot consume the height range.
 const radius=12
 for(let i=0;i<bins;i++){
  for(let j=Math.max(0,i-radius);j<=Math.min(bins-1,i+radius);j++)
   density[i]+=counts[j]*(radius+1-Math.abs(i-j))
  total+=density[i]
 }
 const scale=total?bins/total:0
 for(let i=0;i<bins;i++)curve[i+1]=curve[i]+.42+Math.min(3.4,.58*density[i]*scale)
 const end=curve[bins]
 return z=>{
  const p=z*bins,i=Math.min(bins-1,Math.floor(p))
  return (curve[i]+(curve[i+1]-curve[i])*(p-i))/end
 }
}

function depthRange(values,w,h){
 if(values.length!==w*h||!values.every(Number.isFinite))throw Error('Invalid depth values')
 const sorted=values.slice().sort(),tail=Math.floor(.002*values.length)
 const lo=sorted[tail],span=sorted[sorted.length-1-tail]-lo
 return [lo,span]
}
export function reliefDepth(values,w,h,[lo,span]=depthRange(values,w,h)){
 if(!(span>1e-6))throw Error('No depth range')
 return mappedDepth(values,w,h,lo,span)
}

// The worker needs both views of the same prediction. Sort the input
// once for its clipped range, before computing either map.
export function depthMaps(values,w,h){
 const range=depthRange(values,w,h)
 return {bytes:reliefDepth(values,w,h,range),terrain:terrainDepth(values,w,h,range)}
}

// The inverse depth of a plane is affine in image coordinates. Estimate
// its slope before the nonlinear relief curve. Sample the entire frame
// uniformly and progressively downweight features far from the plane.
// This levels the view without assuming the rim reaches all four edges.
export function terrainDepth(values,w,h,[lo,span]=depthRange(values,w,h)){
 if(!(span>1e-6))throw Error('No depth range')
 const cols=Math.min(96,w),rows=Math.min(96,h)
 let a=0,b=0,c=0
 for(let pass=0;pass<5;pass++){
  let mass=0,sx=0,sy=0,sz=0,xx=0,xy=0,yy=0,xz=0,yz=0
  for(let j=0;j<rows;j++){
   const row=Math.floor((j+.5)*h/rows),y=(row+.5)/h-.5
   for(let i=0;i<cols;i++){
    const col=Math.floor((i+.5)*w/cols),x=(col+.5)/w-.5
    const z=(values[row*w+col]-lo)/span
    const error=z-(a*x+b*y+c)
    const weight=pass?1/(1+(error/.03)**2):1
    mass+=weight;sx+=weight*x;sy+=weight*y;sz+=weight*z
    xx+=weight*x*x;xy+=weight*x*y;yy+=weight*y*y
    xz+=weight*x*z;yz+=weight*y*z
   }
  }
  // Center the weighted sums to eliminate the intercept. A single
  // row or column provides a slope in only one direction.
  xx-=sx*sx/mass;xy-=sx*sy/mass;yy-=sy*sy/mass
  xz-=sx*sz/mass;yz-=sy*sz/mass
  const det=xx*yy-xy*xy
  a=det>0?(xz*yy-yz*xy)/det:xx?xz/xx:0
  b=det>0?(yz*xx-xz*xy)/det:yy?yz/yy:0
  c=(sz-a*sx-b*sy)/mass
 }
 const residual=new Float32Array(values.length)
 for(let y=0,i=0;y<h;y++){
  const offset=c+b*((y+.5)/h-.5)
  for(let x=0;x<w;x++,i++)residual[i]=(values[i]-lo)/span-offset-a*((x+.5)/w-.5)
 }
 // If little remains, center the residuals in a range at least 15% of
 // the original span. Fade out histogram enhancement as the range
 // vanishes, so even a noisy tilted plane stays close to mid-height.
 const [bottom,range]=depthRange(residual,w,h)
 const width=Math.max(.15,range)
 return mappedDepth(residual,w,h,bottom-(width-range)/2,width,(range/width)**2)
}

// Keep the high-precision prediction until after the relief mapping.
// Smooth small fluctuations within a plane without averaging across a
// roofline, then recover gentle changes in depth from the model itself.
function mappedDepth(values,w,h,lo,span,strength=1){
 const field=new Float32Array(values.length)
 for(let i=0;i<field.length;i++)field[i]=Math.min(1,Math.max(0,(values[i]-lo)/span))
 const remap=reliefCurve(field,w,h)
 const curve=strength===1?remap:z=>z+strength*(remap(z)-z)
 const out=new Uint8ClampedArray(field.length)
 const stride=Math.max(2,Math.round(Math.max(w,h)/96))
 const scales=[1,stride]
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const center=field[i]
  let fine=0,coarse=0
  for(const step of scales){
   let sum=0,weight=0
   const span=step===1?.014:.07
   for(let v=-step;v<=step;v+=step){
    if(y+v<0||y+v>=h)continue
    for(let u=-step;u<=step;u+=step){
     if(x+u<0||x+u>=w)continue
     const value=field[i+v*w+u],diff=(value-center)/span
     const a=(u?1:2)*(v?1:2)/(1+diff*diff)**2
     sum+=a*value;weight+=a
    }
   }
   if(step===1)fine=sum/weight
   else coarse=sum/weight
  }
  const z=.3*center+.7*fine
  out[i]=255*curve(Math.max(0,Math.min(1,z+.32*(z-coarse))))
 }
 return out
}

// Attention grows quadratically in the count of 14 px patches. Start
// with 28 × 28 instead of 37 × 37. The explicit detail pass retains the
// original resolution. Both preserve the aspect ratio before padding.
export function analysisSize(w,h,compact,refine=false){
 const [side,edge]=refine&&!compact?[518,644]:compact&&!refine?[322,392]:[392,448]
 const scale=Math.min(edge/Math.max(w,h),side/Math.sqrt(w*h))
 return [Math.max(1,Math.round(scale*w)),Math.max(1,Math.round(scale*h))]
}
