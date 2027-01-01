// The contract between a shape generator and the assembly graph. Rings
// are actual proposed panels in a consistent winding, indexed from zero.
// No catalog, normals, triangle count, convexity or bevel policy here.
// Faces, seams and vertex labels in the returned graph are one-based.
export function closedPanelTopology(vertexCount,rings){
 if(!Number.isSafeInteger(vertexCount)||vertexCount<4||!Array.isArray(rings)||rings.length<4)
  throw Error('A closed shell needs at least four panels and four vertices.')
 const byPair=new Map(),edges=[],incident=new Map()
 const faces=rings.map((ring,i)=>{
  const id=i+1
  if(!Array.isArray(ring)||ring.length<3||new Set(ring).size!==ring.length)
   throw Error('A panel needs a simple ring of distinct vertices.')
  const edgeIds=[],neighbors=[]
  for(let j=0;j<ring.length;j++){
   const a=ring[j],b=ring[(j+1)%ring.length]
   if(!Number.isInteger(a)||a<0||a>=vertexCount)throw Error('Invalid panel vertex.')
   const key=a<b?a+','+b:b+','+a
   let edge=byPair.get(key)
   if(!edge){
    edge={id:edges.length+1,a:a+1,b:b+1,faces:[id]}
    edges.push(edge);byPair.set(key,edge)
   }else{
    if(edge.faces.length!==1)throw Error('More than two panels share an edge.')
    if(edge.a!==b+1||edge.b!==a+1)throw Error('Inconsistent solid edge direction.')
    edge.faces.push(id)
   }
   edgeIds.push(edge.id)
   const v=incident.get(a)
   if(v)v.count++
   else incident.set(a,{count:1,start:id})
  }
  return {id,edgeIds,neighbors}
 })
 if(incident.size!==vertexCount)throw Error('The shell has unused vertices.')
 for(const f of faces)for(const id of f.edgeIds){
  const pair=edges[id-1].faces
  if(pair.length!==2)throw Error('The shell has an open edge.')
  f.neighbors.push(f.id===pair[0]?pair[1]:pair[0])
 }
 // A pinched point can have exactly two panels at every seam while
 // still having two independent fans at a vertex. Walk each fan once.
 for(const [v,{count,start}] of incident){
  let f=start,visited=0
  do{
   const corner=rings[f-1].indexOf(v)
   f=faces[f-1].neighbors[corner]
   visited++
  }while(f!==start&&visited<count)
  if(visited!==count||f!==start)throw Error('The shell pinches at a vertex.')
 }
 const reached=new Set([1])
 for(const id of reached)for(const other of faces[id-1].neighbors)reached.add(other)
 if(reached.size!==rings.length)throw Error('The panels form disconnected shells.')
 return {edges,faces}
}

// Test an actual outline for a cyclic match. Comparing diagonals too
// prevents a square and a diamond with equal edges from looking identical.
export function samePanelOutline(a,b,tolerance=1e-8){
 if(a.length!==b.length||a.length<3)return false
 const n=a.length,dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
 for(let start=0;start<n;start++){
  let equal=true
  for(let i=0;i<n&&equal;i++)for(let j=i+1;j<n;j++){
   if(!(Math.abs(dist(a[i],a[j])-dist(b[(i+start)%n],b[(j+start)%n]))<tolerance)){
    equal=false;break
   }
  }
  if(equal)return true
 }
 return false
}
