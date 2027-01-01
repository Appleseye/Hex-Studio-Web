import './test-errors.js'
import './panel-topology.test.js'
import './solid-geometry.test.js'
import './solid-scalene.test.js'
import './solid-braces.test.js'
import './solid-trial.test.js'
import './solid-matches.test.js'
import './solid-growth.test.js'
import './solid-fixtures.test.js'
import './solid-guide.test.js'
import './solid-project.test.js'
import './solid-export.test.js'
import './solid-frame.test.js'
import './solid-integrated.test.js'
import './solid-snap-fit.test.js'
import './solid-snap-clearance.test.js'
import './solid-snap-press.test.js'
import './solid-snap-export.test.js'
import './solid-view.test.js'
import './solid-snap-view.test.js'
import './depth-performance.test.js'
import './studio-isolation.test.js'
import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {cncCheck,cncIssue,cncSpace} from './cnc-space.js'
import {resolve,validate,restoreDesign} from './model.js'
import {applyJointChoice,historyFor} from './editor.js'
import {kitPlan} from './folders.js'
import {designLimitMiB,savedDesign} from './settings.js'
import {designStorage,readDesign} from './storage.js'
import {inspectDesign,checkPlacement} from './checks.js'
import {partsList} from './parts.js'
import {construction,frameAt} from './process.js'
import {families} from './periodic.js'
import {sheetPlan} from './sheets.js'
import {tooling} from './tooling.js'
import {engraving} from './engraving.js'
import {guidePages} from './guide.js'
import {simplerHeights} from './estimate.js'
import {miterMark} from './shop-marks.js'
import {seatWork,stopFace,turnWork} from './cap-station.js'
import {toStation} from './cap-process.js'
import {wallSet} from './fabrication.js'
import {platePlan} from './plates.js'

import {studioOrbit} from './orbit.js'
import {gridScale,gridMarks} from './ruler.js'
import {sequence} from './assembly.js'
import {Group,OrthographicCamera,Vector3,Triangle} from 'three'

// Only offer changes that reduce the actual number of shop heights. The
// proposed settings must still fit the stock, and pinned heights stay pinned.
{
 const design=validate({...gallery()[0],tiles:Array.from({length:17},(_,q)=>({q,r:0})),
  width:112,minimum:50.8,maximum:101.6,pattern:'Staircase',levels:17,increment:undefined,step:0,
  method:'panel',plate:false,lid:'overlay',capStock:'wall',thickness:6.35,join:'auto',
  stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35,bevel_enabled:true})
 const tip=(d,inch=true)=>simplerHeights(d,resolve(d),inch)
 const original=JSON.stringify(design)
 for(const [inch,pitch,count] of [[true,6.35,9],[false,5,11]]){
  const result=tip(design,inch)
  assert.equal(result.before,17)
  assert.equal(result.after,count)
  assert.equal(result.increment,pitch)
 }
 assert.equal(JSON.stringify(design),original)
 const custom={...design,tiles:design.tiles.map((t,i)=>i===1?{...t,height:99}:t)}
 assert.equal(tip(custom).after,10)
 assert.equal(tip({...design,boardWidth:50}),undefined)
 assert.equal(tip({...design,method:'print'}),undefined)
 assert.equal(tip({...design,tiles:design.tiles.map((t,i)=>({...t,height:60+i}))}),undefined)
}

