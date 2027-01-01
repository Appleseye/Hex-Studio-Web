import assert from 'node:assert/strict'
import {disphenoid,validScalene} from './solid-scalene.js'

const sub=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b)

function verify(x,y){
 assert.equal(validScalene(x,y),true)
 const {points,faces,ordered}=disphenoid(x,y)
 assert.equal(ordered,true)
 assert.deepEqual([points.length,faces.length],[4,4])
 for(const p of points)near(Math.hypot(...p),Math.hypot(...points[0]))
 const normals=[],edges=new Map()
 for(const [i,face] of faces.entries()){
  const [a,b,c]=face.map(id=>points[id])
  const base=sub(b,a),tip=sub(c,a),n=cross(base,tip)
  // Recover the drawn tip in each panel's own frame, without flipping.
  near(Math.hypot(...base),1)
  near(dot(base,tip),x)
  near(Math.hypot(...n),y)
  assert.ok(dot(n,a)<0,'Face must wind inward around the origin')
  normals.push(n.map(v=>v/y))
  for(const [j,id] of face.entries()){
   const k=id+','+face[(j+1)%3]
   assert.ok(!edges.has(k))
   edges.set(k,[i,j])
  }
 }
 assert.equal(edges.size,12)
 // A single cutting template must give every panel the exact same
 // bevel sequence, including the cases with three different bevels.
 const pattern=[]
 for(const [key,[i,j]] of edges){
  const [other,k]=edges.get(key.split(',').reverse().join())
  assert.equal(j,k)
  const cosine=dot(normals[i],normals[other])
  assert.ok(Math.abs(cosine)<1)
  pattern[j]??=cosine
  near(cosine,pattern[j])
 }
 return pattern
}

for(const x of [.08,.12,.23,.42,.5,.61,.73,.92]){
 const floor=Math.sqrt(x*(1-x))+.04
 for(const y of [floor,floor+.001,.75,1,1.5,2.25])verify(x,y)
 assert.equal(validScalene(x,floor-1e-6),false)
}
for(const cosine of verify(.5,Math.sqrt(3)/2))near(cosine,-1/3)
const [base,right,left]=verify(.25,.72)
const mirrored=verify(.75,.72)
for(const [i,v] of [base,left,right].entries())near(v,mirrored[i])
for(const [x,y] of [[.0799,1],[.9201,1],[.5,2.2501],[.5,.5],[.5,-1],[.5,NaN],
 [NaN,1],[.5,Infinity],[Infinity,1],['.5',1],[.5,'1'],[.5],[null,1],[]]){
 assert.equal(validScalene(x,y),false)
 assert.throws(()=>disphenoid(x,y))
}
