import './test-errors.js'
import assert from 'node:assert/strict'
import {screenCell} from './grid.js'
import {gridBounds,panelKeys,previewGeometry} from './scene.js'
import {Matrix4,Vector3} from 'three'
import {edgeFactor,testPair,xy,key as tileKey,meshKey,miniPrint,minWidth} from './model.js'
import {material,report,filamentPlan} from './filament.js'
import {previewFilament,previewSamples} from './pla-preview.js'
import {printEnvelope,tabSpec,tabRoot} from './assembly.js'
for(const study of Object.values(studies)){
 for(const tile of study.tiles){
  for(const unit of [18.5,48,112]){
   const [x,y]=xy(tile,unit)
   assert.equal(tileKey(screenCell(x,-y,unit)),tileKey(tile),'Touch must hit the painted tile')
  }
 }
}
import {gallery,sample,studies} from './gallery.js'
import {validate,resolve,patterns} from './model.js'
import {kernel,binary} from './cad.js'
import {views,drawing,assembly} from './drawings.js'
import {checkEngraving} from './test-engraving.js'

function checkDrawing(mesh,t,d){
 const {top,base,section,bounds}=views(mesh)
 assert(top.length&&base.length&&section.length)
 assert(Math.abs(bounds[2][1]-(t?.h??keyDepth(d)))<.001)
 const {svg,dxf}=drawing('test',mesh,t?.points||build.keyPath(d),1,d,t)
 assert(!/NaN|undefined|Infinity/.test(svg+dxf))
 if(!t)assert(svg.includes('Socket clearance / 0.05 mm per side'))
 assert(dxf.includes('LWPOLYLINE')&&dxf.includes('$INSUNITS'))
}
import {heightLevels} from './model.js'
const stepped={...studies.Vortex,minimum:30,maximum:150,step:0,levels:7,pattern:'Staircase',tiles:Array.from({length:25},(_,q)=>({q,r:0}))}
assert.deepEqual(heightLevels(stepped),[30,50,70,90,110,130,150])
for(let levels=2;levels<=24;levels++){
 const doc=validate({...stepped,levels})
 const hs=resolve(doc).parts.map(t=>t.h)
 assert.equal(hs[0],150)
 assert.equal(hs.at(-1),30)
 assert.equal(new Set(hs).size,levels)
 assert(hs.every(h=>heightLevels(doc).includes(h)))
}
assert.equal(resolve({...stepped,tiles:[{q:0,r:0,height:47}]}).parts[0].h,47)
assert.equal(resolve({...stepped,levels:undefined,step:17}).parts[0].h,149)
assert.throws(()=>validate({...stepped,levels:25}))
assert.throws(()=>validate({...stepped,levels:2.5}))
{
 const d=validate({...stepped,method:'panel',minimum:50.8,maximum:101.6,levels:undefined,increment:6.35})
 const expected=Array.from({length:9},(_,i)=>+(50.8+i*6.35).toFixed(4))
 assert.deepEqual(heightLevels(d),expected)
 assert.deepEqual(resolve(d).parts.map(t=>t.h),resolve({...d,increment:undefined,levels:9}).parts.map(t=>t.h))
 const partial={...d,maximum:100}
 assert.deepEqual(heightLevels(partial),expected.slice(0,-1))
 assert.equal(resolve(partial).parts[0].h,95.25)
 assert.equal(resolve(partial).parts[3].h,95.25)
 assert.deepEqual(heightLevels({...d,maximum:50.8}),[50.8])
 assert.equal(resolve({...d,tiles:[{q:0,r:0,height:53}]}).parts[0].h,53)
 assert.equal(heightLevels({...d,increment:1.5875}).length,33)
 for(const increment of [0,-1,Infinity,.001,601])assert.throws(()=>validate({...d,increment}))
 assert.throws(()=>validate({...d,levels:7}))
 assert.throws(()=>validate({...d,step:1}))
}
import {checkAids} from './test-aids.js'
import './test-boards.js'
const build=await kernel()
checkAids(build)
function closed(mesh){
 const {triVerts:idx,vertProperties:p}=mesh
 assert(p.length&&idx.length)
 const edges=new Set()
 for(let i=0;i<idx.length;i+=3){
  for(let j=0;j<3;j++){
   const a=idx[i+j],b=idx[i+(j+1)%3]
   assert.notEqual(a,b)
   if(!edges.delete(b+':'+a)){
    assert(!edges.has(a+':'+b))
    edges.add(a+':'+b)
   }
  }
 }
 assert.equal(edges.size,0)
}
const key=build(null)
closed(key)
checkDrawing(key)
for(const [k,n] of [16.1,8.226,11.6].entries()){
 const vals=key.vertProperties.filter((v,i)=>i%3===k)
 assert(Math.abs(Math.max(...vals)-Math.min(...vals)-n)<.001)
}
for(const study of Object.values(studies)){
 const {parts,edges}=resolve(validate(study))
 const sheet=assembly({...study,name:'A & <B>'},parts,edges.length)
 assert(sheet.includes('A &amp; &lt;B&gt;'))
 assert(!/NaN|Infinity|undefined/.test(sheet))
 assert(sheet.includes(parts.length+' TILES'))
 assert.equal(edges.length*2,parts.reduce((n,t)=>n+t.sides.length,0))
 for(const t of parts){
  const mesh=build(study,t)
  checkDrawing(mesh,t,study)
  closed(mesh)
  assert.equal(binary(mesh,t.h).length,84+50*mesh.triVerts.length/3)
 }
 for(const pattern of patterns)assert(resolve({...study,pattern}).parts.every(t=>t.h>=study.minimum&&t.h<=study.maximum))
}
const d=studies.Vortex
for(const bevel_width of [0,.01,.37,1.99,2]){
 for(const bevel_height of [.2,1.13,2]){
  const doc={...d,bevel_width,bevel_height}
  const t=resolve(doc).parts[0]
  const fast=previewGeometry(doc,t.h)
  for(const points of [fast.attributes.position.array,build(doc,t).vertProperties]){
   let shoulder=0,topRadius=0
   for(let i=0;i<points.length;i+=3){
    const radius=Math.hypot(points[i],points[i+1]),z=points[i+2]
    if(Math.abs(radius-doc.width/Math.sqrt(3))<.0001)shoulder=Math.max(shoulder,z)
    if(Math.abs(z-t.h)<.0001)topRadius=Math.max(radius,topRadius)
   }
   assert(Math.abs(shoulder-(t.h-(bevel_width?bevel_height:0)))<.0001)
   assert(Math.abs(topRadius-(doc.width-2*bevel_width)/Math.sqrt(3))<.0001)
  }
  fast.dispose()
 }
}
assert.equal(resolve(d).edges.length,84)
assert.deepEqual(resolve(d).parts.slice(0,6).map(t=>t.h),[88,28,82,88,28,82])
assert.throws(()=>validate({...d,tiles:[d.tiles[0],d.tiles[0]]}))
assert.throws(()=>validate({...d,width:NaN}))
for(const width of [44,120]){
 const doc={...d,width,fluted:true,minimum:24,maximum:24}
 const parts=resolve(doc).parts
 closed(build(doc,{...parts[1],i:126,sides:[0,1,2,3,4,5]}))
}
console.log('Geometry, design constraints and assembly counts passed')

for(const layout of ['mixed','square']){
 const doc=sample(layout)
 for(const width of layout==='mixed'?[110,120]:[44,120]){
  doc.width=width
  const {parts,edges}=resolve(validate(doc))
  assert.equal(edges.length,layout==='mixed'?28:12)
  for(const t of parts){
   const cell=screenCell(t.x,-t.y,width,layout)
   assert.equal(tileKey(cell),tileKey(t))
   closed(build(doc,t))
   closed(build(doc,{...t,h:24,i:126}))
  }
  for(const [i,j,s] of edges){
   const a=parts[i],b=parts[j],theta=(a.start+s*360/a.n)*Math.PI/180
   const gap=(a.flat+b.flat)/2
   assert(Math.hypot(a.x+gap*Math.cos(theta)-b.x,a.y+gap*Math.sin(theta)-b.y)<1e-6)
  }
 }
}
assert.equal(validate({...sample('mixed'),width:53}).width,53)
assert.equal(validate({...sample('mixed'),method:'cnc',width:109}).width,109)
console.log('Mixed and square mesh, seam and drawing checks passed')

import {families,periodic} from './periodic.js'
for(const layout of [undefined,'mixed','square','triangle','weave','strip',...Object.keys(families),'voronoi']){
 const doc=validate({...gallery(layout)[0],minimum:24,maximum:24,method:'print',printJoint:'standard'})
 assert.equal(doc.printJoint,'deep')
 const t=resolve(doc).parts.find(t=>t.sides.length&&t.height==null)
 assert.equal(t.h,24)
 const mesh=build(doc,t)
 closed(mesh)
 assert(mesh.vertProperties.some((v,i)=>i%3===2&&Math.abs(v-t.jointDepth)<.001))
}
for(const layout of [undefined,'mixed','square','triangle','weave','strip',...Object.keys(families)]){
 const presets=gallery(layout)
 assert.equal(presets.length,3)
 for(const doc of presets){
  assert.equal(doc.layout,layout)
  const {parts,edges}=resolve(validate(doc)),seen=new Set([0])
  for(const {points} of parts)for(const [i,[x,y]] of points.entries()){
   const [u,v]=points[(i+1)%points.length]
   assert(Math.abs(Math.hypot(x-u,y-v)-edgeFactor(doc,parts)*doc.width)<1e-6,layout)
  }
  for(let pass=0;pass<parts.length;pass++)for(const [a,b] of edges)if(seen.has(a)||seen.has(b)){seen.add(a);seen.add(b)}
  assert.equal(seen.size,parts.length)
  if(['triangle','weave','strip',...Object.keys(families)].includes(layout))for(const t of parts){
   closed(build(doc,t))
   for(const [x,y] of [[0,0],...t.points]){
    assert.equal(tileKey(screenCell(t.x+x*.92,-t.y-y*.92,doc.width,layout)),tileKey(t))
   }
   for(const [a,b,i] of edges.filter(([a])=>a===t.i)){
    const rad=(t.start+i*360/t.n)*Math.PI/180
    const gap=(t.flat+parts[b].flat)/2
    assert(Math.hypot(t.x+gap*Math.cos(rad)-parts[b].x,t.y+gap*Math.sin(rad)-parts[b].y)<1e-6)
   }
  }
 }
}

for(const layout of [undefined,'square','mixed','triangle','weave','strip',...Object.keys(families)]){

 for(const doc of gallery(layout)){
  for(const palette of ['Moonstone','Oxblood']){
   const colors=(minimum,maximum,step)=>resolve({...doc,minimum,maximum,step,palette}).parts.map(t=>t.color)
   const expected=colors(24,180,0)
   for(let h=24;h<=180;h++){
    assert.deepEqual(colors(24,h,7),expected)
    assert.deepEqual(colors(h,180,1),expected)
   }
  }
 }
}
console.log('Global height sweeps preserve pattern colors')

for(const id of Object.keys(families)){
 const g=periodic(id)
 const points=new Map()
 g.nearby(0,0,7,7,(t,f)=>{
  const [x,y]=g.position(t)
  for(const [a,b] of f.points){
   const u=x+a,v=y+b
   if(Math.hypot(u,v)>4.01)continue
   const key=[u,v].map(z=>Math.round(z*1e5)).join()
   if(!points.has(key))points.set(key,[])
   points.get(key).push([Math.atan2(-b,-a),f.n])
  }
 })
 assert(points.size)
 for(const list of points.values()){
  const actual=list.sort((a,b)=>a[0]-b[0]).map(p=>p[1])
  const expected=g.code.split('.').map(Number)
  assert.equal(actual.length,expected.length)
  assert([actual,actual.slice().reverse()].some(order=>order.some((_,i)=>expected.every((n,j)=>order[(i+j)%order.length]===n))),id+' '+actual)
 }
 console.log(g.name,g.code,points.size,'vertices checked')
}

import {palettes,gradientPalette} from './model.js'
for(const [palette,stops] of Object.entries(palettes)){
 const doc={...studies.Vortex,pattern:'Staircase',palette}
 const colors=(minimum,maximum)=>resolve({...doc,minimum,maximum}).parts.map(t=>t.color)
 const ramp=colors(24,180)
 assert.equal(ramp[0],stops.at(-1))
 assert.equal(ramp.at(-1),stops[0])
 assert.equal(new Set(ramp).size,gradientPalette(palette)?ramp.length:1)
 for(let h=24;h<=180;h++)assert.deepEqual(colors(h,180),ramp)
}
console.log('All palette endpoints, gradients, solids and height stability passed')

assert.equal(validate({...studies.Caldera,fluted:true}).fluted,false)

for(const doc of gallery('voronoi')){
 const {parts,edges}=resolve(validate(doc))
 assert(edges.length>=parts.length-1)
 for(const t of parts){
  closed(build(doc,t))
  for(const [x,y] of t.points)assert.equal(tileKey(screenCell(t.x+x*.98,-t.y-y*.98,doc.width,'voronoi')),tileKey(t))
  for(const j of t.joints){
   const matches=parts.filter(p=>p!==t&&p.joints.some(k=>Math.hypot(p.x+k.x-t.x-j.x,p.y+k.y-t.y-j.y)<1e-6&&Math.cos((k.angle-j.angle)*Math.PI/180)<-.99999))
   assert.equal(matches.length,1)
  }
 }
}
console.log('Voronoi meshes, paired pockets and drawing passed')

for(const seed of [713,12,123456789,2147483646]){
 for(const irregularity of [0,1,50,75,100]){
  const doc=validate({...gallery('voronoi')[0],seed,irregularity})
  const {parts}=resolve(doc)
  assert.deepEqual(resolve(validate(JSON.parse(JSON.stringify(doc)))).parts,parts)
  for(const t of parts){
   if(irregularity===0)assert.equal(t.n,4)
   assert.equal(tileKey(screenCell(t.x,-t.y,doc.width,doc.layout,doc)),tileKey(t))
   if(t.i<2)closed(build(doc,t))
  }
 }
}
console.log('Seeded Voronoi round trips, picking and extremes passed')

