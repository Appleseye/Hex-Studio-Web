import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {imageOf,encodePixels} from './heightmap.js'
import {imageDesign} from './image-design.js'
import {key,resolve,validate,neighborOffsets,primeSectionSamples} from './model.js'
import {families} from './periodic.js'
import {densityStroke} from './relief-design.js'
import {designJSON} from './settings.js'
import {readDesign} from './storage.js'
import {cropToSubject,printSubject,restoreBackground,filterSubject,addTiles,eraseTiles} from './subject-cutout.js'
import {imagePreview} from './image-preview.js'
import {historyFor} from './editor.js'
import {reuseField,packField} from './free-field.js'

const w=48,h=48
const plane=f=>encodePixels(Uint8Array.from({length:w*h},(_,i)=>f(i%w,Math.floor(i/w))))
const raster={w,h,pixels:plane((x,y)=>x+y),mask:plane(x=>x<w/2?255:0)}
const current=gallery()[0]
const layouts=['hex','square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const src=imageDesign(current,raster,{layout,count:25,background:20,subjectLift:10})
 const original=designJSON(src)
 const {doc,removed,loose}=cropToSubject(src)
 assert.equal(designJSON(src),original)
 assert.ok(removed>0&&removed<src.tiles.length,layout)
 assert.equal(doc.tiles.length+removed,src.tiles.length,layout)
 assert.equal(loose,0,layout)
 const before=resolve(src),after=resolve(doc)
 assert.ok(after.parts.every(t=>t.x<=doc.width*.5),layout)
 const ids=new Set(after.parts.map(key))
 assert.deepEqual(doc.tiles,src.tiles.filter(t=>ids.has(key(t))),layout)
 assert.deepEqual(after.parts.map(t=>t.h),before.parts.filter(t=>ids.has(key(t))).map(t=>t.h),layout)
 assert.deepEqual(imageOf(doc),imageOf(src))
 assert.deepEqual(await readDesign(new Blob([designJSON(doc)])),doc)
 for(const tile of doc.tiles)assert.ok(neighborOffsets(doc,tile).some(o=>o&&ids.has(key({q:tile.q+o[0],r:tile.r+o[1]}))),layout)
 assert.deepEqual(cropToSubject(doc),{doc,removed:0,loose:0},layout)
 const reversible=printSubject(src).doc
 assert.deepEqual(reversible.tiles,doc.tiles,layout)
 assert.deepEqual(restoreBackground(await readDesign(new Blob([designJSON(reversible)]))),src,layout)
 const {doc:full,faces}=imagePreview(current,{raster,options:{layout,count:25,subjectOnly:true}})
 assert.deepEqual(filterSubject(full,faces.cut.flags).tiles,reversible.tiles,layout)
 assert.equal(faces.cut.count,reversible.tiles.length)
}
assert.ok(cropToSubject(current).error)
const square=imageDesign(current,{...raster,mask:plane(()=>255)},{layout:'square',count:16})
assert.deepEqual(cropToSubject(square),{doc:square,removed:0,loose:0})
assert.ok(cropToSubject({...square,tiles:[]}).error)
assert.ok(cropToSubject({...square,image:{...square.image,mask:plane(()=>0)}}).error)
assert.ok(imagePreview(current,{raster:{...raster,mask:plane(()=>0)},options:{count:25,subjectOnly:true}}).faces.cut.error)
assert.deepEqual(printSubject(square).doc.omitted,[])
assert.throws(()=>validate({...square,omitted:[[0,square.tiles[0]]]}))
assert.throws(()=>validate({...square,omitted:[[17,{q:100,r:0}]]}))
assert.throws(()=>validate({...square,omitted:[[2,{q:100,r:0}],[1,{q:101,r:0}]]}))
assert.throws(()=>validate({...current,omitted:[]}))
{
 const {doc:full,faces}=imagePreview(current,{raster,options:{count:1024,layout:'square',sections:true,subjectOnly:true}})
 assert.ok(faces.owner)
 const cut=filterSubject(full,faces.cut.flags)
 assert.equal(cut.tiles.length,512)
 assert.deepEqual(cut,printSubject(full).doc)
 primeSectionSamples(cut,faces)
 assert.deepEqual(resolve(cut).parts.map(t=>t.h),resolve(structuredClone(cut)).parts.map(t=>t.h))
 const [i,hidden]=cut.omitted[0]
 hidden.height=27
 const erased=new Set(cut.tiles.filter((_,j)=>j%3===0).map(key))
 const smaller=eraseTiles(cut,erased)
 assert.deepEqual(restoreBackground(validate(smaller)).tiles,full.tiles.filter(t=>!erased.has(key(t))))
 const {doc:restored,added}=addTiles(cut,[hidden,{q:120,r:120}],full.tiles.length)
 assert.equal(added,1)
 assert.equal(restored.tiles.find(t=>key(t)===key(full.tiles[i])).height,27)
 assert.deepEqual(restoreBackground(validate(restored)),full)
}
// A diagonal touch doesn't keep an island. Check that the largest group
// wins even if it starts later and that custom heights stay on the same tiles.
const isolated={q:-1,r:-1},attached=[{q:0,r:0,height:45},{q:1,r:0}]
const disconnected={...square,tiles:[isolated,...attached]}
const result=cropToSubject(disconnected)
assert.equal(result.loose,1)
assert.equal(result.removed,1)
assert.deepEqual(result.doc.tiles,attached)
assert.equal(resolve(result.doc).parts[0].h,45)
assert.deepEqual(cropToSubject({...square,tiles:[isolated,attached[0]]}).doc.tiles,[isolated])
const half=imageDesign(current,raster,{layout:'square',count:1})
assert.equal(cropToSubject(half).removed,0)

