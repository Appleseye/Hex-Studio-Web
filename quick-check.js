// Fast feedback without a browser, a CAD engine, test images or build artifacts.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build,stop} from 'esbuild'
import {gallery} from './gallery.js'
import {resolve,validate} from './model.js'
import {inspectDesign} from './checks.js'
import {imageDesign} from './image-design.js'
import {encodePixels} from './heightmap.js'
import {platePlan} from './plates.js'
import {previewFilament} from './pla-preview.js'

const start=performance.now()
process.env.GOMAXPROCS='1'
try{
 // Leave external packages out of the temporary bundle. Follow the local
 // dependency graph, including lazy imports, without executing UI code.
 await build({entryPoints:['app.js','worker.js','build.js','browser.test.js','test.js','foundation.test.js'],
  outdir:'dist',bundle:true,format:'esm',platform:'node',packages:'external',write:false})
}finally{stop()}
const html=readFileSync('studio.html','utf8')
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
assert.equal(ids.length,new Set(ids).size,'Duplicate studio control ID')
for(const id of ['save','open','export','exportDialog','file','kit','plateNote','printMarks','enablePrintMarks','refinePLA','plaNote'])
 assert.ok(ids.includes(id),'Missing studio control '+id)

await import('./versions.test.js')
await import('./printer-library.test.js')
await import('./bed-planning.test.js')
await import('./model-samples.test.js')
await import('./orbit.test.js')
await import('./editor.test.js')
await import('./guide.test.js')
await import('./cad.test.js')
await import('./jig-scene.test.js')
await import('./grid.test.js')
await import('./print-marks.test.js')
await import('./depth-data.test.js')
await import('./subject-mask.test.js')
await import('./subject-cutout.test.js')
await import('./photo-brush.test.js')
await import('./photo-face.test.js')
await import('./photo-filter.test.js')
await import('./depth-relief.test.js')
await import('./photo-bands.test.js')
await import('./sculpted.test.js')
await import('./section-map.test.js')
await import('./rim-id.test.js')
// Exercise the actual photo-to-plate path on a tiny generated gradient.
const raster={w:8,h:8,pixels:encodePixels(Uint8Array.from({length:64},(_,i)=>4*i))}
for(const layout of ['hex','adaptive']){
 const doc=imageDesign({...gallery()[0],method:'print',integrated:true,numbers:true},raster,{layout,count:12})
 const d=validate({...doc,width:56,bed_x:256,bed_y:256,bed_z:256})
 const data=resolve(d),check=inspectDesign(d,data)
 assert.deepEqual(check.issues,[])
 assert.equal(check.groups,1)
 const {large,bins}=platePlan(d,data)
 assert.deepEqual(large,[])
 const ids=bins.flatMap(b=>b.items.map(p=>p.id))
 assert.deepEqual(ids.filter(Boolean).sort((a,b)=>a-b),data.parts.map(t=>t.i+1))
 assert.equal(ids.length,12+(data.joint.integrated?0:data.edges.length))
 const [standard,reinforced]=previewFilament(d,data,bins)
 assert.ok(standard.total>0&&reinforced.total>=standard.total)
 for(const plan of [standard,reinforced]){
  assert.equal(plan.keys>0,!data.joint.integrated)
  assert.ok(Math.abs(plan.plates.reduce((sum,n)=>sum+n,0)-plan.total)<1e-6)
 }
}
console.log('Local checks passed in '+Math.round(performance.now()-start)+' ms. Full suites run on GitHub.')
