import assert from 'node:assert/strict'
import {strFromU8} from 'fflate'
import {solidCatalog,solidGeometry} from './solid-geometry.js'
import {newSolid,faceID} from './solid-project.js'
import {braceInfo,solidBraces} from './solid-braces.js'
import {braceInfo as viewerBraces,supportMesh} from './solid-support.js'
import {printBed} from './printer-bed.js'

assert.equal(viewerBraces,braceInfo)
const near=(x,y,t=1e-5)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y)
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0)
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]

// Read the printed part, check winding and recover its actual profile.
function inspect(bytes,d,w){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const n=data.getUint32(80,true),edges=new Set(),vertices=new Map()
 const point=i=>[0,4,8].map(j=>data.getFloat32(i+j,true))
 let volume=0
 assert.equal(bytes.length,84+n*50)
 for(let i=0;i<n;i++){
  const start=84+i*50
  const [normal,a,b,c]=[0,12,24,36].map(o=>point(start+o))
  const axis=cross(sub(b,a),sub(c,a))
  assert.ok(Math.hypot(...axis)>1e-5)
  near(dot(normal,axis)/Math.hypot(...axis),1)
  volume+=dot(a,cross(b,c))/6
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const k=u+'>'+v
   assert.ok(!edges.has(k))
   edges.add(k)
   vertices.set(u.join(),u)
  }
 }
 for(const e of edges)assert.ok(edges.has(e.split('>').reverse().join('>')))
 assert.equal(vertices.size-n/2,2)
 assert.ok(volume>0)
 const points=[...vertices.values()],bed=printBed(d)
 const bounds=[bed.x,bed.y,bed.z].map((v,i)=>{
  const coords=points.map(p=>p[i]),l=Math.min(...coords),r=Math.max(...coords)
  assert.ok(r-l<=v+.0001)
  near(i===2?l:l+r,0)
  return r-l
 })
 near(bounds[2],w.width)
 const rotated=Math.abs(bounds[0]-w.profile[1][0])>.00001
 const section=points.filter(p=>p[2]===0).map(([x,y])=>rotated?[y,-x]:[x,y])
 assert.equal(section.length,w.profile.length)
 const [lo,bottom]=[0,1].map(i=>Math.min(...section.map(p=>p[i])))
 for(const [x,y] of w.profile)assert.ok(section.some(([u,v])=>Math.hypot(x+lo-u,y+bottom-v)<.00001))
 return rotated
}

// Verify the mesh displayed in the assembled coordinate frame, without
// relying on a particular order of the extrusion's corners or triangles.
function seated(w,f,bench){
 const {mesh,outward}=supportMesh(w)
 const {numProp,vertProperties:p,triVerts:tris}=mesh
 assert.equal(numProp,3)
 assert.ok(p instanceof Float32Array&&tris instanceof Uint32Array)
 near(outward[2],0)
 near(Math.hypot(...outward),1)
 near(dot(outward,f.normal),Math.hypot(f.normal[0],f.normal[1]))
 const points=Array.from({length:p.length/3},(_,i)=>Array.from(p.slice(3*i,3*i+3)))
 const clearance=q=>dot(f.normal,sub(q,f.center))
 for(const point of points){
  assert.ok(point[2]>=bench-.0001)
  assert.ok(clearance(point)>=-.0001)
  const moved=point.map((x,i)=>x+outward[i])
  assert.ok(clearance(moved)>.29)
 }
 const same=(a,b)=>Math.hypot(...sub(a,b))<.0001
 for(const q of w.contact)assert.ok(points.some(p=>same(p,q)))
 for(const q of w.footprint)assert.ok(points.some(p=>same(p,[...q,bench])))
 let bottom=0,seat=0,volume=0
 for(let i=0;i<tris.length;i+=3){
  const a=points[tris[i]],b=points[tris[i+1]],c=points[tris[i+2]]
  const axis=cross(sub(b,a),sub(c,a))
  const area=Math.hypot(...axis)/2
  assert.ok(area>1e-6)
  const normal=axis.map(v=>v/(2*area))
  volume+=dot(a,cross(b,c))/6
  if([a,b,c].every(q=>Math.abs(clearance(q))<.0001)){
   near(dot(normal,f.normal),-1)
   seat+=area
  }
  if([a,b,c].every(q=>Math.abs(q[2]-bench)<.0001)){
   near(normal[2],-1)
   bottom+=area
  }
 }
 const span=w.profile[1][0],run=w.profile[4][0],h=w.profile[4][1],lo=w.profile[5][1]
 near(bottom,span*w.width,.01)
 near(seat,w.width*Math.hypot(run,h-lo),.01)
 near(volume/(w.width*(run*(h+lo)/2+(span-run)*3)),1,.0001)
}

