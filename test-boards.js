import {families} from './periodic.js'
import {gallery} from './gallery.js'
import {resolve,validate,restoreDesign} from './model.js'
import {sheetPlan,sheetFiles} from './sheets.js'
import assert from 'node:assert/strict'

const layouts=[undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']
let count=0
for(const shape of layouts){
 const sample={...gallery(shape)[0],...(shape==='voronoi'?{seed:1,irregularity:45}:{}),method:'panel',width:shape==='voronoi'?320:130,minimum:64,maximum:120,thickness:6.35,lid:'miter',join:'flat',plate:false}
 assert.equal(restoreDesign(sample).stockForm,'board')
 for(const value of [0,-1,Infinity,'7'])assert.throws(()=>validate({...sample,boardWidth:value}))
 for(const sheetMode of ['saw','cnc'])for(const grain of ['horizontal','vertical','mixed'])for(const thickness of [6.35,9.525]){
  const design=validate({...sample,sheetMode,grain,thickness,stockForm:'board',boardWidth:550,boardLength:810,kerf:3.175,bit:6.35})
  const data=resolve(design),plan=sheetPlan(design,data)
  assert.equal(plan.oversize.length,0,shape+' '+plan.neededWidth)
  const all=new Set()
  for(const b of plan.bins){
   assert(b.lumber&&b.boardW===810&&b.boardH===550)
   for(const [i,p] of b.items.entries()){
    assert(!all.has(p.id));all.add(p.id)
    const m=plan.margin-1e-5
    assert(p.x>=m&&p.y>=m&&p.x+p.w+m<=810&&p.y+p.h+m<=550)
    const gap=plan.gap-1e-5
    for(const a of b.items.slice(0,i))assert(a.x+a.w+gap<=p.x||p.x+p.w+gap<=a.x||a.y+a.h+gap<=p.y||p.y+p.h+gap<=a.y)
   }
  }
  assert.equal(plan.cutBlanks.length,all.size)
  for(const dim of ['boardWidth','boardLength']){
   const min=dim==='boardWidth'?plan.neededWidth:plan.neededLength
   assert(sheetPlan({...design,[dim]:min-.1},data).oversize.length)
   assert.equal(sheetPlan({...design,[dim]:min},data).oversize.length,0)
  }
  assert(!sheetPlan({...design,stockForm:'sheet'},data).limits.lumber)
  if(sheetMode==='saw')for(const inch of [true,false])assert(!JSON.stringify(sheetFiles(plan,inch)).includes('NaN'))
  count++
 }
}
console.log(count+' stock plans passed across '+layouts.length+' layouts')
