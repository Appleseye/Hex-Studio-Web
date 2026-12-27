import assert from 'node:assert/strict'
import {sample} from './gallery.js'
import {encodePixels} from './heightmap.js'
import {imagePreview} from './image-preview.js'
import {primeSectionSamples,resolve} from './model.js'
import {boundsOf} from './section-bounds.js'

// Compare deferred integration against all planes sampled by the importer.
// Reuse the tile array across edits, including a source change while the
// affected layer is inactive, then check a cold resolve on the same design.
const plane=f=>encodePixels(Uint8Array.from({length:256},(_,i)=>f(i)%256))
const raster={w:16,h:16,pixels:plane(i=>i*13),depth:plane(i=>i*47),depthVersion:2}
const options={layout:'square',sections:true,count:16,photoMode:'flat',depthMix:1}
const base=sample('square')
const {doc}=imagePreview(base,{raster,options})
for(const [depthMix,refinePhoto,gains] of [
 [0,true,{}],[100,true,{}],[1,true,{photoGain:175}],
 [1,true,{formGain:80}],[1,true,{textureGain:130}],
 [1,true,{structureGain:160}],[50,false,{}],
 [100,true,{pixels:plane(i=>i*17)}],[0,true,{depth:plane(i=>i*3)}],
 [1,true,{structureGain:80,photoGain:225}],[0,false,{}]
]){
 const {pixels,depth,...settings}=gains
 if(pixels)doc.image.pixels=raster.pixels=pixels
 if(depth)doc.image.depth=raster.depth=depth
 const d={...doc,depthMix,refinePhoto,...settings}
 const {doc:reference,faces}=imagePreview(base,{raster,options})
 primeSectionSamples(reference,faces)
 const expected=resolve({...d,tiles:reference.tiles}).parts
 assert.deepEqual(resolve(d).parts,expected)
 assert.deepEqual(resolve(structuredClone(d)).parts,expected)
}

// A height edit can reuse XY bounds. Resizing or editing a tile address
// must invalidate them, even when the tile array stays the same length.
for(const scale of [1,1,2,2,.75]){
 const d={...doc,width:scale*doc.width,maximum:100}
 d.tiles[0].height=(d.tiles[0].height??100)+2
 const {parts}=resolve(d)
 assert.deepEqual(boundsOf(parts),boundsOf([...parts]))
}
doc.tiles[0].q+=30
const {parts}=resolve(doc)
assert.deepEqual(boundsOf(parts),boundsOf([...parts]))
