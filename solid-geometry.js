// Dimensions in millimetres. Use one vertex and edge graph for the assembly,
// the print meshes and the templates. The original solid is always centred
// at the origin, with one face level on the bottom.
import {disphenoid} from './solid-scalene.js'
import {closedPanelTopology} from './panel-topology.js'
import {triangleRing} from './solid-ring.js'
const dot=([x,y,z],[a,b,c])=>x*a+y*b+z*c
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const sub=([x,y,z],[a,b,c])=>[x-a,y-b,z-c]
const add=([x,y,z],[a,b,c])=>[x+a,y+b,z+c]
const mul=([x,y,z],k)=>[x*k,y*k,z*k]
const length=p=>Math.hypot(...p)
const unit=p=>mul(p,1/length(p))
const centroid=points=>mul(points.reduce(add),1/points.length)
const at=(p,u,v,n)=>[dot(p,u),dot(p,v),dot(p,n)]
const degrees=angle=>angle*180/Math.PI
const turn=(a,b)=>degrees(Math.acos(Math.max(-1,Math.min(1,dot(a,b)))))
const clean=p=>p.map(x=>Math.abs(x)<1e-12?0:x)
const edgeKey=(a,b)=>a<b?a+','+b:b+','+a
const cycle=(list,i)=>list[(i+list.length)%list.length]
function sorted(points,ids,n){
 const c=centroid(ids.map(i=>points[i]))
 const u=unit(sub(points[ids[0]],c)),v=cross(n,u)
 const angle=i=>{
  const p=sub(points[i],c),a=Math.atan2(dot(p,v),dot(p,u))
  return a< -1e-9?a+2*Math.PI:a
 }
 return ids.sort((a,b)=>angle(a)-angle(b))
}