function check(d){
 const m=solidGeometry(d),base=m.faces[0],wedges=braceInfo(m,d),files=solidBraces(m,d,false)
 const instructions=strFromU8(files['Use the braces.txt'])
 assert.doesNotMatch(instructions,/crown/i)
 const count=new Set(wedges.map(w=>w.id)).size
 assert.equal(Object.keys(files).length,count?2+count:1)
 if(!wedges.length){
  assert.match(instructions,/padded blocking/)
  return 0
 }
 assert.match(instructions,/before moving any panel/)
 assert.match(instructions,/release the stop/)
 assert.match(instructions,/one brace at a time/)
 if(d.gap)assert.ok(instructions.includes(d.gap+' mm'))
 const svg=strFromU8(files['Brace positions.svg'])
 assert.doesNotMatch(svg,/NaN|Infinity|undefined/)
 assert.match(svg,/End view/)
 const labels=[...svg.matchAll(/<circle cx="([^"]+)" cy="([^"]+)"/g)].map(r=>[+r[1],+r[2]])
 assert.equal(labels.length,base.edgeIds.length)
 for(const [i,a] of labels.entries())for(const b of labels.slice(i+1))assert.ok(Math.hypot(...sub(a,b))>31)
 for(const w of wedges){
  const f=m.faces[w.faceId-1],edge=m.edges[w.edgeId-1]
  assert.ok(instructions.includes('F01 side '+w.side+' to '+faceID(f.id)+'   /   E'+edge.id))
  assert.ok(svg.includes('>'+w.id+'<'))
  assert.equal(base.neighbors[w.side-1],w.faceId)
  near(w.angle,180-edge.dihedral)
  inspect(files[w.id+' - brace.stl'],d,w)
  seated(w,f,base.center[2])
  const [x,y,z]=f.normal
  const slope=Math.hypot(x,y)/-z
  const outward=[x/Math.hypot(x,y),y/Math.hypot(x,y),0]
  const low=w.profile[5][1],high=w.profile[4][1],run=w.profile[4][0]
  near((high-low)/run,slope)
  // Under normal pressure anywhere on the seat, the line of action
  // intersects the bench inside the heel. A stop holds against sliding.
  assert.ok(w.profile[1][0]-run>=high*slope+3.99)
  assert.ok(low>3&&run>=3.4)
  // All four corners contact actual material, independent of the width
  // of a clipped end. Convexity then covers the entire contact surface.
  for(const [i,p] of w.contact.entries()){
   near(dot(sub(p,f.center),f.normal),0)
   near(p[2]-base.center[2],i<2?low:high)
   for(const [j,a] of f.outer.entries()){
    const e=sub(f.outer[(j+1)%f.outer.length],a)
    assert.ok(dot(cross(e,sub(p,a)),f.normal)/Math.hypot(...e)<=-.99999)
   }
  }
  // At rest the solid lies inside the panel's supporting half-space.
  // Every vertex of the brace is outside. Positive outward motion of
  // the brace strictly increases separation, independent of panel order.
  for(const panel of m.faces){
   const p=panel.mesh.vertProperties
   for(let i=0;i<p.length;i+=3){
    const v=[p[i],p[i+1],p[i+2]]
    assert.ok(dot(f.normal,sub(v,f.center))<.0001)
   }
  }
  assert.ok(dot(outward,f.normal)>0)
  for(const [r,h] of w.profile)for(const corner of [0,3]){
   const [a,b]=w.footprint[corner]
   const point=[a+r*outward[0],b+r*outward[1],base.center[2]+h]
   assert.ok(dot(f.normal,sub(point,f.center))>=-1e-6)
  }
 }
 return count
}

const cases=solidCatalog.map(item=>check(newSolid(item.id)))
assert.ok(cases.filter(Boolean).length>=17)
assert.equal(check(newSolid('cube')),0)
assert.equal(check(newSolid('dodecahedron')),1)
assert.equal(check(newSolid('golden-icosahedron')),2)
for(const kind of ['truncated-dodecahedron','truncated-icosahedron','trapezohedron','golden-icosahedron','antiprism','triangle-ring','disphenoid']){
 for(const size of [70,200,1200])for(const gap of [0,.5]){
  const d={...newSolid(kind),size,gap,thickness:1,sides:kind==='triangle-ring'?6:5,aspect:.35,trim:.45,method:'wood'}
  check(d)
 }
}
// A real profile can shrink the usable rectangle after machine limits
// and margins. Rotate the STL if needed and omit only the shapes that fail.
const tight={...newSolid('golden-icosahedron'),bedMargin:25,printer:{area:[80,150]}}
assert.equal(check(tight),2)
const m=solidGeometry(tight)
const first=braceInfo(m,tight)[0]
const files=solidBraces(m,tight,true)
assert.ok(inspect(files[first.id+' - brace.stl'],tight,first))
assert.match(strFromU8(files['Use the braces.txt']),/ in wide/)
assert.equal(check({...tight,printer:{area:[80,80]}}),1)
assert.equal(check({...tight,printer:{area:[60,60]}}),0)

// Regression for two assemblies that previously tipped during the first
// ring. Integrate each panel's first moment by signed tetrahedra. This is
// for a rigid, uniformly dense, zero-gap shell only. Brace loose joints.
for(const settings of [{kind:'golden-icosahedron'},{kind:'truncated-icosahedron',trim:.45},
 {kind:'triangle-ring',apex:.92,altitude:2.25,sides:12},{kind:'disphenoid',apex:.08,altitude:2.25}]){
 const shell=solidGeometry(settings),base=shell.faces[0].outer
 const moment=[0,0,0]
 let weight=0
 for(const id of shell.order){
  const {vertProperties:p,triVerts:tris}=shell.faces[id-1].mesh
  const point=i=>Array.from(p.slice(3*i,3*i+3))
  for(let i=0;i<tris.length;i+=3){
   const a=point(tris[i]),b=point(tris[i+1]),c=point(tris[i+2])
   const v=dot(a,cross(b,c))/6
   weight+=v
   for(let j=0;j<3;j++)moment[j]+=v*(a[j]+b[j]+c[j])/4
  }
  const center=moment.map(x=>x/weight)
  for(const [i,a] of base.entries()){
   const b=base[(i+1)%base.length]
   assert.ok(cross(sub(b,a),sub(center,a))[2]>0,settings.kind+' could tip at '+faceID(id))
  }
 }
}
console.log('Bench braces passed contact, removal, balance, print mesh, bed and placement map checks.')
