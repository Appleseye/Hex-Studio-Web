import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {example,buildSolid} from './solid-form.js'
import {integratedCrown} from './solid-integrated.js'
import {pilotIDs,snapFits,snapMount,snapSeat,snapTool,spring} from './solid-snap.js'
import {checkCrownPaths} from './solid-snap-clearance.js'

const m=await init()
m.setup()
const refs=[],keep=o=>(refs.push(o),o)
try{
 const tool=keep(snapTool(m)),clips=snapFits.map(bite=>keep(spring(m,bite)).getMesh())
 // Check that the complete manufactured seat, including both locator
 // pins, is in the bounds used for the analytical support calculation.
 const seat=keep(keep(snapSeat(m)).rotate([180,0,0]))
 const {min,max}=seat.boundingBox()
 assert.ok(min[0]>=-17&&min[1]>=-10&&min[2]>=-8)
 assert.ok(max[0]<=17&&max[1]<=10&&max[2]<=14)
 function build(size,thickness,gap){
  const model=buildSolid({...example('quills'),size,thickness,gap})
  const pieces=model.faces.map(f=>{
   const body=integratedCrown(m,model,f.id,tool)
   try{return {...snapMount(f,thickness),mesh:body.getMesh()}}
   finally{body.delete()}
  })
  return {model,pieces}
 }
 for(const [size,t,gap] of [[180,5,.5],[180,2.4,.2],[203.2,3.175,.2],[235,5,.5]]){
  const {model,pieces}=build(size,t,gap)
  for(const clip of clips){
   const minimum=checkCrownPaths(model,{pieces,clip})
   assert.ok(Math.abs(minimum-gap)<.00001)
   const pilot=pieces.filter(p=>pilotIDs.includes(p.id)).reverse()
   assert.ok(Math.abs(checkCrownPaths(model,{pieces:pilot,clip})-gap)<.00001)
  }
 }

 const {model,pieces}=build(203.2,3.175,.2)
 const clip=clips[0],check=()=>checkCrownPaths(model,{pieces,clip})
 const first=pieces[0],normal=first.normal
 first.normal=normal.map(x=>-x)
 assert.throws(check,/insertion directions/)
 first.normal=normal
 const p=first.mesh.vertProperties
 p[0]+=120
 assert.throws(check,/lack clearance/)
 const small=build(160,5,.2)
 assert.throws(()=>checkCrownPaths(small.model,{pieces:small.pieces,clip}),/separate the mounts/)
 clip.vertProperties[0]=18
 assert.throws(check,/clip extends/)
 console.log('Quills crown paths passed all-pair clearance, mounting envelope and misalignment checks.')
}finally{for(const o of refs.reverse())o.delete()}
