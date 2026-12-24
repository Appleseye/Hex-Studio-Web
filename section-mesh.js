import {socketRise} from './joints.js'
import {skin} from './curved-shell.js'

// Each pair of sections receives the same complete cutter, even when an
// irregular seam curves back across its centre. The key drops in from below.
export const sectionKey=Object.freeze({resolvedKey:8,jointDepth:6})
export const sectionMinHeight=sectionKey.jointDepth+socketRise(sectionKey.resolvedKey/16)+skin
export const sectionMinSpan=30
// Shared vertices can sit exactly halfway between bins. Nudge ties in
// one direction so the axes from opposite trig evaluations still agree.
export const sectionCornerID=(x,y)=>Math.round(x/1e-5+1e-6)+','+Math.round(y/1e-5+1e-6)

// Section vertices are local to the centre of the finished part. A custom
// closed mesh keeps its exact outline and any vertical steps in the relief.
function packed(rows,Type){
 if(ArrayBuffer.isView(rows)||typeof rows[0]==='number')return rows instanceof Type?rows:new Type(rows)
 const out=new Type(rows.length*3)
 for(let i=0;i<rows.length;i++)out.set(rows[i],3*i)
 return out
}
function customBody({vertices,indices}){
 const vertProperties=packed(vertices,Float64Array),triVerts=packed(indices,Uint32Array)
 let low=Infinity,high=0
 for(let i=2;i<vertProperties.length;i+=3){
  const z=vertProperties[i]
  if(z===0)continue
  low=Math.min(low,z)
  high=Math.max(high,z)
 }
 return {body:{numProp:3,vertProperties,triVerts},low,high}
}
function gridBounds({nx,ny,z}){
 if(!Number.isInteger(nx)||!Number.isInteger(ny)||nx<1||ny<1||z?.length!==(nx+1)*(ny+1))
  throw Error('The section surface does not match its grid.')
 let low=Infinity,high=0
 for(const height of z){
  low=Math.min(low,height)
  high=Math.max(high,height)
 }
 // Leave a short vertical band above the rib ceiling. Nothing in the CAD
 // backing reaches this plane except the four outer walls.
 return {base:low-.6,low,high}
}

// Remove only the flat temporary lid. Stitch its perimeter directly to
// the sampled surface, keeping every supplied seam height. All bounds are
// compared after Float32 conversion, the same precision used by the STL.
function attachSurface(backing,{w,h},{nx,ny,z},base){
 const {vertProperties:p,triVerts:q}=backing,n=p.length/3
 const perimeter=2*(nx+ny)
 const vertices=new Float32Array(p.length+(z.length+perimeter)*3)
 vertices.set(p)
 const a=Math.fround(w/2),b=Math.fround(h/2),cap=Math.fround(base)
 const sides=[[],[],[],[]]
 for(let i=0;i<p.length;i+=3){
  if(p[i+2]!==cap)continue
  const x=p[i],y=p[i+1]
  if(y===-b)sides[0].push(i/3)
  if(x===a)sides[1].push(i/3)
  if(y===b)sides[2].push(i/3)
  if(x===-a)sides[3].push(i/3)
 }
 const stride=nx+1,bl=n,br=n+nx,tr=n+z.length-1,tl=tr-nx
 for(let j=0,k=0;j<=ny;j++)for(let i=0;i<=nx;i++,k++){
  const v=(n+k)*3
  vertices[v]=w*(i/nx-.5)
  vertices[v+1]=h*(j/ny-.5)
  vertices[v+2]=z[k]
 }
 // Split the side wall at a horizontal datum below the lowest sample.
 // Connecting a whole side to one corner in a fan would turn triangles
 // inside out when a steep relief dips below one of its long fan edges.
 const edge=n+z.length
 const bands=3*perimeter+sides.reduce((sum,line)=>sum+line.length-1,0)
 const indices=new Uint32Array(q.length+(2*nx*ny+bands)*3)
 let at=0
 function triangle(i,j,k){
  indices[at++]=i
  indices[at++]=j
  indices[at++]=k
 }
 for(let i=0;i<q.length;i+=3){
  const l=q[i],m=q[i+1],r=q[i+2]
  if(p[l*3+2]!==cap||p[m*3+2]!==cap||p[r*3+2]!==cap)triangle(l,m,r)
 }
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const k=n+j*stride+i
  triangle(k,k+1,k+stride)
  triangle(k+1,k+stride+1,k+stride)
 }
 function join(side,start,step,count,offset){
  const line=sides[side],axis=side%2,sign=side>1?-1:1
  const along=index=>sign*vertices[index*3+axis]
  line.sort((a,b)=>along(a)-along(b))
  if(line.length<2||along(line[0])!==along(start)||along(line.at(-1))!==along(start+count*step))
   throw Error('Section walls do not meet the relief.')
  const ring=j=>edge+(offset+j)%perimeter
  for(let j=0;j<count;j++){
   const hi=start+step*j,lo=ring(j)
   vertices[lo*3]=vertices[hi*3]
   vertices[lo*3+1]=vertices[hi*3+1]
   vertices[lo*3+2]=base+.3
   triangle(lo,ring(j+1),hi+step)
   triangle(lo,hi+step,hi)
  }
  for(let i=0,j=0;i+1<line.length||j<count;){
   const lo=line[i]
   if(j===count||i+1<line.length&&along(line[i+1])<along(start+(j+1)*step)){
    triangle(lo,line[++i],ring(j))
   }else{
    triangle(lo,ring(j+1),ring(j))
    j++
   }
  }
 }
 join(0,bl,1,nx,0)
 join(1,br,stride,ny,nx)
 join(2,tr,-1,nx,nx+ny)
 join(3,tl,-stride,ny,2*nx+ny)
 return {numProp:3,vertProperties:vertices,triVerts:indices.subarray(0,at)}
}