const adaptive=imageDesign(current,raster,{layout:'adaptive',count:25})
const painted=densityStroke(adaptive,[[0,0]],{mode:'more',radius:2,strength:3},false).doc
const masked=densityStroke(printSubject(adaptive).doc,[[0,0]],{mode:'more',radius:2,strength:3},false).doc
assert.deepEqual(validate(masked),printSubject(painted).doc)
assert.deepEqual(restoreBackground(masked),painted)
assert.ok(painted.relief.base)
const trimmed=cropToSubject(painted).doc
assert.ok(painted.relief.base)
assert.equal(trimmed.relief.base,undefined)
assert.deepEqual(trimmed.relief.paint,painted.relief.paint)
assert.deepEqual(imageOf(trimmed),imageOf(painted))
assert.deepEqual(validate(trimmed),trimmed)
// Fresh section designs can exceed the original tile cap. A neighborhood
// edit, undo or trim must reproduce every edge of a cold file import.
{
 let doc=imageDesign(current,raster,{layout:'adaptive',count:2116,sections:true})
 const history=historyFor(()=>({doc}))
 const edit=()=>densityStroke(doc,[[-12,-4],[-11,-3]],{mode:'more',radius:2,strength:3},false).doc
 const pack=d=>packField(d.relief,d.tiles)
 const check=async()=>{
  const fresh=await readDesign(new Blob([designJSON(doc)]))
  assert.deepEqual(doc,fresh)
  assert.deepEqual(pack(doc),pack(fresh))
 }
 const initial=pack(doc)
 history.begin();history.remember(false,'density')
 doc=edit()
 assert.ok(doc.tiles.length>2116)
 await check()
 history.begin();history.remember(false,'density')
 doc=edit()
 assert.ok(doc.tiles.some(t=>t.r>200))
 await check()
 for(const reverse of [false,false,true,true]){
  const back=history.move(reverse).doc.doc
  reuseField(back.relief,doc.relief)
  doc=back
  if(!history.canUndo)assert.deepEqual(pack(doc),initial)
 }
 const trimmed=cropToSubject(doc)
 assert.ok(trimmed.removed>0)
 doc=trimmed.doc
 assert.equal(doc.relief.base,undefined)
 await check()
}
console.log('Subject trimming passed on '+layouts.length+' layouts, islands, custom heights and painted density.')
