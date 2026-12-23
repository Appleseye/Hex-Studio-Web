import assert from 'node:assert/strict'
import {sectionPlan} from './section-plan.js'
import {sectionHeights,sectionExport} from './section-export.js'
import {unzipSync,strFromU8} from 'fflate'
import {kernel} from './cad.js'
import {vault} from './curved-shell.js'
import {resolve,validate} from './model.js'
import {imageDesign} from './image-design.js'
import {gallery} from './gallery.js'
import {families} from './periodic.js'
import {encodePixels} from './heightmap.js'
const layouts=['square','hex','triangle','mixed','weave','strip',...Object.keys(families),'voronoi','adaptive']
const raster={w:72,h:72,pixels:encodePixels(Uint8Array.from({length:72*72},(_,i)=>120+80*Math.sin((i%72)/6)*Math.cos(i/408)))}
const first={...gallery()[0],method:'print',bed_x:256,bed_y:256,bed_z:256,numbers:true}
function make(layout,count=400,options={}){return validate({...imageDesign(first,raster,{layout,count,sections:true}),...options})}

for(const layout of layouts){
 const d=make(layout)
 const p=sectionPlan(d,resolve(d))
 assert.equal(p.sections.flatMap(s=>s.tiles).length,d.tiles.length)
 assert.ok(p.sections.every(s=>s.w<=244.0001&&s.h<=244.0001&&s.mark&&s.sockets.length))
 assert.equal(p.sections.reduce((n,s)=>n+s.sockets.length,0),2*p.summary.keys.length)
 assert.ok(p.summary.thick>p.summary.light&&p.summary.light===p.summary.grams)
}
const square=make('square',1936)
const data=resolve(square)
const plan=sectionPlan(square,data)
assert.equal(plan.sections.length,9)
assert.equal(plan.summary.keys.length,24)
assert.ok(plan.rectangular)
for(const s of plan.sections){
 const {nx,ny,z}=sectionHeights(square,s,plan)
 for(const right of plan.sections){
  if(Math.abs(right.x-s.x-(right.w+s.w)/2)<1e-6&&Math.abs(right.y-s.y)<1e-6){
   const other=sectionHeights(square,right,plan)
   for(let i=0;i<=ny;i++)assert.ok(Math.abs(z[i*(nx+1)+nx]-other.z[i*(other.nx+1)])<1e-5)
  }
  if(Math.abs(right.y-s.y-(right.h+s.h)/2)<1e-6&&Math.abs(right.x-s.x)<1e-6){
   const other=sectionHeights(square,right,plan)
   for(let i=0;i<=nx;i++)assert.ok(Math.abs(z[ny*(nx+1)+i]-other.z[i])<1e-5)
  }
 }
}
assert.throws(()=>validate({...square,surfaceStep:0}))
assert.throws(()=>validate({...square,method:'cnc'}))
const short={...square,minimum:4}
assert.throws(()=>sectionPlan(short,resolve(short)),/height/)
const islands={...square,tiles:[square.tiles[0],square.tiles.at(-1)]}
assert.throws(()=>sectionPlan(islands,resolve(islands)),/island/)
const ties=make('square',1024,{width:209/32})
assert.equal(sectionPlan(ties,resolve(ties)).sections.length,1)
const tiny=make('square',64,{width:20,bed_x:100,bed_y:100,surfaceStep:4})
const previous=globalThis.postMessage
try{
 let result,build
 globalThis.postMessage=msg=>{result=msg}
 for(const mode of ['plates','guide','kit','fit']){
  await sectionExport({id:1,d:tiny,mode,inch:true},()=>build??=kernel())
  assert.equal(result.mode,mode)
  if(mode==='plates'){
   assert.equal(result.count,5);assert.equal(build,undefined)
   const {grams,thick}=result.summary
   await sectionExport({id:2,d:{...tiny,heavyBacking:true},mode,inch:true},()=>assert.fail())
   assert.ok(thick>grams)
   assert.equal(result.summary.grams,thick)
   continue
  }
  if(mode==='guide'){assert.equal(strFromU8(result.file.slice(0,4)),'%PDF');continue}
  const files=unzipSync(result.file)
  if(mode==='kit'){
   assert.equal(Object.keys(files).filter(f=>f.includes('section-')).length,4)
   assert.ok(files['01 - Print plates/keys.stl'])
   const doc=validate(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json'])))
   assert.deepEqual(doc.tiles,tiny.tiles)
   assert.equal(doc.refinePhoto,true)
   // Read the STL back from the kit. Every sample in the printed grid
   // must appear at the correct XY and height, including the seam rows.
   const layout=sectionPlan(doc,resolve(doc))
   for(const s of layout.sections){
    const file=files['01 - Print plates/section-'+String(s.id).padStart(2,'0')+'.stl']
    const view=new DataView(file.buffer,file.byteOffset,file.byteLength)
    const {nx,ny,z}=sectionHeights(doc,s,layout),seen=new Uint8Array(z.length)
    for(let k=84;k<file.length;k+=50){
     if(view.getFloat32(k+8,true)<=0)continue
     for(let j=k+12;j<=k+36;j+=12){
      const x=(view.getFloat32(j,true)/s.w+.5)*nx,y=(view.getFloat32(j+4,true)/s.h+.5)*ny
      if(Math.abs(x-Math.round(x))>1e-5||Math.abs(y-Math.round(y))>1e-5)continue
      const id=Math.round(x)+Math.round(y)*(nx+1)
      if(view.getFloat32(j+8,true)===z[id])seen[id]=1
     }
    }
    assert.ok(seen.every(Boolean),'STL must contain the full refined section surface')
   }
  }else assert.ok(files['joint-test.stl'])
  for(const [name,file] of Object.entries(files))if(name.endsWith('.stl')){
   const view=new DataView(file.buffer,file.byteOffset,file.byteLength)
   assert.ok(view.getUint32(80,true)>0)
   assert.equal(view.getUint32(80,true)*50+84,file.length)
  }
 }
}finally{globalThis.postMessage=previous}
for(const low of [3,9.4,12.7,24,40])for(const heavyBacking of [true,false]){
 const {bridge}=vault({section:true,face:{low},points:[[-100,-120],[100,120]]},{heavyBacking})
 assert.ok(bridge<=(heavyBacking?6:8)+1e-6)
}
console.log('Section plans across 13 layouts, matched seams, material estimates, ZIPs and fit coupons passed.')