for(const layout of [undefined,'square','mixed','triangle','strip','weave',...Object.keys(families),'voronoi']){
 for(const doc of gallery(layout)){
  const {parts}=resolve(doc)
  const {left,back,sx,sy}=gridBounds(parts)
  const pts=parts.flatMap(t=>t.points.map(([x,y])=>[t.x+x-left,back-(t.y+y)]))
  for(const [axis,span] of [sx,sy].entries()){
   const values=pts.map(p=>p[axis])
   assert.equal(Math.min(...values),0)
   assert.equal(Math.max(...values),span)
  }
 }
}
console.log('All study footprints touch both zero lines')

import {cutFrame,panelFamilies,bodyGroups} from './groups.js'
import {wallRuns,panelSchedule,sheetFrame} from './drawings.js'
import {checkProjection} from './projection.test.js'
let comparisons=0
for(const layout of [undefined,'square','mixed','triangle','strip','weave',...Object.keys(families),'voronoi']){
 for(const doc of gallery(layout)){
  const {parts}=resolve(doc)
  comparisons+=checkProjection(doc)
  const groups=bodyGroups(parts)
  for(const t of parts){
   const y=t.points.map(sheetFrame(t).rotate).map(p=>p[1])
   assert(y.filter(v=>Math.max(...y)-v<1e-6).length>=2)
  }
  assert.deepEqual(groups.flatMap(g=>g.copies.map(c=>c.id)).sort((a,b)=>a-b),parts.map(t=>t.i+1))
  for(const {part,copies} of groups)for(const {id,angle} of copies){
   const t=parts[id-1]
   assert.equal(t.h,part.h)
   const rotate=([x,y])=>{
    const r=angle*Math.PI/180
    return [x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)]
   }
   const seats=p=>p.joints?.map(j=>[j.x,j.y])||p.sides.map(i=>{
    const r=(p.start+360*i/p.n)*Math.PI/180
    return [p.flat/2*Math.cos(r),p.flat/2*Math.sin(r)]
   })
   for(const list of [p=>p.points,seats]){
    assert.equal(list(t).length,list(part).length)
    for(const [x,y] of list(part).map(rotate))assert(list(t).some(([u,v])=>Math.hypot(u-x,v-y)<1e-5))
   }
  }
 }
}
const pearl=gallery('rhombi')[1],pearlParts=resolve(pearl).parts
assert.equal(bodyGroups(pearlParts).length,16)
assert.equal(bodyGroups(pearlParts).filter(g=>g.copies.length===2).length,15)
assert.equal(bodyGroups(pearlParts.map(t=>({...t,h:60}))).length,5)
assert.equal(bodyGroups([0,1].map(i=>({...pearlParts[0],i,sides:i?[0,1,4]:[0,1,3]}))).length,2)
comparisons+=checkProjection(pearl,3,build)
console.log(comparisons+' isometric samples checked against Studio. Rotated part groups passed.')

// Exercise the actual ZIP writer. Count each placement exactly once, even
// when a body needs multiple rows of IDs or no connectors are present.
import {unzipSync,strFromU8,unzlibSync} from 'fflate'
import {patternsFor,templates,paperCopies} from './templates.js'
function pdfText(bytes){
 const pdf=Buffer.from(bytes),labels=[]
 for(let start=0;;){
  const at=pdf.indexOf('stream\n',start)
  if(at<0)break
  const end=pdf.indexOf('\nendstream',at)
  assert(end>at)
  const content=strFromU8(unzlibSync(pdf.subarray(at+7,end)))
  for(const [,hex] of content.matchAll(/<([a-f0-9]+)> Tj/gi))labels.push(Buffer.from(hex,'hex').toString('latin1'))
  start=end+10
 }
 return labels.join('\n')
}
function readKit(bytes){
 const raw=unzipSync(bytes)
 if(!Object.keys(raw).some(k=>k.includes('/')))return raw
 const files={}
 for(const [path,data] of Object.entries(raw)){
  assert.match(path,/^(00 - Start here - |(01|02|03|04|90|99) - [^/]+\/)/)
  const key=path.replace(/^00 - Start here - |^\d+ - [^/]+\//,'')
  assert(!files[key],path)
  files[key]=data
  if(path.endsWith('parts.csv'))for(const line of strFromU8(data).trim().split('\n').slice(1))assert(raw[line.split(',')[3]])
 }
 return files
}
import {platePlan,margin,gap} from './plates.js'
// Independent separation check on projected convex polygons.
function checkPlate(d,data,bin){
 const shapes=bin.items.map(({id,c,s,x,y})=>{
  const scale=data.joint.id/16,xKey=8*scale+.05,yKey=4.07*scale+.06
  const points=id?printEnvelope(data.parts[id-1]):[[xKey,yKey],[xKey,-yKey],[-xKey,-yKey],[-xKey,yKey]]
  return points.map(([a,b])=>[x+c*a+s*b,y+s*a-c*b])
 })
 for(const [i,p] of shapes.entries()){
  for(const [x,y] of p)assert(x>=gap/2-.001&&x<=d.bed_x-2*margin+gap/2+.001&&y>=gap/2-.001&&y<=d.bed_y-2*margin+gap/2+.001)
  for(const q of shapes.slice(i+1)){
   assert([p,q,[[0,0],[1,0],[1,1],[0,1]]].some(poly=>poly.some(([x,y],j)=>{
    const [u,v]=poly[(j+1)%poly.length],len=Math.hypot(u-x,v-y)
    const dot=([a,b])=>((a-x)*(v-y)-(b-y)*(u-x))/len
    return Math.min(...q.map(dot))-Math.max(...p.map(dot))>=gap-.001||Math.min(...p.map(dot))-Math.max(...q.map(dot))>=gap-.001
   })))
  }
 }
}
for(const doc of [studies.Vortex,sample('mixed'),sample('triangle'),gallery('voronoi')[0]]){
 const d={...doc,bed_x:256,bed_y:256,bed_z:256}
 const data=resolve(d),{bins,large}=platePlan(d,data)
 assert(!large.length)
 const ids=bins.flatMap(b=>b.items.map(t=>t.id))
 assert.equal(ids.filter(id=>!id).length,data.edges.length)
 assert.deepEqual(ids.filter(Boolean).sort((a,b)=>a-b),data.parts.map(t=>t.i+1))
 for(const bin of bins)checkPlate(d,data,bin)
 if(doc===studies.Vortex)assert(bins.length<=3)
}
import {imageDesign,extent} from './image-design.js'
import {encodePixels} from './heightmap.js'
// Reproduce a three-foot photo print without shipping anybody's picture.
// Check the dense packer independently, including protrusions and loose keys.
{
 const raster={w:32,h:32,pixels:encodePixels(Uint8Array.from({length:1024},(_,i)=>Math.round(125+120*Math.sin(i/52))))}
 for(const [layout,count,numbers,integrated] of [['adaptive',256,false,true],['hex',128,true,false],['square',2048,true,true]]){
  const doc=imageDesign({...gallery('adaptive')[0],method:'print',integrated,numbers,bed_x:256,bed_y:256,bed_z:256},raster,{layout,count})
  const {right,left,top,bottom}=extent(doc)
  const d=validate({...doc,width:914.4/Math.max(right-left,top-bottom)})
  const data=resolve(d),plan=platePlan(d,data)
  assert(!data.joint.error,data.joint.error)
  assert.equal(connectionGroups(data),1)
  assert.equal(plan.large.length,0)
  const ids=plan.bins.flatMap(b=>b.items.map(t=>t.id))
  assert.equal(ids.filter(id=>!id).length,data.joint.integrated?0:data.edges.length)
  assert.deepEqual(ids.filter(Boolean).sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i+1))
  const start=performance.now()
  const estimates=previewFilament(d,data,plan.bins)
  console.log(count,'photo tiles, PLA preview ms',Math.round(performance.now()-start))
  for(const estimate of estimates){
   assert.equal(estimate.keys>0,!data.joint.integrated)
   assert.equal(estimate.plates.length,plan.bins.length)
   assert.ok(estimate.plates.every(v=>Number.isFinite(v)&&v>0))
   assert.ok(Math.abs(estimate.plates.reduce((a,b)=>a+b,0)-estimate.total)<1e-5)
  }
  for(const bin of plan.bins)checkPlate(d,data,bin)
  if(count===256){
   const pages=guidePages(d,{...data,filament:estimates},plan)
   assert(pages.some(p=>p.svg.includes('#ffdfd5')))
   assert(pages.every(p=>!/NaN|undefined|Infinity/.test(p.svg)))
  }
 }
}
globalThis.onmessage=null
let result
globalThis.postMessage=data=>result=data
await import('./worker.js')
{
 const d=validate({...sample('square'),method:'print',numbers:true,integrated:true,tiles:[{q:0,r:0}],width:7.9})
 const data=resolve(d)
 assert.equal(data.parts[0].printMark,null)
 assert(guidePages(d,data,platePlan(d,data)).some(p=>p.svg.includes('#ffdfd5')))
 await globalThis.onmessage({data:{mode:'plates',id:11,d}})
 assert.equal(result.count,1,result.error)
 assert.equal(result.detailed,false)
 assert.ok(result.filament.every(p=>p.total>0&&p.keys===0))
 const quick=result.filament
 await globalThis.onmessage({data:{mode:'guide',id:11,d}})
 assert(pdfText(result.file).includes('Quick PLA estimate / '+report(quick).replace(/ +/g,' ')))
 await globalThis.onmessage({data:{mode:'kit',id:11,d,stem:'Small-v001'}})
 assert(result.file,result.error)
 const paths=Object.keys(unzipSync(result.file))
 assert(paths.some(p=>p.endsWith('plate-01.stl')))
 assert(paths.some(p=>p.endsWith('Build guide.pdf')))
}
{
 const feed=material(Math.PI*.875**2*1000)
 assert(Math.abs(feed.meters-1)<1e-9)
 assert.equal(material(1000).grams,1.24)
 for(const layout of [undefined,'mixed','square','triangle','strip','weave',...Object.keys(families),'voronoi']){
  for(const doc of gallery(layout)){
   const d=validate(miniPrint({...doc,method:'print',integrated:false,bed_x:256,bed_y:256}))
   const data=resolve(d),{parts,joint}=data
   assert.equal(joint.id,8)
   assert.equal(connectionGroups(data),1)
   assert.deepEqual(markingConflicts(d,parts),[])
   assert.throws(()=>validate({...d,width:minWidth(layout,d)-.1}))
   assert.throws(()=>validate({...d,minimum:0}))
   assert.match(resolve(validate({...d,width:1})).joint.error,/walls/)
   assert.match(resolve(validate({...d,minimum:6,maximum:6})).joint.error,/height/)
   assert.equal(resolve({...d,integrated:undefined}).joint.integrated,true)
   assert(!joint.integrated&&!joint.error)
   const auto=validate(miniPrint(doc)),autoData=resolve(auto)
   assert.equal(autoData.joint.integrated,true)
   assert.equal(connectionGroups(autoData),1)
   assert.deepEqual(markingConflicts(auto,autoData.parts),[])
   assert.equal(restoreDesign(auto).integrated,true)
   assert.equal(restoreDesign({...d,integrated:undefined}).integrated,false)
   const tiny=validate({...auto,width:1,minimum:1,maximum:1})
   assert(resolve(tiny).joint.error)
   assert(!resolve(validate(miniPrint(tiny))).joint.error)
   for(const method of ['panel','cnc'])assert.equal(validate({...d,method}).width,d.width)
   assert.equal(resolve({...d,printSize:'original'}).joint.id,8)
   const plan=platePlan(d,data)
   assert(!plan.large.length)
   if(layout==='voronoi'||!layout)assert.equal(plan.bins.length,1)
   for(const bin of plan.bins)checkPlate(d,data,bin)
   const t=parts.reduce((a,b)=>a.sides.length>b.sides.length?a:b)
   const mesh=build(d,t),stats=build.filament(mesh)
   closed(mesh)
   assert(Math.abs(stats.full-meshVolume(mesh))<.01)
   assert(stats.values[0]>0&&stats.values[0]<=stats.values[1]&&stats.values[1]<=stats.full)
   assert(mesh.vertProperties.some((v,i)=>i%3===2&&Math.abs(v-joint.depth)<.001))
  }
 }
 const d=miniPrint({...gallery('voronoi')[0],integrated:false,bed_x:256,bed_y:256})
 const low=miniPrint({...gallery('voronoi')[0],integrated:false,width:96,minimum:24,maximum:32})
 assert(Math.abs(low.maximum-low.minimum-(32-24)*low.width/96)<.0001)
 const data=resolve(d)
 await globalThis.onmessage({data:{d,mode:'plates'}})
 const quick=result.filament
 await globalThis.onmessage({data:{d,mode:'filament'}})
 assert(!result.error,result.error)
 const plans=result.filament
 for(const [i,p] of plans.entries()){
  assert(Math.abs(quick[i].total/p.total-1)<.05,'Miniature PLA total '+p.name)
  assert(Math.abs(quick[i].keys/p.keys-1)<.02,'Loose key PLA '+p.name)
 }
 await globalThis.onmessage({data:{d:{...d,name:'Renamed'},mode:'plates'}})
 assert.equal(result.detailed,true)
 assert.deepEqual(result.filament,plans)
 await globalThis.onmessage({data:{d,mode:'guide',quick:true}})
 assert(pdfText(result.file).includes('Quick PLA estimate / '+report(quick).replace(/ +/g,' ')))
 for(const p of plans){
  assert(p.keys>0&&p.bodies>0)
  assert(Math.abs(p.plates.reduce((a,b)=>a+b,0)-p.total)<1e-6)
 }
 await globalThis.onmessage({data:{d,mode:'kit',references:true}})
 assert(!result.error,result.error)
 const kit=readKit(result.file),notes=pdfText(kit['Build guide.pdf'])
 assert(notes.includes(report(plans).replace(/ +/g,' '))&&notes.includes('8.1 mm long, '+data.joint.depth+' mm deep'))
 assert.deepEqual(kit['butterfly-key.stl'],binary(build({...d,resolvedKey:8,jointDepth:data.joint.depth})))
 assert(!kit['plate-02.stl'])
 const pair=testPair(d,data),test=build.fitPlate(d,pair)
 closed(test)
 await globalThis.onmessage({data:{d,mode:'fit'}})
 assert(!result.error,result.error)
 assert.deepEqual(readKit(result.file)['joint-test.stl'],binary(test))
 assert(strFromU8(readKit(result.file)['PRINT.txt']).includes('Test plate PLA estimate'))
 console.log('Compact joints, miniatures, plate fit, PLA estimates and test coupons passed')
}
{
 const source=gallery('voronoi')[0]
 const oversize=validate({...source,width:1200,maximum:500,bed_x:256,bed_y:256})
 assert(platePlan(oversize,resolve(oversize)).large.length)
 await globalThis.onmessage({data:{mode:'plates',d:oversize}})
 assert(!result.filament)
 await globalThis.onmessage({data:{mode:'kit',d:{...source,width:1}}})
 assert.match(result.error,/walls/)
 assert.throws(()=>validate({...source,integrated:'yes'}))
 for(const method of ['print','cnc','panel']){
  const regular=validate({...source,method,integrated:true})
  assert(!resolve(regular).parts.some(t=>t.tabs))
 }
 for(const layout of [undefined,'mixed','square','triangle','strip','weave',...Object.keys(families),'voronoi']){
  const d=validate({...miniPrint(gallery(layout)[0]),integrated:true,bed_x:256,bed_y:256})
  const data=resolve(d),{parts,edges}=data,ordinary=resolve({...d,integrated:false})
  const order=sequence(data).flatMap(step=>step.added)
  assert.equal(parts.reduce((sum,t)=>sum+t.tabs.length,0),edges.length)
  for(const t of parts){
   assert.equal(t.install,1+order.indexOf(t.i))
   assert.notEqual(meshKey(d,t),meshKey(d,ordinary.parts[t.i]))
  }
  for(const [i,j,s] of edges){
   const a=parts[i],b=parts[j],p=seatLocations(a,1)[a.sides.indexOf(s)]
   const k=seatLocations(b,1).findIndex(q=>Math.hypot(a.x+p.x-b.x-q.x,a.y+p.y-b.y-q.y)<1e-5)
   assert(k>=0)
   assert.equal(a.tabs.includes(s),a.install<b.install)
   assert.equal(b.tabs.includes(b.sides[k]),b.install<a.install)
  }
  const first=parts[order[0]],last=parts[order.at(-1)]
  assert.equal(first.tabs.length,first.sides.length)
  assert.equal(last.tabs.length,0)
  for(const t of [first,last]){
   const mesh=build(d,t),p=mesh.vertProperties
   closed(mesh)
   const quick=previewSamples(d,{parts:[t],joint:data.joint}).tiles[0],stats=build.filament(mesh)
   for(const [i,v] of stats.values.entries())assert(Math.abs(quick.values[i]/v-1)<.1,
    'Built-in tab estimate '+layout+' tile '+t.i+' '+quick.values[i]+' vs '+v)
   for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
    const a=angle*Math.PI/180
    let reach=0
    for(let k=0;k<p.length;k+=3){
     const u=(p[k]-x)*Math.cos(a)+(p[k+1]-y)*Math.sin(a)
     if(u<=.0001)continue
     reach=Math.max(reach,u)
     assert(p[k+2]+u*tabSpec.slope<=tabRoot(t.seamDepths[i])+.0001)
    }
    assert(Math.abs(reach-(t.tabs.includes(t.sides[i])?tabSpec.reach:0))<.0001)
   }
  }
  const plan=platePlan(d,data)
  assert.equal(plan.bins.flatMap(b=>b.items).length,parts.length)
  for(const bin of plan.bins){assert(bin.items.every(it=>it.id));checkPlate(d,data,bin)}
 }
 const d={...miniPrint(source),integrated:true}
 await globalThis.onmessage({data:{mode:'kit',d,references:true}})
 assert(!result.error,result.error)
 const kit=readKit(result.file)
 assert(!Object.keys(kit).some(s=>s.includes('butterfly-key')))
 assert(pdfText(kit['Build guide.pdf']).includes('Built-in tabs'))
 assert(strFromU8(kit['drawings/000-assembly.svg']).includes('TAB'))
 assert(strFromU8(kit['drawings/tile-001.svg']).includes('socket'))
 await globalThis.onmessage({data:{mode:'fit',d}})
 assert(!result.error,result.error)
 assert(strFromU8(readKit(result.file)['PRINT.txt']).includes('No loose key'))
 console.log('Built-in tab directions, ramp, assembly order, packing and exports passed')
}
{
 const d=sample('mixed')
 d.width=50.8/edgeFactor(d)
 const geometry=resolve(validate(d))
 const pair=testPair(d,geometry)
 assert.deepEqual(pair.map(t=>t.n).sort(),[4,8])
 assert.deepEqual(testPair({...d,bed_x:100},geometry),pair)
 assert.equal(testPair(d,{...geometry,edges:[]}),null)
 await globalThis.onmessage({data:{d,mode:'fit',stem:'Trial-v001'}})
 assert(!result.error,result.error)
 const files=readKit(result.file)
 assert.equal(Object.keys(files).length,2)
 for(const t of pair){
  const [[a,b],[c,e]]=t.points
  assert(Math.abs(Math.hypot(a-c,b-e)-50.8)<1e-6)
  closed(build(d,t))
 }
 const plate=build.fitPlate(d,pair)
 closed(plate)
 assert.deepEqual(files['Trial-v001-joint-test.stl'],binary(plate))
 for(const printJoint of [undefined,'standard','deep']){
  const design={...d,printJoint}
  const depth=geometry.joint.depth
  const key=build({...design,jointDepth:depth}),bounds=views(key).bounds
  assert(Math.abs(bounds[2][1]-depth)<.001)
  assert(Math.abs(bounds[0][1]*2-16.1)<.001)
  const test=build.fitPlate(design,pair)
  closed(test)
  for(const m of [build(design,pair[0]),test])assert(m.vertProperties.some((v,i)=>i%3===2&&Math.abs(v-depth)<.001))
  await globalThis.onmessage({data:{d:design,mode:'kit'}})
  assert(!result.error,result.error)
  const output=readKit(result.file)
  assert(!output['butterfly-key.stl'])
  const plan=platePlan(design,geometry)
  for(const [i,bin] of plan.bins.entries()){
   const plate=output['plate-'+String(i+1).padStart(2,'0')+'.stl']
   assert(plate)
   const bytes=Buffer.from(plate)
   const extents=[[],[],[]]
   for(let k=96;k<bytes.length;k+=50)for(let j=0;j<36;j+=12)for(let axis=0;axis<3;axis++)extents[axis].push(bytes.readFloatLE(k+j+axis*4))
   for(const [axis,coord] of extents.entries()){
    const low=coord.reduce((a,b)=>Math.min(a,b)),high=coord.reduce((a,b)=>Math.max(a,b))
    if(axis===2)assert(Math.abs(low)<.001&&Math.abs(high-bin.height)<.001)
    else assert(high-low<=(axis?d.bed_y:d.bed_x)-2*margin+.001)
   }
  }
  assert.equal(JSON.parse(strFromU8(output['design.hex.json'])).printJoint,'deep')
  assert(pdfText(output['Build guide.pdf']).includes(depth+' mm'))
 }
}
for(const doc of [pearl,{...pearl,tiles:pearl.tiles.slice(0,1)},
 {...sample('square'),tiles:Array.from({length:17},(_,q)=>({q,r:0})),numbers:false,pattern:'Level'},
 gallery('voronoi')[0]]){
 await globalThis.onmessage({data:{d:doc,mode:'kit',references:true}})
 assert(!result.error,result.error)
 const files=readKit(result.file)
 const read=k=>strFromU8(files[k])
 const pdf=Buffer.from(files['Drawing set.pdf']).toString('latin1')
 assert(pdf.startsWith('%PDF-')&&pdf.endsWith('%%EOF\n'))
 assert.equal(pdf.slice(Number(pdf.split('startxref\n')[1].split('\n')[0]),-1).slice(0,4),'xref')
 assert.equal(pdf.match(/\/Type \/Page\b/g).length,Object.keys(files).filter(k=>k.startsWith('drawings/')).length)
 const {parts,edges}=resolve(doc)
 const index=read('parts.csv').trim().split('\n').slice(1).map(line=>line.split(','))
 const pageNames=[...read('Drawing set.html').matchAll(/src="drawings\/([^"]+).svg"/g)].map(m=>m[1])
 assert.equal(pageNames.shift(),'000-assembly')
 if(doc===pearl)assert.equal(pageNames.length,17)
 assert.deepEqual(index.filter(r=>r[2]).map(r=>+r[2]).sort((a,b)=>a-b),parts.map(t=>t.i+1))
 for(const name of pageNames){
  const svg=read('drawings/'+name+'.svg')
  assert(!/NaN|Infinity|undefined/.test(svg))
  const rows=index.filter(r=>r[0]===name)
  const qty=name==='butterfly-key'?edges.length:rows.length
  assert(qty>0&&svg.includes('QTY '+qty+'  '),name)
  for(const [,n,id,stl] of rows){
   assert.equal(+n,qty)
   assert(files[stl.split('/').at(-1)])
   if(name.startsWith('body-'))assert(svg.includes('#'+id+' / '))
  }
 }
}
console.log('ZIP sheet and quantity checks passed')

