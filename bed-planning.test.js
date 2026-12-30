import assert from 'node:assert/strict'
import {checkPrintMesh,margin,platePlan,plateSTL} from './plates.js'
import {binary} from './cad.js'
import {sectionPlan} from './section-plan.js'
import {shopPlan} from './aids.js'
import {gallery} from './gallery.js'
import {encodePixels} from './heightmap.js'
import {imageDesign} from './image-design.js'
import {resolve,validate,restoreDesign} from './model.js'
import {designJSON} from './settings.js'
import {presetWithBuild} from './editor.js'

const plain={bed_x:256,bed_y:256,bed_z:250}
const printer={id:'bbl-p1s',name:'Bambu Lab P1S',version:'1111111111111111',x:256,y:256,z:250,area:[220,256]}
const restricted={...plain,printer}
const custom={...restricted,bedMargin:10}
const saved=restoreDesign(JSON.parse(designJSON({...gallery()[0],...custom})))
assert.deepEqual(saved.printer,printer)
assert.equal(saved.bedMargin,10)
assert.deepEqual(validate(presetWithBuild(gallery('square')[0],saved)).printer,printer)
for(const changes of [{bed_x:210},{bedMargin:26},{bedMargin:-1},{printer:{...printer,name:'<img>'}},
 {printer:{...printer,area:[300,256]}},{printer:{...printer,url:'example'}}])
 assert.throws(()=>restoreDesign({...saved,...changes}),/Invalid Hex/)
function rectangles(w,h,n=1,z=12){
 const points=[[0,0],[w,0],[w,h],[0,h]]
 return {parts:Array.from({length:n},(_,i)=>({i,h:z,points})),edges:[]}
}

// A profile can change the printable area while all three bed dimensions
// stay the same. Test both packing strategies at their inclusive limits.
assert.equal(margin,6)
for(const n of [1,65]){
 assert.equal(platePlan(plain,rectangles(244,244,n)).bins.length,n)
 assert.equal(platePlan(restricted,rectangles(208,244,n)).bins.length,n)
 assert.equal(platePlan(restricted,rectangles(208.01,244,n)).large.length,n)
 assert.equal(platePlan(custom,rectangles(200,236,n,250)).bins.length,n)
 assert.equal(platePlan(custom,rectangles(200,236.01,n)).large.length,n)
 assert.equal(platePlan(custom,rectangles(200,236,n,250.01)).large.length,n)
}
assert.equal(platePlan({...plain,bedMargin:0},rectangles(256,256)).bins.length,1)
const keyed={...rectangles(20,20,2),edges:[[0,1]],joint:{depth:251}}
assert.throws(()=>platePlan(custom,keyed),/loose key/)
const tiny={...plain,printer:{...printer,area:[60,60]},bedMargin:25}
assert.throws(()=>platePlan(tiny,{...rectangles(9,9,2),edges:[[0,1]]}),/loose key/)

// Center the actual occupied bounds, even if the last row is partial.
const part=rectangles(98,98,3),{bins}=platePlan(custom,part)
assert.equal(bins.length,1)
const mesh={numProp:3,vertProperties:[0,0,0,98,0,12,98,98,12,0,98,0],triVerts:[0,1,2,0,2,3]}
const tiles=part.parts.map(()=>binary(mesh,12))
const stl=plateSTL(bins[0],tiles,null,custom)
assert.throws(()=>plateSTL(bins[0],tiles,null,tiny),/generated plate/)
const bytes=new DataView(stl.buffer)
for(const [axis,max] of [100,118].entries()){
 const coords=[]
 for(let i=96;i<stl.length;i+=50)for(let j=0;j<36;j+=12)coords.push(bytes.getFloat32(i+j+4*axis,true))
 assert.ok(Math.max(...coords)<=max+.0001)
 assert.ok(Math.abs(Math.min(...coords)+Math.max(...coords))<.0001)
}
const coupon={numProp:4,vertProperties:[-104,0,0,999,104,244,32,999]}
assert.deepEqual(checkPrintMesh(restricted,coupon,'The joint test'),[208,244,32])
assert.throws(()=>checkPrintMesh(custom,coupon,'The joint test'),/joint test/)

// The same 224 mm square needs a seam in the restricted direction.
const raster={w:8,h:8,pixels:encodePixels(new Uint8Array(64).fill(125))}
const doc=imageDesign({...gallery()[0],...plain,method:'print'},raster,{layout:'square',count:64,size:[224,224],sections:true})
const data=resolve(doc)
assert.equal(sectionPlan(doc,data).sections.length,1)
const split=sectionPlan({...doc,...custom},data)
assert.equal(split.sections.length,2)
assert.ok(split.sections.every(s=>s.w<=200&&s.h<=236))
assert.equal(split.keyCols,Math.floor(200/13))
assert.equal(split.keyCapacity,split.keyCols*Math.floor(236/9))
assert.equal(split.summary.keyPlates,1)
const single={...doc,...tiny,tiles:doc.tiles.slice(0,1),width:9}
assert.equal(sectionPlan(single,resolve(single)).summary.keyPlates,0)

// A wide gauge rotates into the usable depth, then drops out if neither
// orientation fits. Its registration points stay in the same local frame.
const wall={kind:'Slotted wall',stock:6,setup:[],ids:['W1'],outline:[[0,0],[215,0],[215,8],[220,8],[220,0],[440,0],[440,40],[0,40]]}
const jigs=d=>shopPlan({...d,method:'panel'},{parts:[],edges:[]},[wall])
const original=jigs(plain).list[0],rotated=jigs(custom).list[0]
assert.equal(original.rotate,false)
assert.equal(rotated.rotate,true)
assert.deepEqual(rotated.targets,original.targets)
assert.equal(jigs({...restricted,bedMargin:16}).list.length,0)
console.log('Printer margins, centered plates, section limits, joint tests and jig rotation passed.')