// A small convex hull only runs on the seven fixed seed sets (at most 32
// points). Merge coplanar triangles to avoid spurious diagonal seams.
function seed(points){
 const faces=[],n=points.length
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++){
  const p=points[i],axis=cross(sub(points[j],p),sub(points[k],p))
  if(length(axis)<1e-9)continue
  const inward=unit(dot(axis,p)>0?mul(axis,-1):axis)
  const ids=[],offset=dot(inward,p)
  for(let index=0;index<n;index++){
   const d=dot(inward,points[index])-offset
   if(d< -1e-9){ids.length=0;break}
   if(d<1e-9)ids.push(index)
  }
  if(ids[0]!==i||ids[1]!==j||ids[2]!==k)continue
  faces.push(sorted(points,ids,inward))
 }
 return {points,faces}
}
function seeds(){
 const signs=[-1,1],cube=[],axes=[],ico=[],dode=[],p=(1+Math.sqrt(5))/2
 for(const a of signs){
  axes.push([a,0,0],[0,a,0],[0,0,a])
  for(const b of signs){
   for(const c of signs)cube.push([a,b,c])
   ico.push([0,a,b*p],[b*p,0,a],[a,b*p,0])
   dode.push([0,a*p,b/p],[b/p,0,a*p],[a*p,b/p,0])
  }
 }
 return [
  seed(cube.filter(([x,y,z])=>x*y*z>0)),seed(cube),seed(axes),
  seed(cube.concat(dode)),seed(ico),seed(axes.map(p=>mul(p,2)).concat(cube)),
  // Each icosahedron edge (length 2) crosses a dual dodecahedron edge
  // (length 2/phi) at their common midpoint. These are the two diagonals.
  seed(ico.concat(cube,dode))
 ]
}
// Every pair of generating directions spans two parallel rhombi.
// Intersecting face labels are the signs of a shared vertex in the
// Minkowski sum of four or five golden line segments.
function golden(count){
 const p=(1+Math.sqrt(5))/2
 const dirs=[[0,1,p],[p,0,1],[1,p,0],[0,-1,p],[p,0,-1],[-1,p,0]].slice(0,count)
 const points=[],faces=[],index=new Map()
 function vertex(signs){
  const key=signs.join()
  if(!index.has(key)){
   index.set(key,points.length)
   points.push(dirs.reduce((v,g,k)=>add(v,mul(g,signs[k])),[0,0,0]))
  }
  return index.get(key)
 }
 for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)for(const side of [-1,1]){
  const normal=mul(cross(dirs[i],dirs[j]),side)
  const signs=dirs.map(g=>Math.sign(dot(g,normal)))
  const ids=[]
  for(const a of [-1,1])for(const b of [-1,1]){
   signs[i]=a;signs[j]=b
   ids.push(vertex(signs))
  }
  const loop=sorted(points,ids,mul(normal,-1))
  const first=points[loop[0]]
  if(dot(sub(points[loop[1]],first),sub(points[loop[3]],first))<0)loop.push(loop.shift())
  faces.push(loop)
 }
 const groupKeys=[]
 const groups=faces.map((loop,index)=>{
  const keys=[loop,loop.slice(2).concat(loop.slice(0,2))].map(ids=>{
   const {u,v,normal}=frame(points,ids)
   return points.map(p=>at(p,u,v,normal).map(k=>Math.round(k*1e6)).join(',')).sort().join(';')
  })
  const i=Number(keys[0]>keys[1])
  if(i)faces[index]=loop.slice(2).concat(loop.slice(0,2))
  if(!groupKeys.includes(keys[i]))groupKeys.push(keys[i])
  return String.fromCharCode(65+groupKeys.indexOf(keys[i]))
 })
 return {points,faces,groups}
}
const bases=[...seeds(),golden(4),golden(5)]
const specs=new Map()
function descriptor(id,name,family,base,cut=0){
 const source=bases[base],{faces,points}=source,n=faces[0].length
 const count=faces.length*n/2,mid=cut===.5
 const item={id,name,family,faces:faces.length+(cut?points.length:0),
  vertices:cut?count*(mid?1:2):points.length,edges:cut?count*(mid?2:3):count}
 if(cut&&!mid)item.trim=cut
 specs.set(id,{source,cut,item})
 item.edgeLength=solidEdgeRatio(id)
 return Object.freeze(item)
}
function custom(id,name){
 const item={id,name,family:'Custom',sides:6,aspect:1}
 specs.set(id,{item,cut:0})
 Object.assign(item,solidCounts(id))
 item.edgeLength=solidEdgeRatio(id)
 return Object.freeze(item)
}
// Three unit edges make the same angle at one vertex. Resolve each into
// a shared axial component and an equatorial component at 120° intervals.
// Their pairwise dot product is h² − (1−h²)/2 = cos(angle).
function rhombohedron(angle,oblate){
 const cosine=Math.cos(angle*Math.PI/180)*(oblate?-1:1)
 const h=Math.sqrt((1+2*cosine)/3),r=Math.sqrt(1-h*h)
 const edges=[[r,0,h],[-r/2,r*Math.sqrt(3)/2,h],[-r/2,-r*Math.sqrt(3)/2,h]]
 const points=Array.from({length:8},(_,i)=>edges.reduce((p,v,k)=>add(p,mul(v,(i&(1<<k))?.5:-.5)),[0,0,0]))
 // Begin at the acute corner of every face. Keep the same IDs as the
 // rhombus approaches a square, where four face normals line up in Z.
 const faces=[[0,1,3,2],[7,3,1,5],[7,6,2,3],[0,2,6,4],[0,4,5,1],[7,5,4,6]]
 // The oblate form meets at three obtuse angles instead. Start each loop
 // at an acute corner and flip the assembly order of the two middle rows.
 if(oblate)return {points,faces:[0,3,4,1,2,5].map(i=>faces[i].slice(1).concat(faces[i][0])),ordered:true}
 return {points,faces,ordered:true}
}
function diamond(oblate=false){
 const id=oblate?'oblate-rhombohedron':'rhombohedron',name=oblate?'Oblate rhombohedron':'Rhombohedron'
 const item={id,name,family:'Custom',angle:degrees(Math.atan2(2,1)),faces:6,edges:12,vertices:8}
 specs.set(item.id,{item,cut:0})
 item.edgeLength=solidEdgeRatio(item.id)
 return Object.freeze(item)
}
function triangleSpec(ring=false){
 const id=ring?'triangle-ring':'disphenoid'
 const item={id,name:ring?'Triangle ring':'Disphenoid',family:'Custom',apex:.34,altitude:1.08,
  ...(ring?{sides:6}:{faces:4,edges:6,vertices:4})}
 specs.set(id,{item,cut:0})
 Object.assign(item,solidCounts(id))
 item.edgeLength=solidEdgeRatio(id)
 return Object.freeze(item)
}
const names=['Tetrahedron','Cube','Octahedron','Dodecahedron','Icosahedron']
export const solidCatalog=Object.freeze([
 ...names.map((name,i)=>descriptor(name.toLowerCase(),name,'Platonic',i)),
 ...names.map((name,i)=>{
  // Equal edge lengths after truncation require the walked and cut
  // portions of the original face to meet at the same side length.
  const cut=1/(2+2*Math.cos(Math.PI/bases[i].faces[0].length))
  return descriptor('truncated-'+name.toLowerCase(),'Truncated '+name.toLowerCase(),'Truncated',i,cut)
 }),
 descriptor('cuboctahedron','Cuboctahedron','Mixed',1,.5),
 descriptor('icosidodecahedron','Icosidodecahedron','Mixed',3,.5),
 descriptor('rhombic-dodecahedron','Rhombic dodecahedron','Diamonds',5),
 descriptor('rhombic-triacontahedron','Rhombic triacontahedron','Diamonds',6),
 descriptor('golden-dodecahedron','Golden dodecahedron','Diamonds',7),
 descriptor('golden-icosahedron','Golden icosahedron','Diamonds',8),
 custom('prism','Prism'),custom('antiprism','Antiprism'),custom('bipyramid','Bipyramid'),diamond(),diamond(true),
 custom('trapezohedron','Trapezohedron'),triangleSpec(),triangleSpec(true)
])

