import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {binary} from './cad.js'
import {buildSolid,example} from './solid-form.js'
import {integratedCrown,repeatingQuill} from './solid-integrated.js'
import {snapMount,snapSeat,snapTool,spring} from './solid-snap.js'
import {checkCrownPaths} from './solid-snap-clearance.js'

const m=await init()
m.setup()
const M=m.Manifold,refs=[],keep=o=>(refs.push(o),o)
const near=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const quills=settings=>buildSolid({...example('quills'),gap:.2,...settings})

// Read back the actual Float32 STL. A watertight manifold in the geometry
// kernel could still have coincident or collapsed edges on export.
function inspect(part,model,id,removed){
 const face=model.faces[id-1],cap=model.caps[id-1],t=model.thickness
 assert.equal(part.status(),'NoError')
 assert.equal(part.decompose().map(keep).length,1)
 near(part.volume()/(face.volume+cap.volume-removed),1,1e-6)
 const bytes=binary(part.getMesh()),data=new DataView(bytes.buffer)
 const vec=i=>[0,4,8].map(j=>data.getFloat32(i+j,true))
 const vertices=new Map(),edges=new Set()
 for(let i=84;i<bytes.length;i+=50){
  const [a,b,c]=[12,24,36].map(j=>vec(i+j))
  for(const [from,to] of [[a,b],[b,c],[c,a]]){
   vertices.set(from.join(),from)
   assert.notDeepEqual(from,to)
   edges.add(from+'>'+to)
  }
  // No hidden bonding face inside the crown. Every remaining horizontal
  // triangle on that plane must be an upward-facing strip of the rim.
  if([a,b,c].every(v=>v[2]===Math.fround(t))){
   assert.ok(cap.effectiveScale<1,'Unexpected ledge at the waist')
   near(vec(i)[2],1)
  }
 }
 const count=data.getUint32(80,true)
 assert.equal(edges.size,3*count)
 for(const key of edges)assert.ok(edges.has(key.split('>').reverse().join('>')))
 assert.equal(vertices.size-count/2,2)
 const points=[...vertices.values()]
 if(cap.effectiveScale===1)assert.equal(points.filter(v=>v[2]===Math.fround(t)).length,4)
 near(Math.min(...points.map(p=>p[2])),0)
 near(Math.max(...points.map(p=>p[2])),t+cap.height)
 function includes(x,y,z){
  assert.ok(points.some(([a,b,c])=>Math.hypot(a-x,b-y,c-z)<.0001),'Missing vertex '+[x,y,z])
 }
 for(const [x,y] of face.inner)includes(x,-y,0)
 for(const [x,y] of face.outline)includes(x,-y,t)
 for(const [x,y] of cap.outline)includes(x,y,t)
 for(const [x,y] of cap.inner)includes(x,y,t+cap.height)
}
try{
 // Test the full socket envelope and two short locating holes. Reuse the
 // cutter on all faces, including after a rejected operation.
 const slot=keep(keep(M.cube([16,4.5,14.6])).translate([-8,-2.25,-.1]))
 const pin=keep(M.cylinder(1.9,2.2,2.2,32))
 const tool=keep(M.union([slot,...[-12.5,12.5].map(x=>keep(pin.translate([x,0,-.1])))]))
 const removed=16*4.5*14.5+2*1.8*16*2.2**2*Math.sin(Math.PI/16)
 const model=quills()
 for(const {id} of model.faces)inspect(keep(integratedCrown(m,model,id,tool)),model,id,removed)
 const altered=quills({gap:0,thickness:3.3,twist:-30,steps:3,tip:.2})
 inspect(keep(integratedCrown(m,altered,1,tool)),altered,1,removed)
 assert.throws(()=>integratedCrown(m,quills({heights:{1:0}}),1,tool),/F01 needs a quill/)
 assert.throws(()=>integratedCrown(m,quills({foot:.2}),1,tool),/F01 needs more room/)
 // The actual slot still fits in both of these flat-topped spires, but
 // the one with only 1.5 mm of roof must be rejected.
 for(const wall of [1.5,1.7]){
  const short=quills({tip:1,heights:{1:14.5+wall-model.thickness}})
  const make=()=>keep(integratedCrown(m,short,1,tool))
  if(wall<1.6)assert.throws(make,/F01 needs more room/)
  else inspect(make(),short,1,removed)
 }
 // A single print must fit all 30 seats, including the last closure.
 const cutter=keep(snapTool(m)),fork=keep(spring(m,.65)),clip=fork.getMesh()
 const seat=keep(keep(snapSeat(m)).rotate([180,0,0]))
 const stock=keep(keep(M.cube([40,20,20])).translate([-20,-10,0]))
 const cut=keep(cutter.intersect(stock)).volume()
 const uniform={foot:1,pattern:'even',rise:42,steps:1,twist:0,tip:.05,gap:.5}
 for(const size of [180,203.2,215,235])for(const thickness of [2.4,3.175,5]){
  const shell=quills({...uniform,size,thickness})
  const body=keep(repeatingQuill(m,shell,cutter)),mesh=body.getMesh()
  inspect(body,shell,1,cut)
  near(keep(body.intersect(seat)).volume(),0)
  near(keep(body.intersect(fork)).volume(),0)
  const pieces=shell.faces.map(f=>({...snapMount(f,thickness),mesh}))
  near(checkCrownPaths(shell,{pieces,clip}),.5,.00001)
  for(const {id,origin,u,v,normal} of pieces){
   const face=shell.faces[id-1]
   near(shell.caps[id-1].height,42)
   // Project the first quill's waist onto each target's actual rim.
   for(const [i,[x,y]] of shell.caps[0].outline.entries()){
    const target=face.outer[(4-i)%4]
    for(let k=0;k<3;k++)near(origin[k]+u[k]*x-v[k]*y+normal[k]*thickness,target[k])
   }
  }
 }
 for(const change of [{foot:.93},{heights:{30:30}},{twist:12},{steps:2}])
  assert.throws(()=>repeatingQuill(m,quills({...uniform,...change}),cutter),/one full-width quill/)
 console.log('Integrated quills passed socket clearance, orientation, volume, watertight STL and repeat-fit checks.')
}finally{for(const obj of refs.reverse())obj.delete()}
