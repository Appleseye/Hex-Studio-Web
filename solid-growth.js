// The panel prints outside down. Its separate relief prints outside up,
// with a solid, flat bonding face on the bed. Leave the infill to the slicer.
const radians=Math.PI/180
const minTier=.4,minLedge=.4,minTip=1.2 // mm

function planes(ring){
 return ring.map(([x,y],i)=>{
  const [u,v]=ring[(i+1)%ring.length]
  const length=Math.hypot(u-x,v-y)
  return [(v-y)/length,(x-u)/length,(x*v-y*u)/length]
 })
}

// Before turning a smaller copy of this polygon, find the first angle
// where any of its vertices would cross any side. Checking only the final
// angle could, for example, let a square appear to spin through 90°.
function safeTurn(outline,sides,ratio,request){
 const sign=Math.sign(request)
 let angle=Math.min(Math.abs(request),15*radians)
 for(const [a,b,d] of sides)for(const [x,y] of outline){
  const radius=ratio*Math.hypot(x,y)
  if(radius<=d)continue
  const peak=Math.atan2(sign*(b*x-a*y),a*x+b*y)
  if(peak>0)angle=Math.min(angle,.999*(peak-Math.acos(d/radius)))
 }
 return sign*Math.max(0,angle)
}

// Walk the edge directions of both CCW polygons in angular order. This
// constructs the side of their convex hull, including the correct diagonal
// on a twisted facet. Nested rings keep every higher slice inside the last.
function join(triangles,lo,hi,start){
 const n=lo.length
 const edges=(ring,top)=>ring.map(([x,y],i)=>{
  const [u,v]=ring[(i+1)%n]
  return {i,top,angle:Math.atan2(v-y,u-x)}
 })
 const both=edges(lo,false).concat(edges(hi,true)).sort((a,b)=>a.angle-b.angle)
 let i=both.find(e=>!e.top).i,j=both.find(e=>e.top).i
 for(const {top} of both){
  const a=start+i,b=start+n+j
  if(top){
   j=(j+1)%n
   triangles.push(a,start+n+j,b)
  }else{
   i=(i+1)%n
   triangles.push(a,start+i,b)
  }
 }
}

function signedVolume(points,tris){
 let sum=0
 for(let i=0;i<tris.length;i+=3){
  const [x,y,z]=points[tris[i]],[a,b,c]=points[tris[i+1]],[u,v,w]=points[tris[i+2]]
  sum+=x*(b*w-c*v)+y*(c*u-a*w)+z*(a*v-b*u)
 }
 return sum/6
}

// height is in mm, twist in degrees, scale and tip are width fractions.
// Report constrained settings so the editor can explain the actual result.
export function growthCap(face,{height=0,scale=.84,tip=.18,steps=1,twist=0}={}){
 if(height===0)return null
 if(![height,scale,tip,steps,twist].every(Number.isFinite)||height<0||
  scale<.1||scale>1||tip<0||tip>1||!Number.isInteger(steps)||steps<1||steps>8||Math.abs(twist)>90)
  throw Error('Check relief height, width, tip, steps and twist.')
 // A clearance cut on a shallow antiprism can clip the very ends of the
 // panel. Shrink to fit instead of propagating hairline edges up the cap.
 let effectiveScale=scale
 if(face.cutOutline)for(const [a,b,d] of planes(face.cutOutline))for(const [x,y] of face.outline){
  const range=a*x+b*y
  if(range>0)effectiveScale=Math.min(effectiveScale,d/range)
 }
 // Reflect the panel's print frame, keeping the first vertex as a reference.
 const n=face.outline.length
 const outline=face.outline.map((_,i)=>{
  const [x,y]=face.outline[(n-i)%n]
  return [x*effectiveScale,-y*effectiveScale]
 })
 const sides=planes(outline)
 const radius=Math.min(...sides.map(s=>s[2]))
 if(n<3||!(radius>0)||sides.some(([a,b,d])=>outline.some(([x,y])=>a*x+b*y>d+1e-7)))
  throw Error('Relief needs a convex face with room at its center.')
 const baseWidth=2*radius
 const effectiveTip=Math.min(1,Math.max(tip,.02,minTip/baseWidth))
 const tipWidth=baseWidth*effectiveTip
 // Every step has a tapered wall. Flat shelves use the same radial
 // increment as the walls and are omitted when too narrow to resolve.
 const shrink=1-effectiveTip
 const effectiveSteps=Math.max(1,Math.min(steps,Math.floor(height/minTier),
  Math.floor((1+radius*shrink/minLedge)/2)))
 const delta=shrink/(2*effectiveSteps-1)
 const slices=twist&&shrink?Math.max(1,Math.min(Math.ceil(8/effectiveSteps),
  Math.floor(height/(minTier*effectiveSteps)))):1
 const count=slices*effectiveSteps
 let angle=0,inner=outline
 const points=outline.map(([x,y])=>[x,y,0]),triangles=[]
 for(let i=1;i<n-1;i++)triangles.push(0,i+1,i)
 function ring(width,z){
  const c=width*Math.cos(angle),s=width*Math.sin(angle)
  const next=outline.map(([x,y])=>[c*x-s*y,s*x+c*y])
  join(triangles,inner,next,points.length-n)
  for(const [x,y] of next)points.push([x,y,z])
  inner=next
 }
 for(let k=0;k<effectiveSteps;k++){
  const width=1-2*k*delta
  if(k)ring(width,height*(k*slices/count))
  for(let j=1;j<=slices;j++){
   const segment=k*slices+j,w=width-j*delta/slices
   if(twist&&shrink)angle+=safeTurn(outline,sides,w/(w+delta/slices),
    (twist*radians-angle)/(count-segment+1))
   ring(w,height*(segment/count))
  }
 }
 const end=points.length-n
 for(let i=1;i<n-1;i++)triangles.push(end,end+i,end+i+1)
 const volume=signedVolume(points,triangles)
 if(!(volume>0))throw Error('Check relief dimensions.')
 const world=points.map(([x,y,z])=>face.center.map((p,k)=>p+face.u[k]*x-face.v[k]*y+face.normal[k]*z))
 const triVerts=new Uint32Array(triangles)
 const meshOf=vertices=>({numProp:3,triVerts,vertProperties:new Float32Array(vertices.flat())})
 return {id:face.id,height,scale,tip,steps,twist,effectiveScale,effectiveTip,effectiveSteps,effectiveTwist:angle/radians,
  baseWidth,tipWidth,outline,inner,outer:world.slice(0,n),flat:meshOf(points),mesh:meshOf(world),volume}
}