import {restoreDesign} from './model.js'
import {capSize,wallSet,panels,stockVolume} from './fabrication.js'
for(const method of ['cnc','panel','print']){
 const doc=validate({...sample('mixed'),method,thickness:3})
 const {parts}=resolve(doc)
 const t=parts[0],mesh=build(doc,t)
 closed(mesh)
 const z=Array.from(mesh.vertProperties).filter((_,i)=>i%3===2)
 const level=h=>z.some(v=>Math.abs(v-h)<.0001)
 assert(level(method==='print'?t.jointDepth:6.2))
 if(method==='cnc')assert(level(t.engraving.depth))
 else assert.equal(level(.6),method==='panel')
 assert.equal(level(9),method==='panel')
 assert.equal(level(t.h-2.4),method==='print')
 assert(stockVolume(t)>0)
 await globalThis.onmessage({data:{d:doc,mode:'kit',references:true,stem:'Sample-v001'}})
 assert(!result.error,result.error)
 const files=readKit(result.file)
 assert.equal(!!files['Sample-v001-cuts.csv'],method==='panel')
 assert(files['Sample-v001-Build guide.pdf']&&!files['Sample-v001-PRINT.txt']&&!files['Sample-v001-BUILD.txt'])
 assert(strFromU8(files['drawings/Sample-v001-000-assembly.svg']).includes('ASSEMBLY'))
}
for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']){
 for(const t of resolve(sample(layout)).parts){
  let sides
  try{sides=panels(t,3)}catch(e){assert(layout==='voronoi'&&e.message.includes('short edge'));continue}
  sides.forEach((s,i)=>{
   assert.equal(s.h+12,t.h)
   const [x,y]=s.inner,[u,v]=sides[(i+1)%t.n].inner
   assert(Math.abs(Math.hypot(x-u,y-v)-s.short)<1e-6)
  })
 }
}
console.log('Fabrication modes, panel miters, pocket and ID levels passed')

import {fitFork,fork,seatLocations,checkSupports} from './fabrication.js'
for(const doc of [pearl,sample('mixed'),studies.Vortex]){
 const open=validate({...doc,method:'panel',plate:false,thickness:3})
 const {parts,edges}=resolve(open)
 for(const t of parts){
  assert.equal(checkSupports(t,3).length,t.sides.length)
  assert(panels(t,3,false).every(s=>s.h===t.h-3))
  const mesh=build(open,t)
  closed(mesh)
  const z=mesh.vertProperties.filter((_,i)=>i%3===2)
  assert(z.some(v=>Math.abs(v-t.h+3)<.001))
  if(t.sides.length)assert(z.some(v=>Math.abs(v-6.2)<.001)&&z.includes(10))
 }
 for(const plate of [false,true]){
  await globalThis.onmessage({data:{d:{...open,plate},mode:'kit',references:true}})
  assert(!result.error,result.error)
  const files=readKit(result.file)
  assert.equal(!!files['blocks.csv'],!plate)
  assert.equal(strFromU8(files['cuts.csv']).includes(',base,'),plate)
  if(!plate)assert.equal(strFromU8(files['blocks.csv']).split('\n').length-1,edges.length*2)
 }
}
console.log('Open and closed panel kits passed')

// Reproduce the small hex starter and verify that the preview only adds
// one removable part per seam, even when a U-key would hit the next wall.
for(const [plate,join,thickness,flats] of [[false,'auto',12,62],[false,'auto',6,0],[true,'straight',12,0],[true,'butterfly',12,0]]){
 const doc=validate({...studies.Drift,method:'panel',plate,join,thickness,capStock:'wall',stockForm:'board',lid:'overlay'})
 const data=resolve(doc),{parts,edges}=data,fit=fitFork(doc,parts,edges)
 const keys=panelKeys(fit,data)
 assert.equal(edges.length,62)
 assert.equal(fit.flatCount??0,flats)
 assert.equal(keys.length,1)
 const [batch]=keys
 assert.equal(batch.count,edges.length)
 batch.geometry.computeBoundingBox()
 const {min,max}=batch.geometry.boundingBox
 assert(Math.abs(min.z)<1e-6)
 assert(Math.abs(max.z-(plate?keyPart(doc).h:flats?fork(fit).web:fork(fit).height))<1e-5)
 for(const [k,[i,j]] of edges.entries()){
  const a=parts[i],b=parts[j],m=new Matrix4()
  batch.getMatrixAt(k,m)
  const center=new Vector3().setFromMatrixPosition(m)
  assert(Math.hypot(center.x-(a.x+b.x)/2,center.y-(a.y+b.y)/2)<.0001)
  const axis=new Vector3(1,0,0).transformDirection(m)
  assert(Math.abs(axis.x*(b.y-a.y)-axis.y*(b.x-a.x))<.0001)
 }
 batch.dispose();batch.geometry.dispose();batch.material.dispose()
 if(flats){
  await globalThis.onmessage({data:{d:doc,mode:'kit',references:true}})
  assert(!result.error,result.error)
  const files=readKit(result.file)
  assert(!files['blocks.csv']&&!files['u-key.stl'])
  assert(files['flat-key.stl'])
  const rows=strFromU8(files['key-schedule.csv']).split('\n').slice(1)
  assert.equal(rows.length,edges.length)
  assert(rows.every(row=>row.includes(',flat,')))
 }
}
console.log('Panel preview and exported seam keys agree')