function lookup(kind,sides){
 const spec=specs.get(kind)
 if(!spec)throw Error('Choose a solid from the shape library.')
 if(kind==='triangle-ring'&&sides!==undefined&&(sides<4||sides%2))throw Error('Choose an even number of sides.')
 if(spec.item.sides&&sides!==undefined&&(!Number.isInteger(sides)||sides<3||sides>12))
  throw Error('Choose a whole number of sides from 3 to 12.')
 return spec
}
export function solidCounts(kind,sides){
 const {item}=lookup(kind,sides)
 const n=sides??item.sides
 if(kind==='prism')return {faces:n+2,vertices:2*n,edges:3*n}
 if(kind==='antiprism')return {faces:2*n+2,vertices:2*n,edges:4*n}
 if(kind==='bipyramid'||kind==='triangle-ring')return {faces:2*n,vertices:n+2,edges:3*n}
 if(kind==='trapezohedron')return {faces:2*n,vertices:2*n+2,edges:4*n}
 const {faces,vertices,edges}=item
 return {faces,vertices,edges}
}
// A trapezohedron has two poles and a zigzag ring. Looking down a
// kite's long diagonal, both shoulders project to cos(π/n). Their
// common height w must lie on the line from (0,h) to (1,-w).
// Solving w = h - (h + w) cos(π/n) keeps every kite exactly planar.
function trapezohedron(n,h){
 const step=Math.PI/n,c=Math.cos(step),w=h*(1-c)/(1+c),m=2*n
 const points=Array.from({length:m},(_,i)=>[Math.cos(i*step),Math.sin(i*step),i%2?w:-w])
 points.push([0,0,h],[0,0,-h])
 const faces=[]
 // Start at a pole and always walk the same way relative to the
 // inward normal. The two halves use a single bevel template. Walking
 // both ways from the base gives stable IDs as the height changes.
 for(let half=0;half<2;half++)for(let j=0;j<n;j++){
  const i=half?(j%2?m-j:j+1):(j%2?j+1:(m-j)%m),dir=half?-1:1
  faces.push([m+half,(i+dir+m)%m,i,(i-dir+m)%m])
 }
 return {points,faces,ordered:true}
}
// Circumradius of the ring is 1, so total height / ring diameter = aspect.
// The first edge is a ring edge for prisms and bipyramids, or a pole
// edge for kites, giving a common template orientation on both halves.
function lathe(kind,n,h){
 if(kind==='trapezohedron')return trapezohedron(n,h)
 const step=2*Math.PI/n
 const ring=(z,shift=0)=>Array.from({length:n},(_,i)=>{
  const a=(i+shift)*step
  return [Math.cos(a),Math.sin(a),z]
 })
 const faces=[],groups=[]
 function face(ids,group){faces.push(ids);groups.push(group)}
 if(kind==='bipyramid'){
  const points=ring(0).concat([[0,0,-h],[0,0,h]])
  // Build each half from the reference side out in both directions.
  // Sorting by world height would shuffle the painted panels as h moves.
  for(let half=0;half<2;half++)for(let k=0;k<n;k++){
   const i=k%2?(k+1)/2:(n-k/2)%n,j=(i+1)%n
   face(half?[j,i,n+1]:[i,j,n],'A')
  }
  return {points,faces,groups,ordered:true}
 }
 const twist=kind==='antiprism'
 const points=ring(-h).concat(ring(h,twist?.5:0))
 const ids=Array.from({length:n},(_,i)=>i)
 face(ids,'A')
 face(ids.map(i=>n+(n-i)%n),'A')
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  if(twist){
   face([j,i,n+i],'B')
   face([n+i,n+j,j],'B')
  }else face([j,i,n+i,n+j],'B')
 }
 return {points,faces,groups}
}
function parameters(kind,trim,sides,aspect,angle,apex,altitude){
 const spec=lookup(kind,sides)
 if(spec.item.apex){
  if(apex===undefined)apex=spec.item.apex
  if(altitude===undefined)altitude=spec.item.altitude
  if(sides===undefined)sides=spec.item.sides
  const source=kind==='disphenoid'?disphenoid(apex,altitude):triangleRing(sides,apex,altitude)
  return {...spec,source,sides,apex,altitude}
 }
 if(spec.item.angle){
  if(angle===undefined)angle=spec.item.angle
  const oblate=kind==='oblate-rhombohedron',min=oblate?60.5:30
  if(!Number.isFinite(angle)||angle<min||angle>90)throw Error('Set the diamond angle between '+min+'° and 90°.')
  return {...spec,source:rhombohedron(angle,oblate),angle}
 }
 if(spec.item.sides){
  if(sides===undefined)sides=spec.item.sides
  if(aspect===undefined)aspect=spec.item.aspect
  if(!Number.isFinite(aspect)||aspect<.35||aspect>2)throw Error('Set the height ratio between 0.35 and 2.')
  return {...spec,source:lathe(kind,sides,aspect),sides,aspect}
 }
 if(spec.item.trim!==undefined&&trim!==undefined){
  if(!Number.isFinite(trim)||trim<.1||trim>.45)throw Error('Set the corner trim between 10% and 45%.')
  return {...spec,cut:trim}
 }
 return spec
}
// Length of the retained edge relative to nominal diameter. At half
// truncation only cut edges remain, so measure the midpoint-to-midpoint edge.
export function solidEdgeRatio(kind,trim,sides,aspect,angle,apex,altitude){
 const {source:{points,faces},cut}=parameters(kind,trim,sides,aspect,angle,apex,altitude)
 const [a,b,c]=faces[0].map(i=>points[i])
 if(!cut)return length(sub(a,b))/(2*Math.max(...points.map(length)))
 const radius=length(add(mul(a,1-cut),mul(b,cut)))
 return (cut===.5?length(sub(a,c))/2:(1-2*cut)*length(sub(a,b)))/(2*radius)
}

