import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {resolve,validate,restoreDesign} from './model.js'
import {applyJointChoice,historyFor} from './editor.js'
import {kitPlan} from './folders.js'
import {savedDesign} from './settings.js'
import {designStorage,readDesign} from './storage.js'
import {inspectDesign,checkPlacement} from './checks.js'
import {partsList} from './parts.js'
import {construction,frameAt} from './process.js'
import {families} from './periodic.js'
import {sheetPlan} from './sheets.js'
import {platePlan} from './plates.js'

const trio={...gallery()[0],name:'Test',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:112,minimum:62,maximum:110,bevel_enabled:true}
const panel={method:'panel',thickness:6.35,plate:false,lid:'miter',join:'auto',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35}
let doc=validate({...trio})
const edits=historyFor(()=>doc)
edits.begin()
doc=applyJointChoice({...doc,...panel,capStock:'wall'})
edits.remember(true)
assert.equal(doc.bevel_enabled,false)
assert.equal(doc.bevelPaused,true)
const restored=await readDesign(new Blob([JSON.stringify(savedDesign(doc))]))
assert.equal(applyJointChoice({...restored,method:'print'}).bevel_enabled,true)
assert.equal(applyJointChoice({...restored,lid:'overlay'}).bevel_enabled,true)
assert.equal(applyJointChoice({...restored,lid:'inset'}).bevel_enabled,false)
doc=edits.move().doc
assert.equal(doc.bevel_enabled,true)
doc=edits.move(true).doc
assert.deepEqual(doc,restored)
edits.remember()
assert.equal(edits.canRedo,false)
await assert.rejects(readDesign(new Blob(['{}'])))
await assert.rejects(readDesign({size:1048577}),/large/)
assert.throws(()=>validate({...trio,width:-1}))
assert.equal(restoreDesign({...trio,...panel,lid:'overlay'}).capStock,6)
const db=new Map([['hexstudio:design:v6','{']])
const store=designStorage(()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}))
assert.equal(store.load(doc),doc)
assert.match(store.save(doc,1),/restore/)
assert.equal(db.get('hexstudio:design:v6'),'{')
store.save(doc,2)
assert.deepEqual(store.load({}),doc)
const next=()=>store.revision(doc,'Test',{inch:true})
assert.equal(next().record.version,1)
store.complete(next())
assert.equal(next().record.version,1)
doc.width+=1
assert.equal(next().record.version,2)
assert.match(designStorage(()=>{throw Error()}).save(doc,2),/unavailable/)
const islands=validate({...trio,tiles:[{q:0,r:0},{q:3,r:1}]})
const disconnected=inspectDesign(islands,resolve(islands))
assert.equal(disconnected.groups,2)
assert.match(disconnected.layoutError,/Connect/)
assert.equal(checkPlacement(null,{large:[{id:2}]}).field,'machine')
assert.equal(checkPlacement({limits:{lumber:true,H:90},neededWidth:95,oversize:['C1']}).field,'boardWidth')

const variants=[{method:'print',printJoint:'deep'},{method:'cnc',solidMode:'manual'},{method:'cnc',solidMode:'cnc'},
 {...panel,sheetMode:'saw'},{...panel,sheetMode:'cnc'}]
let tested=0
for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']){
 for(const v of variants){
  const d=validate(applyJointChoice({...gallery(layout)[0],...(layout==='voronoi'?{seed:1,irregularity:45}:{}),width:layout==='voronoi'?320:130,bed_x:580,bed_y:580,minimum:64,maximum:120,...v}))
  const data=resolve(d),check=inspectDesign(d,data)
  assert.deepEqual(check.issues,[],String(layout)+' '+d.method)
  const kit=kitPlan(check.fit,data)
  assert.throws(()=>kit.verify({}),/Missing kit file/)
  assert.equal(kit.keep('99 - Reference/example.svg'),false)
  assert.equal(kitPlan(check.fit,data,{references:true}).keep('99 - Reference/example.svg'),true)
  assert.equal(kit.form,d.method==='cnc'?'solid':d.method)
  for(const file of kit.required)assert.equal(kit.keep(kit.path(file,'Test-')),true)
  const list=partsList(d,data)
  const plan=d.method==='panel'?sheetPlan(d,data,list):d.method==='print'?platePlan(d,data):null
  assert.equal(checkPlacement(v.method==='panel'?plan:null,v.method==='print'?plan:null),undefined,layout+' '+v.method+' needs more stock')
  const {frames,sources,steps}=construction(d,{...data,list},plan)
  assert.equal(list.tiles.length,d.tiles.length)
  assert.equal(list.seams.length,data.edges.length)
  const ids=frames.flatMap(f=>f.ids)
  assert.equal(ids.length,list.items.length)
  assert.deepEqual(frameAt(frames,frames.length-1).visible,new Set(list.byId.keys()))
  assert.throws(()=>frameAt(frames,-1),RangeError)
  const placed=new Set()
  for(const step of steps){
   step.added.forEach(i=>placed.add(i))
   for(const k of step.keys)assert.ok(placed.has(list.seams[k].i)&&placed.has(list.seams[k].j))
  }
  if(plan){
   for(const [id,source] of sources){
    const item=list.byId.get(id)
    assert.ok(plan.bins[source.sheet-1]&&Number.isFinite(source.x)&&Number.isFinite(source.y))
    if(list.method==='panel'){
     assert.ok(source.w>=item.w-1e-5&&source.h>=item.h-1e-5)
     assert.equal(source.netW??source.w,item.w)
     assert.equal(source.netH??source.h,item.h)
    }
   }
   assert.deepEqual(new Set(sources.keys()),new Set(ids))
   assert.throws(()=>construction(d,data,{bins:[]}),/Missing/)
  }
  tested++
 }
}
console.log('History, persistence, migration, validation and '+tested+' assembly plans passed')

globalThis.onmessage=null
let result
globalThis.postMessage=(m,transfer=[])=>{result=structuredClone(m,{transfer})}
await import('./worker.js')
for(const v of [...variants,{...panel,join:'butterfly',thickness:3},{...panel,plate:true,join:'straight'},
 {method:'print',integrated:true,width:28,minimum:16,maximum:20,numbers:false}]){
 const d=validate(applyJointChoice({...trio,...v}))
 result=null
 await onmessage({data:{mode:'assembly',d,id:5}})
 assert.ok(result?.frames,result?.error)
 const {frames,keys,objects}=result
 const physical=objects.filter(o=>o.group!==null)
 const ids=[...physical,...keys].map(o=>o.id)
 assert.equal(new Set(ids).size,ids.length)
 assert.deepEqual(new Set(ids),frameAt(frames,frames.length-1).visible)
 for(const k of keys)assert.ok(objects.some(o=>o.id===k.variant&&o.group===null))
 for(const o of objects){
  assert.ok(o.triVerts.length&&o.vertProperties.every(Number.isFinite))
  assert.ok(o.triVerts.every(i=>i<o.vertProperties.length/3))
 }
 if(v.integrated)assert.equal(keys.length,0)
}
await onmessage({data:{mode:'assembly',d:islands,id:6}})
assert.match(result.error,/Connect/)
console.log('Eight physical assembly previews, transferable meshes and rejection checks passed')