// Check the path during the drag. A free trackball can return to its start
// yet tilt the horizon mid-drag, especially after several separate gestures.
{
 const camera=new OrthographicCamera(-400,400,300,-300,.01,4000)
 camera.up.set(0,0,1)
 camera.position.set(0,-1000,0)
 const canvas=Object.assign(new EventTarget(),{style:{},clientWidth:800,clientHeight:600,
  setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})})
 // Reproduce bubbling of captured pointer moves to the owner document.
 canvas.ownerDocument=canvas
 globalThis.matchMedia=()=>({matches:false})
 const orbit=studioOrbit(camera,canvas)
 delete globalThis.matchMedia
 let picks=0
 orbit.addEventListener('pick',()=>picks++)
 const send=(name,x,y,id=1,extras={})=>canvas.dispatchEvent(Object.assign(new Event(name),{
  pointerType:'mouse',pointerId:id,isPrimary:id===1,clientX:x,clientY:y,pageX:x,pageY:y,button:0,...extras}))
 const expected=(dx,dy)=>{
  const rate=2*Math.PI*.68/600
  const yaw=-dx*rate,pitch=dy*rate
  const wanted=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch))
  camera.updateMatrixWorld()
  const position=camera.position.clone().sub(orbit.target)
  assert.ok(Math.abs(position.length()-1000)<1e-6)
  assert.ok(position.normalize().distanceTo(wanted)<1e-8)
  assert.ok(Math.abs(camera.matrixWorld.elements[2])<1e-8,'horizontal axis must stay level')
  assert.ok(camera.matrixWorld.elements[6]>0,'world up must stay up')
 }
 for(const width of [800,320]){
  canvas.clientWidth=width
  send('pointerdown',100,300)
  for(let i=1;i<=360;i++){
   const a=i*Math.PI/180,x=90*(1-Math.cos(a)),y=90*Math.sin(a)
   send('pointermove',100+x,300+y)
   expected(x,y)
  }
  send('pointerup',100,300)
 }
 canvas.clientWidth=800
 let dx=0,dy=0
 for(const [x,y] of [[135,88],[-104,12],[100,-200],[-131,100]]){
  send('pointerdown',400,300);send('pointermove',400+x,300+y);send('pointerup',400+x,300+y)
  expected(dx+=x,dy+=y)
 }
 assert.equal(picks,0)
 send('pointerdown',400,300);send('pointerup',400,300);assert.equal(picks,1)
 const touch=(name,x,id)=>send(name,x,300,id,{pointerType:'touch'})
 touch('pointerdown',200,1);touch('pointerdown',600,2)
 touch('pointermove',650,2)
 assert.ok(Math.abs(camera.zoom-1.125)<1e-8)
 assert.ok(orbit.target.x<0)
 const pose=camera.quaternion.clone()
 touch('pointerup',650,2);touch('pointermove',200,1);touch('pointercancel',200,1)
 assert.ok(pose.angleTo(camera.quaternion)<1e-7)
 assert.equal(picks,1)
 const cursor=new Vector3(.5,.25,0)
 camera.updateMatrixWorld()
 const point=cursor.clone().unproject(camera)
 send('wheel',600,225,1,{deltaMode:0,deltaX:0,deltaY:-100})
 camera.updateMatrixWorld()
 assert.ok(cursor.distanceTo(point.project(camera))<1e-8)
 orbit.dispose()
 camera.quaternion.identity()

 const origin=new Vector3(-150,125,0),extent=new Vector3(300,250,200)
 camera.zoom=1;camera.updateProjectionMatrix()
 camera.position.set(0,0,1000);camera.updateMatrixWorld()
 for(const inch of [false,true]){
  const scale=gridScale(inch)
  assert.ok(Math.abs(scale.major-scale.minor*6)<1e-8)
  assert.ok(Math.abs(scale.major-scale.step*(inch?25.4:1))<1e-8)
  const marks=gridMarks(camera,800,600,origin,extent,{xy:true},scale)
  assert.deepEqual(marks.filter(m=>m.first).map(m=>m.axis),['X','Y'])
  for(const m of marks)assert.ok(Math.abs((m.axis==='X'?m.p.x-250:m.p.y-175)-m.n*scale.major)<1e-6)
 }
 camera.up.set(0,0,1);camera.position.set(530,-700,650);camera.lookAt(0,0,80);camera.updateMatrixWorld()
 const marks=gridMarks(camera,800,600,origin,extent,{xy:true,xz:true,yz:true},gridScale(false))
 assert.deepEqual(marks.filter(m=>m.first).map(m=>m.axis),['X','Y','Z'])
 for(const [i,p] of marks.entries())for(const q of marks.slice(0,i))assert.ok(Math.abs(p.x-q.x)>p.r+q.r||Math.abs(p.y-q.y)>18)
}
console.log('Upright orbit paths, repeated drags, picking, pinch, zoom anchoring and grid measurements passed')

{
 const strip=Array.from({length:17},(_,i)=>({i,x:(i+8)%17,y:0}))
 const edges=strip.flatMap(a=>strip.filter(b=>b.x===a.x+1).map(b=>[a.i,b.i]))
 const walk=sequence({parts:strip,edges}).flatMap(s=>s.added.map(i=>strip[i].x))
 assert.deepEqual(walk,Array.from({length:17},(_,i)=>i))
 assert.throws(()=>sequence({parts:strip,edges:edges.slice(1)}),/separate groups/)
 const parts=Array.from({length:25},(_,i)=>({i,x:i%5,y:Math.floor(i/5)}))
 const grid=parts.flatMap(({i,x,y})=>[...(x?[[i-1,i]]:[]),...(y?[[i-5,i]]:[])])
 const path=sequence({parts,edges:grid}).flatMap(s=>s.added)
 for(let n=1;n<path.length;n++)assert.ok([1,5].includes(Math.abs(path[n]-path[n-1])))
}

