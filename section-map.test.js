import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {resolve,validate} from './model.js'
import {imageDesign} from './image-design.js'
import {sectionPlan} from './section-plan.js'
import {sectionHeights,sectionExport,clearSectionPlan} from './section-export.js'
import {printSignature} from './section-config.js'
import {sectionDiagram,sectionInfo,sectionLift,sectionWarning,liftSections} from './section-map.js'
import {encodePixels} from './heightmap.js'

const raster={w:12,h:12,pixels:encodePixels(new Uint8Array(144).fill(0))}
const seed={...gallery()[0],method:'print',bed_x:110,bed_y:110,bed_z:100}
const doc=imageDesign(seed,raster,{layout:'square',count:64,sections:true,size:[160,160]})
const first=validate({...doc,minimum:5,maximum:24,curvature:0,bevel_enabled:false})
const plan=d=>sectionPlan(d,resolve(d),{review:true}).summary
const multi=plan(first)
assert.equal(multi.sections.length,4)
assert.equal(multi.sections.reduce((n,s)=>n+s.tileCount,0),64)
assert.ok(multi.issue)
assert.ok(multi.keys.length>=4)
assert.ok(multi.lowSections.length>0)
// Compare the square-grid shortcut with matching every edge by position.
// Keep a through-hole near a seam and reverse the tile order so either
// side of an interior edge can have the lower index.
for(const tiles of [first.tiles,first.tiles.filter(t=>t.q!==-2||t.r!==-2).reverse()]){
 const d={...first,tiles,minimum:14}
 const data=resolve(d),edges=data.edges.map(([i,j])=>[i,j])
 const direct=sectionPlan(d,data).summary
 assert.deepEqual(direct,sectionPlan(d,{...data,edges}).summary)
 if(tiles!==first.tiles)assert.ok(direct.sections.some(s=>s.loops.length===2))
}
assert.match(sectionWarning(multi,true),/key pockets/)
assert.doesNotMatch(sectionWarning(multi,true),/mm/)
assert.match(sectionWarning(multi,false),/ mm /)
assert.match(sectionInfo(multi,1,true),/in · 16 tiles/)
assert.match(sectionInfo(multi,1,false),/keys to/)
const front=sectionDiagram(multi,false),back=sectionDiagram(multi,true)
assert.equal(front.match(/<path /g).length,4)
assert.equal(back.match(/<path /g).length,4)
assert.equal(back.match(/<use /g).length,multi.keys.length)
assert.ok(!front.includes('<use '))
for(const k of multi.keys){
 assert.ok(back.includes('translate('+k.x+' '+k.y+') rotate('+k.angle+')'))
}
assert.ok(back.includes('class="alert"'))
assert.ok(!front.includes('NaN')&&!back.includes('NaN'))
for(const inch of [true,false]){
 const d=structuredClone(first)
 d.tiles[0].height=4
 const summary=plan(d),delta=sectionLift(d,summary,inch)
 assert.ok(delta.lift>=summary.heightLift)
 assert.match(delta.label,inch?/ in$/:/ mm$/)
 liftSections(d,delta.lift)
 assert.ok(Math.abs((d.maximum-d.minimum)-(first.maximum-first.minimum))<1e-8)
 assert.ok(Math.abs(d.tiles[0].height-4-delta.lift)<1e-8)
 assert.ok(!plan(validate(d)).issue)
 assert.equal(sectionLift({...first,maximum:first.bed_z},multi,inch),undefined)
}
const one=plan({...first,width:10})
assert.equal(one.sections.length,1)
assert.equal(one.keys.length,0)
assert.ok(!one.issue)
assert.equal(sectionWarning(one,true),'')
assert.doesNotMatch(sectionInfo(one,1,false),/key/)
const sculpted=imageDesign(seed,raster,{layout:'square',count:64,photoMode:'sculpted',sections:true,size:[160,160]})
sculpted.minimum=5
const low=plan(sculpted)
assert.ok(low.heightLift>multi.heightLift,'The bevel must be included in the lift')
liftSections(sculpted,sectionLift(sculpted,low,true).lift)
assert.ok(!plan(validate(sculpted)).issue)
// A cached section review should release all preview faces. The printed
// surface still needs to be byte-for-byte identical, including a pin.
const shaded=structuredClone(sculpted)
shaded.image.pixels=encodePixels(Uint8Array.from({length:144},(_,i)=>i*11%256))
shaded.tiles[1].height=18
const result=sectionPlan(shaded,resolve(shaded))
for(const s of result.sections){
 const expected=sectionHeights(shaded,s,result)
 for(const t of s.tiles)t.face=undefined
 assert.deepEqual(sectionHeights(shaded,s,result),expected)
}
const appearance={...shaded,name:'Recolored',palette:'Silver',heavyBacking:true}
assert.equal(printSignature(appearance),printSignature(shaded))
for(const change of [{minimum:10},{bed_x:175},{numbers:!shaded.numbers},{surfaceStep:4},{image:sculpted.image}]){
 assert.notEqual(printSignature({...shaded,...change}),printSignature(shaded))
}
const original=globalThis.postMessage
try{
 let answer
 globalThis.postMessage=msg=>{answer=msg}
 for(const [id,d] of [shaded,appearance,{...appearance,bed_x:175}].entries()){
  await sectionExport({d,id,mode:'plates'},()=>assert.fail())
  const expected=plan(d)
  assert.equal(answer.id,id)
  assert.equal(answer.summary.grams,expected.grams)
  assert.deepEqual(answer.summary.sections,expected.sections)
 }
}finally{
 clearSectionPlan()
 if(original===undefined)delete globalThis.postMessage
 else globalThis.postMessage=original
}
const pinned={height:10}
const adaptive={minimum:6,maximum:12,tiles:[pinned,{height:null}],relief:{base:{tiles:[pinned,{height:13}]}}}
liftSections(adaptive,2)
assert.equal(adaptive.tiles[0].height,12)
assert.equal(adaptive.tiles[1].height,null)
assert.equal(adaptive.relief.base.tiles[1].height,15)
console.log('Section map, key locations, printer limits and reversible height corrections passed.')
