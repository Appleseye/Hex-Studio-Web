import assert from 'node:assert/strict'
import {strFromU8,unzlibSync} from 'fflate'
import {gallery} from './gallery.js'
import {validate,resolve} from './model.js'
import {platePlan} from './plates.js'
import {guidePages} from './guide.js'
import {patternsFor} from './templates.js'
import {sizes} from './joints.js'
import {views} from './drawings.js'
import {drawingPDF} from './pdf.js'
import {shopPlan} from './aids.js'
import {benchStops,stopHeight} from './bench-stops.js'
import {sheetPlan} from './sheets.js'
import {setupFor} from './machining.js'

// Rounding to hundredths of a millimeter first loses exact inch fractions.
const print=validate({...gallery('square')[0],method:'print',integrated:'builtin',minimum:10,maximum:40,
 width:48,tiles:[{q:0,r:0,height:19.05},{q:1,r:0,height:14.2875}]})
const job=resolve(print)
const guide=inch=>guidePages({...print,inch},job,platePlan(print,job)).find(p=>p.title.startsWith('Layout')).svg
assert.match(guide(true),/>9\/16 in tall</)
assert.match(guide(false),/>14\.2875 mm tall</)
const loose={...print,integrated:false},looseJob=resolve(loose)
const plate=guidePages(loose,looseJob,platePlan(loose,looseJob)).find(p=>p.title.startsWith('Print plates'))
assert.match(plate.svg,/Amber pieces are keys/)
assert.equal(plate.svg.match(/fill="#dc9152"/g).length,looseJob.edges.length)

// A direct template request must agree with the worker's resolved job,
// including the shape of the mating pocket on each solid blank.
const solid=validate({...print,method:'cnc',solidMode:'manual',keySize:'autoIn',width:120})
const data=resolve(solid),groups=patternsFor(solid,data)
const depth=sizes[data.joint.id][1]
assert.notEqual(depth,6.2)
assert.equal(groups.find(g=>g.kind==='Butterfly key').stock,depth)
assert.deepEqual(groups,patternsFor({...solid,resolvedKey:data.joint.id},{parts:data.parts,edges:data.edges}))
for(const g of groups.filter(g=>g.kind==='Solid blank'))assert.ok(g.note.includes(depth+' mm deep'))
const single=validate({...print,method:'panel',thickness:3,plate:true,minimum:30,maximum:30,tiles:[{q:0,r:0}]})
assert.match(patternsFor(single,resolve(single)).find(g=>g.kind==='Base').note,/no pockets/)

// WinAnsi maps the range separator to 0x96. Keep SVG entities and
// Latin-1 units readable alongside it in the actual PDF text stream.
const svg='<text x="5" y="10" font-size="10">7.6–11.6 × 2 &amp; 45°</text>'
const bytes=Buffer.from(drawingPDF([svg]))
const content=strFromU8(unzlibSync(bytes.subarray(bytes.indexOf('stream\n')+7,bytes.indexOf('\nendstream'))))
assert.ok(content.includes('<372e369631312e3620d720322026203435b0> Tj'))

// Interleaved extra properties must not affect bounds, the horizontal
// perimeter or the section through a sloping facet.
const mesh={numProp:4,vertProperties:new Float32Array([
 0,0,0,99, 2,0,0,99, 2,2,0,99, 0,2,0,99, 0,0,3,99
]),triVerts:new Uint32Array([0,1,2,0,2,3,0,1,4,1,2,4])}
const view=views(mesh)
assert.deepEqual(view.bounds,[[0,2],[0,2],[0,3]])
assert.deepEqual(view.sectionBounds,[[0,2],[0,1.5]])
assert.equal(view.section.length,3)
assert.equal(view.base.length,4)
assert.throws(()=>views({...mesh,numProp:0}),/stride/)
// The workholding pages follow the same faces and IDs as the actual kit.
assert(!guidePages(print,job,platePlan(print,job)).some(p=>p.title.startsWith('Workholding')))
const hold={...gallery()[0],width:127,thickness:6.35,plate:false,lid:'miter',join:'auto',
 method:'panel',minimum:50.8,maximum:114.3,tiles:[{q:0,r:0,height:63.5},{q:1,r:0,height:114.3},{q:0,r:1,height:88.9}]}
for(const opt of [{sheetMode:'saw'},{sheetMode:'cnc'},{sheetMode:'cnc',lid:'overlay',bevel_enabled:true,bevel_width:2,bevel_height:2},
 {method:'cnc',solidMode:'manual'},{method:'cnc',solidMode:'cnc'}]){
 const d=validate({...hold,...opt}),data=resolve(d),panel=d.method==='panel',cnc=d.sheetMode==='cnc'
 const plan=panel?sheetPlan(d,data):null
 for(const inch of [false,true]){
  const pages=guidePages({...d,inch,includeAids:true},data,plan)
  const setup=pages.filter(p=>p.title.startsWith('Workholding'))
  assert.equal(setup.length,panel?3:2)
  const text=setup.map(p=>p.svg).join('')
  assert(!/NaN|undefined|Infinity/.test(text))
  assert(!new RegExp(inch?'[0-9] mm\\b':'[0-9] in\\b').test(text))
  const map=pages.filter(p=>p.title.startsWith('Layout')).map(p=>p.svg).join('')
  for(const v of ['Base',inch?'1 in':'25.4 mm',inch?'2 in':'50.8 mm'])assert(map.includes('>'+v+'<'),v)
  if(panel){
   const stop=shopPlan({...d,inch},data,patternsFor(d,data,inch),plan).list.find(j=>j.type==='bench-stop')
   assert.equal(stop.count,2)
   assert(text.includes(stop.id+'   /   Print two stops'))
   const plain=guidePages({...d,inch},data,plan).map(p=>p.svg).join('')
   assert(plain.includes('Two square scrap stops')&&!plain.includes('Print two stops'))
   if(cnc){
    assert.equal(text.includes('Bevel A first'),plan.bins.some(b=>setupFor(b).flip))
    assert(!text.includes('P001'))
   }else assert(text.includes('U-key')&&text.includes('Hand tools only'))
  }else assert(text.includes(d.solidMode==='manual'?'VIEW 02':'SOFT JAW'))
 }
}
{
 const data=resolve(single),pages=guidePages(single,data,sheetPlan(single,data))
 assert(!pages.some(p=>p.title.includes('Level the backs')))
 assert(pages.some(p=>p.svg.includes('TRANSFER THE END LINES')))
 const t=data.parts[0],pair=benchStops(t,60,single)
 assert.equal(benchStops(t,stopHeight,single),null)
 assert.equal(benchStops({...t,sides:[0]},12,hold),null)
 assert.equal(benchStops({...t,points:t.points.map(p=>p.map(x=>x*.05))},60,single),null)
 assert(Math.abs(pair[0].dx*pair[1].dy-pair[1].dx*pair[0].dy)>.5)
 for(const s of pair){
  const [x,y]=t.points[s.i]
  for(const [j,[u,v]] of s.shape.entries()){
   const inward=(v-y)*s.dx-(u-x)*s.dy
   assert(j<2?Math.abs(inward)<1e-6:inward<0)
  }
 }
}
console.log('Guide heights, key templates, PDF punctuation, drawing sections and workholding passed.')