function meshVolume({vertProperties:p,triVerts:idx}){
 let total=0
 for(let i=0;i<idx.length;i+=3){
  const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
  for(let j=0;j<3;j++){
   const u=(j+1)%3,v=(j+2)%3
   total+=p[a+j]*(p[b+u]*p[c+v]-p[b+v]*p[c+u])
  }
 }
 return total/6
}
for(const plate of [true,false])for(const study of [studies.Vortex,sample('mixed'),gallery('voronoi')[0]]){
 const doc={...study,method:'panel',thickness:3,plate,numbers:true}
 for(const t of resolve(doc).parts.slice(0,6)){
  const pieces=[]
  try{panels(t,3,plate);if(!plate)checkSupports(t,3)}catch{assert.equal(doc.layout,'voronoi');continue}
  const mesh=build(doc,t,pieces)
  const sum=pieces.reduce((n,{mesh})=>{closed(mesh);return n+meshVolume(mesh)},0)
  assert.equal(pieces.length,1+t.n+(plate?1:t.sides.length))
  assert(Math.abs(sum-meshVolume(mesh))<meshVolume(mesh)*.00001,'Panel component volume mismatch')
 }
}
console.log('Panel component closure and volume checks passed')
for(const lid of ['overlay','miter','inset'])for(const plate of [false,true])for(const thickness of [6,12,24])for(const join of ['straight','butterfly']){
 const doc=validate({...studies.Vortex,width:240,method:'panel',thickness,lid,join,plate,bevel_enabled:lid==='overlay',tiles:[{q:0,r:0,height:144},{q:1,r:0,height:90}]})
 const t=resolve(doc).parts[0],pieces=[],mesh=build(doc,t,pieces)
 const total=pieces.reduce((s,p)=>{closed(p.mesh);return s+meshVolume(p.mesh)},0)
 assert(Math.abs(total-meshVolume(mesh))<total*1e-5)
 await globalThis.onmessage({data:{d:doc,mode:'kit',references:true}})
 assert(!result.error,result.error)
 const files=readKit(result.file)
 assert.equal(!!files['blocks.csv'],!plate&&thickness<11)
 assert(files['profiles/tile-001-cap.dxf'])
 assert(files[join+'-key.stl'])
 assert(strFromU8(files['cuts.csv']).includes(lid))
}
console.log('Wood joinery combinations passed')
for(const w of [1,3,6,11.7,12,18,24]){
 const d=validate({...studies.Vortex,method:'panel',plate:false,join:'u',lid:'overlay',thickness:w,bevel_enabled:false,width:240,tiles:[{q:0,r:0,height:120},{q:1,r:0,height:100}]})
 const {parts}=resolve(d),fitted=fitFork(d,parts),f=fork(fitted),keyMesh=build(fitted)
 closed(keyMesh)
 const near=(a,b)=>assert(Math.abs(a-b)<.00001*Math.max(1,b),a+' vs '+b)
 near(f.gap,2*w);near(f.slot-w,w===11.7?.3:0);near(f.depth,f.web)
 near(meshVolume(keyMesh),w*(f.width*f.height-f.gap*f.prong))
 const centers=parts.map(t=>{
  checkSupports(t,w,fitted)
  const [p]=seatLocations(t,w)
  const blank=build(fitted,{...t,sides:[]}),cut=build(fitted,t)
  closed(cut)
  assert(Math.abs(meshVolume(blank)-meshVolume(cut)-w*f.slot*f.depth)<.1)
  return [t.x+p.x,t.y+p.y,p.angle]
 })
 near(centers[0][0],centers[1][0]);near(centers[0][1],centers[1][1])
 near(Math.cos((centers[0][2]-centers[1][2])*Math.PI/180),-1)
 if(w===12){
  d.lid='miter'
  assert.throws(()=>checkSupports({...parts[0],h:42},w,d))
  await globalThis.onmessage({data:{d,mode:'kit',references:true}})
  assert(!result.error,result.error)
  const files=readKit(result.file)
  assert(strFromU8(files['cuts.csv']).split('\n').at(-1).endsWith(',,0'))
  assert(!files['blocks.csv']&&files['u-key.stl']&&files['profiles/u-key.dxf'])
  assert(files['drawings/001-u-key-assembly.svg'])
  assert(strFromU8(files['seats.csv']).includes('18,u-key'))
  assert.equal(Object.keys(files).filter(n=>n.startsWith('wall-faces/')).length,12)
 }
}
for(const [thickness,slot] of [[6,6],[6.35,6.35],[5.75,6],[12.7,12.7],[18.8,18.8],[15.875,15.875],[19.05,19.05]]){
 const d={thickness}
 assert.equal(fork(d).slot,slot)
 assert.equal(fork({...d,slotFit:'stock'}).slot,+(thickness+.2).toFixed(5))
 assert.equal(fork({...d,sheetMode:'cnc',bit:4}).slot,slot)
 assert.equal(fork({...d,sheetMode:'cnc',bit:4}).matched,false)
}
{
 const d={...studies.Vortex,method:'panel',thickness:6.35,plate:false,join:'u',lid:'miter',width:150,tiles:[{q:0,r:0,height:25.4},{q:1,r:0,height:100}]}
 const {parts}=resolve(d),fitted=fitFork(d,parts),f=fork(fitted)
 assert.equal(f.height,17.4625);assert.equal(f.prong,7.9375);assert.equal(f.web,9.525)
 assert.equal(f.slot,6.35)
 for(const t of parts)checkSupports(t,d.thickness,fitted)
 assert(Math.abs(meshVolume(build(fitted))-f.w*(f.width*f.height-f.gap*f.prong))<.01)
 await globalThis.onmessage({data:{d,mode:'kit',references:true}})
 assert(!result.error,result.error)
 const kit=readKit(result.file)
 assert(strFromU8(kit['cuts.csv']).includes('u-key,25.4,12.7,17.4625'))
 assert(strFromU8(kit['seats.csv']).includes('u-key,6.35'))
 const thin={...fitted,keyStock:'six'},k=fork(thin)
 assert.equal(k.slot,6.35);assert.equal(k.keyStock,6)
 assert.equal(k.width,24.7);assert.equal(k.gap,f.gap)
 assert.equal(keyPart(thin).h,6)
 assert(Math.abs(meshVolume(build(thin))-6*(k.width*k.height-k.gap*k.prong))<.01)
 await globalThis.onmessage({data:{d:{...d,keyStock:'six'},mode:'kit',references:true}})
 assert(!result.error,result.error)
 const alt=readKit(result.file)
 assert(strFromU8(alt['cuts.csv']).includes('u-key,24.7,12.7,17.4625,0,0,6,'))
 assert(strFromU8(alt['seats.csv']).includes('u-key,6.35'))
 assert(pdfText(alt['Build guide.pdf']).includes('6 mm stock'))
}
{
 const doc={...sample('square'),method:'panel',width:101.6,plate:false,join:'u',thickness:12.7,lid:'miter',
  tiles:[{q:0,r:0,height:25.4},{q:1,r:0,height:101.6}]}
 const {parts}=resolve(validate(doc)),fit=fitFork(doc,parts),f=fork(fit)
 assert.equal(f.height,11.509375);assert.equal(f.web,6.35);assert.equal(f.prong,5.159375)
 const extra=fork({...fit,slotFit:'stock'})
 assert.deepEqual([extra.height,extra.web,extra.prong,extra.gap,extra.depth,extra.slot],[11.7,5.5,6.2,25.6,5.6,12.9])
 const tall=fitFork(doc,parts.map(t=>({...t,h:101.6})))
 assert.equal(fork(tall).prong,38.1)
 assert.notEqual(meshKey(tall,parts[1]),meshKey(fit,parts[1]))
 for(const v of [0,25,'12',false,null])assert.throws(()=>validate({...doc,keyStock:v}))
 for(const t of parts)checkSupports(t,doc.thickness,fit)
 const tooLow={...parts[0],h:f.minHeight-.1}
 assert.throws(()=>checkSupports(tooLow,doc.thickness,fitFork(doc,[tooLow])))
 const slim=validate({...doc,keyStock:6}),sf=fitFork(slim,parts),k=fork(sf)
 assert.equal(k.gap,25.4);assert.equal(k.width,37.4);assert.equal(k.slot,6.35)
 for(const sheetMode of ['saw','cnc']){
  await globalThis.onmessage({data:{d:{...slim,sheetMode},mode:'kit',references:true}})
  assert(!result.error,result.error)
  const kit=readKit(result.file)
  assert(strFromU8(kit['seats.csv']).includes('6.35,u-key,6.35'))
  assert(strFromU8(kit['cuts.csv']).includes('u-key,37.4,25.4,11.1125,0,0,6,'))
  assert(strFromU8(kit['drawings/001-u-key-assembly.svg']).includes('Prongs 6 x 4.7625'))
 }
 for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']){
  const sampleDoc={...gallery(layout)[0],width:101.6,method:'panel',thickness:12.7,plate:false,join:'u',lid:'miter',keyStock:6}
  const all=resolve(validate(sampleDoc)).parts
  for(const low of [25.4,44.45,76.2,120]){
   const settings=fitFork(sampleDoc,all.map(t=>({...t,h:low})))
   const key=fork(settings)
   assert(key.height+13.7<=low+1e-6&&key.web>=5.08&&key.prong>=3)
   assert(Math.abs(key.prong+key.web-key.height)<1e-6)
  }
 }
 const tri={...sample('triangle'),method:'panel',thickness:6.35,width:50.8,plate:false,join:'u',keyStock:'six'}
 const small=resolve(validate(tri)).parts.find(t=>t.sides.length===3)
 checkSupports(small,6.35,fitFork(tri,[small]))
 assert.equal(resolve(validate({...tri,method:'print'})).joint.id,8)
 assert.equal(validate({...tri,method:'print',width:37.9}).width,37.9)
}
console.log('U-key alignment, adaptive bridge, stock, slot volume and exports passed')
// One shared geometry drives the two profiles, wall slots and both paper units.
for(const inch of [true,false]){
 const thickness=inch?12.7:12
 const d=validate({...sample('mixed'),width:50.8/(Math.SQRT2-1),method:'panel',plate:false,
  thickness,lid:'overlay',minimum:25.4,maximum:101.6,join:'auto',phase:40,step:1})
 const data=resolve(d),fit=fitFork(d,data.parts,data.edges),k=fork(fit)
 assert.deepEqual([fit.flatCount,fit.uCount],[16,12])
 assert.deepEqual([k.slot,k.depth,k.width,k.height,k.gap,k.prong],inch?[12.7,6.35,50.8,34.925,25.4,28.575]:[12,6,48,37,24,31])
 assert.equal(k.web,k.depth)
 assert.deepEqual(fork({...fit,inch:!inch}),k)
 const plan=sheetPlan(d,data),groups=patternsFor(d,data,inch)
 const layout=sheetFiles(plan,inch)
 const records=layout.files['sheet-layout.csv'].split('\n').map(row=>row.split(','))
 for(const p of fit.plan){
  const expected=p.flat?[2*thickness,k.web]:[k.width,k.height]
  const row=records.find(r=>r[2]===p.id)
  assert.deepEqual(row.slice(8,10).map(Number),expected.map(v=>inch?+(v/25.4).toFixed(6):v))
  const blank=plan.stockBlanks.find(b=>b.id===p.id)
  assert.deepEqual([blank.w,blank.h],expected)
  const pattern=groups.find(g=>g.ids.includes(p.id))
  const spans=[0,1].map(i=>Math.max(...pattern.outline.map(q=>q[i]))-Math.min(...pattern.outline.map(q=>q[i])))
  assert.deepEqual(spans,expected)
 }
 const guide=guidePages({...d,inch},data,plan).find(p=>p.title==='Connecting keys').svg
 // The rough schedule gives a whole parent strip, not one oversized
 // rectangle per key. Audit every net blank against that shared stock.
 assert(layout.pages.some(([,svg])=>/K[0-9]+ x[0-9]+</.test(svg)))
 const unit=inch?25.4:1
 for(const row of records.filter(r=>r[3]==='key')){
  assert.equal(row.length,records[0].length)
  const [x,y,w,h]=row.slice(6,10).map(Number)
  const [X,Y,W,H]=row.slice(16).map(Number)
  assert(x>=X-1e-5&&x+w<=X+W+1e-5&&y>=Y-1e-5&&y+h<=Y+H+1e-5)
  for(const q of records.filter(p=>p[15]===row[15]&&p[2]!==row[2])){
   const [u,v,s,t]=q.slice(6,10).map(Number)
   assert(Math.max(u-x-w,v-y-h,x-u-s,y-v-t)*unit>=plan.gap-.0001)
  }
 }
 for(const text of inch?['1/2 in bit','1 × 1/4 in','2 × 1 3/8 in','1 × 1 1/8 in']:['12 mm bit','24 × 6 mm','48 × 37 mm','24 × 31 mm'])assert(guide.includes(text),text)
 for(const wall of groups.filter(g=>g.kind==='Slotted wall')){
  const [,a,b,c]=wall.outline
  assert(Math.abs(c[0]-b[0]-k.slot)<1e-6)
  assert(Math.abs(b[1]-a[1]-k.depth)<1e-6)
 }
}
for(const slotFit of ['inch','metric','auto','stock']){
 for(const thickness of [1,3,3.175,5.9,6,6.35,9,11.7,12,12.7,15.875,18,19.05,24]){
  for(const room of [2,5,8,11.7,15,22,32,70,105]){
   const k=fork({thickness,slotFit,forkLimit:room})
   assert(k.slot>=thickness&&k.slot-thickness<=.400001)
   assert(k.gap>=2*thickness-1e-6&&k.web<=k.depth&&k.depth<k.height)
   assert(Math.abs(k.prong+k.web-k.height)<1e-6)
   if(room>=k.minHeight-thickness-1)assert(k.height<=room+1e-6)
  }
 }
}
assert.equal(fork({thickness:6,slotFit:'inch'}).slot,6.35)
assert.equal(fork({thickness:6,slotFit:'metric'}).slot,6)
assert.equal(fork({thickness:6.36,slotFit:'inch'}).slot,6.36)
assert(!fork({thickness:6.36,slotFit:'inch'}).matched)
console.log('Inch and metric key blanks, slot geometry, templates and build guides passed')
{
 const doc={...sample('mixed'),width:50.8/(Math.SQRT2-1),method:'panel',plate:false,thickness:12.7,
  lid:'overlay',minimum:25.4,maximum:101.6,join:'auto'}
 const {parts,edges}=resolve(validate(doc))
 const plan=fitFork(doc,parts,edges)
 assert.deepEqual([plan.flatCount,plan.uCount],[16,12])
 assert(plan.plan.every(p=>p.flat===(parts[p.i].n===4||parts[p.j].n===4)))
 assert(!plan.plan.some(p=>p.bridge))
 for(const t of parts)checkSupports(t,doc.thickness,plan)
 assert.equal(fitFork({...doc,keyStock:3.175},parts,edges).uCount,28)
 assert.equal(fitFork({...doc,join:'flat'},parts,edges).flatCount,28)
 const allU=fitFork({...doc,join:'u'},parts,edges)
 assert.throws(()=>checkSupports(parts.find(t=>t.n===4),doc.thickness,allU))
 const line={...doc,layout:'square',tiles:[{q:0,r:0},{q:1,r:0},{q:2,r:0}]}
 const chain=resolve(validate(line))
 assert(fitFork(line,chain.parts,chain.edges).plan.every(p=>p.bridge))
 // A loop plus one hanging tile. Adjacent prongs clash but the lone link fits.
 const branch={...line,width:50,tiles:[[0,0],[1,0],[0,1],[1,1],[-1,0]].map(([q,r])=>({q,r}))}
 const forked=resolve(validate(branch)),priority=fitFork(branch,forked.parts,forked.edges)
 assert.equal(priority.uCount,1)
 assert(priority.plan.every(p=>p.bridge!==p.flat))
 for(const t of forked.parts)checkSupports(t,branch.thickness,priority)
 for(const sheetMode of ['saw','cnc']){
  const partial={...doc,tiles:doc.tiles.filter(t=>t.r>=0&&t.r<=.5&&t.q>=0),sheetMode}
  await globalThis.onmessage({data:{d:partial,mode:'kit',references:true}})
  assert(!result.error,result.error)
  const kit=readKit(result.file)
  const csv=strFromU8(kit[(sheetMode==='cnc'?'Setup data/':'')+'key-schedule.csv']).split('\n').slice(1)
  assert.equal(csv.length,3)
  assert.equal(csv.filter(s=>s.includes(',flat,')).length,2)
  assert(kit['drawings/key-schedule-1.svg'])
  for(const kind of ['flat-key','u-key']){
   assert(kit[kind+'.stl']&&kit['profiles/'+kind+'.dxf'])
   if(sheetMode==='cnc')assert(kit['step/'+kind+'.step'])
   assert(strFromU8(kit['cuts.csv']).includes(','+kind+','))
   assert.equal(strFromU8(kit['seats.csv']).split('\n').filter(row=>row.includes(','+kind+',')).length,kind==='flat-key'?4:2)
  }
 }
}
// Matching and independent caps must agree in drawings, cut lists, CAM and sheet layouts.
{
 const old={...sample('mixed'),width:50.8/(Math.SQRT2-1),method:'panel',plate:false,thickness:12.7,
  lid:'overlay',minimum:25.4,maximum:101.6,join:'auto'}
 const linked=validate(old),saved=restoreDesign(old)
 assert.equal(capSize(saved),6)
 assert.equal(capSize(linked),12.7)
 assert.equal(capSize(restoreDesign({...linked,thickness:9})),9)
 assert.equal(capSize({...saved,thickness:9}),6)
 assert.equal(capSize({...saved,lid:'miter'}),12.7)
 assert.notEqual(meshKey(linked,resolve(linked).parts[0]),meshKey(saved,resolve(saved).parts[0]))
 for(const value of [0,25,null,'6',true])assert.throws(()=>validate({...old,capStock:value}))
 assert.equal(saved.stockForm,'board')
 const lumber=sheetPlan(saved,resolve(saved))
 assert.equal(lumber.oversize.length,0)
 assert.deepEqual(new Set(lumber.bins.map(b=>b.stock)),new Set([6,12.7]))
 assert.equal(lumber.bins.flatMap(b=>b.items).length,129)
 for(const d of [linked,saved,{...linked,lid:'inset',capStock:4.9,bevel_enabled:false}].map(d=>({...d,stockForm:'sheet'}))){
  const data=resolve(d),top=capSize(d)
  const stock=sheetPlan(d,data)
  assert.equal(stock.bins.length,top===12.7?1:2)
  assert.equal(stock.stockBlanks.length,129)
  for(const item of stock.stockBlanks)assert.equal(item.stock,item.kind==='cap'?top:12.7)
  for(const p of patternsFor(d,data))if(p.kind==='Cap')assert.equal(p.stock,top)
  const fit=fitFork(d,data.parts,data.edges)
  for(const t of data.parts){
   const walls=wallSet(t,d)
   assert.equal(walls[0].h,d.lid==='overlay'?t.h-top:t.h)
   const [cap]=partsForCAM({...fit,numbers:false},t)
   assert.equal(cap.h,top);assert.equal(cap.z,t.h-top)
   checkSupports(t,d.thickness,fit)
  }
  await globalThis.onmessage({data:{d,mode:'kit',references:true}})
  assert(!result.error,result.error)
  const kit=readKit(result.file),read=k=>strFromU8(kit[k])
  const page=read('drawings/tile-001-cap.svg')
  assert(page.includes('Make 9 caps from '+top+' mm stock'))
  assert(page.includes('>'+top+' mm</text>'))
  if(d.bevel_enabled)assert(page.includes('L800 '+ +(362+65*d.bevel_height/top).toFixed(2)+'V427'))
  assert(read('drawings/000-assembly.svg').includes(top+' mm '+d.lid+' cap'))
  assert.equal(JSON.parse(read('design.hex.json')).capStock,d.capStock)
  const cuts=read('cuts.csv').trim().split('\n').slice(1).map(r=>r.split(','))
  assert.equal(cuts.filter(r=>r[1]==='cap'&&+r[7]===top).length,13)
  for(const r of cuts.filter(r=>/^T/.test(r[1])))assert(Math.abs(+r[4]-wallSet(data.parts[+r[0]-1],d)[0].h)<1e-4)
 }
 const t=resolve(old).parts[1]
 assert.throws(()=>wallSet(t,{...linked,capStock:1,bevel_height:1}),/Bevel height/)
 assert.throws(()=>wallSet(t,{...linked,plate:true,join:'straight',capStock:18}),/more height/)
}
console.log('Matched, independent and legacy cap stock passed')
const workshop={...studies.Vortex,method:'panel',plate:false,join:'u',lid:'miter',thickness:12.7,width:254,tiles:[{q:0,r:0,height:127},{q:1,r:0,height:152.4}]}
for(const [method,sheetMode,solidMode] of [['print','saw'],['cnc','saw'],['cnc','saw','manual'],['panel','saw'],['panel','cnc']]){
 const panel=method==='panel',print=method==='print'
 const doc=panel?{...workshop,sheetMode}:{...sample('square'),method,solidMode}
 await globalThis.onmessage({data:{d:doc,mode:'kit',stem:'Sample-v005'}})
 assert(!result.error,result.error)
 const files=readKit(result.file),paths=Object.keys(files)
 const has=s=>paths.some(n=>n.endsWith(s))
 assert(has('Build guide.pdf')&&has('design.hex.json'))
 assert.equal(has('Drawing set.pdf'),solidMode==='manual')
 assert(!has('underside.svg'))
 assert(!has('.html')&&!has('parts.csv')&&!has('tiles.csv')&&!paths.some(n=>n.startsWith('drawings/')))
 assert.equal(has('.stl'),print)
 assert.equal(has('.step'),method==='cnc'&&solidMode!=='manual'||sheetMode==='cnc')
 assert.equal(has('.dxf'),sheetMode==='cnc')
 if(sheetMode==='cnc'){
  const prefix='Setup data/Sample-v005-',sheetPath='Sheet 001/Sample-v005-'
  const raw=unzipSync(result.file)
  assert.equal(paths.length,8)
  assert(raw['00 - Start here - Sample-v005-Build guide.pdf'])
  assert(raw['01 - CNC/Setup data/Sample-v005-key-schedule.csv'])
  assert(raw['90 - Edit in Studio/Sample-v005-design.hex.json'])
  assert(!Object.keys(raw).some(path=>path.startsWith('99 - ')))
  const setup=strFromU8(files[prefix+'setups.csv']),ops=strFromU8(files[prefix+'edge-operations.csv'])
  assert(setup.includes(',B,no,B,15,1'))
  assert.equal(ops.trim().split('\n').length,1+2*6*4)
  assert(ops.includes(',30,60')&&ops.includes(',45,90'))
  const nested=strFromU8(files[sheetPath+'sheet-001-B-finish.step'])
  assert.equal(nested.split('MANIFOLD_SOLID_BREP(').length-1,15)
  const finish=strFromU8(files[sheetPath+'sheet-001-B-finish.dxf'])
  assert.equal(finish.split('SLOT_THROUGH').length-1,2)
  assert(finish.includes('REF_MITER_60DEG')&&finish.includes('REF_MITER_90DEG'))
  assert(finish.includes('ID_CENTER_60DEG_0.5MM')&&finish.includes('\r\n42\r\n1\r\n'))
  assert(!finish.includes('ENGRAVE_0.6MM'))
  await checkEngraving(files[sheetPath+'sheet-001-B-finish.step'],finish,60,-.5,doc.thickness,9)
  await globalThis.onmessage({data:{d:doc,mode:'kit',stem:'Sample-v005',references:true}})
  assert(!result.error,result.error)
  const full=unzipSync(result.file)
  for(const [path,data] of Object.entries(raw))if(!path.endsWith('.step'))assert.deepEqual(full[path],data,path)
  for(const path in full)if(!raw[path])assert(path.startsWith('99 - Reference/'),path)
  assert(full['99 - Reference/Sample-v005-Templates - Letter.pdf'])
  assert(full['99 - Reference/Sample-v005-Drawing set.pdf'])
  const sheet=strFromU8(readKit(result.file)['sheet-layout/Sample-v005-sheet-001.dxf'])
  assert.equal(sheet.split('SLOT_THROUGH').length-1,2)
  assert.equal(sheet.split('CUT_OUTSIDE_BLANK').length-1,12)
  assert(sheet.includes('ID_CENTER_60DEG_0.5MM')&&sheet.includes('REF_MITER_DO_NOT_CUT'))
  continue
 }
 assert(!has('sheet-layout.csv')&&!has('Pattern index.csv')&&!has('.txt'))
 assert.equal(has('cuts.csv'),panel)
 const raw=unzipSync(result.file)
 const guide=pdfText(raw['00 - Start here - Sample-v005-Build guide.pdf'])
 assert.equal(!!raw['02 - Patterns and drawings/Sample-v005-Templates - Letter.pdf'],panel)
 assert.equal(!!raw['01 - Patterns and drawings/Sample-v005-Templates - Letter.pdf'],solidMode==='manual')
 if(panel){
  assert.equal(paths.length,4)
  assert(guide.includes('Stock list')&&guide.includes('cuts.csv'))
  assert(!/DXF|STL/i.test(guide))
  assert(strFromU8(files['Sample-v005-Templates - Letter.pdf'],true).includes('/MediaBox [0 0 612 792]'))
 }else if(print){
  assert.equal(paths.length,2+platePlan(validate(doc),resolve(validate(doc))).bins.length)
  for(const p of paths.filter(n=>n.endsWith('.stl')))assert(guide.includes(p.slice('Sample-v005-'.length)))
  assert(guide.includes('PLA estimate')&&guide.includes('100%'))
 }else if(solidMode==='manual'){
  assert.equal(paths.length,4)
  assert(guide.includes('View 02'))
 }else{
  const data=resolve(validate(doc))
  assert.equal(paths.length,data.parts.length+3)
  for(const p of paths.filter(n=>n.endsWith('.step')))assert(guide.includes(p.slice('Sample-v005-'.length)))
  assert(guide.includes('butterfly-key.step'))
 }
 await globalThis.onmessage({data:{d:doc,mode:'kit',stem:'Sample-v005',references:true}})
 assert(!result.error,result.error)
 const full=unzipSync(result.file)
 for(const [path,bytes] of Object.entries(raw))if(!path.endsWith('.step'))assert.deepEqual(full[path],bytes,path)
 for(const path in full)if(!raw[path])assert(path.startsWith('99 - Reference/')||print&&path.startsWith('02 - Replacement parts/'),path)
 if(print)assert(full['02 - Replacement parts/Sample-v005-tile-001.stl'])
 if(method==='cnc')assert(full['99 - Reference/profiles/Sample-v005-tile-001.dxf'])
 if(panel)assert(strFromU8(full['99 - Reference/Sample-v005-Pattern index.csv']).includes('U-key,1,'))
}
import {shopSize,levelInches,inches,parseInches,inchGrid,snapGrid,paperInches,roughMark} from './units.js'
import {writeSTEP} from './step.js'
import {keyPart,partsForCAM,camDXF} from './cam.js'
// Two-digit engraving with islands and a separate orientation bar.
{
 const d=validate({...sample('square'),method:'cnc',solidMode:'cnc',numbers:true,
  tiles:[{q:0,r:0}],width:80,bevel_enabled:true,bevel_width:1,bevel_height:1})
 const t={...resolve(d).parts[0],i:87}
 const [part]=partsForCAM(d,t)
 const mesh=build(d,t)
 closed(mesh)
 const {bytes}=await writeSTEP([part])
 const volume=await checkEngraving(bytes,camDXF(part),90,.3,0,15)
 const plain=await writeSTEP([{...part,engraving:null}])
 const {strokes}=part.engraving
 // Rectangular travel sweeps a triangle. Each pair of ends forms one cone.
 const expected=strokes.reduce((v,[[x,y],[u,w]])=>v+.09*Math.hypot(u-x,w-y)+Math.PI*.009,0)
 assert.ok(Math.abs(plain.volume-volume-expected)<.00001)
 assert.ok(Math.abs(meshVolume(mesh)-volume)<.025)
 assert.notEqual(meshKey(d,t),meshKey(d,{...t,engraving:undefined}))
}
import {sizes,keyDepth} from './joints.js'
for(const n of [8,16,64])for(const [lo,hi] of [[44,600],[44/Math.sqrt(3),120/Math.sqrt(3)],[24,180],[110,120],[.2,2]]){
 const grid=inchGrid(lo,hi,n)
 assert(grid.min>=lo&&grid.max<=hi)
 assert(grid.min-lo<grid.step&&hi-grid.max<grid.step)
 for(const v of [grid.min,grid.max,grid.step])assert(Math.abs(v*n/25.4-Math.round(v*n/25.4))<1e-9)
}
assert.equal(inches(50.8),'2')
assert.equal(levelInches(59.2667),'2 1/3')
assert.equal(shopSize(93.1333,true),'3 2/3')
{
 const saw={method:'panel',inch:true,sheetMode:'saw'}
 assert.equal(roughMark(147.6375,false),'~147.6')
 assert.equal(roughMark(37,true),'~1 7/16')
 assert.equal(roughMark(12.7,true),'1/2')
 assert.deepEqual(snapGrid(1.1,9.9,.5),{min:1.5,max:9.5,step:.5})
 assert.equal(paperInches(saw,37.7),'~1 1/2')
 assert.equal(paperInches(saw,25.4*1.53125),'1 17/32')
 assert.equal(paperInches(saw,25.4*1.515625),'1 33/64')
 assert.equal(paperInches(saw,12.9,true),'0.508')
 assert.equal(paperInches(saw,12.7,true),'1/2')
 assert.equal(paperInches(saw,5.6,true),'0.22')
 assert.equal(paperInches(saw,5.5,true),'0.217')
 assert.equal(paperInches(saw,.1),'0.004')
 assert.equal(paperInches({...saw,sheetMode:'cnc'},37.7),'1.4843')
 assert.equal(paperInches({...saw,method:'print'},37.7),'1.4843')
 for(let v=4;v<=600;v+=.137){
  const mark=paperInches(saw,v)
  assert(Math.abs(parseInches(mark.replace('~',''))*25.4-v)<=25.4/32+.00006)
 }
}
assert.equal(inches(6),'0.2362')
assert.equal(inches(25.4*1.875),'1 7/8')
assert.equal(parseInches('2 1/2'),2.5)
assert(Number.isNaN(parseInches('3/0')))
for(const keySize of ['autoIn','autoMM'])for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']){
 const d={...(layout?sample(layout):studies.Vortex),method:'cnc',keySize,width:220}
 const {joint,parts}=resolve(d)
 assert(!joint.error,joint.error)
 d.resolvedKey=joint.id
 assert(joint.id.startsWith(keySize==='autoIn'?'i':'m'))
 const [len,depth]=sizes[joint.id]
 const key=keyPart(d)
 assert.equal(key.h,depth)
 assert(Math.abs(Math.max(...key.path.map(p=>p[0]))*2-len)<1e-9)
 const t=parts.find(t=>t.sides.length)
 const m=build(d,t),items=partsForCAM(d,t,m)
 const dx=camDXF(items[0])
 assert(dx.includes('POCKET_BOTTOM_'+depth+'MM')&&dx.includes('\r\n42\r\n'))
 const {volume,bytes}=await writeSTEP(items)
 assert(Math.abs(volume-meshVolume(m))<Math.max(.2,volume*.00003))
 assert(strFromU8(bytes).includes('CYLINDRICAL_SURFACE'))
}
assert(resolve({...studies.Vortex,method:'cnc',keySize:'m96'}).joint.error)
for(const options of [{...workshop},{...workshop,capStock:4.9,lid:'overlay'},{...workshop,join:'butterfly',lid:'overlay',thickness:6},{...workshop,plate:true,join:'straight',lid:'inset'}]){
 const d={...options,tiles:studies.Vortex.tiles,numbers:true,minimum:100,maximum:120}
 const t=resolve(d).parts[7],mesh=build(d,t)
 const items=partsForCAM(d,t,mesh)
 const {volume}=await writeSTEP(items)
 assert(Math.abs(volume-meshVolume(mesh))<2,'STEP vs preview, ID 8')
}
console.log('CNC solid and panel STEP, key selection, fractional input and CAM contour checks passed')
const triangles={...sample('triangle'),method:'panel',plate:false,join:'u',width:200,thickness:6,tiles:Array.from({length:7},(_,q)=>({q,r:0,height:70+q}))}
const tf=panelFamilies(resolve(triangles).parts)
assert.equal(tf.length,1)
await globalThis.onmessage({data:{d:triangles,mode:'kit',references:true}})
assert(!result.error,result.error)
const archive=readKit(result.file)
{
 const d={...sample('mixed'),method:'panel',width:50.8/(Math.SQRT2-1),plate:false,thickness:6,join:'u',lid:'miter',pattern:'Level',minimum:50.8}
 const data=resolve(d),sets=patternsFor(d,data)
 const ordered=templates(d,data,false).walls
 const runs=wallRuns(ordered)
 assert.equal(runs.reduce((n,r)=>n+r.slots,0),2*data.edges.length)
 assert.equal(runs.reduce((n,r)=>n+r.total,0),data.parts.reduce((n,t)=>n+t.n,0))
 const oct=panelFamilies(data.parts).find(g=>g[0].tile.n===8)
 const sq=panelFamilies(data.parts).find(g=>g[0].tile.n===4)
 const batch=panelSchedule(sq,sq,d,templates(d,data,false).walls)
 for(const label of ['MAKE 4 SQUARE TILES','16 slotted walls  +  4 caps','TOP VIEW OF EACH TILE','One centered slot in every wall','Wall pattern   /   P'])assert(batch.includes(label),label)
 const simple=panelSchedule(oct,oct,d)
 for(const label of ['TURN','TOTAL','CAP','BASE','WALL HEIGHT'])assert(!simple.includes('>'+label+'<'))
 assert(simple.includes('Wall height 50.8 mm')&&simple.includes('>SLOT SIDES<'))
 const closed=panelSchedule(oct,oct,{...d,plate:true,lid:'overlay',join:'straight'})
 assert(closed.includes('and base B')&&closed.includes('>BASE POCKET SIDES<')&&closed.includes('Wall height 35.8 mm'))
 assert.equal(sets.find(g=>g.kind==='U-key').ids.length,data.edges.length)
 assert.equal(sets.filter(g=>g.kind==='Cap').length,2)
 assert.equal(sets.filter(g=>g.kind==='Slotted wall').flatMap(g=>g.ids).length,2*data.edges.length)
 assert.equal(sets.reduce((n,g)=>n+g.ids.length,0),129)
 const big=templates(workshop,resolve(workshop),true,'Test')
 assert(big.csv.split('\n').slice(1).some(row=>+row.split(',')[4]>+row.split(',')[3]))
}
await globalThis.onmessage({data:{d:triangles,mode:'kit'}})
assert(!result.error,result.error)
const concise=readKit(result.file)
const countPDF=files=>strFromU8(files['Drawing set.pdf'],true).match(/\/Type \/Page\b/g).length
// A chain of seven tiles has six single-link seams and one placement page.
assert.equal(strFromU8(archive['drawings/key-schedule-1.svg']).match(/>ONLY LINK</g).length,6)
assert(!concise['Drawing set.pdf'])
assert.deepEqual(concise['Templates - Letter.pdf'],archive['Templates - Letter.pdf'])
assert(countPDF(archive)>7)
assert(strFromU8(archive['drawings/wall-details-001.svg']).includes('Template p.'))
assert(strFromU8(archive['drawings/wall-blanks-001.svg']).includes('SHORTEST FIRST'))
const cutHeights=strFromU8(archive['cuts.csv']).split('\n').filter(r=>/^\d+,T/.test(r)).map(r=>Number(r.split(',')[4]))
assert(cutHeights.length===21&&cutHeights.every((v,i)=>!i||v>=cutHeights[i-1]))
const schedule=strFromU8(archive['drawings/tile-001-panels.svg'])
assert(!schedule.includes('>TURN<')&&schedule.includes('Mark S01')&&schedule.includes('>WALL HEIGHT<'))
assert.equal(Object.keys(archive).filter(k=>k.startsWith('drawings/tile-')).length,3)
for(let i=0;i<7;i++){
 assert(schedule.includes('>T0'+(i+1)+'<'))
 assert(schedule.includes('>'+(64+i)+'<'))
}
console.log('Four method kits and seven triangular panel sets passed')
// Pearl has multiple assembly orientations for a single square template.
for(const plate of [false,true]){
 const d={...gallery('rhombi').find(t=>t.name==='Pearl'),method:'panel',width:101.6,minimum:60,maximum:120,plate,join:plate?'straight':'u',lid:'miter',thickness:6}
 const data=resolve(d),plan=sheetPlan(d,data)
 const caps=patternsFor(d,data).filter(g=>g.kind==='Cap')
 assert.equal(caps.length,3)
 assert(!templates(d,data,true).csv.includes('Ring guide'))
 for(const p of plan.bins.flatMap(b=>b.items).filter(p=>p.origin)){
  const tile=data.parts[Number(p.id.slice(1))-1]
  assert(Math.abs(p.shape[0][1])+Math.abs(p.shape[1][1])<1e-5)
  if(tile.n===4)assert(Math.abs(p.netW-101.6)+Math.abs(p.netH-101.6)<1e-5)
  const frame=cutFrame(tile)
  tile.points.forEach((q,i)=>frame.rotate(q).forEach((v,j)=>assert(Math.abs(v-p.origin[j]-p.shape[i][j])<1e-5)))
 }
}
for(const [width,size] of [[38,8],[64,16],[84,20],[101.6,24],[112,28]]){
 const d=validate({...gallery(width===64?'square':'rhombi')[1],method:'print',width,minimum:24,maximum:24,bevel_enabled:true,bevel_height:2,bevel_width:2})
 const data=resolve(d)
 assert.equal(data.joint.id,size)
 const original=resolve({...d,printSize:'original'}).joint
 assert.equal(original.id,size===8?8:16)
 const design={...d,resolvedKey:size,jointDepth:data.joint.depth}
 const key=build(design)
 closed(key);checkDrawing(key,null,design)
 assert(Math.abs(views(key).bounds[0][1]*2-size-.1)<.001)
 closed(build.fitPlate(design,testPair(d,data)))
 for(const t of data.parts.slice(0,9)){
  const mesh=build(design,t)
  closed(mesh)
  assert(Math.abs(views(mesh).bounds[2][1]-t.h)<.001)
 }
}
const kits=[]
for(const inch of [false,true]){
 await globalThis.onmessage({data:{d:workshop,mode:'kit',references:true,inch}})
 assert(!result.error,result.error)
 kits.push(readKit(result.file))
}
const [metricKit,imperialKit]=kits
for(const name of Object.keys(metricKit).filter(n=>/\.(stl|dxf|json)$/.test(n)))assert.deepEqual(imperialKit[name],metricKit[name])
const workshopSummary=strFromU8(imperialKit['Workshop summary.txt'])
assert(workshopSummary.includes(' lb')&&workshopSummary.includes('15 pieces'))
assert(!/hands-on|labor benchmark| h included/.test(workshopSummary))
assert(strFromU8(imperialKit['cuts.csv']).includes('thickness_in'))
assert(strFromU8(imperialKit['drawings/tile-001-panels.svg']).includes('Side stock 1/2 in'))
assert(strFromU8(imperialKit['seats.csv']).includes(',0.75,u-key,0.5,'))
console.log('Workshop summary, inch drawings and unchanged machine geometry passed')
import {sheetPlan,sheetFiles,sawMarks} from './sheets.js'
for(const grain of ['vertical','horizontal','mixed'])for(const sheetMode of ['saw','cnc'])for(const wrap of [true,false]){
 const d={...workshop,...{layout:undefined},grain,sheetMode,wrap,wood:'Ash',stain:'Honey',width:260,kerf:3.175,bit:6.35}
 const data=resolve(d),plan=sheetPlan(d,data)
 assert.equal(plan.oversize.length,0)
 assert.equal(plan.splits.length,0)
 const ids=new Set()
 for(const bin of plan.bins)for(const [i,p] of bin.items.entries()){
  assert(!ids.has(p.id));ids.add(p.id)
  assert(bin.boardW<=2438.4&&bin.boardH<=1219.2)
  assert(p.x+p.w+plan.margin<=bin.boardW+.00001&&p.y+p.h+plan.margin<=bin.boardH+.00001)
  if(plan.cnc)assert.equal(p.netW,undefined)
  else {
   assert(p.w-p.netW>=2.9999&&p.h-p.netH>=2.9999)
   const prev=bin.items[i-1]
   const along=bin.across?'y':'x',off=bin.across?'x':'y',span=bin.across?'h':'w'
   const same=prev&&prev.strip===p.strip
   assert(Math.abs(p[along]-(same?prev[along]+prev[span]+plan.gap:0))<1e-5)
   assert(Math.abs(p[off]-(prev?prev[off]+(same?0:prev.stripSize+plan.gap):0))<1e-5)
  }
  assert(p.x>=plan.margin&&p.y>=plan.margin&&p.x+p.w<=2438.4-plan.margin+.00001&&p.y+p.h<=1219.2-plan.margin+.00001)
  for(const q of bin.items.slice(0,i)){
   assert(Math.max(p.x-q.x-q.w,q.x-p.x-p.w,p.y-q.y-q.h,q.y-p.y-p.h)>=plan.gap-.00001)
  }
  if(plan.wrap&&p.group&&p.id.endsWith('02')){
   const q=bin.items[i-1]
   assert.equal(q.group,p.group)
   assert(Math.abs(p.turn?p.y-q.y-q.h-plan.gap:p.x-q.x-q.w-plan.gap)<.00001)
  }
 }
 assert.equal(ids.size,15)
 assert.equal(sheetFiles(plan,false).files['sheet-layout.csv'].split('\n').length,16)
}
console.log('Saw and CNC clearance, grain runs and stock coverage passed')
import {finishUniforms} from './timber.js'
for(const sheen of ['Matte','Satin','Gloss'])for(const lightRig of ['Studio','Warm','Raking']){
 const preview=validate({...workshop,wood:'Oak',stain:'Honey',strength:42,sheen,lightRig})
 assert.equal(finishUniforms(preview).finishParams.value.x,.42)
 assert.deepEqual(resolve(preview),resolve(workshop))
}
for(const invalid of [{strength:101},{sheen:'bad'},{lightRig:'bad'}])assert.throws(()=>validate({...workshop,...invalid}))