const trio={...gallery()[0],name:'Test',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:112,minimum:62,maximum:110,bevel_enabled:true}
const panel={method:'panel',thickness:6.35,plate:false,lid:'miter',join:'auto',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35}
let doc=validate({...trio})
const edits=historyFor(()=>doc)
edits.begin()
doc=applyJointChoice({...doc,...panel,capStock:'wall'})
edits.remember(true)
assert.equal(doc.bevel_enabled,false)
assert.equal(doc.bevelPaused,true)
const restored=await readDesign(new Blob([JSON.stringify(savedDesign(doc))]))
assert.equal(applyJointChoice({...restored,method:'print'}).bevel_enabled,true)
assert.equal(applyJointChoice({...restored,lid:'overlay'}).bevel_enabled,true)
assert.equal(applyJointChoice({...restored,lid:'inset'}).bevel_enabled,false)
doc=edits.move().doc
assert.equal(doc.bevel_enabled,true)
doc=edits.move(true).doc
assert.deepEqual(doc,restored)
edits.remember()
assert.equal(edits.canRedo,false)
// Density undo shares the timeline. A later unrelated edit must win.
edits.remember(false,'density')
assert.equal(edits.lastEdit,'density')
edits.move()
assert.equal(edits.lastEdit,undefined)
edits.move(true)
assert.equal(edits.lastEdit,'density')
edits.remember()
assert.equal(edits.lastEdit,undefined)
await assert.rejects(readDesign(new Blob(['{}'])))
await assert.rejects(readDesign({size:designLimitMiB*1024*1024+1}),/large/)
assert.throws(()=>validate({...trio,width:-1}))
assert.equal(restoreDesign({...trio,...panel,lid:'overlay'}).capStock,6)
const db=new Map([['hexstudio:design:v6','{']])
const store=designStorage(()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}))
assert.equal(store.load(doc),doc)
assert.match(store.save(doc,1),/restore/)
assert.equal(db.get('hexstudio:design:v6'),'{')
store.save(doc,2)
assert.deepEqual(store.load({}),doc)
const next=()=>store.revision(doc,'Test',{inch:true})
assert.equal(next().record.version,1)
store.complete(next())
assert.equal(next().record.version,1)
doc.width+=1
assert.equal(next().record.version,2)
assert.match(designStorage(()=>{throw Error()}).save(doc,2),/unavailable/)
const islands=validate({...trio,tiles:[{q:0,r:0},{q:3,r:1}]})
const disconnected=inspectDesign(islands,resolve(islands))
assert.equal(disconnected.groups,2)
assert.match(disconnected.layoutError,/Connect/)
assert.equal(checkPlacement(null,{large:[{id:2}]}).field,'machine')
assert.equal(checkPlacement({limits:{lumber:true,H:90},neededWidth:95,oversize:['C1']}).field,'boardWidth')

const variants=[{method:'print',printJoint:'deep'},{method:'cnc',solidMode:'manual'},{method:'cnc',solidMode:'cnc'},
 {...panel,sheetMode:'saw'},{...panel,sheetMode:'cnc'}]
