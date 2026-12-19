import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {validate,resolve} from './model.js'
import {inspectDesign} from './checks.js'
import {sheetPlan} from './sheets.js'
import {kernel} from './cad.js'
import {construction} from './process.js'
import {makeSeamReview} from './seam-process.js'
import {families} from './periodic.js'

const build=await kernel()
const panel={method:'panel',sheetMode:'saw',plate:false,join:'auto',lid:'miter',width:130,
 thickness:6.35,grain:'mixed',minimum:64,maximum:120,stockForm:'sheet',kerf:3.175}
const trio={tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}]}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' differs from '+b)
function inspect(layout,options={},inch=false){
 const d=validate({...gallery(layout)[0],...panel,...options}),data=resolve(d)
 const {fit,issues}=inspectDesign(d,data)
 assert.deepEqual(issues,[])
 const plan=sheetPlan(fit,data),job=construction(fit,data,plan)
 const review=id=>makeSeamReview(build,fit,job,plan,inch,id)
 const slot=job.list.items.find(p=>p.kind==='wall'&&p.seat)
 const r=review(slot.id)
 const mate=job.list.byId.get(r.mate),key=job.list.byId.get(r.keyId)
 assert.equal(key.variant,r.fit.prong?'u':'flat')
 assert.deepEqual(r.steps.filter(s=>s.phase==='Join').map(s=>s.kind).slice(0,4),['align','offer','seat','pair'])
 assert.doesNotMatch(r.steps.map(s=>s.detail).join(' '),inch?/\bmm\b/:/\d in\b/)
 assert.equal(r.keys.find(k=>k.id===r.keyId).variant,key.variant)
 assert.equal(r.tiles.length,data.parts.length<=12?data.parts.length:2)
 // Both physical CAD edges at the slot shoulder must clear the installed
 // key thickness on each side, including asymmetric, off-centre seams.
 const {x,y,a}=key.seam
 for(const wall of [slot,mate]){
  const t=data.parts[wall.tile-1]
  const obj=r.objects.find(o=>o.id===wall.id)
  assert.equal(r.sources.get(wall.id).sheet,job.sources.get(wall.id).sheet)
  const v=obj.vertProperties,c=Math.cos(a),s=Math.sin(a)
  const found=[]
  for(let i=0;i<v.length;i+=3){
   if(Math.abs(v[i+2]-r.fit.depth)>.001)continue
   const dx=v[i]+t.x-x,dy=v[i+1]+t.y-y
   found.push([dx*c+dy*s,dy*c-dx*s])
  }
  for(const u of [0,d.thickness*(key.seam.i===t.i?-1:1)])for(const v of [-r.fit.slot/2,r.fit.slot/2])
   assert.ok(found.some(([a,b])=>Math.hypot(u-a,v-b)<.001),'Mismatched shoulder on '+wall.id)
  assert.ok(r.fit.height<=t.h-d.thickness-1+.001)
 }
 const k=r.objects.find(o=>o.id===key.variant).vertProperties
 for(const [i,size] of [r.fit.width,r.fit.height,r.fit.keyStock].entries()){
  const axis=k.filter((v,j)=>j%3===i)
  near(Math.max(...axis)-Math.min(...axis),size)
 }
 assert.ok(r.fit.slot>=r.fit.keyStock&&r.fit.depth>=r.fit.web)
 if(options.tiles){
  assert.equal(r.steps.at(-1).kind,'whole')
  assert.equal(r.objects.filter(o=>o.tile).length+r.keys.length,job.list.items.length)
  const reversed=review(mate.id)
  assert.equal(reversed.mate,slot.id)
  assert.equal(reversed.keyId,r.keyId)
  const plain=review(job.list.items.find(p=>p.kind==='wall'&&!p.seat).id)
  assert.equal(plain.steps.at(-1).kind,'close')
  assert.equal(plain.keyId,null)
  assert.equal(plain.keys.length,0)
  assert.equal(plain.tiles.length,1)
  assert.throws(()=>review('C1'),/Choose a wall/)
 }
}
for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi'])
 inspect(layout,layout==='voronoi'?{width:320,seed:1,irregularity:45}:{})
inspect(undefined,{...trio,join:'u',lid:'inset'},true)
inspect(undefined,{...trio,join:'flat',lid:'overlay',slotFit:'stock'},true)
console.log('Rings, paired CAD slot shoulders, U and flat key placement and outside walls passed.')
