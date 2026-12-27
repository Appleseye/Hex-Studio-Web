// Optional, bounded CPU check of a dense height-slider edit. No WebGL,
// browser, inference, disk writes or CAD engine. Keep it out of CI gates.
import {sample} from './gallery.js'
import {imageDesign} from './image-design.js'
import {resolve} from './model.js'
import {mosaicPreview} from './mosaic-preview.js'
import {boundsOf} from './section-bounds.js'
import {encodePixels} from './heightmap.js'
import {setTimeout as pause} from 'node:timers/promises'

const raster={w:128,h:128,pixels:encodePixels(Uint8Array.from({length:128*128},(_,i)=>i%211))}
const doc=imageDesign({...sample('square'),method:'print'},raster,
 {layout:'square',count:4096,sections:true,photoMode:'sculpted'})
doc.width=7
const preview=mosaicPreview(),geometry=preview.update(doc,resolve(doc))
const timings=[]
for(let i=0;i<12;i++){
 const d={...doc,maximum:45+i}
 const start=performance.now()
 const data=resolve(d)
 boundsOf(data.parts)
 const middle=performance.now()
 preview.update(d,data)
 const end=performance.now()
 if(i>=4)timings.push({model:middle-start,mesh:end-middle,total:end-start})
 await pause(40)
}
function median(key){
 const values=timings.map(row=>row[key]).sort((a,b)=>a-b)
 return +((values[3]+values[4])/2).toFixed(1)
}
console.log({tiles:doc.tiles.length,vertices:geometry.attributes.position.count,
 modelMs:median('model'),meshMs:median('mesh'),totalMs:median('total')})
geometry.dispose()