const vd={...gallery('voronoi')[0],method:'panel',plate:false,thickness:3,tiles:[{q:0,r:0}]}
await globalThis.onmessage({data:{d:vd,mode:'kit',references:true}})
assert(!result.error,result.error)
const vf=readKit(result.file)
assert(strFromU8(vf['drawings/000-assembly.svg']).includes('1 TILE / 1 OUTLINE / 0 KEYS'))
assert(strFromU8(vf['drawings/tile-001-panels.svg']).includes('No key cuts'))
assert(!pdfText(vf['Build guide.pdf']).includes('T08-S03'))
assert(vf['components/tile-001/cap.stl'])
assert(!vf['components/tile-001/base.stl'])
assert(strFromU8(vf['drawings/000-assembly.svg']).includes('PANEL JOINTS'))
assert(strFromU8(vf['drawings/tile-001.svg']).includes('TEAL = JOINTS'))
assert(strFromU8(vf['drawings/tile-001-panels.svg']).includes('Cap joint'))
for(let i=1;i<=resolve(vd).parts[0].n;i++){
 const label='T01-S'+String(i).padStart(2,'0')
 assert(vf['components/tile-001/'+label+'.stl'])
 assert(strFromU8(vf['profiles/'+label+'.dxf']).includes(label))
 assert(strFromU8(vf['cuts.csv']).includes(label))
 assert(strFromU8(vf['drawings/tile-001-panels.svg']).includes(label))
}


