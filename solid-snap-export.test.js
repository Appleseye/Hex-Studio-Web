import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {unzipSync,strFromU8} from 'fflate'
import {example} from './solid-form.js'
import {defaultQuill,restoreSolid} from './solid-project.js'
import {snapBuild} from './solid-snap-export.js'

const m=await init()
m.setup()
const original=example('quills'),d=structuredClone(original)
function inspect(data,file){
 const b=Buffer.from(data),n=b.readUInt32LE(80)
 assert.ok(n>0&&n*50+84===b.length,file)
 // Check the actual float32 STL after every rotation and Z translation.
 const edges=new Map()
 let min=Infinity
 for(let i=0;i<n;i++){
  const vs=[0,1,2].map(j=>{
   const at=96+50*i+12*j
   const coords=[0,4,8].map(k=>b.readFloatLE(at+k))
   assert.ok(coords.every(Number.isFinite),file)
   min=Math.min(min,coords[2])
   return coords.join(',')
  })
  assert.equal(new Set(vs).size,3,file)
  for(let j=0;j<3;j++){
   const a=vs[j],c=vs[(j+1)%3],key=a+'|'+c
   assert.ok(!edges.has(key),file+' has a repeated directed edge')
   edges.set(key,c+'|'+a)
  }
 }
 for(const other of edges.values())assert.ok(edges.has(other),file+' has an open edge')
 assert.equal(min,0,file)
}
function kit(group,fit=0){
 const zip=unzipSync(snapBuild(m,d,group,fit,true).file)
 for(const [file,bytes] of Object.entries(zip))if(file.endsWith('.stl'))inspect(bytes,file)
 const guide=strFromU8(zip['00 - Start here.txt'])
 assert.doesNotMatch(guide,/prototype|crown|glue-up/i)
 assert.match(guide,/Export to real life/)
 assert.match(guide,/holding force .*not been measured/)
 assert.match(guide,/DRY FIT WITHOUT CLIPS/)
 assert.ok(zip['03 - Clip pusher.stl'])
 assert.ok(zip['01 - How it clicks.svg'])
 const saved=restoreSolid(JSON.parse(strFromU8(zip['05 - Edit in Studio/design.hex.json'])))
 assert.deepEqual(saved.quill,defaultQuill)
 assert.deepEqual(saved.heights,original.heights)
 if(group!=='joint'){
  const n=group==='pilot'?5:30
  assert.deepEqual(Object.keys(zip).filter(k=>k.startsWith('04 -')),['04 - Quill - print '+n+'.stl'])
  assert.match(guide,new RegExp(n*(n-1)/2+' quill pairs checked'))
  assert.ok(zip['02 - Seat map.svg'])
  assert.ok(zip['03 - Seating sleeve.stl'])
  assert.ok(zip['03 - Clip '+'ABC'[fit]+' - print '+n+'.stl'])
 }
 return zip
}
const joint=kit('joint'),pilot=kit('pilot'),full=kit('frame',1)
assert.deepEqual(pilot['04 - Quill - print 5.stl'],full['04 - Quill - print 30.stl'])
const revised={...d,quill:{rise:36,tip:.1},heights:{30:0},steps:3}
const {meshes,clearance}=snapBuild(m,revised,'frame')
assert.ok(Math.abs(clearance-.5)<1e-5)
assert.ok(meshes.pieces.every(p=>p.mesh===meshes.pieces[0].mesh))
for(const n of [1,3,5,30])assert.equal(new Set(meshes.groups[n]).size,n)
const edited=unzipSync(snapBuild(m,revised,'pilot',0,true).file)
assert.notDeepEqual(edited['04 - Quill - print 5.stl'],pilot['04 - Quill - print 5.stl'])
assert.deepEqual(edited['02 - Frame.stl'],pilot['02 - Frame.stl'])
assert.deepEqual(restoreSolid(JSON.parse(strFromU8(edited['05 - Edit in Studio/design.hex.json']))),revised)
assert.deepEqual(joint['03 - Clip A.stl'],pilot['03 - Clip A - print 5.stl'])
assert.deepEqual(joint['03 - Clip B.stl'],full['03 - Clip B - print 30.stl'])
assert.deepEqual(pilot['03 - Seating sleeve.stl'],full['03 - Seating sleeve.stl'])
assert.deepEqual(d,original)
assert.throws(()=>snapBuild(m,example('cube')),/Quills/)
assert.throws(()=>snapBuild(m,{...d,size:150}),/diameter/)
assert.throws(()=>snapBuild(m,{...d,quill:{rise:10,tip:.05}}),/profile/)
assert.throws(()=>snapBuild(m,d,'frame',3),/Choose a clip/)
assert.throws(()=>snapBuild(m,{...d,bed_x:120},'frame',0,true),/Check the printer/)
console.log('Quills joint, five-seat and full-frame ZIPs have closed meshes and matching trial parts.')
