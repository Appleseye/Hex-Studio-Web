import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {gallery} from './gallery.js'
import {unpaintedStudies} from './legacy-studies.fixture.js'
import {families} from './periodic.js'
import {resolve,restoreDesign,validate} from './model.js'
import {inspectDesign} from './checks.js'
import {partsList} from './parts.js'
import {presetWithBuild} from './editor.js'
import {snapshot} from './versions.js'
import {tabSpec,tabRoot} from './assembly.js'
import {keyDepth} from './joints.js'
import {freeField,painted,resample} from './free-field.js'

// A print preference changes the connection geometry, never the artwork.
const layouts=[undefined,'mixed','square','triangle','strip','weave',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const preset=layout==='adaptive'?unpaintedStudies()[0]:gallery(layout)[0]
 for(const small of [false,true]){
  const width=layout==='mixed'?(small?75:114):small?40:100
  const base={...preset,width,method:'print',minimum:small?12:24,maximum:small?16:60,
   tiles:preset.tiles.map(({q,r})=>({q,r}))}
  const shape=data=>data.parts.map(t=>[t.x,t.y,t.h,t.points])
  const auto=resolve({...base,integrated:true})
  for(const integrated of [true,false,'builtin']){
   const d=validate({...base,integrated})
   const data=resolve(d),{parts,edges,joint}=data,check=inspectDesign(d,data)
   const tabs=integrated==='builtin'||integrated===true&&small
   assert.deepEqual(check.issues,[])
   assert.equal(check.groups,1)
   assert.deepEqual(shape(data),shape(auto))
   assert.equal(!!joint.integrated,tabs)
   assert.equal(joint.id===8,small||tabs)
   assert.equal(parts.reduce((n,t)=>n+(t.tabs?.length??0),0),tabs?edges.length:0)
   assert.equal(partsList(check.fit,data).keys.length,tabs?0:edges.length)
   assert.equal(presetWithBuild(preset,d).integrated,integrated)
   assert.equal(restoreDesign(snapshot({doc:d}).design).integrated,integrated)
   if(tabs){
    assert.equal(keyDepth(check.fit),joint.depth)
    assert.ok(joint.depth>=6&&joint.maxDepth<=11.6)
    for(const [i,j,s] of edges){
     const a=parts[i],b=parts[j],depth=a.seamDepths[a.sides.indexOf(s)]
     assert.ok(depth+2.4<=Math.min(a.h,b.h)+1e-6)
     assert.ok(b.seamDepths.includes(depth))
    }
   }
  }
 }
}

const pair=validate({...gallery('square')[0],method:'print',integrated:'builtin',
 tiles:[{q:0,r:0},{q:1,r:0}],width:100,minimum:24,maximum:24})
assert.equal(restoreDesign({...pair,integrated:undefined}).integrated,true)
assert.equal(restoreDesign({...pair,integrated:undefined,width:30}).integrated,false)
assert.throws(()=>validate({...pair,integrated:'yes'}))
for(const method of ['cnc','panel']){
 assert.deepEqual(resolve(validate({...pair,method})),resolve(validate({...pair,method,integrated:false})))
}
for(const dims of [{width:5},{minimum:6,maximum:6}]){
 const d=validate({...pair,...dims}),data=resolve(d)
 assert.equal(inspectDesign(d,data).issues[0].code,'joint')
 assert.ok(!data.parts.some(t=>t.tabs))
}

// Inspect a real face-down STL. The first square has a tab pointing along
// +X. A larger key profile would leave the tab truncated at the neck.
globalThis.onmessage??=null
await import('./worker.js')
async function archive(d,mode){
 const saved=globalThis.postMessage
 let result
 try{
  globalThis.postMessage=r=>{result=r}
  await globalThis.onmessage({data:{mode,d,references:true}})
 }finally{globalThis.postMessage=saved}
 assert.ok(!result.error,result.error)
 return unzipSync(result.file)
}
for(const integrated of ['builtin',false]){
 const d={...pair,integrated},tabs=integrated==='builtin'
 const files=await archive(d,'kit')
 const parts='02 - Replacement parts/'
 assert.equal(!!files[parts+'butterfly-key.stl'],!tabs)
 const restored=restoreDesign(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json'])))
 assert.equal(restored.integrated,integrated)
 const bytes=files[parts+'tile-001.stl'],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const count=view.getUint32(80,true)
 assert.equal(bytes.length,84+50*count)
 let reach=0
 for(let i=0;i<count;i++)for(let j=0;j<3;j++){
  const p=84+50*i+12+12*j,x=view.getFloat32(p,true)-pair.width/2
  reach=Math.max(reach,x)
  if(x>.0001)assert(pair.minimum-view.getFloat32(p+8,true)+x*tabSpec.slope<=tabRoot(11.6)+.0001)
 }
 assert.ok(Math.abs(reach-(tabs?tabSpec.reach:0))<.0001)
 const coupon=await archive(d,'fit')
 assert.equal(strFromU8(coupon['PRINT.txt']).includes('No loose key'),tabs)
}
// The old two-pad check rejected this small square grid. Read the actual
// downloadable kit and confirm its complete tab assignment survives.
{
 const d=validate({...gallery('square')[0],method:'print',integrated:true,width:8.5,numbers:false})
 const files=await archive(d,'kit')
 const restored=restoreDesign(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json'])))
 assert.deepEqual(resolve(restored),resolve(d))
 assert.equal(resolve(restored).joint.integrated,true)
 assert(!Object.keys(files).some(name=>name.includes('butterfly-key.stl')))
 assert.equal(Object.keys(files).filter(name=>/replacement parts\/tile-\d+\.stl$/i.test(name)).length,d.tiles.length)
}
// Generate a small kit from an actual brush edit, then rebuild the geometry
// from the portable file in the archive and count the manufactured parts.
const study=unpaintedStudies()[0]
const start={...study,tiles:[{...freeField(study.relief).hit(0,0),height:35}]}
let refined=start
for(let i=0;i<4;i++)refined=resample(refined,painted(refined.relief,[[0,0]],{mode:'more',radius:2})).doc
assert(refined.tiles.some(t=>t.r>200))
assert.ok(refined.tiles.length>1&&refined.tiles.every(t=>t.height===35))
for(const integrated of ['builtin',false]){
 const doc=validate({...refined,integrated})
 const files=await archive(doc,'kit')
 const recovered=restoreDesign(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json'])))
 assert.deepEqual(resolve(recovered),resolve(doc))
 assert.equal(Object.keys(files).filter(k=>/replacement parts\/tile-\d+\.stl$/i.test(k)).length,doc.tiles.length)
 assert.equal(!!files['02 - Replacement parts/butterfly-key.stl'],!integrated)
 assert.deepEqual(resample(recovered,{...recovered.relief,paint:[]}).doc.tiles,start.tiles)
}
console.log('Butterfly preferences passed across '+layouts.length+' layouts, legacy saves, painted print kits and test fits.')
