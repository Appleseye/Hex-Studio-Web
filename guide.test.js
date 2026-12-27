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
console.log('Guide heights, automatic key templates, PDF punctuation and drawing sections passed.')
