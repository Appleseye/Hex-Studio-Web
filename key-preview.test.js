import assert from 'node:assert/strict'
import {Matrix4,Ray,Vector3} from 'three'
import {gallery,studies} from './gallery.js'
import {studyModel,studyField} from './relief-study.js'
import {validate,resolve,meshKey} from './model.js'
import {inspectDesign,previewPart} from './checks.js'
import {connectorMeshes} from './scene.js'
import {fork,seatLocations} from './fabrication.js'
import {deepPrint,keyDepth,keyScale} from './joints.js'
import {tabSpec,tabRoot} from './assembly.js'

globalThis.onmessage??=null
await import('./worker.js')
const near=(x,y)=>assert.ok(Math.abs(x-y)<.0001,x+' vs '+y)

// Read the underside of the actual worker mesh at a world-space point.
function underside(t,mesh,p){
 const ray=new Ray(new Vector3(p.x-t.x,p.y-t.y,-1),new Vector3(0,0,1))
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
 const {vertProperties:v,triVerts:f}=mesh
 let z=Infinity
 for(let k=0;k<f.length;k+=3){
  a.fromArray(v,f[k]*3);b.fromArray(v,f[k+1]*3);c.fromArray(v,f[k+2]*3)
  if(ray.intersectTriangle(a,b,c,false,hit))z=Math.min(z,hit.z)
 }
 return z
}

async function preview(doc,tabs){
 const d=validate(doc),data=resolve(d),{parts,edges}=data
 const {fit,issues}=inspectDesign(d,data)
 assert.deepEqual(issues,[])
 assert.equal(!!data.joint?.integrated,tabs)
 // Ask for just the two tiles on one seam, as on an incremental redraw.
 const known=parts.map(t=>meshKey(fit,t)),[i,j,s]=edges[0]
 known[i]=known[j]=null
 const saved=globalThis.postMessage
 let result
 try{
  globalThis.postMessage=response=>{result=structuredClone(response)}
  await globalThis.onmessage({data:{mode:'preview',id:1,d,known}})
 }finally{globalThis.postMessage=saved}
 assert.ok(!result.error,result.error)
 assert.equal(result.meshes.filter(Boolean).length,2)
 assert.equal(!!result.keyPath,deepPrint(d)&&!tabs)
 const batches=connectorMeshes(fit,data,result.keyPath),m=new Matrix4()
 const depthFor=([i,,s])=>tabs?parts[i].seamDepths[parts[i].sides.indexOf(s)]:keyDepth(fit)
 const depths=[...new Set(edges.map(depthFor))]
 assert.equal(depths.length,batches.length)
 for(const [index,keys] of batches.entries()){
  const depth=depths[index],group=edges.filter(e=>depthFor(e)===depth)
  assert.equal(keys.count,group.length)
  const g=keys.geometry
  g.computeBoundingBox()
  const half=8*keyScale(fit)+(result.keyPath ? .05 : 0)
  near(g.boundingBox.min.x,tabs?0:-half)
  near(g.boundingBox.max.x,half)
  near(g.boundingBox.min.z,0)
  near(g.boundingBox.max.z,tabs?tabRoot(depth):depth)
  if(tabs){
   const v=g.attributes.position
   for(let k=0;k<v.count;k++)if(v.getZ(k)>0)near(v.getZ(k),tabRoot(depth)-tabSpec.slope*v.getX(k))
   assert.ok(edges.some(([i,,s])=>!parts[i].tabs.includes(s)))
  }
  group.forEach(([i,,s],k)=>{
   keys.getMatrixAt(k,m)
   const t=parts[i],a=seatLocations(t,1)[t.sides.indexOf(s)]
   const sign=tabs&&!t.tabs.includes(s)?-1:1,angle=a.angle*Math.PI/180
   near(m.elements[12],t.x+a.x);near(m.elements[13],t.y+a.y)
   near(m.elements[0],sign*Math.cos(angle));near(m.elements[1],sign*Math.sin(angle))
  })
 }
 // Probe both halves of the same seam, two millimeters from its center.
 // A highlighted tab must have solid material over the receiving pocket.
 batches[0].getMatrixAt(0,m)
 const [a,b]=tabs&&!parts[i].tabs.includes(s)?[j,i]:[i,j]
 const tip=new Vector3(2,0,0).applyMatrix4(m),root=new Vector3(-2,0,0).applyMatrix4(m)
 near(underside(parts[a],result.meshes[a],root),tabs?0:keyDepth(fit))
 near(underside(parts[b],result.meshes[b],tip),depths[0])
 if(tabs)near(underside(parts[a],result.meshes[a],tip),0)
 for(const keys of batches){keys.dispose();keys.geometry.dispose();keys.material.dispose()}
}

const adaptive=studyModel(studyField(1),355.6,true).doc,regular=gallery('voronoi')[0]
// An edit that lands during CAD initialization must discard the old job.
// The next preview still needs its complete geometry.
{
 const saved=globalThis.postMessage,messages=[]
 try{
  globalThis.postMessage=result=>messages.push(result)
  const active=globalThis.onmessage({data:{mode:'preview',d:regular,id:917}})
  await globalThis.onmessage({data:{mode:'cancelPreview'}})
  await active
  assert.deepEqual(messages,[{mode:'preview',id:917,cancelled:true}])
 }finally{globalThis.postMessage=saved}
}
for(const d of gallery('adaptive'))await preview({...d,width:28,numbers:false},true)
// A small ID may move or be omitted. Neither affects the sockets.
{
 const d={...gallery('adaptive')[0],width:26}
 const data=resolve(d),check=inspectDesign(d,data)
 const bad=data.parts.findIndex(t=>t.printMark!==undefined),good=data.parts.findIndex(t=>t.printMark===undefined)
 assert(bad>=0&&good>=0)
 assert.deepEqual(check.issues,[])
 const known=data.parts.map(t=>meshKey(previewPart(check,t),t))
 assert.equal(known[bad]===meshKey({...check.fit,numbers:false},data.parts[bad]),data.parts[bad].printMark===null)
 assert.equal(known[good],meshKey(check.fit,data.parts[good]))
 known[bad]=known[good]=null
 let answer
 const saved=globalThis.postMessage
 try{
  globalThis.postMessage=r=>answer=r
  await globalThis.onmessage({data:{mode:'preview',d,known}})
  assert.equal(answer.meshes.filter(Boolean).length,2)
  assert(answer.meshes[bad].triVerts.length&&answer.meshes[good].triVerts.length)
  await globalThis.onmessage({data:{mode:'plates',d}})
  assert.ok(answer.count>0,answer.error)
 }finally{globalThis.postMessage=saved}
}
await preview(adaptive,true)
await preview({...adaptive,integrated:false},false)
await preview(regular,false)
await preview({...regular,method:'cnc',keySize:'m12'},false)
await preview({...studies.Drift,width:27,minimum:15,maximum:20,integrated:true},true)
await preview({...studies.Drift,width:220,minimum:25},false)

const panel=validate({...studies.Drift,method:'panel',plate:false,join:'auto',thickness:6,capStock:'wall',stockForm:'board',lid:'overlay'})
const data=resolve(panel),{fit}=inspectDesign(panel,data)
const [rim]=connectorMeshes(fit,data)
assert.equal(rim.count,data.edges.length)
rim.geometry.computeBoundingBox()
near(rim.geometry.boundingBox.max.z,fork(fit).height)
rim.dispose();rim.geometry.dispose();rim.material.dispose()
console.log('Preview joints match CAD seats, tab ramps, print clearances and panel orientation.')