// A directed edge contributes one corner near its start. Exactly at the
// midpoint, opposite directions name the same vertex (rectification).
function shape(src,cut){
 if(!cut)return src
 const points=[],corners=src.points.map(()=>[]),known=new Map()
 function corner(a,b){
  const k=cut===.5?edgeKey(a,b):a+','+b
  if(!known.has(k)){
   known.set(k,points.length)
   points.push(add(mul(src.points[a],1-cut),mul(src.points[b],cut)))
  }
  const i=known.get(k)
  if(!corners[a].includes(i))corners[a].push(i)
  return i
 }
 const faces=src.faces.map(ids=>ids.flatMap((a,i)=>{
  const b=cycle(ids,i+1)
  return cut===.5?[corner(a,b)]:[corner(a,b),corner(b,a)]
 }))
 for(const [i,ids] of corners.entries())faces.push(sorted(points,ids,mul(unit(src.points[i]),-1)))
 return {points,faces}
}
function frame(points,ids){
 const center=centroid(ids.map(i=>points[i]))
 const a=points[ids[0]],u=unit(sub(points[ids[1]],a))
 const normal=mul(unit(cross(u,sub(center,a))),-1)
 return {center:clean(center),normal:clean(normal),u:clean(u),v:clean(cross(u,normal))}
}
function graph(source,cut,size){
 const raw=shape(source,cut)
 const {u,v,normal}=frame(raw.points,raw.faces[0])
 const scale=size/(2*Math.max(...raw.points.map(length)))
 const vertices=raw.points.map(p=>clean(mul(at(p,u,v,mul(normal,-1)),scale)))
 const faces=raw.faces.map((ring,i)=>{
  // The two angles of a rhombus alternate. Always start at the acute
  // corner so all copies of the cutting template have one orientation.
  const ids=(source===bases[5]||source===bases[6])&&length(vertices[ring[0]])<length(vertices[ring[1]])?
   ring.slice(1).concat(ring[0]):ring
  const f=frame(vertices,ids)
  const [x,y,z]=f.normal
  const azimuth=(Math.atan2(x,-y)+Math.PI*2+1e-9)%(2*Math.PI)
  const group=raw.groups?.[i]??(i<source.faces.length?'A':'B')
  return {...f,group,azimuth,level:Math.round(z*1e8),vertexIds:ids.map(k=>k+1)}
 })
 if(!raw.ordered)faces.sort((a,b)=>a.level-b.level||a.azimuth-b.azimuth)
 const {edges,faces:links}=closedPanelTopology(vertices.length,faces.map(f=>f.vertexIds.map(id=>id-1)))
 for(const [i,f] of faces.entries()){
  Object.assign(f,links[i])
  const [x,y,z]=f.normal
  f.approach=i&&z<0?unit([x,y,0]):f.normal
  delete f.level;delete f.azimuth
 }
 for(const e of edges){
  e.length=length(sub(vertices[e.a-1],vertices[e.b-1]))
  const angle=turn(faces[e.faces[0]-1].normal,faces[e.faces[1]-1].normal)
  e.dihedral=180-angle
  e.bevel=angle/2
 }
 return {vertices,faces,edges}
}

