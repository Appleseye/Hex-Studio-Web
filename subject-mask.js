// Otsu's two-class split on a depth interval. Use the midpoint of the class
// means so an empty stretch of the histogram doesn't bias the boundary.
function split(hist,lo=0,hi=256){
 let n=0,sum=0,squares=0
 for(let i=lo;i<hi;i++){
  n+=hist[i];sum+=i*hist[i];squares+=i*i*hist[i]
 }
 let best=0,mid=0,gap=0
 for(let i=lo,a=0,b=0;i<hi;i++){
  if(!hist[i])continue
  a+=hist[i];b+=i*hist[i]
  if(a===n)break
  const left=b/a,right=(sum-b)/(n-a),score=a*(n-a)*(left-right)**2
  if(score>best){best=score;mid=Math.ceil((left+right)/2);gap=right-left}
 }
 if(!best)return
 // Prefer a sparsely populated gap between the depth clusters. This can
 // recover thin details at the silhouette while retaining the main split.
 let cut=mid
 const radius=Math.floor(gap/32)
 function mass(x){
  let v=0
  for(let i=Math.max(lo,x-radius);i<=Math.min(hi-1,x+radius);i++)v+=hist[i]
  return v
 }
 let lowest=mass(mid)*.75
 for(let i=1;i<=gap/4;i++)for(const x of [mid-i,mid+i]){
  if(x<=lo||x>=hi)continue
  const v=mass(x)
  if(v<lowest){lowest=v;cut=x}
 }
 return {cut,separation:best/(n*squares-sum*sum)}
}

export function subjectMask({w,h,pixels,depth},seed){
 const n=w*h,light=atob(pixels),hist=new Uint32Array(256)
 let plane=depth?atob(depth):light
 function partition(){
  hist.fill(0)
  for(let i=0;i<n;i++)hist[plane.charCodeAt(i)]++
  return split(hist)
 }
 let layers=partition()
 const useLight=!depth||!layers
 if(!layers&&depth){plane=light;layers=partition()}
 const mask=new Uint8Array(n)
 if(!layers)return mask.fill(255)

 const index=(fraction,size)=>Math.max(0,Math.min(size-1,Math.floor(fraction*size)))
 const pick=seed?index(seed.y,h)*w+index(seed.x,w):-1
 let high=true
 if(seed)high=plane.charCodeAt(pick)>=layers.cut
 else if(useLight){
  // With no depth cues, either a light or a dark object can be in front.
  let border=0
  for(let i=0;i<n;i++)if(i<w||i>=n-w||i%w===0||i%w===w-1)
   border+=plane.charCodeAt(i)>=layers.cut?1:-1
  high=border<=0
 }
 let lo=high?layers.cut:0,hi=high?256:layers.cut
 if(seed){
  // Separate touching objects if the picked layer itself has two very
  // distinct depth bands. Keep continuous surfaces together.
  const sub=split(hist,lo,hi)
  if(sub?.separation>.92){
   if(plane.charCodeAt(pick)>=sub.cut)lo=sub.cut
   else hi=sub.cut
  }
 }

 // Keep the largest connected foreground, or just the picked component.
 const labels=new Uint32Array(n),queue=new Uint32Array(n)
 let chosen=0,largest=0,tail,tag
 function visit(i){
  const z=plane.charCodeAt(i)
  if(labels[i]||z<lo||z>=hi)return
  labels[i]=tag
  queue[tail++]=i
 }
 for(let i=seed?pick:0;i<n;i++){
  if(labels[i])continue
  tag=i+1;tail=0;visit(i)
  for(let j=0;j<tail;j++){
   const p=queue[j]
   if(p%w)visit(p-1)
   if(p%w<w-1)visit(p+1)
   if(p>=w)visit(p-w)
   if(p<n-w)visit(p+w)
  }
  if(tail>largest){largest=tail;chosen=tag}
  if(seed)break
 }

 // Feather one pixel on either side of a soft boundary. Strong image
 // edges stay crisp, even where a bright background meets a dark subject.
 function weight(i,j){
  if((labels[i]===chosen)===(labels[j]===chosen))return 0
  return Math.max(0,31-Math.abs(light.charCodeAt(i)-light.charCodeAt(j))/2)
 }
 for(let i=0;i<n;i++){
  const inside=labels[i]===chosen
  const blend=(i%w?weight(i,i-1):0)+(i%w<w-1?weight(i,i+1):0)+
   (i>=w?weight(i,i-w):0)+(i<n-w?weight(i,i+w):0)
  mask[i]=inside?255-Math.round(blend):Math.round(blend)
 }
 return mask
}
