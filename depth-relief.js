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

// Keep the high-precision prediction until after the relief mapping.
// Smooth small fluctuations within a plane without averaging across a
// roofline, then recover gentle changes in depth from the model itself.
export function reliefDepth(values,w,h){
 if(values.length!==w*h||!values.every(Number.isFinite))throw Error('Invalid depth values')
 const sorted=values.slice().sort(),tail=Math.floor(.002*values.length)
 const lo=sorted[tail],span=sorted[sorted.length-1-tail]-lo
 if(!(span>1e-6))throw Error('No depth range')
 const field=Float32Array.from(values,x=>Math.min(1,Math.max(0,(x-lo)/span)))
 const curve=reliefCurve(field,w,h)
 const out=new Uint8ClampedArray(field.length)
 const stride=Math.max(2,Math.round(Math.max(w,h)/96))
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const center=field[i]
  let fine=0,coarse=0
  for(const step of [1,stride]){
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
