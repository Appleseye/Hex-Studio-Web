import assert from 'node:assert/strict'
import {solidCatalog,solidCounts,solidEdgeRatio,solidGeometry,solidMaxThickness} from './solid-geometry.js'

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const dot=(a,b)=>a.reduce((d,v,k)=>d+v*b[k],0)
const sub=(a,b)=>a.map((v,k)=>v-b[k])
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const triples=a=>Array.from({length:a.length/3},(_,i)=>Array.from(a.subarray(i*3,i*3+3)))
function inspect({numProp,triVerts,vertProperties},volume){
 assert.equal(numProp,3)
 assert.ok(vertProperties instanceof Float32Array)
 assert.ok(triVerts instanceof Uint32Array)
 const points=triples(vertProperties),tris=triples(triVerts),directed=new Set()
 const center=[0,1,2].map(i=>points.reduce((sum,p)=>sum+p[i],0)/points.length)
 assert.ok(points.flat().every(Number.isFinite))
 assert.equal(new Set(points.map(p=>p.join())).size,points.length)
 assert.equal(tris.length,2*points.length-4)
 let v=0
 for(const [i,j,k] of tris){
  const a=points[i],b=points[j],c=points[k]
  const n=cross(sub(b,a),sub(c,a))
  const area=Math.hypot(...n)
  assert.ok(area>1e-9)
  // A tiny Float32 corner facet's extended plane can drift at the far
  // end of a metre-long panel. Test orientation against an interior point.
  assert.ok(dot(n,sub(center,a))<0,'Inverted panel triangle')
  v+=dot(a,n)/6
  directed.add(i+','+j);directed.add(j+','+k);directed.add(k+','+i)
 }
 near(v/volume,1,.0001)
 assert.equal(directed.size,triVerts.length)
 for(const edge of directed)assert.ok(directed.has(edge.split(',').reverse().join()))
 return points
}
function verify(g,spec){
 const {faces,edges,vertices,gap,size,thickness,order,kind}=g
 assert.deepEqual([vertices.length,edges.length,faces.length],[spec.vertices,spec.edges,spec.faces])
 assert.equal(vertices.length-edges.length+faces.length,2)
 near(Math.max(...vertices.map(p=>Math.hypot(...p)))*2,size)
 near(edges[0].length,size*solidEdgeRatio(kind,g.trim,g.sides,g.aspect,g.angle,g.apex,g.altitude))
 near(faces[0].normal[2],-1)
 const opposite=!['tetrahedron','disphenoid'].includes(kind)&&!(kind==='bipyramid'&&g.sides%2)&&
  !(kind==='triangle-ring'&&g.sides%4&&g.apex!==.5)&&!(kind==='trapezohedron'&&!(g.sides%2))
 if(opposite)near(faces.at(-1).normal[2],1)
 assert.deepEqual(order.slice().sort((a,b)=>a-b),faces.map((_,i)=>i+1))
 const rank=id=>order.indexOf(id)
 const groups=new Map()
 let outside=0,inside=0
 for(const f of faces){
  assert.equal(faces[f.id-1],f)
  if(f.id>1){
   assert.ok(f.neighbors.some(i=>rank(i)<rank(f.id)))
   assert.ok(f.approach[2]>=0)
  }
  if(rank(f.id)<faces.length-1)assert.ok(f.neighbors.some(i=>rank(i)>rank(f.id)))
  near(Math.hypot(...f.approach),1)
  near(dot(cross(f.u,f.v),f.normal),-1)
  const flat=inspect(f.flat,f.volume),assembly=inspect(f.mesh,f.volume)
  near(Math.min(...flat.map(p=>p[2])),0)
  near(Math.max(...flat.map(p=>p[2])),thickness,.00001)
  for(const [i,[x,y,z]] of flat.entries())for(let k=0;k<3;k++)
   near(f.center[k]+f.u[k]*x+f.v[k]*y-f.normal[k]*z,assembly[i][k],.0002)
  // Evaluate actual Float32 world vertices on both sides of every divider.
  // The derivative is strictly positive throughout the whole pullout, so
  // clearance is smallest when seated. Includes the last panel.
  for(const other of faces)if(f!==other){
   const axis=sub(f.normal,other.normal),length=Math.hypot(...axis)
   const offset=dot(f.normal,f.center)-dot(other.normal,other.center)
   const closest=Math.min(...assembly.map(p=>(dot(axis,p)-offset)/length))
   assert.ok(closest>=gap/2-.0001)
   if(f.neighbors.includes(other.id))near(closest,gap/2,.0001)
   if(rank(other.id)<rank(f.id))assert.ok(dot(axis,f.approach)>0)
  }
  const bevels=f.edgeIds.map(i=>edges[i-1].bevel)
  const pattern=[f.outline,f.inner,bevels,f.cutOutline??[],f.cutLengths??[]].flat(2)
  if(!groups.has(f.group))groups.set(f.group,pattern)
  const ref=groups.get(f.group)
  assert.equal(ref.length,pattern.length)
  for(const [i,v] of pattern.entries())near(ref[i],v)
  near(f.outline[0][1],f.outline[1][1])
  assert.ok(f.outline[1][0]>f.outline[0][0])
  if(f.cutOutline){
   assert.ok(f.cornerCuts.length>0)
   assert.equal(f.outer.length,f.cutOutline.length)
   assert.equal(f.edgeIds.length,f.cutLengths.length)
   near(f.cutOutline[0][1],f.cutOutline[1][1])
   for(const [i,p] of f.outline.entries()){
    const q=f.outline[(i+1)%f.outline.length],u=q[0]-p[0],v=q[1]-p[1]
    const distances=f.cutOutline.map(([x,y])=>u*(y-p[1])-v*(x-p[0]))
    assert.ok(Math.min(...distances)>-1e-6,'Clipping must remain inside the packing outline')
    const edge=f.cutOutline.filter((_,j)=>Math.abs(distances[j])<1e-6)
    assert.equal(edge.length,2)
    near(Math.hypot(...sub(...edge)),f.cutLengths[i])
   }
  }
  for(const [i,id] of f.edgeIds.entries()){
   const e=edges[id-1],a=f.vertexIds[i],b=f.vertexIds[(i+1)%f.vertexIds.length]
   assert.ok(e.a===a&&e.b===b||e.a===b&&e.b===a)
   const mate=faces[f.neighbors[i]-1]
   assert.equal(mate.neighbors[mate.edgeIds.indexOf(id)],f.id)
   near(e.length,Math.hypot(...sub(vertices[a-1],vertices[b-1])))
   near(e.dihedral+2*e.bevel,180)
   near(-Math.cos(e.dihedral*Math.PI/180),dot(f.normal,mate.normal))
   if(!g.sides&&!g.apex&&spec.trim===g.trim&&spec.angle===g.angle)near(e.length,spec.edgeLength*size)
   if(!gap)near(Math.hypot(...sub(f.outer[i],vertices[a-1])),0)
  }
  // Area times distance to origin / 3, summed independently over all
  // outside and inside facets. With zero clearance their difference must
  // equal the sum of all cut volumes, including the high-valence corners.
  function pyramid(loop,h){
   return loop.reduce((v,[x,y],i)=>{
    const [u,w]=loop[(i+1)%loop.length]
    return v+(x*w-u*y)*h/6
   },0)
  }
  const height=dot(f.center,f.normal)
  outside+=pyramid(f.outline,height)
  inside+=pyramid(f.inner,height-thickness)
 }
 if(!gap)near((outside-inside)/g.volume,1)
}

