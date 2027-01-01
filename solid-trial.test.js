import assert from 'node:assert/strict'
import {strFromU8} from 'fflate'
import {printBed} from './printer-bed.js'
import {buildSolid} from './solid-form.js'
import {solidStencils} from './solid-guide.js'
import {solidPlan} from './solid-plan.js'
import {newSolid,partID,solidMeasure} from './solid-project.js'
import {solidTrial} from './solid-trial.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)

// Compare the actual trial vertices with the kit mesh. The only change
// from its planned rotation should be centering the part on its own bed.
function inspect(bytes,part,pose,d){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const {triVerts,vertProperties:p}=part.flat
 assert.equal(data.getUint32(80,true),triVerts.length/3)
 assert.equal(bytes.length,84+50*triVerts.length/3)
 const points=Array.from({length:p.length/3},(_,i)=>{
  const x=p[3*i],y=p[3*i+1]
  return [x*pose.c-y*pose.s,x*pose.s+y*pose.c,p[3*i+2]]
 })
 const {x,y,z}=printBed(d)
 const center=[x,y,z].map((limit,axis)=>{
  const values=points.map(v=>v[axis]),lo=Math.min(...values),hi=Math.max(...values)
  assert.ok(hi>lo&&hi-lo<=limit+.0001)
  if(axis===2){near(lo,0);return 0}
  return (lo+hi)/2
 })
 for(const [k,i] of triVerts.entries()){
  const offset=84+50*Math.floor(k/3)+12*(k%3+1)
  for(let axis=0;axis<3;axis++)near(data.getFloat32(offset+4*axis,true),points[i][axis]-center[axis])
 }
}

function check(d,id,inch=false){
 const model=buildSolid(d),{plates,issue}=solidPlan(d,model,inch)
 assert.equal(issue,'')
 const files=solidTrial(model,d,inch,plates)
 const face=model.faces[id-1],crown=model.caps[id-1]
 const notes=strFromU8(files['Try one panel.txt'])
 const names=['Try one panel.txt']
 const poses=[]
 for(const part of crown?[face,crown]:[face]){
  const name=partID(part)+'.stl'
  names.push(name)
  const pose=plates.flatMap(p=>p.items).find(t=>t.id===model.parts.indexOf(part)+1)
  inspect(files[name],part,pose,d)
  poses.push(pose)
  assert.ok(notes.includes(partID(part))&&notes.includes(solidMeasure(part.height??d.thickness,inch)))
 }
 if(crown){
  const name='Crown-'+face.group+'.svg'
  names.push(name)
  assert.equal(strFromU8(files[name]),solidStencils(model,{inch})[name])
 }else assert.doesNotMatch(notes,/crown/i)
 assert.deepEqual(Object.keys(files).sort(),names.sort())
 assert.ok(Object.values(files).every(v=>v instanceof Uint8Array))
 return poses
}

// The prism sides are more common than its two ends. When only one end
// carries a crown it should be chosen over all of the bare sides.
const prism=newSolid('prism')
check(prism,2,true)
check({...prism,heights:{1:18}},1)
check({...newSolid('truncated-icosahedron'),byColor:true,twist:27,heights:{3:24,4:8,10:15}},3)

// This off-axis fit also checks that C07 is found as the first crown
// after twelve panels, even though it belongs to the seventh face.
const narrow={...newSolid('rhombic-dodecahedron'),size:160,bed_x:100,bed_y:100,foot:.98,heights:{7:23.5}}
const poses=check(narrow,7,true)
assert.ok(poses.every(t=>Math.abs(t.c*t.s)>.001))
for(const d of [{...prism,method:'wood'},{...narrow,size:350}]){
 const model=buildSolid(d),{plates}=solidPlan(d,model,false)
 assert.deepEqual(solidTrial(model,d,false,plates),{})
}
console.log('Single-panel trials passed kit rotation, scale, crown matching, stencil and bed checks.')