let tested=0
{
 const d=validate({...trio,...panel,sheetMode:'cnc',cncProfile:'sd110',stockForm:'sheet'})
 const data=resolve(d),p=sheetPlan(d,data)
 assert.deepEqual(cncSpace(d),[304.8,330.2,76.2])
 assert.ok(p.bins.length>1&&!p.oversize.length)
 assert.ok(p.bins.every(b=>b.boardW<=304.8&&b.boardH<=330.2))
 assert.equal(cncIssue(d,data,p),undefined)
 const custom=validate({...d,cncProfile:'custom',cncX:304.8,cncY:304.8,cncZ:5})
 assert.match(cncIssue(custom,data,sheetPlan(custom,data)),/stock/)
 assert.throws(()=>validate({...custom,cncX:0}))
 assert.ok(sheetPlan({...custom,cncX:30},data).oversize.length)
 assert.equal(sheetPlan({...custom,sheetMode:'saw'},data).limits.W,2438.4)
 assert.match(cncIssue({...custom,method:'cnc'},data),/Tile/)
 assert.equal(cncIssue({...custom,method:'cnc',solidMode:'manual'},data),undefined)
 const solid={...custom,method:'cnc',cncX:115,cncY:135,cncZ:120}
 assert.match(cncCheck(solid,data).turn,/Rotate T1, T2, T3/)
 assert.deepEqual(cncCheck({...solid,cncX:135,cncY:115},data),{})
 assert.match(cncIssue({...solid,cncY:115},data),/XY travel/)
 assert.match(cncIssue({...solid,cncZ:30},data),/Z travel/)
 const narrow={...custom,cncZ:10,cncY:90}
 assert.match(cncIssue(narrow,data,sheetPlan(narrow,data)),/CNC Y travel/)
 assert.equal(cncIssue({...narrow,method:'print'},data),undefined)
 assert.equal(cncIssue({...narrow,sheetMode:'saw'},data,sheetPlan({...narrow,sheetMode:'saw'},data)),undefined)
}
{
 const job={...trio,...panel,sheetMode:'cnc',cncProfile:'sd110',numbers:true,bit:3.175,slotFit:'stock'}
 const check=(change={},inch=true)=>{
  const d=validate({...job,...change}),data=resolve(d),{fit,issues}=inspectDesign(d,data)
  assert.deepEqual(issues,[])
  const plan=d.method==='panel'?sheetPlan(fit,data):null
  const result=tooling(fit,data,plan,inch)
  const pages=guidePages({...d,inch},data,plan)
  const page=pages.find(p=>p.title==='Suggested tooling')
  assert.ok(page&&page.svg.includes(result.summary))
  for(const row of result.rows)assert.ok(page.svg.includes(row.name)&&page.svg.includes(row.job))
  assert.doesNotMatch(page.svg,inch?/\bmm\b/:/\d in\b/)
  if(result.rows.some(r=>r.kind==='ball')&&plan)
   assert.match(pages.find(p=>p.title==='Finish the edges').svg,/3D finish/)
  return result
 }
 const basic=check()
 assert.deepEqual(basic.rows.map(r=>r.kind),['flat','v','v'])
 assert.equal(basic.summary,'3 bits')
 assert.equal(basic.idOnly,false)
 assert.match(basic.rows[1].job,/Underside IDs/)
 assert.equal(basic.rows[0].diameter,2.38125) // 3/32 in
 assert.deepEqual(basic.rows.slice(1,3).map(r=>r.angle),[60,90])
 assert.equal(basic.rows[2].span,12.7)
 const plain=check({numbers:false})
 assert.equal(plain.summary,'3 bits')
 assert.doesNotMatch(JSON.stringify(plain),/Underside IDs|centerline/)
 assert.doesNotMatch(check({join:'flat'}).rows[0].job,/U-key/)
 assert.match(check({join:'straight'}).rows[0].job,/rim pockets after bonding/)
 assert.match(check({join:'butterfly',plate:true}).rows[0].job,/base pockets/)
 assert.match(check({thickness:1}).notes.join(' '),/second operation/)
 assert.equal(check({lid:'overlay',capStock:12}).rows.filter(r=>r.kind==='flat').length,2)
 const custom=check({lid:'overlay',bevel_width:.6,bevel_height:1.3},false)
 assert.deepEqual(custom.rows.map(r=>r.kind),['flat','ball','v'])
 assert.equal(custom.idOnly,true)
 assert.equal(custom.rows[2].angle,60)
 assert.equal(custom.rows[0].diameter,basic.rows[0].diameter)
 const solid={method:'cnc',solidMode:'cnc',material:'Steel',keySize:'m12',bevel_enabled:false,minimum:24,maximum:36}
 const metal=check(solid)
 assert.match(metal.warning,/Steel/)
 assert.deepEqual(metal.rows.slice(0,2).map(r=>r.diameter),[6.35,25.4*3/32])
 assert.equal(metal.rows[2].angle,60)
 assert.equal(metal.idOnly,true)
 const chamfer=check({...solid,bevel_enabled:true,bevel_width:1,bevel_height:1},false)
 assert.equal(chamfer.idOnly,false)
 assert.equal(chamfer.rows[2].angle,90)
 assert.match(chamfer.rows[2].job,/Underside IDs/)
 assert.match(metal.rows[0].detail,/Check reach/)
 const single=check({...solid,tiles:[{q:0,r:0}],numbers:false,material:'Wood'},false)
 assert.equal(single.summary,'1 bit')
 assert.equal(single.rows[0].job,'Tile profiles')
}
for(const layout of [undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']){
 for(const v of variants){
  const d=validate(applyJointChoice({...gallery(layout)[0],...(layout==='voronoi'?{seed:1,irregularity:45}:{}),width:layout==='voronoi'?320:130,bed_x:580,bed_y:580,minimum:64,maximum:120,...v}))
  const data=resolve(d),check=inspectDesign(d,data)
  assert.deepEqual(check.issues,[],String(layout)+' '+d.method)
  if(d.method==='panel'&&d.lid==='miter')for(const tile of data.parts){
   const walls=wallSet(tile,d)
   for(const [i,a] of tile.points.entries()){
    const b=tile.points[(i+1)%tile.n],wall=walls[i]
    const [,center,axis,,width,height]=miterMark(a,b,tile.h,d.thickness,i,false,wall.profile)
    assert.ok([...center,...axis,width,height].every(Number.isFinite)&&width>0&&height>0)
    const along=((center[0]-a[0])*(b[0]-a[0])+(center[1]-a[1])*(b[1]-a[1]))/wall.length
    assert.ok(along-width/2>=.88*wall.profile[3][0]-1e-6&&
     along+width/2<=wall.length-.88*(wall.length-wall.profile[2][0])+1e-6)
   }
  }
  const kit=kitPlan(check.fit,data)
  assert.throws(()=>kit.verify({}),/Missing kit file/)
  assert.equal(kit.keep('99 - Reference/example.svg'),false)
  assert.equal(kitPlan(check.fit,data,{references:true}).keep('99 - Reference/example.svg'),true)
  assert.equal(kit.form,d.method==='cnc'?'solid':d.method)
  for(const file of kit.required)assert.equal(kit.keep(kit.path(file,'Test-')),true)
  const list=partsList(d,data)
  const plan=d.method==='panel'?sheetPlan(d,data,list):d.method==='print'?platePlan(d,data):null
  for(const inch of [true,false]){
   const tools=tooling(check.fit,data,plan,inch)
   if(v.solidMode==='cnc'||v.sheetMode==='cnc'){
    assert.equal(new Set(tools.rows.map(r=>r.name)).size,tools.rows.length)
    assert.doesNotMatch(JSON.stringify(tools),/undefined|NaN|Infinity/)
    const engravingRows=tools.rows.filter(r=>r.job.includes('Underside IDs'))
    assert.equal(engravingRows.length,d.numbers?1:0)
    for(const tile of data.parts){
     const mark=engraving(d,tile)
     if(!d.numbers){assert.equal(mark,null);continue}
     assert.equal(mark.angle,engravingRows[0].angle)
     assert.ok(mark.radius<=.300001&&mark.depth<=.6)
     assert.equal(mark.strokes[0][0][1],5.2)
    }
    if(plan){
     const v=tools.rows.filter(r=>r.kind==='v')
     if(layout==='square')assert.deepEqual(v.map(r=>r.angle),[90])
     if(layout==='voronoi')assert.ok(tools.rows.some(r=>r.kind==='ball'))
     for(const e of plan.machining.edges)assert.ok(tools.rows.some(r=>r.kind==='ball'||
      (r.kind==='v'&&Math.abs(2*e.angle-r.angle)<1e-5&&r.span+1e-7>=2*e.run&&r.depth>=e.depth)))
    }
   }else{
    assert.equal(tools,null)
    assert.ok(data.parts.every(t=>!t.engraving))
   }
  }
  assert.equal(checkPlacement(v.method==='panel'?plan:null,v.method==='print'?plan:null),undefined,layout+' '+v.method+' needs more stock')
  const {frames,sources,steps}=construction(d,{...data,list},plan)
  assert.equal(list.tiles.length,d.tiles.length)
  assert.equal(list.seams.length,data.edges.length)
  const ids=frames.flatMap(f=>f.ids)
  assert.equal(ids.length,list.items.length)
  assert.deepEqual(frameAt(frames,frames.length-1).visible,new Set(list.byId.keys()))
  assert.throws(()=>frameAt(frames,-1),RangeError)
  const placed=new Set()
  let cursor=0
  for(const [index,step] of steps.entries()){
   assert.deepEqual(step.added,step.placements.map(p=>p.i))
   assert.deepEqual(step.keys,step.placements.flatMap(p=>p.keys))
   for(const {i,anchor,keys} of step.placements){
    const frame=frames[cursor++]
    assert.equal(frame.tile,i+1);assert.equal(frame.step,index)
    if(placed.size){
     assert.ok(placed.has(anchor));assert.equal(frame.anchor,anchor+1)
     assert.ok(keys.some(k=>[list.seams[k].i,list.seams[k].j].includes(anchor)))
    }
    const closed=list.seams.filter(s=>s.i===i&&placed.has(s.j)||s.j===i&&placed.has(s.i))
    assert.deepEqual(new Set(keys.map(k=>list.seams[k].id)),new Set(closed.map(s=>s.id)))
    if(closed.some(s=>!s.integrated)){
     const keyframe=frames[cursor++]
     assert.equal(keyframe.forTile,i+1)
     assert.equal(keyframe.step,index)
     assert.deepEqual(keyframe.ids,keys.map(k=>list.seams[k].id))
    }
    placed.add(i)
   }
   assert.deepEqual(placed,step.done)
  }
  assert.equal(cursor,frames.length)
  if(plan){
   for(const [id,source] of sources){
    const item=list.byId.get(id)
    assert.ok(plan.bins[source.sheet-1]&&Number.isFinite(source.x)&&Number.isFinite(source.y))
    if(list.method==='panel'){
     assert.ok(source.w>=item.w-1e-5&&source.h>=item.h-1e-5)
     assert.equal(source.netW??source.w,item.w)
     assert.equal(source.netH??source.h,item.h)
    }
   }
   assert.deepEqual(new Set(sources.keys()),new Set(ids))
   assert.throws(()=>construction(d,data,{bins:[]}),/Missing/)
  }
  tested++
 }
}
console.log('History, persistence, migration, validation and '+tested+' assembly plans passed')

globalThis.onmessage=null
let result
globalThis.postMessage=(m,transfer=[])=>{result=structuredClone(m,{transfer})}
await import('./worker.js')
for(const v of [...variants,{...panel,join:'butterfly',thickness:3},{...panel,plate:true,join:'straight'},
 {method:'print',integrated:true,width:28,minimum:16,maximum:20,numbers:false}]){
 const d=validate(applyJointChoice({...trio,...v}))
 result=null
 await onmessage({data:{mode:'assembly',d,id:5}})
 assert.ok(result?.frames,result?.error)
 const {frames,keys,objects}=result
 const physical=objects.filter(o=>o.group!==null)
 const ids=[...physical,...keys].map(o=>o.id)
 assert.equal(new Set(ids).size,ids.length)
 assert.deepEqual(new Set(ids),frameAt(frames,frames.length-1).visible)
 for(const k of keys)assert.ok(objects.some(o=>o.id===k.variant&&o.group===null))
 for(const o of objects){
  assert.ok(o.triVerts.length&&o.vertProperties.every(Number.isFinite))
  assert.ok(o.triVerts.every(i=>i<o.vertProperties.length/3))
 }
 if(v.integrated)assert.equal(keys.length,0)
}
await onmessage({data:{mode:'assembly',d:islands,id:6}})
assert.match(result.error,/Connect/)
console.log('Eight physical assembly previews, transferable meshes and rejection checks passed')

// Compare each stage with its actual parent solid, including cuts where the
// entire shaving falls inside the kerf. Check the printed tool after flipping.
const sampleCap={...trio,...panel,capStock:'wall',sheetMode:'saw',numbers:true,bed_x:220,bed_y:220}
const examples=[
 {width:101.6*Math.sqrt(3),thickness:15.875,boardWidth:203.2,boardLength:1828.8,inch:true},
 {width:112,bed_x:130,bed_y:170,lid:'inset',numbers:false},
 {width:112,bed_x:100,bed_y:100,lid:'overlay',bevel_width:.6,bevel_height:1.2},
 {width:112,lid:'overlay',bevel_enabled:false,plate:true,join:'straight',inch:true},
 {width:112,lid:'miter',kerf:1,stockForm:'sheet',thickness:6}
]
for(const {inch=false,...v} of examples){
 const d=validate(applyJointChoice({...sampleCap,...v}))
 await onmessage({data:{mode:'cap',id:7,d,inch}})
 assert.ok(result?.review,result?.error)
 const r=result.review,{blank,states,marker,steps,cuts}=r
 const layout=resolve(d),list=partsList(inspectDesign(d,layout).fit,layout)
 const ids=r.boards.flatMap(b=>b.map.flatMap(p=>p.keys?.map(k=>k.id)??[p.id]))
 assert.deepEqual(ids.sort(),[...list.byId.keys()].sort())
 assert.equal(r.board,r.boards.find(b=>b.map.some(p=>p.id===r.id)))
 assert.equal(r.walls.length,r.miter?6:0)
 assert.equal(steps.at(-1).kind,r.miter?'match':'finished')
 for(const step of steps.filter(s=>s.kind==='separate')){
  const coord=step.axis==='squared end'?0:1
  const line=step.line[0][coord]+(coord?blank.y:blank.x)
  assert.ok(Math.abs(line-step.offset-(step.reference?r.kerf:0))<1e-5)
 }
 for(const {mesh,side,id} of r.walls){
  const a=r.marks[side],b=r.marks[(side+1)%r.marks.length]
  const [text,center,,v]=miterMark(a,b,blank.t,blank.t,side,false)
  const [opposite,other,,back]=miterMark(a,b,blank.t,blank.t,side,true)
  assert.ok(id.endsWith('-'+text))
  assert.equal(text,opposite)
  assert.deepEqual(center,other)
  assert.deepEqual(v,back.map(c=>-c))
  assert.equal(mesh.fiber.length,mesh.vertProperties.length/3*2)
  assert.ok(mesh.fiber.every(Number.isFinite))
  // Both contact faces must pass through the same pencil mark.
  const point=new Vector3(...center)
  for(const part of [mesh,r.final]){
   const vertex=i=>new Vector3().fromArray(part.vertProperties,part.triVerts[i]*3)
   let distance=Infinity
   for(let i=0;i<part.triVerts.length;i+=3){
    const tri=new Triangle(vertex(i),vertex(i+1),vertex(i+2))
    distance=Math.min(distance,point.distanceTo(tri.closestPointToPoint(point,new Vector3())))
   }
   assert.ok(distance<.001,id+' match mark misses the miter')
  }
 }
 assert.equal(steps.filter(s=>s.kind==='outline').length,6)
 assert.equal(steps.filter(s=>s.kind==='end').length,2)
 const corners=steps.filter(s=>s.kind==='seat')
 assert.equal(corners.length,4)
 assert.deepEqual(corners.map(s=>s.station.bearing),[null,null,5,4])
 assert.deepEqual(corners.map(s=>s.station.flat),[0,3,0,3])
 const close=(x,y)=>assert.ok(Math.abs(x-y)<.001,x+' differs from '+y)
 for(const [i,seat] of corners.entries()){
  const s=seat.station,cut=steps[steps.indexOf(seat)+1],{width,height,run,rise}=s
  assert.equal(cut.station,s)
  assert.equal(cut.state,seat.state+1)
  const frame=new Group()
  seatWork(frame,s,blank.t);frame.updateMatrix()
  close(frame.matrix.determinant(),1)
  close(run,width/4);close(rise,height/2);close(s.travel,width*(i<2?.75:.5))
  const [toe,end]=stopFace(s)
  close(toe[0],run+s.travel)
  if(i>0){
   const a=corners[i-1].station,p=states[seat.state].part.vertProperties
   const toolHeight=Math.min(width*.05,blank.t*.8)
   for(const u of [0,.22,.3,.4,.5,.6,.7,.78,.999999]){
    turnWork(frame,a,s,blank.t,u);frame.updateMatrix()
    close(frame.matrix.determinant(),1)
    for(let k=0;k<p.length;k+=3){
     const original=p.slice(k,k+3),v=new Vector3(...original).applyMatrix4(frame.matrix)
     if(u>=.22&&u<=.78)assert.ok(v.z>toolHeight)
     if(u===0||u>.99)close(v.distanceTo(new Vector3(...toStation(u?s:a,original,blank.t))),0)
    }
   }
   seatWork(frame,s,blank.t);frame.updateMatrix()
  }
  // Confirm both intended bearing faces exist on the real piece, before
  // and after the cut, and no other part of the wood penetrates either one.
  for(const state of [seat.state,cut.state]){
   const {vertProperties:p}=states[state].part
   const verts=[]
   for(let k=0;k<p.length;k+=3){
    const xyz=p.slice(k,k+3),v=toStation(s,xyz,blank.t)
    const projected=new Vector3(...xyz).applyMatrix4(frame.matrix)
    close(projected.distanceTo(new Vector3(...v)),0)
    const [x,y,z]=v
    assert.ok(y>=-.001&&z>=-.001&&z<=blank.t+.001)
    assert.ok(x<=toe[0]+(end[0]-toe[0])*y/end[1]+.001)
    verts.push([x,y])
   }
   const contact=(fn,axis,lo,hi)=>{
    const pts=verts.filter(p=>Math.abs(fn(...p))<.001).map(p=>p[axis])
    assert.ok(Math.min(...pts)<=lo+.001&&Math.max(...pts)>=hi-.001)
   }
   contact((x,y)=>y,0,run,toe[0])
   contact((x,y)=>x-toe[0]-(end[0]-toe[0])*y/end[1],1,0,end[1])
   if(state===cut.state)contact((x,y)=>x+run*y/rise-run,1,0,rise)
  }
 }
 if(r.gauge){
  const v=r.gauge.seated.vertProperties,s=corners[0].station
  const surface=[]
  for(let i=0;i<v.length;i+=3){
   if(v[i+2]<blank.t-.001)assert.ok(v[i]<=.001||v[i+1]<=.001)
   else surface.push([v[i],v[i+1]])
  }
  assert.ok(surface.some(([x,y])=>Math.hypot(x-s.run,y)<.001))
  assert.ok(surface.some(([x,y])=>Math.hypot(x,y-s.rise)<.001))
 }
 assert.equal(steps.filter(s=>s.kind==='profile').length,r.miter||r.bevel?6:0)
 assert.equal(steps.some(s=>s.kind==='mark'),!!(d.numbers&&!d.plate))
 assert.ok(r.mismatch<.05)
 assert.equal(cuts.length+1,states.length)
 assert.ok(Math.abs(states[steps.find(s=>s.kind==='blank').state].part.volume-blank.w*blank.h*blank.t)<.001)
 for(const [i,cut] of cuts.entries()){
  const {part,kerf,offcut}=states[i+1]
  assert.ok(kerf.volume>0&&part.volume>0)
  const delta=states[i].part.volume-part.volume-kerf.volume-(offcut?.volume||0)
  assert.ok(Math.abs(delta)<.001)
  const a=kerf.vertProperties
  for(let j=0;j<a.length;j+=3){
   const gap=cut.distance-cut.normal.reduce((v,n,k)=>v+n*a[j+k],0)
   assert.ok(gap>=-.001&&gap<=cut.kerf+.001)
  }
 }
 assert.equal(!!marker,v.bed_x!==100)
 if(!marker)continue
 const stl=new DataView(marker.file.buffer,marker.file.byteOffset,marker.file.byteLength)
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n)
 for(let i=0;i<stl.getUint32(80,true);i++)for(let j=0;j<9;j++){
  const value=stl.getFloat32(96+50*i+4*j,true),k=j%3
  lo[k]=Math.min(lo[k],value);hi[k]=Math.max(hi[k],value)
 }
 assert.ok(hi[0]-lo[0]<=d.bed_x-12+.001&&hi[1]-lo[1]<=d.bed_y-12+.001)
 assert.ok(Math.abs(lo[2])<.001)
 const a=marker.seated.vertProperties
 for(const [x,y] of r.marks){
  let hits=0
  for(let k=0;k<a.length;k+=3){
   if(Math.abs(a[k+2]-blank.t)<.001&&Math.abs(Math.hypot(a[k]-x,a[k+1]-y)-.488)<.001)hits++
   if(a[k+2]<blank.t-.001)assert.ok(a[k]<.001||a[k+1]<.001)
  }
  assert.ok(hits>=30)
 }
 for(const [p,q] of marker.dashes){
  assert.ok(r.marks.some(([x,y],i)=>{
   const [u,v]=r.marks[(i+1)%6]
   return [p,q].every(([a,b])=>Math.abs(Math.hypot(a-x,b-y)+Math.hypot(a-u,b-v)-r.edge)<.001)
  }))
 }
}
console.log('Cap solids, four corner setups, contact, turning clearance, kerf, marker and paper fallback passed')

// Run the assembly checks sequentially, just as in the workshop.
await import('./wall-process.test.js')
await import('./seam.test.js')
await import('./ring-fit.test.js')
await import('./workshop.test.js')
await import('./versions.test.js')
await import('./relief-field.test.js')
await import('./relief-design.test.js')
await import('./key-preview.test.js')
await import('./print-connection.test.js')
await import('./joint-depth.test.js')
await import('./image-design.test.js')
await import('./print-marks.test.js')
await import('./curved-print.test.js')
await import('./mosaic-preview.test.js')
await import('./plates.test.js')
await import('./section-mesh.test.js')
await import('./section-orientation.test.js')
await import('./sections.test.js')
