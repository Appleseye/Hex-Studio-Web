import {loadCAD} from './step.js'
import {importSTEP,measureVolume} from 'replicad'
import {resolve,validate} from './model.js'
import {sheetPlan} from './sheets.js'
import {fitFork,panelID} from './fabrication.js'
import {partsForCAM,keyPart} from './cam.js'
import {nestPose} from './machining.js'
import {kernel} from './cad.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import * as T from 'three'
await loadCAD()
const build=await kernel()
// Re-import the actual two release STEP files. Derive the exploded views
// by undoing the same stock placements that the CNC exporter wrote.
const demo={}
globalThis.onmessage=null
let result
globalThis.postMessage=data=>result=data
await import('./worker.js')
for(const name of ['Miter','Bevel']){
 const doc=validate({
  schema_version:1,minimum:60,maximum:105,pattern:'Level',angle:0,wavelength:310,phase:0,crown_q:0,crown_r:0,
  step:0,palette:'Oxblood',fluted:false,bed_x:220,bed_y:220,bed_z:250,name:'Triptych',method:'panel',sheetMode:'cnc',bit:6,plate:false,join:'auto',
  lid:name==='Miter'?'miter':'overlay',thickness:9,capStock:'wall',width:120,stockForm:'board',
  boardLength:940,boardWidth:390,numbers:true,bevel_enabled:true,bevel_width:1.5,bevel_height:1.5,
  tiles:[{q:0,r:0,height:60},{q:1,r:0,height:83},{q:0,r:1,height:105}]
 }),data=resolve(doc),d=fitFork(doc,data.parts,data.edges)
 const plan=sheetPlan(d,data),bin=plan.bins[0]
 assert.equal(plan.bins.length,1)
 await globalThis.onmessage({data:{d:doc,mode:'kit',stem:'Triptych-'+name+'-v001'}})
 if(result.error)throw new Error(result.error)
 const files=unzipSync(result.file)
 const pick=end=>Object.entries(files).filter(([k])=>k.endsWith(end))[0][1]
 fs.writeFileSync('dist/cnc/Triptych-'+name+'.pdf',pick('Build guide.pdf'))
 const body=await importSTEP(new Blob([pick('sheet-001-B-finish.step')]))
 const {vertices,triangles}=body.mesh({tolerance:.025,angularTolerance:.17})
 const totals=measureVolume(body)
 body.delete()
 const cam=new Map(),out=[]
 for(const t of data.parts){
  const mesh=build(d,t)
  for(const item of partsForCAM(d,t,mesh))cam.set(item.wall?item.name:'C'+(t.i+1),{t,item})
 }
 d.plan.forEach(({i,a},j)=>cam.set('K'+(j+1),{t:data.parts[i],item:keyPart(d),a}))
 const mat=moves=>{const result=new T.Matrix4();for(const [op,...args] of moves){
   const m=new T.Matrix4()
   if(op==='rotate')m.makeRotationAxis(new T.Vector3(...(args[2]||[0,0,1])),args[0]*Math.PI/180)
   else m.makeTranslation(...args)
   result.premultiply(m)
  }return result}
 let count=0
 for(const p of bin.items){
  const {t,item,a}=cam.get(p.id)
  const vals=[],bottom=bin.boardH-p.y-p.h
  for(let k=0;k<triangles.length;k+=3){
   const v=triangles[k]*3
   if(vertices[v]<p.x-.001||vertices[v]>p.x+p.w+.001||vertices[v+1]<bottom-.001||vertices[v+1]>bottom+p.h+.001)continue
   for(let j=0;j<3;j++)for(let c=0;c<3;c++)vals.push(+vertices[triangles[k+j]*3+c].toFixed(5))
  }
  count+=vals.length/3
  if(!vals.length)throw Error('missing '+p.id)
  const m=mat(nestPose(p,item,bin,'B')).invert()
  if(a)m.premultiply(mat([['translate',0,0,-p.stock/2],['rotate',90,[0,0,0],[1,0,0]],['rotate',a.angle],['translate',a.x,a.y,0]]))
  m.premultiply(mat([['translate',t.x,t.y,0]]))
  out.push({id:p.id,kind:p.kind,slot:!!item.slotFace,group:t.i,pos:vals,transform:m.toArray(),offset:item.wall?[item.path[0][0]+item.path[1][0],item.path[0][1]+item.path[1][1],0]:[0,0,1]})
 }
 if(count!==triangles.length)throw Error('incomplete import')
 const {i,j,a,b}=d.plan[0]
 demo[name]={parts:out,pair:[panelID(i+1,a.side+1),panelID(j+1,b.side+1),'K1'],angle:a.angle}
 assert.equal(out.length,24)
 assert(totals>0)
 console.log(name+' cap sample · '+out.length+' finished parts · '+count/3+' triangles read from STEP')
}
const path='dist/cnc/index.html'
const html=fs.readFileSync(path,'utf8').replace('##DATA##',()=>JSON.stringify(demo).replaceAll('<','\\u003c'))
 .replace('##FONT##','../display.woff2')
fs.writeFileSync(path,html)