// A rectangular bed section has the same backing whether the top has one
// patch or thousands. Keep the dense tile geometry out of the CAD Boolean.
// Retain the open skirt of the custom mesh, then stitch it to the flat
// perimeter left by the backing, using a short band below the lowest face.
function attachSculpted(backing,{w,h},{vertProperties:p,triVerts:q},base){
 const cap=Math.fround(base),x=Math.fround(w/2),y=Math.fround(h/2)
 const bottom=backing.vertProperties,tri=backing.triVerts
 const v=new Float32Array(bottom.length+p.length),ids=new Uint32Array(p.length/3)
 const lower=[[],[],[],[]],upper=[[],[],[],[]]
 let n=bottom.length/3
 v.set(bottom)
 function rim(lines,i){
  const a=v[3*i],b=v[3*i+1]
  if(b===-y)lines[0].push(i)
  if(a===x)lines[1].push(i)
  if(b===y)lines[2].push(i)
  if(a===-x)lines[3].push(i)
 }
 for(let i=0;i<n;i++)if(v[3*i+2]===cap)rim(lower,i)
 // The grid can have interior bottom vertices, including points on
 // extended grid lines. Only vertices used by an actual wall survive.
 for(let j=0;j<q.length;j+=3){
  if(!p[q[j]*3+2]&&!p[q[j+1]*3+2]&&!p[q[j+2]*3+2])continue
  for(let k=j;k<j+3;k++){
   const i=q[k]
   if(ids[i])continue
   ids[i]=n
   v[3*n]=p[i*3];v[3*n+1]=p[i*3+1]
   v[3*n+2]=p[i*3+2]||base+.3
   if(!p[i*3+2])rim(upper,n)
   n++
  }
 }
 const count=lower.concat(upper).reduce((s,line)=>s+line.length,0)
 const indices=new Uint32Array(tri.length+q.length+count*3)
 let at=0
 function emit(a,b,c){indices[at++]=a;indices[at++]=b;indices[at++]=c}
 for(let j=0;j<tri.length;j+=3){
  const a=tri[j],b=tri[j+1],c=tri[j+2]
  if(v[3*a+2]!==cap||v[3*b+2]!==cap||v[3*c+2]!==cap)emit(a,b,c)
 }
 for(let j=0;j<q.length;j+=3){
  if(p[q[j]*3+2]||p[q[j+1]*3+2]||p[q[j+2]*3+2])emit(ids[q[j]],ids[q[j+1]],ids[q[j+2]])
 }
 for(let side=0;side<4;side++){
  const along=i=>(side<2?1:-1)*v[i*3+side%2]
  const order=(a,b)=>along(a)-along(b)
  const lo=lower[side].sort(order),hi=upper[side].sort(order)
  if(lo.length<2||hi.length<2||along(lo[0])!==along(hi[0])||along(lo.at(-1))!==along(hi.at(-1)))
   throw Error('Section perimeter does not match its printed backing.')
  for(let i=0,j=0;i+1<lo.length||j+1<hi.length;){
   if(j+1===hi.length||i+1<lo.length&&along(lo[i+1])<along(hi[j+1]))emit(lo[i],lo[++i],hi[j])
   else emit(lo[i],hi[j+1],hi[j++])
  }
 }
 return {numProp:3,vertProperties:v.subarray(0,3*n),triVerts:indices.subarray(0,at)}
}

export function sectionMesh(d,section,heights,build){
 const {w,h,id,sockets=[],mark={x:0,y:0}}=section
 if(!(w>0&&h>0))throw Error('Check the section dimensions.')
 const shape=heights.body?customBody(heights.body):gridBounds(heights)
 const {low,high}=shape
 const dense=section.box&&shape.body
 if(dense){delete shape.body;shape.base=low-.6}
 if(!Number.isFinite(low)||!Number.isFinite(high)||low<=skin||sockets.length&&low+1e-6<sectionMinHeight)
  throw Error('Section '+id+' needs more height above its open rim.')
 const a=w/2,b=h/2
 // The ledge spans at least one rib even when centred over a 12 mm bay.
 const printMark=mark&&{...mark,size:id<100?'standard':id<1000?'compact':'small',
  ledge:[mark.x-9,mark.y-7,18,14]}
 const part={
  ...sectionKey,i:id-1,flat:Math.min(w,h),h:high,points:[[-a,-b],[a,-b],[a,b],[-a,b]],
  joints:sockets,sides:sockets.map((_,i)=>i),widePad:true,printMark,face:{low},section:shape
 }
 const base=build({...d,...sectionKey,method:'print',bevel_enabled:false},part)
 if(dense)return attachSculpted(base,section,dense,shape.base)
 return shape.body?base:attachSurface(base,section,heights,shape.base)
}