const tooDeep='The miters meet inside a panel. Use thinner panels or enlarge the solid.'
const eps=1e-7
// The wall of panel i is wherever the outer plane of i is closer than
// plane j. Subtract half the clearance perpendicular to the bisector.
// This rule also handles panels that meet only at a corner.
function bisector(f,g,gap){
 const delta=sub(g.normal,f.normal),s=length(delta)
 const axis=mul(delta,1/s)
 const n=at(axis,f.u,f.v,mul(f.normal,-1))
 return {n,d:dot(g.normal,sub(g.center,f.center))/s-gap/2,neighborId:g.id}
}
function polygon(planes,z){
 const points=planes.map(({n:[a,b,c],d},i)=>{
  const {n:[x,y,w],d:t}=cycle(planes,i-1)
  const r=d-c*z,q=t-w*z,det=a*y-b*x
  if(Math.abs(det)<eps)throw Error(tooDeep)
  return clean([(r*y-q*b)/det,(a*q-x*r)/det,z])
 })
 // No panel may turn inside out or lose a primary edge. In particular a
 // deeply cut truncated face can collapse a short edge before the centre.
 for(const [i,p] of points.entries()){
  const {n:[a,b]}=planes[i], [x,y]=sub(cycle(points,i+1),p)
  if(a*y-b*x<.01||planes.some(({n,d})=>dot(n,p)>d+eps))throw Error(tooDeep)
 }
 return points
}
// At four-way and five-way vertices an opposite panel can take a nibble
// out of a miter. Clip the whole solid, keeping the point partway through
// the stock where the new bevel begins. Clipping only the inner print
// layer and lofting straight to the bed would change the bevel angle.
function clip(points,rings,{n,d}){
 // Almost every non-neighbor misses the panel. Avoid allocating a signed
 // distance array and traversing all rings unless a point needs clipping.
 let outside=false
 for(const p of points){
  if(p[0]*n[0]+p[1]*n[1]+p[2]*n[2]-d>eps){outside=true;break}
 }
 if(!outside)return false
 const distance=points.map(p=>dot(p,n)-d)
 if(rings.every(ids=>ids.every(i=>distance[i]<=eps)))return false
 const cache=new Map(),cut=new Set()
 function split(i,j){
  if(Math.abs(distance[i])<=eps)return i
  if(Math.abs(distance[j])<=eps)return j
  const k=edgeKey(i,j)
  if(!cache.has(k)){
   const t=distance[i]/(distance[i]-distance[j])
   const p=add(points[i],mul(sub(points[j],points[i]),t))
   distance.push(0)
   cache.set(k,points.push(p)-1)
  }
  return cache.get(k)
 }
 for(const [r,ids] of rings.entries()){
  const kept=new Set()
  for(const [i,a] of ids.entries()){
   const b=cycle(ids,i+1)
   if(distance[a]<=eps)kept.add(a)
   if((distance[a]>eps)!==(distance[b]>eps))kept.add(split(a,b))
  }
  if(kept.size<3)throw Error(tooDeep)
  rings[r]=[...kept]
  for(const id of kept)if(Math.abs(distance[id])<=eps)cut.add(id)
 }
 if(cut.size<3)throw Error(tooDeep)
 rings.push(sorted(points,[...cut],n))
 return true
}
function world(f,[x,y,z]){
 return add(f.center,add(mul(f.u,x),add(mul(f.v,y),mul(f.normal,-z))))
}
const xy=([x,y])=>[x,y]
function panel(f,faces,thickness,gap){
 const primary=f.neighbors.map(id=>bisector(f,faces[id-1],gap)),n=primary.length
 const bottom=polygon(primary,0),top=polygon(primary,thickness)
 const points=bottom.concat(top),ids=bottom.map((_,i)=>i)
 const rings=[ids.slice().reverse(),ids.map(i=>i+n),...ids.map(i=>{
  const j=(i+1)%n
  return [i,j,j+n,i+n]
 })]
 f.cornerCuts=[]
 for(const g of faces){
  if(f===g||f.neighbors.includes(g.id))continue
  const plane=bisector(f,g,gap)
  if(clip(points,rings,plane)){
   const bevel=turn(f.normal,g.normal)/2
   f.cornerCuts.push({...plane,bevel})
  }
 }
 // As the inward offset grows, a corner clip can consume a primary
 // edge before the untrimmed polygon collapses. Require every original
 // miter to still have an edge at the back. This keeps the permitted
 // thickness interval contiguous for the 20-face golden shell.
 if(f.cornerCuts.length)for(const {n,d} of primary){
  const back=rings[1].filter(i=>Math.abs(dot(points[i],n)-d)<=eps)
  if(back.length<2||length(sub(points[back[1]],points[back[0]]))<.01)throw Error(tooDeep)
 }
 // On a shallow antiprism, clearance to a panel touching only at a
 // vertex can shave the outside tip too. Preserve the main polygon for
 // packing and side numbering, and emit the actual clipped perimeter.
 let outside=ids
 if(rings[0].length!==n||!ids.every(i=>rings[0].includes(i))){
  const rim=rings[0].slice().reverse()
  f.cutLengths=primary.map(({n,d},i)=>{
   const onPlane=id=>Math.abs(dot(points[id],n)-d)<=eps
   const start=rim.findIndex((id,j)=>onPlane(id)&&onPlane(cycle(rim,j+1)))
   if(start<0)throw Error(tooDeep)
   if(!i)outside=rim.slice(start).concat(rim.slice(0,start))
   const distance=length(sub(points[rim[start]],points[cycle(rim,start+1)]))
   if(distance<.01)throw Error(tooDeep)
   return distance
  })
  f.cutOutline=outside.map(i=>xy(points[i]))
 }
 f.outline=bottom.map(xy)
 f.inner=rings[1].map(i=>xy(points[i]))
 f.outer=outside.map(i=>world(f,points[i]))
 const index=new Map(),xyz=[],assembled=[],triangles=[]
 for(const i of outside.concat(...rings.slice(1)))if(!index.has(i)){
  index.set(i,index.size)
  xyz.push(...points[i])
  assembled.push(...world(f,points[i]))
 }
 let volume=0
 for(const ring of rings){
  const a=ring[0]
  for(let i=1;i+1<ring.length;i++){
   const b=ring[i],c=ring[i+1]
   triangles.push(index.get(a),index.get(b),index.get(c))
   volume+=dot(points[a],cross(points[b],points[c]))/6
  }
 }
 if(!(volume>0))throw Error(tooDeep)
 const triVerts=new Uint32Array(triangles)
 f.flat={numProp:3,vertProperties:new Float32Array(xyz),triVerts}
 f.mesh={numProp:3,vertProperties:new Float32Array(assembled),triVerts}
 f.volume=volume
}
function span(points){
 return [0,1,2].map(i=>{
  const x=points.map(p=>p[i])
  return Math.max(...x)-Math.min(...x)
 })
}
// Conservative limit for the editor's validation hint. Keep all nominal
// sides on the inside as well as the outside. Check each pattern using
// the actual cut geometry, including corner trims.
export function solidMaxThickness({kind='dodecahedron',size=203.2,gap=0,trim,sides,aspect,angle,apex,altitude}={}){
 if(!Number.isFinite(size)||size<=0||!Number.isFinite(gap)||gap<0)return 0
 const {source,cut}=parameters(kind,trim,sides,aspect,angle,apex,altitude)
 const {faces}=graph(source,cut,size)
 const examples=[...new Map(faces.map(f=>[f.group,f])).values()]
 let lo=0,hi=size/2
 for(let i=0;i<24;i++){
  const mid=(lo+hi)/2
  try{
   for(const f of examples)panel(f,faces,mid,gap)
   lo=mid
  }catch(error){
   if(error.message!==tooDeep)throw error
   hi=mid
  }
 }
 const limit=Math.floor(lo*100)/100
 return limit<gap?0:limit
}
export function solidGeometry({kind='dodecahedron',size=203.2,thickness=3.175,gap=0,trim,sides,aspect,angle,apex,altitude}={}){
 if(!Number.isFinite(size)||size<=0)throw Error('Enter a positive diameter.')
 if(!Number.isFinite(thickness)||thickness<=0)throw Error('Enter a positive panel thickness.')
 if(!Number.isFinite(gap)||gap<0||gap>thickness)throw Error('Set a nonnegative seam clearance no larger than the panel thickness.')
 const p=parameters(kind,trim,sides,aspect,angle,apex,altitude)
 const {item,source,cut}=p
 const {vertices,faces,edges}=graph(source,cut,size)
 for(const f of faces)panel(f,faces,thickness,gap)
 const dimensions=span(vertices),actualDimensions=span(faces.flatMap(f=>f.outer))
 return {kind,name:item.name,size,thickness,gap,...(item.trim?{trim:cut}:{}),
  ...(item.sides?{sides:p.sides}:{}),...(item.aspect?{aspect:p.aspect}:{}),...(item.angle?{angle:p.angle}:{}),
  ...(item.apex?{apex:p.apex,altitude:p.altitude}:{}),
  dimensions,actualDimensions,vertices,faces,edges,order:assemblyOrder(kind,faces),
  volume:faces.reduce((v,f)=>v+f.volume,0)}
}

// Seat a counterbalancing neighbor early without changing panel labels.
// On a disphenoid any seam can be next, so close at the highest normal.
function assemblyOrder(kind,faces){
 const ids=faces.map(f=>f.id)
 if(kind==='disphenoid'){
  const height=id=>Math.round(faces[id-1].normal[2]*1e10)
  return ids.sort((a,b)=>height(a)-height(b)||a-b)
 }
 if(kind==='triangle-ring'&&ids.length>=12){
  const mate=faces[0].neighbors[0]
  return [1,mate,...ids.slice(1).filter(id=>id!==mate)]
 }
 if(kind==='golden-icosahedron')return [1,6,2,3,4,5,...ids.slice(6)]
 if(kind==='truncated-icosahedron')return [1,6,4,2,3,5,...ids.slice(6)]
 return ids
}
