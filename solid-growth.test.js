import assert from 'node:assert/strict'
import {solidCatalog,solidGeometry} from './solid-geometry.js'
import {growthCap} from './solid-growth.js'

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const triples=a=>Array.from({length:a.length/3},(_,i)=>Array.from(a.subarray(3*i,3*i+3)))
function inside(poly,[u,v]){
 for(const [i,[x,y]] of poly.entries()){
  const [a,b]=poly[(i+1)%poly.length]
  const dist=((a-x)*(v-y)-(b-y)*(u-x))/Math.hypot(a-x,b-y)
  assert.ok(dist>=-.0001,'Overhang of '+(-dist)+' mm')
 }
}
function inspect({numProp,triVerts,vertProperties},volume,flat){
 assert.equal(numProp,3)
 assert.ok(triVerts instanceof Uint32Array)
 assert.ok(vertProperties instanceof Float32Array)
 const vertices=triples(vertProperties),edges=new Set(),n=vertices.length
 assert.ok(vertices.flat().every(Number.isFinite))
 assert.equal(new Set(vertices.map(p=>p.join())).size,n)
 assert.equal(triVerts.length,6*n-12)
 let sum=0
 for(const [i,j,k] of triples(triVerts)){
  const a=vertices[i],b=vertices[j],c=vertices[k]
  const normal=cross(sub(b,a),sub(c,a))
  assert.ok(Math.hypot(...normal)>1e-10)
  if(flat){
   const bed=a[2]===0&&b[2]===0&&c[2]===0
   const tolerance=.0001*Math.hypot(...sub(b,a))
   assert.ok(bed?normal[2]<0:normal[2]>=-tolerance,'Unsupported downward-facing surface')
  }
  sum+=dot(sub(a,vertices[0]),normal)/6
  edges.add(i*n+j);edges.add(j*n+k);edges.add(k*n+i)
 }
 near(sum/volume,1,.0001)
 assert.equal(edges.size,triVerts.length)
 for(const edge of edges)assert.ok(edges.has((edge%n)*n+Math.floor(edge/n)))
 return vertices
}
function check(face,settings){
 const cap=growthCap(face,settings)
 const flat=inspect(cap.flat,cap.volume,true),mesh=inspect(cap.mesh,cap.volume,false)
 assert.equal(cap.id,face.id)
 assert.equal(cap.flat.triVerts,cap.mesh.triVerts)
 near(Math.max(...flat.map(p=>p[2])),settings.height,.0001)
 assert.ok(cap.tipWidth>=Math.min(cap.baseWidth,1.2)-1e-6)
 assert.ok(cap.effectiveTip>=cap.tip&&cap.effectiveTip<=1)
 assert.ok(cap.effectiveSteps>=1&&cap.effectiveSteps<=cap.steps)
 assert.ok(cap.effectiveTwist*cap.twist>=0&&Math.abs(cap.effectiveTwist)<=Math.abs(cap.twist)+1e-6)
 const n=cap.outline.length
 let ledges=0
 for(const [i,[x,y,z]] of flat.entries()){
  const world=mesh[i],local=sub(world,face.center)
  near(dot(face.normal,local),z,.0001)
  near(dot(face.u,local),x,.0001)
  near(dot(face.v,local),-y,.0001)
  inside(face.cutOutline??face.outline,[x,-y])
  if(i<n){
   assert.equal(z,0)
   near(Math.hypot(...sub(cap.outer[i],world)),0,.0001)
  }else{
   const prev=i-i%n-n
   inside(flat.slice(prev,prev+n),[x,y])
   assert.ok(z>=flat[prev][2])
   if(i%n===0&&z===flat[prev][2])ledges++
  }
 }
 assert.equal(ledges,cap.effectiveSteps-1)
 return cap
}

// Independent analytic checks on a 100 mm square and a truncated pyramid.
const square=solidGeometry({kind:'cube',size:100*Math.sqrt(3)}).faces[0]
const before=structuredClone(square)
assert.equal(growthCap(square,{height:0}),null)
const prism=check(square,{height:20,scale:.5,tip:1,steps:8,twist:90})
near(prism.volume,50*50*20)
near(prism.effectiveTwist,0)
assert.equal(prism.effectiveSteps,1)
const taper=check(square,{height:15,scale:.8,tip:.25})
near(taper.volume,15*(80*80+80*20+20*20)/3)
near(taper.baseWidth,80)
near(taper.tipWidth,20)
const narrow=check(square,{height:.55,scale:.1,tip:0,steps:8,twist:90})
near(narrow.tipWidth,1.2)
assert.equal(narrow.effectiveSteps,1)
assert.deepEqual(square,before)
for(const bad of [{height:-1},{height:NaN},{scale:1.1},{scale:0},{tip:1.2},{steps:1.5},{steps:9},{twist:91}])
 assert.throws(()=>growthCap(square,{height:30,...bad}))
assert.throws(()=>growthCap({...square,outline:[[1,1],[2,2],[0,0]]},{height:1}))

for(const item of solidCatalog){
 const g=solidGeometry({kind:item.id,gap:.15})
 for(const face of g.faces)check(face,{height:40,scale:.96,tip:.14,twist:78,steps:5})
 for(const face of new Map(g.faces.map(f=>[f.group,f])).values()){
  check(face,{height:2,scale:.25,tip:.02,twist:-90,steps:8})
  check(face,{height:30,tip:.44,steps:6})
  check(face,{height:400,tip:.99,twist:90})
 }
}
// Include nonregular faces with sharp corners and clipped seam allowances.
for(const kind of ['prism','antiprism','bipyramid'])for(const sides of [3,4,7,12])for(const aspect of [.35,2]){
 const g=solidGeometry({kind,sides,aspect,gap:.5,thickness:1})
 for(const face of new Map(g.faces.map(f=>[f.group,f])).values()){
  check(face,{height:75,scale:1,tip:.02,twist:-90,steps:8})
  check(face,{height:8,twist:90,steps:1})
 }
}
console.log('Relief caps passed closed mesh, nested slice, print orientation, panel fit and volume checks.')
