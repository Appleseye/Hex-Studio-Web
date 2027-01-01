import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {buildSolid,example} from './solid-form.js'
import {pilotIDs,snapDocument,snapMatrix,snapMount,snapTool} from './solid-snap.js'
import {snapPress} from './solid-snap-press.js'

const m=await init()
m.setup()
const M=m.Manifold,doc=snapDocument(example('quills'))
const model=buildSolid(doc),refs=[],keep=o=>(refs.push(o),o)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub=(a,b)=>a.map((v,i)=>v-b[i])
function points({vertProperties:p}){
 return Array.from({length:p.length/3},(_,i)=>[p[3*i],p[3*i+1],p[3*i+2]])
}
try{
 const press=snapPress(m,model)
 const {height,offsets}=press,body=keep(press.body)
 const pilot=snapPress(m,model,pilotIDs)
 assert.ok(Math.abs(keep(pilot.body).volume()-body.volume())<1e-6)
 assert.ok(height>=46&&height<=60)
 const mesh=body.getMesh(),p=points(mesh),tri=mesh.triVerts
 const check=keep(new M(mesh))
 assert.equal(check.status(),'NoError')
 assert.equal(check.decompose().map(keep).length,1)
 assert.equal(check.genus(),1)
 assert.equal(new Set(p.map(q=>q.join())).size,p.length)
 assert.equal(check.boundingBox().min[2],0)
 for(let i=0;i<tri.length;i+=3){
  const a=p[tri[i]],b=p[tri[i+1]],c=p[tri[i+2]]
  if(!a[2]&&!b[2]&&!c[2])continue
  const [x,y,z]=sub(b,a),[u,v,w]=sub(c,a)
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  // A descending normal may tilt at most 45° below horizontal.
  assert.ok(nz/Math.hypot(nx,ny,nz)>=-Math.SQRT1_2-.0001)
 }
 const tool=keep(snapTool(m))
 const shell=model.faces.map(f=>points(f.mesh).concat(points(model.caps[f.id-1].mesh)))
 // At closure the second sleeve can stand palm rim down under F01.
 const [support,pusher]=[1,30].map(id=>{
  const seat=snapMount(model.faces[id-1],model.thickness)
  return keep(body.transform(snapMatrix(seat,model.thickness+offsets.get(id))))
 })
 const floor=support.boundingBox().min[2],top=pusher.boundingBox().max[2]
 assert.ok(keep(support.intersect(pusher)).isEmpty())
 assert.ok(shell.flat().every(p=>p[2]>floor+15&&p[2]<top-15))
 assert.match(press.instructions,/F01/)
 assert.doesNotMatch(pilot.instructions,/F01/)
 for(const f of model.faces){
  const cap=model.caps[f.id-1],h=offsets.get(f.id)
  const shape=keep(new M(new m.Mesh(cap.flat)))
  const sleeve=keep(body.translate([0,0,h]))
  assert.ok(keep(sleeve.intersect(shape)).volume()<1e-6)
  assert.ok(keep(keep(sleeve.translate([0,0,model.thickness])).intersect(tool)).isEmpty())
  // Move 0.08 mm beyond tangency only for a contact imprint. Four
  // separate, equal patches must appear on the slopes, clear of the tip.
  const imprint=keep(keep(sleeve.translate([0,0,-.08])).intersect(shape))
  const pads=imprint.decompose().map(keep)
  assert.equal(pads.length,4)
  assert.ok(imprint.volume()>1)
  const {min,max}=imprint.boundingBox()
  assert.ok(min[2]>.2*cap.height&&max[2]<.8*cap.height)
  for(const pad of pads)assert.ok(Math.abs(pad.volume()-imprint.volume()/4)<.0001)

  // At the last face as well as the first, check all other panels and
  // spikes in place. Translating outward only increases each separation.
  const world=p.map(([x,y,z])=>f.center.map((a,i)=>a+x*f.u[i]-y*f.v[i]+(h+z)*f.normal[i]))
  for(const g of model.faces){
   const vertices=shell[g.id-1]
   const palm=dot(f.center,f.normal)+h+height
   assert.ok(vertices.every(q=>palm-dot(q,f.normal)>=15))
   if(f===g)continue
   const delta=sub(f.normal,g.normal),axis=delta.map(v=>v/Math.hypot(...delta))
   assert.ok(dot(axis,f.normal)>0)
   assert.ok(world.every(q=>dot(q,axis)>9))
   assert.ok(vertices.every(q=>dot(q,axis)<0))
  }
 }
 for(const size of [180,200,215]){
  const test=snapPress(m,buildSolid({...doc,size}))
  assert.equal(keep(test.body).genus(),1)
 }
 for(const edit of [{steps:2},{twist:15},{rise:120},{rise:10},{foot:.4},{heights:{30:0}}])
  assert.equal(snapPress(m,buildSolid({...doc,...edit})),null)
}finally{for(const ref of refs.reverse())ref.delete()}