const topology=g=>g.faces.map(f=>[f.vertexIds,f.edgeIds,f.neighbors])
assert.equal(solidCatalog.length,24)
for(const item of solidCatalog){
 const kind=item.id
 const base=solidGeometry({kind})
 verify(base,item)
 assert.deepEqual(solidCounts(kind),{faces:item.faces,vertices:item.vertices,edges:item.edges})
 for(const trim of item.trim?[.1,item.trim,.45]:[undefined]){
  for(const [size,gap] of [[40,.5],[203.2,0],[1200,.15]]){
   const d={kind,trim,size,gap}
   const max=solidMaxThickness(d)
   assert.ok(max>=1)
   assert.doesNotThrow(()=>solidGeometry({...d,thickness:max}))
   assert.throws(()=>solidGeometry({...d,thickness:max+.02}),/miters/)
   const g=solidGeometry({...d,thickness:Math.min(size/40,max)})
   assert.deepEqual(topology(g),topology(base))
   verify(g,item)
  }
 }
}
for(const apex of [.08,.34,.5,.92])for(const sides of [undefined,4,6,8,10,12]){
 const kind=sides?'triangle-ring':'disphenoid',spec=solidCounts(kind,sides)
 const model=solidGeometry({kind,apex,sides,altitude:2.16,gap:.15,thickness:1.2,size:266})
 verify(model,spec)
 assert.deepEqual([model.apex,model.altitude],[apex,2.16])
}
const diamond=solidGeometry({kind:'rhombic-triacontahedron'})
assert.deepEqual(solidCounts(diamond.kind),{faces:30,edges:60,vertices:32})
const degrees=angle=>angle*180/Math.PI
for(const face of diamond.faces){
 const [a,b,c,d]=face.outer
 assert.equal(face.outer.length,4)
 near(Math.hypot(...sub(a,c))/Math.hypot(...sub(b,d)),(1+Math.sqrt(5))/2)
 near(dot(sub(a,c),sub(b,d)),0)
 near(degrees(Math.acos(dot(sub(b,a),sub(d,a))/diamond.edges[0].length**2)),degrees(Math.atan2(2,1)))
 assert.equal(face.group,'A')
 assert.equal(face.cornerCuts.length,0)
}
for(const edge of diamond.edges)near(edge.dihedral,144)
// In the 20-face golden shell, corner trims converge before the primary
// miters. The permitted interval must not skip over that first collision.
for(const gap of [0,.15,.5]){
 const d={kind:'golden-icosahedron',size:40,gap}
 const limit=solidMaxThickness(d)
 assert.ok(limit<7.27)
 for(let i=0;i<=8;i++)verify(solidGeometry({...d,thickness:1+(limit-1)*i/8}),solidCatalog.find(s=>s.id===d.kind))
}
const tilted='rhombohedron',template=solidCatalog.find(p=>p.id===tilted)
for(const angle of [30,45,60,template.angle,75,89.99,90]){
 const d={kind:tilted,angle}
 for(const gap of [0,.3]){
  const g=solidGeometry({...d,gap})
  verify(g,template)
  near(g.angle,angle)
  assert.deepEqual(topology(g),topology(solidGeometry({kind:tilted})))
  const limit=solidMaxThickness({...d,gap})
  assert.doesNotThrow(()=>solidGeometry({...d,gap,thickness:limit}))
  assert.throws(()=>solidGeometry({...d,gap,thickness:limit+.02}),/miters/)
  for(const f of g.faces){
   const [a,b,,c]=f.outer,u=sub(b,a),v=sub(c,a)
   near(degrees(Math.acos(dot(u,v)/(Math.hypot(...u)*Math.hypot(...v)))),angle)
   near(Math.hypot(...u),Math.hypot(...v))
   if(!gap)near(Math.hypot(...u),g.size/Math.sqrt(3+6*Math.cos(angle*Math.PI/180)))
  }
 }
}
for(const angle of [29,91,null,NaN,Infinity])assert.throws(()=>solidGeometry({kind:tilted,angle}),/angle/)
const flatKind='oblate-rhombohedron',flatTemplate=solidCatalog.find(p=>p.id===flatKind)
for(const angle of [60.5,flatTemplate.angle,70.528779,75,89.99,90]){
 const d={kind:flatKind,angle}
 for(const gap of [0,.3]){
  const g=solidGeometry({...d,gap})
  verify(g,flatTemplate)
  near(g.angle,angle)
  assert.deepEqual(topology(g),topology(solidGeometry({kind:flatKind})))
  const limit=solidMaxThickness({...d,gap})
  assert.doesNotThrow(()=>solidGeometry({...d,gap,thickness:limit}))
  assert.throws(()=>solidGeometry({...d,gap,thickness:limit+.02}),/miters/)
  for(const f of g.faces){
   const [a,b,,c]=f.outer,u=sub(b,a),v=sub(c,a)
   near(degrees(Math.acos(dot(u,v)/(Math.hypot(...u)*Math.hypot(...v)))),angle)
   near(Math.hypot(...u),Math.hypot(...v))
   if(!gap)near(Math.hypot(...u),g.size/Math.sqrt(3+2*Math.cos(angle*Math.PI/180)))
  }
 }
}
for(const angle of [30,60,60.49,91,null,NaN,Infinity])assert.throws(()=>solidGeometry({kind:flatKind,angle}),/angle/)
const acute=solidGeometry({kind:'antiprism',sides:4,aspect:.35,gap:.15})
assert.ok(acute.faces.every(f=>f.cutOutline?.length>f.outline.length))
verify(acute,solidCounts(acute.kind,acute.sides))
const regular=solidGeometry({kind:'antiprism',sides:3,aspect:Math.SQRT1_2})
assert.ok(regular.faces.every(f=>f.cornerCuts.length===0))
for(const edge of regular.edges)near(edge.length,regular.size*Math.SQRT1_2)
for(let sides=3;sides<=12;sides++){
 const kind='trapezohedron',spec=solidCounts(kind,sides)
 const ref=topology(solidGeometry({kind,sides}))
 assert.deepEqual(spec,{faces:2*sides,edges:4*sides,vertices:2*sides+2})
 for(const aspect of [.35,.78,1,1.47,2])for(const gap of [0,.15,.5]){
  const d={kind,sides,aspect,gap}
  const g=solidGeometry(d)
  verify(g,spec)
  assert.deepEqual(topology(g),ref)
  for(const f of g.faces){
   assert.equal(f.group,'A')
   const [a,b,c,d]=f.edgeIds.map(id=>g.edges[id-1].length)
   near(a,d);near(b,c)
   const [pole,...ring]=f.vertexIds
   assert.ok(pole>2*sides&&ring.every(id=>id<=2*sides))
   for(const id of ring)near(dot(sub(g.vertices[id-1],f.center),f.normal),0)
  }
  const height=Math.hypot(...sub(...g.vertices.slice(-2)))
  const diameter=Math.hypot(...sub(g.vertices[0],g.vertices[2]))/Math.sin(Math.PI/sides)
  near(height,aspect*diameter)
  const max=solidMaxThickness(d)
  assert.doesNotThrow(()=>solidGeometry({...d,thickness:max}))
  assert.throws(()=>solidGeometry({...d,thickness:max+.02}),/miters/)
 }
}
for(const kind of ['prism','antiprism','bipyramid']){
 for(let sides=3;sides<=12;sides++)for(const aspect of [.35,1,2]){
  const spec=solidCounts(kind,sides)
  const d={kind,sides,aspect}
  const g=solidGeometry(d)
  assert.equal(g.sides,sides)
  assert.equal(g.aspect,aspect)
  verify(g,spec)
  const radius=g.size/2/(kind==='bipyramid'?Math.max(1,aspect):Math.hypot(1,aspect))
  near(g.edges[0].length,2*radius*Math.sin(Math.PI/sides))
  near(Math.hypot(...sub(g.vertices[0],g.vertices[1])),g.edges[0].length)
  const height=kind==='bipyramid'?Math.hypot(...sub(...g.vertices.slice(-2))):g.dimensions[2]
  near(height,2*radius*aspect)
  const resized=solidGeometry({...d,size:812.8,gap:.15})
  verify(resized,spec)
  assert.deepEqual(topology(resized),topology(g))
  assert.deepEqual(topology(solidGeometry({kind,sides})),topology(g))
  const max=solidMaxThickness({...d,gap:.15})
  assert.ok(max>0)
  assert.doesNotThrow(()=>solidGeometry({...d,gap:.15,thickness:max}))
  assert.throws(()=>solidGeometry({...d,gap:.15,thickness:max+.02}),/miters/)
 }
 for(const sides of [1,2,3.5,13,null,NaN])assert.throws(()=>solidGeometry({kind,sides}),/sides/)
 for(const aspect of [0,.34,2.01,NaN,null])assert.throws(()=>solidGeometry({kind,aspect}),/height/)
}
const cube=solidGeometry({kind:'cube',size:100*Math.sqrt(3),thickness:4})
near(cube.volume,100**3-92**3)
near(cube.edges[0].bevel,45)
near(solidGeometry().edges[0].bevel,31.7174744)
for(const invalid of [{kind:'none'},{size:NaN},{gap:-1},{gap:4},{thickness:0},{thickness:Infinity},
 {kind:'truncated-icosahedron',trim:.01},{kind:'truncated-cube',trim:.5}])
 assert.throws(()=>solidGeometry(invalid))
console.log('Polyhedra passed closed shell, cut volume, seam clearance, fixed panel IDs and full insertion path checks.')
