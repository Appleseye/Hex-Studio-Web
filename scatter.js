// Field 3. Throw darts across one continuous plane, first for coverage,
// then for detail. The buckets only accelerate distance tests. They never
// supply a coordinate, a quota or a repeating patch of finished cells.
export const scatterExtent=130
const border=10, radius=scatterExtent+border, size=2*radius
const side=401
let cloud
export function scatter(){
 if(cloud)return cloud
 const heads=new Int32Array(size*size).fill(-1)
 const xs=[],ys=[],next=[]
 let state=0x6a09e667
 function random(){
  state^=state<<13;state^=state>>>17;state^=state<<5
  return (state>>>0)/4294967296
 }
 function offer(x,y,d){
  const u=Math.floor(x)+radius,v=Math.floor(y)+radius
  for(let j=Math.max(0,v-1);j<=Math.min(size-1,v+1);j++){
   for(let i=Math.max(0,u-1);i<=Math.min(size-1,u+1);i++){
    for(let n=heads[j*size+i];n>=0;n=next[n]){
     if((xs[n]-x)**2+(ys[n]-y)**2<d*d)return
    }
   }
  }
  const k=v*size+u
  next.push(heads[k]);heads[k]=xs.length
  xs.push(x);ys.push(y)
 }
 function throwDarts(attempts,spacing){
  for(let i=0;i<attempts*size*size;i++)offer(random()*size-radius,random()*size-radius,spacing)
 }
 // Coverage and spacing are verified for this exact stream in the
 // geometry tests. A different stream needs a new file version.
 throwDarts(21,.97)
 const coarse=xs.length
 throwDarts(20,.57)
 // Encode persistent file IDs only after sampling. Extra neighbours
 // outside the editable area close the boundary cells during relaxation.
 const addresses=new Int32Array(xs.length),indices=[]
 let halo=side*side
 for(let n=0;n<xs.length;n++){
  const inside=Math.max(Math.abs(xs[n]),Math.abs(ys[n]))<scatterExtent
  const a=inside?indices.length:halo++
  if(inside)indices.push(n)
  addresses[n]=a
 }
 if(indices.length>side*side)throw Error('Scatter exceeds the tile address range')
 const haloIds=new Int32Array(halo-side*side)
 for(let n=0;n<xs.length;n++)if(addresses[n]>=side*side)haloIds[addresses[n]-side*side]=n
 function index(q,r){
  if(Math.abs(q)>200||r< -200)return
  const a=(r+200)*side+q+200
  return r>200?haloIds[a-side*side]:indices[a]
 }
 function walk(x,y,w,h,visit){
  const l=Math.max(0,Math.floor(x-w)+radius),r=Math.min(size-1,Math.floor(x+w)+radius)
  const b=Math.max(0,Math.floor(y-h)+radius),t=Math.min(size-1,Math.floor(y+h)+radius)
  for(let j=b;j<=t;j++)for(let i=l;i<=r;i++){
   for(let n=heads[j*size+i];n>=0;n=next[n]){
    const a=addresses[n]
    visit(a%side-200,Math.floor(a/side)-200)
   }
  }
 }
 cloud={walk,has:(q,r)=>index(q,r)!==undefined,optional:(q,r)=>index(q,r)>=coarse,
  point(q,r){
   const n=index(q,r)
   return [xs[n],ys[n]]
  }}
 return cloud
}
