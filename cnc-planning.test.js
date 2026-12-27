import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {resolve,validate} from './model.js'
import {partsForCAM} from './cam.js'
import {sheetPlan,sheetFiles} from './sheets.js'
import {tooling} from './tooling.js'
import {bodyGroups} from './groups.js'
import {checkSupports,fitFork} from './fabrication.js'

const pair={...gallery('square')[0],width:80,minimum:40,maximum:40,tiles:[{q:0,r:0},{q:1,r:0}]}
// The assembled footprint of a block is 5 x 12, but its blank lies on
// the broad face. Pocket machining happens on the bonded rim.
{
 const d=validate({...pair,method:'panel',sheetMode:'cnc',plate:false,join:'straight',
  thickness:6,bit:6,cncGap:14,bevel_enabled:false,numbers:false})
 const data=resolve(d),plan=sheetPlan(d,data)
 const bin=plan.bins.find(b=>b.items.some(p=>p.kind==='pad'))
 assert.equal(bin.items.length,2)
 const cam=new Map(bin.items.map(p=>[p.id,partsForCAM(d,data.parts[p.tile-1]).find(t=>t.name===p.localName)]))
 assert.ok([...cam.values()].every(item=>item.pockets.length===1))
 const file='sheet-'+String(bin.number).padStart(3,'0')+'.dxf'
 const dx=sheetFiles(plan,false,false,cam).files[file]
 assert.doesNotMatch(dx,/POCKET_/)
 const blanks=dx.split('CUT_OUTSIDE_BLANK\r\n').slice(1)
 assert.equal(blanks.length,2)
 for(const [i,p] of bin.items.entries()){
  const outline=blanks[i].split('\r\n0\r\n')[0]
  const vertices=[...outline.matchAll(/10\r\n([\d.]+)\r\n20\r\n([\d.]+)/g)].map(([,x,y])=>[+x,+y])
  const x=Math.round(p.x),y=Math.round(p.y)
  assert.deepEqual(vertices,[[x,y],[x+12,y],[x+12,y+10],[x,y+10]])
 }
}
// Coincident planforms alone cannot merge a sculpted body with a plain
// tile, two different seam depths, or two different offset pockets.
{
 const t=resolve(validate({...pair,method:'cnc'})).parts[0]
 const pocket={...t,joints:[{x:1,y:0,angle:0}]}
 const pieces=[{...t,face:{}},t,pocket,{...t,seamDepths:[6]},
  {...pocket,joints:[{x:2,y:0,angle:0}]},t,pocket]
 const groups=bodyGroups(pieces.map((p,i)=>({...p,i})))
 assert.deepEqual(groups.map(g=>g.copies.map(c=>c.id)),[[1],[2,6],[3,7],[4],[5]])
}
{
 const d=validate({...gallery('mixed')[0],width:50.8/(Math.SQRT2-1),method:'panel',plate:false,
  thickness:12.7,lid:'overlay',minimum:25.4,maximum:101.6,join:'auto'})
 const {parts,edges}=resolve(d),fit=fitFork(d,parts,edges)
 assert.deepEqual([fit.flatCount,fit.uCount],[16,12])
 for(const part of parts)checkSupports(part,d.thickness,fit)
}
// A shallow edge can use less of the shared V cutter than the IDs.
{
 const d=validate({...pair,tiles:pair.tiles.slice(0,1),method:'cnc',solidMode:'cnc',
  numbers:true,bevel_enabled:true,bevel_width:.2,bevel_height:.2})
 const data=resolve(d)
 for(const inch of [false,true]){
  const {rows,marking}=tooling(d,data,null,inch)
  const bit=rows.find(r=>r.kind==='v')
  assert.equal(bit.depth,marking.depth)
  assert.equal(bit.span,2*marking.radius)
  assert.ok(bit.detail.includes(inch?'0.0237 in':'0.6 mm'))
  assert.ok(bit.detail.includes(inch?'0.0079 in':'0.2 mm'))
 }
}