// Custom geometry must work without loading any example designs.
import {drawingPDF} from './pdf.js'
import {patternViews,jointView} from './partViews.js'
import {sequence,guidePages} from './guide.js'
import {build as bundle} from 'esbuild'
const graph=await bundle({entryPoints:['worker.js','step.js'],bundle:true,packages:'external',format:'esm',write:false,metafile:true,outdir:'dist'})
for(const path of Object.keys(graph.metafile.inputs))assert(!/gallery\.js|\.hex\.json/.test(path),path)
assert.throws(()=>validate({...studies.Vortex,extraStudyField:1}))
// A hand-drawn trio has twelve plain walls and six slotted walls.
{
 const d=validate({...gallery()[0],name:'Trio',method:'panel',join:'auto',lid:'overlay',plate:false,thickness:6.35,capStock:'wall',kerf:3.175,width:101.6,minimum:50.8,maximum:101.6,pattern:'Level',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}]})
 const data=resolve(d),plan=sheetPlan(d,data)
 const guide=guidePages({...d,inch:true},data,plan)
 const sheet=name=>guide.find(p=>p.title===name).svg
 assert(sheet('Caps').includes('1 5/32 in from each end'))
 assert.match(sheet('Caps'),/2 in up each side/)
 assert.match(sheet('Caps'),/30° either side of vertical/)
 const layout=sheet('Sheet 01   /   Blank layout'),marks=guide.filter(p=>p.title.startsWith('Sheet 01   /   Crosscut marks')).map(p=>p.svg).join('')
 for(const mark of ['4 3/4','6 3/4','8 3/4'])assert(layout.includes('>'+mark+'<'))
 for(const mark of ['4 1/8','8 3/8','12 5/8','16 3/4','22 15/16'])assert(marks.includes('>'+mark+'<'))
 assert(sheet('Connecting keys').includes('SEATED'))
 assert(!marks.includes('>15 3/8<')&&!marks.includes('>14<'))
 assert(marks.includes(' ×3<'))
 assert(marks.includes('MARK FROM ZERO')&&!marks.includes('ROUGH W × L</text>'))
 assert(!guide.some(p=>p.title.includes('Printed jigs')))
 const aids=guidePages({...d,inch:true,includeAids:true},data,plan)
 const marked=aids.filter(p=>p.title.includes('Printed jigs')).map(p=>p.svg).join('')
 assert(marked.includes('Key opening')&&marked.includes('Wall slot')&&marked.includes('Cap corners')&&marked.includes('U-key strip'))
 assert(marked.includes('<circle cx='))
 assert(aids.some(p=>p.title.startsWith('Tall corner')&&p.svg.includes('Print 6 identical shoes')))
 const bytes=Buffer.from(drawingPDF(['<svg><circle cx="62" cy="37" r="4" fill="#ffffff"/></svg>']))
 const markArt=unzlibSync(bytes.subarray(bytes.indexOf('stream\n')+7,bytes.indexOf('\nendstream')))
 assert(strFromU8(markArt).includes('66 37 m '),'PDF hole centers must follow their SVG coordinates')
 assert(guide.some(p=>p.title.includes('Key strip')&&p.svg.includes('STOP')))
 for(const g of patternsFor(d,data)){
  const copies=paperCopies(g,30,30)
  assert.equal(copies.length,Math.min(g.ids.length,16))
  assert.equal(paperCopies(g,190,200).length,1)
  const svg=patternViews(g)
  assert(!/NaN|undefined|Infinity/.test(svg))
  const occupied=new Set()
  for(const [,poly] of svg.matchAll(/<polygon points="([^"]+)"/g)){
   for(const point of poly.split(' ')){
    const [x,y]=point.split(',').map(Number)
    assert(x>=150&&x<=201&&y>=12&&y<=44)
    occupied.add([x>175.5,y>28].join('/'))
   }
  }
  assert.equal(occupied.size,4)
  assert.deepEqual([...svg.matchAll(/>(FACE|ISO|TOP|BOTTOM)</g)].map(m=>m[1]),['FACE','ISO','TOP','BOTTOM'])
  if(g.kind==='Slotted wall'){
   // The bottom projection sees the slot floor between two lands.
   const counts=svg.split('</text>').slice(0,4).map(v=>v.split('<polygon ').length-1)
   assert.equal(counts[0],1)
   assert.equal(counts[2],1)
   assert.equal(counts[3],3)
  }
 }
 const key=fork(fitFork(d,data.parts,data.edges))
 for(const lift of [0,key.height*2]){
  const svg=jointView(key,[50,50,90,90],lift)
  // One continuous notched face on the visible wall in both views.
  assert([...svg.matchAll(/<polygon points="([^"]+)"/g)].some(m=>m[1].split(' ').length===8))
 }
 for(const across of [true,false])for(const gap of [3.175,2.86]){
  const bin=sheetPlan({...d,kerf:gap},data).bins[0]
  // Transpose an actual job to check both packing axes with the same rip list.
  const rows=sawMarks(across===bin.across?bin:{...bin,across,items:bin.items.map(p=>({...p,x:p.y,y:p.x,w:p.h,h:p.w}))})
  assert.equal(rows.flatMap(r=>r.cuts).length,bin.items.length)
  const check=(list,limit)=>{
   let start=0
   for(const v of list){
    assert(Math.abs(v.start-start)<1e-5 && v.end<=limit+1e-6)
    assert(Math.abs(v.end-start-(v.length??v.width))<1e-5)
    start=v.end+gap
   }
  }
  check(rows,bin.across?bin.boardW:bin.boardH)
  for(const r of rows)check(r.cuts,bin.across?bin.boardH:bin.boardW)
 }
 assert(sheet('Wall panels').replace(/\s+/g,' ').includes('12 plain / 6 slotted'))
 assert.equal((sheet('Tile schedule').match(/stroke-width="5"/g)||[]).length,6)
 assert(sheet('Tile schedule').includes('S05 S06'))
 const wall=sheet('Wall panels').split('>P004<')[1]
 assert.equal(wall.match(/<polygon points="([^"]+)"/)[1].split(' ').length,8)
 assert(!guide.some(p=>/Strip order|Dry-fit the wall ring|rough blanks to parts/.test(p.title)))
}
const layouts=[undefined,'mixed','square','triangle','strip','weave',...Object.keys(families),'voronoi']
let checked=0
for(const layout of layouts)for(const doc of gallery(layout)){
 for(const method of ['print','cnc','panel']){
  const input=validate({...doc,method,thickness:3,plate:false,join:'u',keySize:'autoMM'})
  const renamed={...input,name:'My own design'}
  const data=resolve(input)
  assert.deepEqual(resolve(renamed),data)
  const {parts,edges}=data
  const page=d=>assembly(d,parts,edges.length).replace('>'+d.name+'<','>TITLE<')
  assert.equal(page(input),page(renamed))
  if(connectionGroups(data)===1){
   const seen=new Set(),used=[]
   for(const step of sequence(data)){
    for(const i of step.added){
     assert(!seen.has(i))
     if(seen.size)assert(edges.some(([a,b])=>a===i&&seen.has(b)||b===i&&seen.has(a)))
     seen.add(i)
    }
    for(const k of step.keys){
     const [a,b]=edges[k]
     assert(seen.has(a)&&seen.has(b)&&(step.added.includes(a)||step.added.includes(b)))
     used.push(k)
    }
   }
   assert.equal(seen.size,parts.length)
   assert.deepEqual(used.sort((a,b)=>a-b),edges.map((_,k)=>k))
  }
  checked++
 }
}
console.log(checked+' study and method combinations invariant under renaming')

