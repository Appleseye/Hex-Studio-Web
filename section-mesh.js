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

export function sectionMesh(d,section,heights,build){
 const {w,h,id,sockets=[],mark={x:0,y:0}}=section
 if(!(w>0&&h>0))throw Error('Check the section dimensions.')
 const shape=heights.body?customBody(heights.body):gridBounds(heights)
 const {low,high}=shape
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
 return shape.body?base:attachSurface(base,section,heights,shape.base)
}
