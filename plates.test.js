import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {platePlan,margin,gap} from './plates.js'
import {filamentModel} from './filament.js'
import {previewSamples} from './pla-preview.js'
import {photoSampler} from './photo-face.js'

function plan(w,h,bed_x,bed_y,count=1){
 const points=[[0,0],[w,0],[w,h],[0,h]]
 const parts=Array.from({length:count},(_,i)=>({i,h:10,points}))
 const {bins,large}=platePlan({bed_x,bed_y,bed_z:100},{parts,edges:[]})
 for(const bin of bins)for(const {x,y,c,s} of bin.items)for(const [u,v] of points){
  const a=x+c*u+s*v,b=y+s*u-c*v
  assert.ok(a>=gap/2-1e-6&&a<=bed_x-2*margin+gap/2+1e-6)
  assert.ok(b>=gap/2-1e-6&&b<=bed_y-2*margin+gap/2+1e-6)
 }
 return {bins,large}
}

// A fractional last strip belongs to the print area in both packers.
for(const count of [1,65]){
 const {bins,large}=plan(88.6,88.6,100.6,100.6,count)
 assert.deepEqual(large,[])
 assert.equal(bins.length,count)
 assert.equal(plan(88.61,88.61,100.6,100.6,count).large.length,count)
}
// An elongated cell can fit at 36.25 degrees, but at neither 35 nor 40.
const angle=36.25*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
const X=136*c+12*s+2*margin,Y=136*s+12*c+2*margin
assert.equal(plan(136,12,X,Y).bins.length,1)
assert.equal(plan(136,12,X-.01,Y-.01).large.length,1)

// On a small sculpted cell, either request resolves to the same bevel.
function estimate(width){
 const t={i:0,n:4,flat:10,h:15,height:15,sides:[],points:[[5,5],[-5,5],[-5,-5],[5,-5]]}
 const d={tiles:[t],width:10,photoMode:'sculpted',curvature:100,bevel_enabled:true,bevel_width:width,bevel_height:2}
 t.face=photoSampler(d,{w:1,h:1,frame:[0,0,1,1],pixels:'AA=='},1)(t)
 assert.equal(t.face.bevel.width,1.2)
 return previewSamples(d,{parts:[t],joint:{id:8,integrated:true}}).tiles[0]
}
assert.deepEqual(estimate(2),estimate(1.2))

// Reuse one tapered mesh in both print orientations. A thicker top
// uses more PLA when the broad end is printed last.
const m=await init()
m.setup()
const measure=filamentModel(m),solid=m.Manifold.cylinder(8,10,4,6)
try{
 const mesh=solid.getMesh(),down=measure(mesh),up=measure(mesh,false)
 assert.ok(down.values[0]>up.values[0])
 assert.equal(down.full,up.full)
 assert.equal(measure(mesh),down)
 assert.equal(measure(mesh,false),up)
}finally{solid.delete()}
console.log('Fractional plate limits, diagonal fits and orientation-specific material estimates passed.')