// Deliberately use familiar names on an unrelated hand-drawn, asymmetric design.
// Compare the generated files, not just the input parameters or cache keys.
const custom={schema_version:2,layout:'square',width:93.5,minimum:30,maximum:114,
 pattern:'Gradient',angle:23,wavelength:183,phase:0,crown_q:0,crown_r:0,step:0,
 bevel_enabled:true,bevel_width:.75,bevel_height:1.05,palette:'Ember',fluted:false,
 numbers:true,bed_x:256,bed_y:256,bed_z:256,
 tiles:[{q:-4,r:3,height:25.4},{q:-3,r:3,height:99},{q:-3,r:4,height:56}]}
async function exportCustom(settings,name){
 const d={...custom,...settings,name}
 await globalThis.onmessage({data:{d,mode:'kit',references:true}})
 assert(!result.error,result.error)
 const files=readKit(result.file)
 assert(strFromU8(files['drawings/000-assembly.svg']).includes('>3 TILES / '+(d.method==='panel'?'1 OUTLINE':'3 BODY TYPES')+' / 2 KEYS<'))
 const pages=[...strFromU8(files['Drawing set.html']).matchAll(/src="([^"]+\.svg)"/g)].map(m=>strFromU8(files[m[1]]))
 assert.deepEqual(files['Drawing set.pdf'],drawingPDF(pages))
 await globalThis.onmessage({data:{d,mode:'guide'}})
 assert(!result.error,result.error)
 assert.deepEqual(files['Build guide.pdf'],result.file)
 const doc=validate(d),data=resolve(doc)
 const plan=doc.method==='panel'?sheetPlan(doc,data):doc.method==='print'?platePlan(doc,data):null
 if(doc.method==='print'){
  await globalThis.onmessage({data:{d,mode:'plates'}})
  assert(result.filament&&!result.detailed)
  data.filament=result.filament
  const detailed=filamentPlan(plan.bins,data.parts.map(t=>build.filament(build(doc,t))),
   build.filament(build({...doc,resolvedKey:data.joint.id,jointDepth:data.joint.depth}),false))
  for(const [i,p] of detailed.entries())assert(Math.abs(data.filament[i].total/p.total-1)<.03)
 }
 const out={}
 for(const inch of [true,false]){
  const src=guidePages({...doc,inch},data,plan).map(p=>p.svg)
  if(!inch)assert.deepEqual(files['Build guide.pdf'],drawingPDF(src))
  const txt=src.join(' ').replace(/<[^>]+>/g,' ')
  assert(!/NaN|undefined|Infinity/.test(txt))
  assert(!(inch?/\bmm\b/i:/\d in\b/i).test(txt))
  if(doc.method==='panel'){
   assert(src[0].includes('ASSEMBLED SIZE'))
   if(doc.sheetMode==='cnc'){
    assert(src[1].includes('setups.csv')&&src[1].includes('Z zero is the stock bottom'))
    assert(!/Blank sizes|Blank layout|04 - CAM|Paper templates|P00[1-9]/.test(txt))
    for(const b of plan.bins)assert(txt.includes('Sheet '+String(b.number).padStart(3,'0')+'   /   '))
   }else assert(src[1].includes('Stock list')&&txt.includes('Blank sizes'))
   assert.equal(src.some(s=>s.includes('Blank layout')),doc.sheetMode!=='cnc')
   assert(!/Strip order|Set two stops|From rough blanks to parts|Dry-fit the wall ring/.test(txt))
   if(doc.join==='u'&&doc.sheetMode!=='cnc')assert(txt.includes('Heavy lines mark slotted walls'))
   for(const [i,g] of patternsFor(doc,data).entries())if(g.stock&&doc.sheetMode!=='cnc'){
    const code='P'+String(i+1).padStart(3,'0')
    assert(src.some(s=>(s.includes('FINISHED')||g.kind==='Cap'&&s.includes('trimmed blank before bevels'))&&s.includes('>'+code+'<')))
   }
  }
  out['guide'+inch]=src.map(s=>s.replace('>'+name+'<','>TITLE<'))
 }
 for(const [path,bytes] of Object.entries(files)){
  if(path==='Drawing set.pdf'||path==='Build guide.pdf')continue // compressed title changes, compare every source page below
  if(path.endsWith('.step')){
   // Ignore OpenCascade timestamps and global product/occurrence counters only.
   const data=strFromU8(bytes).split('DATA;')[1]
   assert(data)
   out[path]=data.replace(/Open CASCADE STEP translator [\d.]+ \d+/g,'translator').replace(/NEXT_ASSEMBLY_USAGE_OCCURRENCE\('\d+'/g,"NEXT_ASSEMBLY_USAGE_OCCURRENCE('occurrence'")
  }else if(['drawings/000-assembly.svg','Workshop summary.txt','design.hex.json'].includes(path)){
   out[path]=strFromU8(bytes).replace(name,'TITLE')
  }else out[path]=bytes
 }
 return out
}
for(const mode of [
 {method:'print'}, {method:'cnc',solidMode:'manual',keySize:'autoIn'},
 {method:'cnc',solidMode:'cnc',keySize:'autoMM'},
 ...[{plate:false,join:'u',lid:'miter',keyStock:'six',sheetMode:'saw'},
     {plate:true,join:'straight',lid:'overlay',sheetMode:'cnc'},
     {plate:false,join:'butterfly',lid:'inset',sheetMode:'saw'}]
  .map(settings=>({method:'panel',thickness:6.35,...settings}))
]){
 const a=await exportCustom(mode,'Pearl')
 const b=await exportCustom(mode,'Freehand')
 assert.deepEqual(Object.keys(a),Object.keys(b))
 for(const file of Object.keys(a))assert.deepEqual(a[file],b[file],mode.method+' '+file)
}
console.log('Custom export comparison passed across six manufacturing configurations')
{
 const d={...workshop,sheetMode:'cnc',lid:'overlay',bevel_enabled:true,bevel_width:1.5,bevel_height:1.5,cncGap:32}
 const data=resolve(d),plan=sheetPlan(d,data)
 assert.equal(plan.gap,32)
 await globalThis.onmessage({data:{d,mode:'kit',stem:'TwoFace-v001'}})
 assert(!result.error,result.error)
 const files=readKit(result.file),file=name=>strFromU8(files[(name.startsWith('sheet-')?'Sheet 001/':'Setup data/')+'TwoFace-v001-'+name])
 const meta=file('setups.csv').trim().split('\n')[1].split(',')
 assert.equal(meta.slice(4,7).join(','),'A,yes,B')
 const positions=file('part-positions.csv').trim().split('\n').slice(1).map(r=>r.split(','))
 assert.equal(positions.length,30)
 for(const [i,x] of positions.entries())if(x[1]==='A'){
  const y=positions[i+1]
  assert.equal(x[2],y[2])
  assert.equal(x[4],y[4])
  assert(Math.abs(+x[5]+ +y[5]+ +x[7]-Number(meta[3]))<1e-5)
 }
 const a=file('sheet-001-A-bevel.dxf'),b=file('sheet-001-B-finish.dxf')
 assert(a.includes('REF_BEVEL_90DEG')&&!a.includes('SLOT_THROUGH')&&!a.includes('PROFILE_OUTSIDE'))
 assert(!a.includes('ID_CENTER_')&&b.includes('ID_CENTER_60DEG_0.5MM'))
 assert(b.includes('REF_MITER_60DEG')&&b.includes('PROFILE_OUTSIDE')&&!b.includes('REF_BEVEL_90DEG'))
 const rows=file('edge-operations.csv').trim().split('\n').slice(1).map(line=>line.split(','))
 assert.equal(rows.filter(r=>r[1]==='A').length,12)
 assert.equal(rows.filter(r=>r[1]==='B').length,24)
 assert(guidePages(d,data,plan).some(p=>p.svg.includes('Flip about X')))
 const map=guidePages(d,data,plan).find(p=>p.title.startsWith('Sheet 001'))
 assert(map.svg.includes('B files already include the flip')&&map.svg.includes('sheet-001-B-finish'))
 console.log('Registered bevel and miter setups passed')
}
// A sheet of backing blocks needs the matching rim operation after bonding.
// A single unconnected tile should have neither a schedule nor a rim setup.
{
 const d={...workshop,sheetMode:'cnc',plate:false,thickness:6.35,join:'straight',lid:'overlay',capStock:6}
 for(const n of [1,2]){
  const job=validate({...d,tiles:d.tiles.slice(0,n)})
  await globalThis.onmessage({data:{d:job,mode:'kit',stem:'Rim-v001'}})
  assert(!result.error,result.error)
  const raw=unzipSync(result.file),files=Object.keys(raw)
  assert(files[0].startsWith('00 - Start here'))
  assert(!files.some(p=>p.endsWith('key-schedule.csv')))
  const rims=files.filter(p=>p.endsWith('-rim.dxf'))
  assert.equal(rims.length,n===2?2:0)
  for(const path of rims)assert(path.startsWith('01 - CNC/After bonding/')&&strFromU8(raw[path]).includes('REF_RIM_DO_NOT_CUT'))
  const blocks=raw['01 - CNC/After bonding/Rim-v001-blocks.csv']
  assert.equal(!!blocks,n===2)
  const data=resolve(job),plan=sheetPlan(job,data)
  const pages=guidePages(job,data,plan),maps=pages.filter(p=>p.title.startsWith('Sheet '))
  assert.equal(maps.length,plan.bins.length)
  assert.equal(pages.some(p=>p.svg.includes('After bonding')),n===2)
  for(const [i,b] of plan.bins.entries()){
   const number=String(i+1).padStart(3,'0')
   assert(files.some(p=>p.startsWith('01 - CNC/Sheet '+number+'/')&&p.endsWith('.step')))
   if(b.items.every(p=>p.kind==='pad')){
    assert(maps[i].svg.includes('Match block IDs')&&!maps[i].svg.includes('Wall top'))
    for(const p of b.items)assert(strFromU8(blocks).includes('\n'+p.id+','))
   }
  }
 }
 console.log('CNC job folders, secondary operations and single-tile output passed')
}

// Cross-check actual pointer positions and mating seats independently of the drawing code.
import {connectionGroups,markingConflicts} from './model.js'
import {estimate} from './estimate.js'
import {bondLines,samplePath} from './joints.js'
{
 const seam=[[2,-6],[2,6]]
 const [[,left],[,right]]=bondLines([[0,0],[40,0]],0,true,14)
 assert(Math.abs(left[0]-9.9)<1e-6&&Math.abs(right[0]-18.1)<1e-6)
 for(const square of [false,true]){
  assert.deepEqual(bondLines(seam,9,square),[seam])
  const [[,a],[,b]]=bondLines(seam,6,square)
  assert(Math.abs(a[1]+b[1])<1e-6)
  assert(square?Math.abs(b[1]-4.1)<1e-6:b[1]>3.5&&b[1]<4.2)
 }
}
let picks=0,mates=0
function checkPlacement(doc){
 const {parts,edges}=resolve(doc)
 const seats=parts.map(t=>seatLocations(t,1))
 for(const t of parts){
  for(const [i,[x,y]] of t.points.entries()){
   const [u,v]=t.points[(i+1)%t.n]
   // A point just inside every edge, not merely the center.
   const hit=screenCell(t.x+.49995*(x+u),-t.y-.49995*(y+v),doc.width,doc.layout,doc)
   assert.equal(tileKey(hit),tileKey(t),doc.name+' side '+i)
   picks++
  }
 }
 assert.equal(seats.flat().length,2*edges.length)
 for(const [i,j,s] of edges){
  const a=parts[i],b=parts[j],p=seats[i][a.sides.indexOf(s)]
  const matches=seats[j].filter(q=>Math.hypot(a.x+p.x-b.x-q.x,a.y+p.y-b.y-q.y)<1e-5&&Math.cos((p.angle-q.angle)*Math.PI/180)<-.999999)
  assert.equal(matches.length,1)
  mates++
 }
}
for(const layout of layouts)for(const doc of gallery(layout)){
 checkPlacement(doc)
 checkPlacement(miniPrint(doc))
}
for(const sample of gallery('voronoi')){
 const doc={...sample,method:'panel',plate:false,join:'auto',keyStock:3.175,thickness:3}
 const {parts,edges}=resolve(doc)
 assert(edges.length>resolve(sample).edges.length)
 const fit=fitFork(doc,parts,edges)
 for(const t of parts)checkSupports(t,doc.thickness,fit)
 checkPlacement(doc)
}
for(let i=1;i<=64;i++)checkPlacement({...gallery('voronoi')[i%3],seed:111111*i,irregularity:i%2?100:i,width:84+i%37})
console.log(picks+' near-edge pointer checks and '+mates+' matching joint pairs passed')

{
 const input={...custom,name:'Trial',method:'panel',thickness:6.35,plate:false,join:'u',lid:'miter'}
 const legacy=validate({...input,thickness:undefined})
 assert.equal(legacy.thickness,3)
 assert.throws(()=>validate({...input,wood:['Oak']}))
 for(const q of ['0',false,null,[]])assert.throws(()=>validate({...input,tiles:[{q,r:0}]}))
 const tile=resolve({...gallery('twelve')[0],width:56}).parts.find(t=>t.n===3&&t.sides.length===3)
 const base={...input,plate:true,join:'straight'}
 assert.deepEqual(markingConflicts(base,[{...tile,i:107}]),[108])
 assert.deepEqual(markingConflicts({...base,numbers:false},[{...tile,i:107}]),[])
 const issue=async(d,re)=>{
  await globalThis.onmessage({data:{d,mode:'kit'}})
  assert.match(result.error,re)
  assert(!result.file)
 }
 assert.equal(connectionGroups(resolve({...input,tiles:[]})),0)
 await issue({...input,tiles:[]},/at least one/)
 await issue({...input,tiles:[{q:0,r:0},{q:1,r:1}]},/Connect all/)
 await issue({...input,layout:'grand',width:600,tiles:[{q:0,r:0}]},/Oversize blanks/)
 await issue({...input,thickness:24},/needs at least 44\.2/)
 for(const numbers of [false,true]){
  const d={...input,numbers}
  await globalThis.onmessage({data:{d,mode:'kit',references:true,inch:true}})
  assert(!result.error,result.error)
  const kit=readKit(result.file)
  const cap=strFromU8(kit['profiles/tile-001-cap.dxf'])
  const marks=cap.split('\r\nMARK\r\n').slice(1)
  assert.equal(marks.length>0,numbers)
  for(const edge of marks){
   const coords=edge.split('\r\n').slice(2,10)
   for(const k of [1,3,5,7])assert(Math.abs(+coords[k])<=5.51)
  }
  assert(!pdfText(kit['Build guide.pdf']).includes('Cut pockets into the bonded rim'))
 }
 await globalThis.onmessage({data:{d:base,mode:'kit',references:true,inch:true}})
 assert(!result.error,result.error)
 const closed=readKit(result.file)
 assert.match(strFromU8(closed['drawings/tile-001.svg']),/0\.244 in/)
 assert.match(strFromU8(closed['cuts.csv']),/Straight key x 2,straight-key,/)
 assert.match(strFromU8(closed['seats.csv']),/depth_from_base_underside_in/)
 assert(strFromU8(closed['seats.csv']).trim().split('\n').slice(1).every(r=>r.endsWith(',base')))
 const pearlDoc={...pearl,width:101.6,method:'panel',thickness:6,plate:false,join:'u',lid:'miter',minimum:60,maximum:120}
 const pd=resolve(pearlDoc),plan=sheetPlan(pearlDoc,pd)
 const area=plan.bins.flatMap(b=>b.items).reduce((a,p)=>a+p.w*p.h,0)
 assert(estimate(pearlDoc,pd,false)[1].includes((area/1e6).toFixed(1)+' m²'))
 const cnc={...base,sheetMode:'cnc',join:'butterfly'}
 const packed=sheetPlan(cnc,resolve(cnc)),blank=packed.bins.flatMap(b=>b.items).find(p=>p.id==='K1')
 const nested=sheetFiles(packed,false,false,new Map([['key',keyPart(cnc)]])).files
 const lines=Object.values(nested).find(s=>s.includes('CUT_OUTSIDE\r\n')).split('CUT_OUTSIDE\r\n')[1].split('\r\n0\r\nLWPOLYLINE')[0]
 const path=[...lines.matchAll(/10\r\n([\d.]+)\r\n20\r\n([\d.]+)(?:\r\n42\r\n([-\d.]+))?/g)].map(([,x,y,b])=>[+x,+y,+b||0])
 assert.equal(path.length,16)
 for(const [x,y] of samplePath(path,Math.PI/500))assert(x>=blank.x-1e-6&&x<=blank.x+blank.w+1e-6&&y>=blank.y&&y<=blank.y+blank.h)
 const solid={...input,method:'cnc',solidMode:'manual',keySize:'autoIn'}
 const data=resolve(solid)
 const patterns=patternsFor({...solid,resolvedKey:data.joint.id},data)
 const bodies=patterns.filter(g=>g.kind==='Solid blank')
 assert.equal(bodies.flatMap(g=>g.ids).length,data.parts.length)
 assert.equal(bodies.reduce((n,g)=>n+g.ids.length*g.detail.length,0),data.edges.length*2)
 assert.equal(patterns.find(g=>g.kind==='Butterfly key').stock,sizes[data.joint.id][1])
}
console.log('Export rejection, cap engraving, cut datums, stock usage, nested arcs and manual templates passed')
