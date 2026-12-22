import assert from 'node:assert/strict'
import {subjectMask} from './subject-mask.js'
import {encodePixels} from './heightmap.js'

function crop(w,h,light,near){
 const plane=read=>encodePixels(Uint8Array.from({length:w*h},(_,i)=>read(i%w,Math.floor(i/w))))
 return {w,h,pixels:plane(light),depth:near&&plane(near)}
}

// Two dark subjects at the same depth against a much brighter background.
// A manual selection must respect connected components and image borders.
const front=(x,y)=>x<3&&y>0||x===7&&y===1
const photo=crop(8,5,(x,y)=>front(x,y)?20:235,(x,y)=>front(x,y)?200:30)
const main=subjectMask(photo)
assert.equal(main.filter(Boolean).length,12)
assert.equal(main[8],255)
assert.equal(main[15],0)
const picked=subjectMask(photo,{x:1,y:.3})
assert.equal(picked.filter(Boolean).length,1)
assert.equal(picked[15],255)
assert.deepEqual(subjectMask(photo,{x:0,y:1}),main)

// Touching layers should separate when the user picks a distinct depth.
const layers=x=>x<4?5:x<8?153:192
const seam=subjectMask(crop(12,4,layers,layers),{x:.55,y:.5})
assert.equal(seam[1],0)
assert.equal(seam[5],255)
assert.equal(seam[10],0)
assert.ok(seam[7]>127&&seam[7]<255&&seam[7]+seam[8]===255)

// Flat depth falls back to the border tone for both light and dark artwork.
for(const dark of [true,false]){
 const image=crop(5,5,(x,y)=>((x===2&&y===2)===dark)?0:255,()=>127)
 assert.equal(subjectMask(image)[12],255)
 assert.equal(subjectMask({...image,depth:undefined})[0],0)
}
assert.deepEqual(subjectMask(crop(1,1,()=>97,()=>25)),Uint8Array.of(255))
console.log('Subject selection passed on separate and touching depth layers, edge picks and flat images.')
