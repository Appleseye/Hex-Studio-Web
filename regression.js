// Reference created against 23524ec. Never overwrite it during normal tests.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import {gallery} from './gallery.js'
import {families} from './periodic.js'
import {resolve,validate,connectionGroups} from './model.js'
import {sheetPlan} from './sheets.js'
import {platePlan} from './plates.js'

const stamp=value=>createHash('sha256').update(JSON.stringify(value,(_,x)=>typeof x==='number'?+x.toFixed(6):x)).digest('hex').slice(0,20)
const layouts=[undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']
const panel={method:'panel',thickness:6.35,plate:false,lid:'miter',join:'flat',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35}
const variants={print:{method:'print',printJoint:'deep'},manual:{method:'cnc',solidMode:'manual'},mill:{method:'cnc',solidMode:'cnc'},saw:{...panel,sheetMode:'saw'},router:{...panel,sheetMode:'cnc'}}
const refs={layouts:{},kits:{}}
for(const layout of layouts){
 const base={...gallery(layout)[0],...(layout==='voronoi'?{seed:1,irregularity:45}:{}),width:layout==='voronoi'?320:130,minimum:64,maximum:120}
 for(const [method,opt] of Object.entries(variants)){
  const d=validate({...base,...opt}),data=resolve(d)
  const {parts,edges,joint}=data
  const plan=d.method==='panel'?sheetPlan(d,data):method==='print'?platePlan(d,data):null
  // The old layout snapshots predate automatic socket depths. Verify
  // the new dimension separately, preserving the other comparisons.
  let profile=joint
  if(method==='print'){
   const {depth,...rest}=joint
   assert.equal(depth,16)
   profile=rest
  }
  const placement=plan?.bins.map(b=>b.items.map(i=>{
   // The plate snapshot also stores key Z. Check the new depth on
   // every key, then compare just that field at the historical Z.
   if(method==='print'&&i.id===0){
    assert.equal(i.h,joint.depth)
    return [i.id,i.x,i.y,i.w,11.6,i.shape]
   }
   return [i.id,i.x,i.y,i.w,i.h,i.shape]
  }))
  refs.layouts[(layout||'hex')+'-'+method]=[parts.length,edges.length,connectionGroups(data),stamp([parts.map(t=>[t.x,t.y,t.points,t.h,t.sides,t.tabs]),edges,profile]),stamp(placement||null)]
 }
}
globalThis.onmessage=null
let result
globalThis.postMessage=m=>{if(m.mode!=='progress')result=m}
await import('./worker.js')
for(const [method,opt] of Object.entries({...variants,blocks:{...panel,join:'butterfly',thickness:3},mini:{...variants.print,integrated:true,width:28,minimum:16,maximum:20,numbers:false}})){
 const d=validate({...gallery()[0],tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:112,minimum:62,maximum:110,name:'Baseline',...opt})
 result=null
 await onmessage({data:{id:1,mode:'kit',d,stem:'Baseline-v001',references:true,inch:method==='saw'}})
 assert.ok(result?.file,method+' '+result?.error)
 const zip=unzipSync(result.file)
 const names=Object.keys(zip).sort()
 const fingerprint=ext=>stamp(names.filter(n=>ext.test(n)).map(n=>[n,createHash('sha256').update(zip[n]).digest('hex')]))
 refs.kits[method]={files:names.length,paths:stamp(names),shapes:fingerprint(/\.(stl|dxf)$/i),lists:fingerprint(/\.csv$/i),pages:names.filter(n=>/\.pdf$/i.test(n)).map(n=>(Buffer.from(zip[n]).toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length)}
}
const target=new URL('./baseline-23524ec.json',import.meta.url)
if(process.argv.includes('--record'))writeFileSync(target,JSON.stringify(refs,null,2)+'\n',{flag:'wx'})
else{
 const expected=JSON.parse(readFileSync(target,'utf8'))
 // Preserve the historical reference. Print kits changed only their
 // flange and connector geometry. The two CNC kits gained the tooling
 // page and the new engraved STL / centerline DXF geometry.
 expected.kits.print.shapes='4770bd8cb77399c6116a'
 expected.kits.mini.shapes='13a23115a4b9ecd16703'
 expected.kits.mill.pages[0]=7
 expected.kits.router.pages[0]=11
 // Fixture setup and face-down assembly supports in each multi-tile stock kit.
 for(const method of ['manual','mill','saw','router','blocks'])expected.kits[method].pages[0]+=2
 for(const method of ['saw','router','blocks'])expected.kits[method].pages[0]++ // ring and cap fixture
 expected.kits.mill.shapes='70fadfc75061d90a17ae'
 expected.kits.router.shapes='7db20b89732492601180'
 assert.deepEqual(refs,expected)
}
console.log(Object.keys(refs.layouts).length+' geometry and placement snapshots, '+Object.keys(refs.kits).length+' exported kits matched.')
