import assert from 'node:assert/strict'
import {resolve,restoreDesign,key,validate,heightLevels,neighborOffsets,meshKey} from './model.js'
import {gallery} from './gallery.js'
import {inspectDesign,fitPrintWidth} from './checks.js'
import {unpaintedStudies} from './legacy-studies.fixture.js'
import {platePlan} from './plates.js'
import {sequence,tabSpec} from './assembly.js'
import {screenCell,tileBrush} from './grid.js'
import {kernel,binary} from './cad.js'
import {drawing} from './drawings.js'
import {seatLocations} from './fabrication.js'
import {periodic,families} from './periodic.js'
import {snapshot} from './versions.js'
import {section,studyField,studyModel} from './relief-study.js'
import {adaptiveField,spacingOf,randomCells,densityStroke} from './relief-design.js'
import {layoutId} from './settings.js'
import {freeField,freeRelief,painted,resample,brushSteps,maxDetail,tileLimit} from './free-field.js'
import {scatter,scatterExtent} from './scatter.js'

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y)
// A wide brush follows actual shared edges. Its preview and eraser must
// agree even when adjacent centers have overlapping footprints.
for(const layout of [undefined,'square','mixed','triangle','weave','strip',...Object.keys(families),'adaptive','voronoi']){
 const d=gallery(layout)[0],centers=d.tiles.slice(0,5)
 const ring=tileBrush(d,'Wide draw',centers)
 validate({...d,tiles:ring})
 assert.equal(new Set(ring.map(key)).size,ring.length)
 assert.deepEqual(tileBrush(d,'Wide erase',centers),ring)
 for(const t of centers){
  const stamp=tileBrush(d,'Wide draw',[t])
  assert.equal(stamp.length,1+neighborOffsets(d,t).length)
  for(const other of stamp)assert(tileBrush(d,'Wide erase',[other]).some(v=>key(v)===key(t)))
 }
}
{
 const d={...unpaintedStudies()[0],integrated:'builtin'}
 const check=change=>{const doc=validate({...d,...change});return inspectDesign(doc,resolve(doc))}
 assert.equal(check({}).printWarning,undefined)
 assert.equal(check({width:22}).printWarning,undefined)
 assert.match(check({width:11}).printWarning.summary,/tabs/)
 assert.match(check({width:22,integrated:false}).printWarning.summary,/keys/)
 assert.equal(check({width:8}).printWarning.field,'r-width')
 const [a]=d.tiles,b=d.tiles.find(t=>!tileBrush(d,'Wide draw',[a]).some(v=>key(v)===key(t)))
 const separate=check({tiles:[a,b]})
 assert.equal(separate.groups,2)
 assert.equal(separate.printWarning,undefined)
 assert.equal(check({width:22,method:'cnc'}).printWarning,undefined)
 const hex={...gallery()[0],integrated:'builtin',width:13}
 assert.match(inspectDesign(hex,resolve(hex)).printWarning.summary,/small for tabs/)
 const low={...hex,width:44,tiles:hex.tiles.map((t,i)=>i?t:{...t,height:6})}
 assert.equal(inspectDesign(low,resolve(low)).printWarning.field,'r-height')
 const edge=tileBrush(hex,'Wide draw',[{q:200,r:200}])
 assert(edge.every(t=>t.q<=200&&t.r<=200))
}
const build=await kernel()
function checkPart(fit,t){
 const mesh=build(fit,t),idx=mesh.triVerts
 assert.ok(idx.length&&mesh.vertProperties.every(Number.isFinite))
 const open=new Set()
 for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
  const a=idx[i+j],b=idx[i+(j+1)%3]
  assert.notEqual(a,b)
  if(!open.delete(b+':'+a)){
   assert(!open.has(a+':'+b))
   open.add(a+':'+b)
  }
 }
 assert.equal(open.size,0)
 assert.equal(binary(mesh,t.h).length,84+50*idx.length/3)
 const {svg,dxf}=drawing('test',mesh,t.points,1,fit,t)
 assert(!/NaN|undefined|Infinity/.test(svg+dxf))
}

// The gallery is editable paint on a real starting footprint. Check every
// preset at its normal size, then measure the joint floor on a snap grid.
for(const layout of [undefined,'mixed','square','triangle','strip','weave',...Object.keys(families),'voronoi','adaptive']){
 for(const preset of gallery(layout)){
  if(layout==='adaptive'){
   assert.ok(preset.relief.paint.some(m=>m[2]>1)&&preset.relief.paint.some(m=>m[2]<0))
   const restored=restoreDesign(snapshot({doc:preset}).design)
   assert.deepEqual(resolve(restored),resolve(preset))
   const clear=validate(resample(restored,{...restored.relief,paint:[]}).doc)
   assert.deepEqual(clear.tiles,preset.relief.base.tiles)
   assert(clear.tiles.length<preset.tiles.length)
   for(const d of [preset,clear]){
    const data=resolve(d),check=inspectDesign(d,data)
    assert.deepEqual(check.issues,[]);assert.equal(check.groups,1)
    assert.deepEqual(platePlan(d,data).large,[])
   }
  }
  const d={...preset,method:'print',numbers:false,integrated:true}
  const {width,data,limit}=fitPrintWidth(d,1,.5,resolve(d))
  assert.equal(limit,'Tab')
  const doc=validate({...d,width}),check=inspectDesign(doc,data)
  assert.equal(check.groups,1);assert.deepEqual(check.issues,[])
  assert.deepEqual(resolve(doc),data)
  const smaller={...doc,width:width-.5}
  assert.ok(inspectDesign(smaller,resolve(smaller)).printWarning)
  const {parts,edges}=data,seats=parts.map(t=>seatLocations(t,1))
  assert.equal(sequence(data).flatMap(step=>step.added).length,parts.length)
  assert.equal(parts.reduce((n,t)=>n+t.tabs.length,0),edges.length)
  for(const [i,j,s] of edges){
   const a=parts[i],b=parts[j],left=seats[i][a.sides.indexOf(s)]
   const k=seats[j].findIndex(p=>Math.hypot(a.x+left.x-b.x-p.x,a.y+left.y-b.y-p.y)<1e-5)
   assert(k>=0)
   assert.equal(a.tabs.includes(s),a.install<b.install)
   assert.equal(b.tabs.includes(b.sides[k]),b.install<a.install)
   const [t,p]=a.install<b.install?[b,seats[j][k]]:[a,left]
   // The tab plus its clearance must be inside the receiving footprint.
   const angle=p.angle*Math.PI/180,c=Math.cos(angle),sn=Math.sin(angle)
   for(const sign of [-1,1]){
    const u=tabSpec.reach+tabSpec.clearance,v=sign*(tabSpec.half+tabSpec.clearance)
    const x=p.x-c*u-sn*v,y=p.y-sn*u+c*v
    t.points.forEach(([a,b],idx)=>{
     const [m,n]=t.points[(idx+1)%t.n]
     assert((m-a)*(y-b)-(n-b)*(x-a)>0)
    })
   }
  }
  if(layout==='adaptive'){
   checkPart(check.fit,parts.reduce((a,b)=>a.flat<b.flat?a:b))
   const loose={...d,integrated:false}
   const keys=fitPrintWidth(loose,1,.5,resolve(loose))
   assert.equal(keys.limit,'Key')
   assert(keys.width>width&&!keys.data.joint.integrated)
  }
 }
}
for(let stop=0;stop<=10;stop++){
 const strength=stop/10,field=studyField(strength)
 const {sites,cells,heights}=field
 const example=studyModel(field,355.6,strength>0)
 const {doc,data,check,seams}=example,{parts,edges}=data
 assert.deepEqual(spacingOf({sites,heights}),{source:'Ridge',bias:stop*10})
 assert.deepEqual(adaptiveField('Ridge',stop*10),doc.relief)
 assert.equal(check.groups,1)
 assert.deepEqual(check.issues,[])
 assert.equal(parts.length,100)
 assert.equal(example.detached.size,0)
 assert.equal(seams.filter(s=>s.linked).length,edges.length)
 assert.ok(!seams.some(s=>s.linked&&s.short))
 assert.equal(seams.length,cells.reduce((n,c)=>n+c.neighbors.filter(i=>i>=0).length/2,0))
 near(example.error,field.rms*(doc.maximum-doc.minimum))
 for(const y of [-.499,0,.13,.44]){
  const spans=section(example,y)
  near(spans[0].left,-.5)
  near(spans.at(-1).right,.5)
  for(const [k,span] of spans.entries()){
   near(span.z,parts[span.i].h)
   if(k)near(span.left,spans[k-1].right)
  }
 }
 if(stop!==0&&stop!==10)continue
 const compact=studyModel(field,203.2,strength>0)
 assert.equal(compact.check.groups,1)
 assert.equal(compact.data.joint.integrated,true)
 const small=studyModel(field,76.2,strength>0)
 assert.ok(small.check.groups>1&&small.detached.size>0)
 assert.equal(small.error,example.error)
 assert.equal(small.seams.length,seams.length)
 assert.ok(small.seams.filter(s=>s.short).length>seams.filter(s=>s.short).length)
 const footprint=10*doc.width
 const grid=periodic(doc.layout,data),ids=new Set()
 grid.nearby(0,0,5,5,t=>ids.add(key(t)))
 assert.deepEqual(ids,new Set(doc.tiles.map(key)))
 for(const t of parts){
  const cell=cells[t.i]
  near(t.x,cell.site[0]*footprint)
  near(t.y,cell.site[1]*footprint)
  assert.equal(t.h,+(doc.minimum+(doc.maximum-doc.minimum)*heights[t.i]).toFixed(4))
  assert.equal(t.n,cell.points.length)
  t.points.forEach(([x,y],i)=>{
   near(x+t.x,cell.points[i][0]*footprint)
   near(y+t.y,cell.points[i][1]*footprint)
  })
  const hit=screenCell(t.x,-t.y,doc.width,doc.layout,data)
  assert.equal(key(hit),key(t))
  const neighbors=neighborOffsets(doc,t).map(([q,r])=>key({q:t.q+q,r:t.r+r}))
  assert.equal(neighbors.length,t.n)
  assert.deepEqual(neighbors.filter(id=>ids.has(id)),cell.neighbors.filter(i=>i>=0).map(i=>key(parts[i])))
 }
 for(const [x,y] of [[5.01,0],[-5.01,0],[0,5.01],[0,-5.01]]){
  const outside=screenCell(x,y,1,'voronoi',data)
  assert.ok(outside&&!ids.has(key(outside)))
  const inside=screenCell(.99*x,.99*y,1,'voronoi',data)
  assert.ok(neighborOffsets(doc,inside).some(([q,r])=>inside.q+q===outside.q&&inside.r+r===outside.r))
 }
 // Connected seams must be reciprocal, physically coincident and fitted
 // with exactly one tab per socket, even along the cropped boundary.
 const seats=parts.map(t=>seatLocations(t,1))
 for(const [i,j,s] of edges){
  assert.equal(cells[i].neighbors[s],j)
  const r=cells[j].neighbors.indexOf(i)
  assert.ok(r>=0)
  const a=seats[i].find(p=>p.side===s),b=seats[j].find(p=>p.side===r)
  near(parts[i].x+a.x,parts[j].x+b.x)
  near(parts[i].y+a.y,parts[j].y+b.y)
  assert.notEqual(parts[i].tabs.includes(s),parts[j].tabs.includes(r))
 }
 const plan=platePlan(doc,data)
 assert.deepEqual(plan.large,[])
 assert.deepEqual(plan.bins.flatMap(b=>b.items.map(t=>t.id)).sort((a,b)=>a-b),parts.map(t=>t.i+1))
 checkPart(check.fit,parts[0])
 checkPart(check.fit,parts.reduce((a,b)=>a.flat<b.flat?a:b))

 // Reordering, erasing and repainting must preserve the sampled value at
 // each site. An override survives re-opening and can still be cleared.
 const edited=structuredClone(doc)
 const erased=edited.tiles.splice(32,1)[0]
 const partial=resolve(edited)
 assert.equal(partial.parts[32].h,parts[33].h)
 assert.deepEqual(partial.parts[32].points,parts[33].points)
 const {x,y}=parts[32]
 assert.deepEqual(screenCell(x,-y,doc.width,doc.layout,partial),erased)
 edited.tiles.push(erased)
 erased.height=42
 const reopened=restoreDesign(snapshot({doc:edited,project:'test'}).design)
 assert.equal(resolve(reopened).parts.at(-1).h,42)
 reopened.tiles.at(-1).height=null
 assert.equal(resolve(reopened).parts.at(-1).h,parts[32].h)
 const stepped=validate({...reopened,levels:4})
 assert.ok(resolve(stepped).parts.every(t=>heightLevels(stepped).includes(t.h)))
 assert.ok(resolve(validate({...doc,pattern:'Level'})).parts.every(t=>t.h===doc.minimum))
 assert.notEqual(meshKey(doc,parts[0]),meshKey(doc,{...parts[0],points:parts[0].points.slice().reverse()}))

 if(strength===1){
  for(const options of [{method:'cnc',width:140,keySize:'autoMM'},
   {method:'panel',width:180,plate:false,lid:'overlay',join:'auto',thickness:3}]){
   const alt=validate({...doc,...options,minimum:42})
   const job=resolve(alt),review=inspectDesign(alt,job)
   assert.equal(review.groups,1)
   assert.deepEqual(review.issues,[])
   checkPart(review.fit,job.parts[0])
  }
 }
 for(const invalid of [null,{sites,heights:heights.slice(1)},{sites,heights:heights.with(0,1.1)},
  {sites:sites.with(1,sites[0]),heights},{sites:sites.with(0,[.501,0]),heights},
  {sites:sites.with(0,[0,NaN]),heights},{sites,heights,extra:true},
  {sites,heights,source:'unknown',bias:50},{sites,heights,bias:25,source:'Ridge'},
  {sites,heights,source:'Ridge',bias:50,seed:0},{sites,heights,seed:15}]){
  assert.throws(()=>validate({...doc,relief:invalid}))
 }
 assert.throws(()=>validate({...doc,tiles:[{q:201,r:0}]}))
 assert.throws(()=>validate({...doc,tiles:[{q:9,r:-201}]}))
 assert.throws(()=>validate({...doc,seed:10}))
}

// A coarse site within 1.16 of every probe guarantees coverage between
// probes too (1.16 + sqrt(2)/8 < 1.34). Include the neighbor halo.
{
 const cloud=scatter(),edge=scatterExtent+5
 for(let j=-4*edge;j<4*edge;j++)for(let i=-4*edge;i<4*edge;i++){
  const x=(i+.5)/4,y=(j+.5)/4
  let covered=false
  cloud.walk(x,y,1.16,1.16,(q,r)=>{
   if(covered||cloud.optional(q,r))return
   const [u,v]=cloud.point(q,r)
   covered=(x-u)**2+(y-v)**2<=1.16**2
  })
  if(!covered)assert.fail('Scatter gap at '+[x,y])
 }
}
// At wide zoom, neither repeated outlines nor strong preferred edge
// directions should return. Regularity should reduce spacing variation.
function variation(regularity){
 const grid=freeField({...freeRelief(),regularity})
 const angles=Array(12).fill(0),shapes=new Set(),distances=[]
 for(const [x,y] of [[-40,25],[60,-50],[0,0]]){
  grid.nearby(x,y,13,10,t=>{
   const face=grid.faces[grid.index(t)]
   const signature=face.edges.map(e=>e.len.toFixed(5)).sort().join('/')
   assert(!shapes.has(signature))
   shapes.add(signature)
   distances.push(face.flat)
   for(const {nx,ny} of face.edges)angles[Math.floor((Math.atan2(ny,nx)/Math.PI+1)*12)%12]++
  })
 }
 const average=angles.reduce((a,b)=>a+b)/angles.length
 assert(angles.every(v=>Math.abs(v-average)<.15*average))
 const mean=distances.reduce((a,b)=>a+b)/distances.length
 return Math.sqrt(distances.reduce((s,v)=>s+(v-mean)**2,0)/distances.length)/mean
}
const [loose,mid,even]=[0,50,100].map(variation)
assert(loose>mid&&mid>even&&even<loose*.85)
// Both earlier free-field recipes must still resolve exactly as saved.
for(const [field,x,y] of [[1,-.0162214856785,.27200163015],[2,-.058250874686,.46820681735]]){
 const relief={field,source:'Ridge',bias:100,seed:713,paint:[]}
 const t={q:0,r:0},grid=freeField(relief)
 const [u,v]=grid.position(t)
 near(u,x);near(v,y)
 const old={...gallery('adaptive')[0],relief,tiles:[t]}
 assert.deepEqual(resolve(restoreDesign(JSON.parse(JSON.stringify(old)))),resolve(old))
}
for(const d of unpaintedStudies()){
 assert.equal(layoutId(d),'adaptive')
 const {source}=d.relief
 assert.equal(source,d.name)
 assert.ok(d.tiles.length>0&&d.tiles.length<100)
 // Older files must still agree across mirrored block boundaries. Test a
 // randomized field too, including negative coordinates and corner cells.
 const varied=adaptiveField(source,80,71234)
 assert.deepEqual(varied,adaptiveField(source,80,varied.seed))
 assert.notDeepEqual(varied.sites,adaptiveField(source,80).sites)
 const grid=periodic('voronoi',{relief:varied})
 let crossing
 grid.nearby(0,0,15,15,t=>{
  const a=grid.faces[grid.index(t)],p=grid.position(t)
  assert.deepEqual(grid.hit(...p),t)
  assert.ok(a.edges.every(e=>e.d>0))
  for(const [i,[q,r]] of a.offsets.entries()){
   const other={q:t.q+q,r:t.r+r},b=grid.faces[grid.index(other)],s=grid.position(other)
   const j=b.offsets.findIndex(([u,v])=>u===-q&&v===-r)
   assert.ok(j>=0)
   for(let k=0;k<2;k++){
    near(p[k]+a.points[i][k],s[k]+b.points[(j+1)%b.n][k])
    near(p[k]+a.points[(i+1)%a.n][k],s[k]+b.points[j][k])
   }
   if((Math.abs(q)===10||Math.abs(r)===10)&&a.edges[i].len>.75)crossing=[t,other]
  }
 })
 const pair=validate({...d,relief:varied,tiles:crossing,width:50,minimum:24})
 const job=resolve(pair),fit=inspectDesign(pair,job)
 assert.equal(job.edges.length,1)
 assert.deepEqual(fit.issues,[])
 assert.equal(job.parts[0].h,job.parts[1].h)
 assert.deepEqual(resolve(restoreDesign(JSON.parse(JSON.stringify(pair)))),job)
 for(const t of job.parts)checkPart(fit.fit,t)
 const current=inspectDesign(d,resolve(d))
 let shuffled
 for(const seed of [2,43,765,713]){
  shuffled=randomCells(d,current,seed)
  if(shuffled)break
 }
 assert.ok(shuffled)
 assert.deepEqual(shuffled.tiles,d.tiles)
 assert.equal(inspectDesign(shuffled,resolve(shuffled)).groups,1)
 assert.deepEqual(restoreDesign(JSON.parse(JSON.stringify(shuffled))).relief,shuffled.relief)
 for(let bias=0;bias<=100;bias+=10){
  const sample=validate(resample(d,{...d.relief,bias}).doc)
  const data=resolve(sample),check=inspectDesign(sample,data)
  assert.deepEqual(check.issues,[])
  assert.equal(check.groups,1)
  assert.equal(data.parts.length,sample.tiles.length)
  assert.equal(data.joint.integrated,true)
  const reopened=restoreDesign(JSON.parse(JSON.stringify(sample)))
  assert.deepEqual(reopened.relief,sample.relief)
  assert.deepEqual(resample(sample,{...sample.relief,bias:100}).doc,d)
 }
 assert.equal(d.relief.field,3)
 let detail=d
 for(let pass=0;pass<brushSteps;pass++)detail=resample(detail,painted(detail.relief,[[0,0]],{mode:'more',radius:2})).doc
 for(const method of ['cnc','panel']){
  const material=method==='cnc'?{width:132,keySize:'autoMM'}:
   {width:200,thickness:3,plate:false,join:'auto',lid:'overlay'}
  const doc=validate({...detail,method,minimum:42,...material})
  const job=resolve(doc),check=inspectDesign(doc,job)
  assert.equal(check.groups,1);assert.deepEqual(check.issues,[])
  checkPart(check.fit,job.parts[0])
 }
 const stroke=Array.from({length:61},(_,i)=>[i/10-3,.35*Math.sin(i/10)])
 const paint=(doc,mode)=>resample(doc,painted(doc.relief,stroke,{radius:2,mode})).doc
 const steps=[d]
 for(const mode of ['more','less']){
  const sign=mode==='more'?1:-1,reverse=sign===1?'less':'more'
  let current=d
  for(let pass=1;pass<=brushSteps;pass++){
   const doc=validate(paint(current,mode))
   assert((doc.tiles.length-current.tiles.length)*sign>0)
   assert(doc.relief.paint.every(m=>m[2]===sign*pass/brushSteps))
   const feedback={}
   assert.deepEqual(painted(current.relief,stroke.concat([...stroke].reverse()),{mode,radius:2},feedback),painted(current.relief,stroke,{mode,radius:2}))
   assert.equal(feedback.level,sign*pass)
   assert.deepEqual(paint(doc,reverse),current)
   assert.deepEqual(paint(doc,'reset'),d)
   assert.deepEqual(restoreDesign(snapshot({doc}).design),doc)
   current=doc
   steps.push(doc)
  }
  if(sign<0)assert.equal(paint(current,mode),current)
  // Old files used the saturated +/-1 values. Their cells stay intact.
  const legacy={...d.relief,paint:current.relief.paint.map(([q,r])=>[q,r,sign])}
  assert.deepEqual(resolve({...current,relief:legacy}).parts,resolve(current).parts)
 }
 const fine=steps[brushSteps],broad=steps.at(-1)
 // Restore locally without removing marks on the opposite side.
 const area=resample(fine,painted(fine.relief,[[-3,0]],{radius:1.5,mode:'reset'})).doc
 assert(area.relief.paint.length>0&&area.relief.paint.length<fine.relief.paint.length)
 const untouched=fine.relief.paint.filter(([q,r])=>freeField(d.relief).position({q,r})[0]>0)
 assert(untouched.length>0)
 for(const mark of untouched)assert(area.relief.paint.includes(mark))
 assert.deepEqual(resample(area,{...area.relief,paint:[]}).doc,d)
 const before=resolve(d)
 const away=resample(d,painted(d.relief,[[24,-16]],{radius:2,mode:'more'})).doc
 assert.deepEqual(resolve(away).parts,before.parts)
 assert.deepEqual(resolve(away).edges,before.edges)
 const extended={...d,tiles:[...d.tiles,freeField(d.relief).hit(20,21)]}
 assert.deepEqual(resolve(extended).parts.slice(0,-1),before.parts)
 assert.deepEqual(paint({...d,tiles:[]},'more').tiles,[])
 const gridFine=freeField(fine.relief)
 // Interleave random mouse picks and new faces on both sides of the old
 // clipping lines. Every edge needs the same endpoints and opposite normal.
 for(const [x,y] of [[0,0],[5,-5],[-20,15],[65,61],[-64,-75],[129,-129],[-129,129]]){
  gridFine.nearby(x,y,3,3,t=>{
   const p=gridFine.position(t),face=gridFine.faces[gridFine.index(t)]
   assert.deepEqual(gridFine.hit(...p),t)
   assert.deepEqual(screenCell(p[0],-p[1],1,'voronoi',fine),t)
   assert(face.n>=3&&face.flat>.3&&Number.isFinite(gridFine.elevation(t)))
   for(const [i,e] of face.edges.entries()){
    const [u,v]=e.offset,other={q:t.q+u||0,r:t.r+v||0}
    const q=gridFine.position(other),neighbor=gridFine.faces[gridFine.index(other)]
    const j=neighbor.offsets.findIndex(([a,b])=>a===-u&&b===-v)
    assert(j>=0)
    const edge=neighbor.edges[j]
    near(e.nx,-edge.nx);near(e.ny,-edge.ny)
    for(let k=0;k<2;k++){
     near(p[k]+face.points[i][k],q[k]+neighbor.points[(j+1)%neighbor.n][k])
     near(p[k]+face.points[(i+1)%face.n][k],q[k]+neighbor.points[j][k])
    }
    assert(e.len>0)
    const at=f=>gridFine.hit(p[0]+e.mid[0]+f*e.nx,p[1]+e.mid[1]+f*e.ny)
    assert.deepEqual(at(-1e-8),t);assert.deepEqual(at(1e-8),other)
   }
  })
 }
 assert.notDeepEqual(gridFine.faces[gridFine.index(gridFine.hit(0,0))].points,
  gridFine.faces[gridFine.index(gridFine.hit(20,20))].points)
 for(const doc of steps.slice(1)){
  const data=resolve(doc),check=inspectDesign(doc,data)
  assert.equal(check.groups,1);assert.deepEqual(check.issues,[])
  assert.deepEqual(resolve(restoreDesign(snapshot({doc}).design)),data)
  const seats=data.parts.map(t=>seatLocations(t,1))
  for(const [i,j,s] of data.edges){
   const a=data.parts[i],b=data.parts[j]
   const r=neighborOffsets(doc,b).findIndex(([q,v])=>a.q===b.q+q&&a.r===b.r+v)
   const left=seats[i].find(p=>p.side===s),right=seats[j].find(p=>p.side===r)
   near(a.x+left.x,b.x+right.x);near(a.y+left.y,b.y+right.y)
   assert.notEqual(a.tabs.includes(s),b.tabs.includes(r))
  }
  checkPart(check.fit,data.parts.reduce((a,b)=>a.flat<b.flat?a:b))
 }
 const full={...d,tiles:[]}
 for(const regularity of [0,100]){
  const doc=validate({...fine,relief:{...fine.relief,regularity}})
  assert.deepEqual(resolve(restoreDesign(snapshot({doc}).design)),resolve(doc))
  assert.deepEqual(resample(doc,{...doc.relief,paint:[]}).doc.tiles,d.tiles)
 }
 freeField(d.relief).nearby(0,0,11,11,t=>full.tiles.push(t))
 assert(full.tiles.length>127)
 assert.equal(validate(full).tiles.length,full.tiles.length)
 const marked={...d,tiles:d.tiles.map((t,i)=>({...t,height:20+i}))}
 assert.match(resample(marked,broad.relief).error,/custom heights/)
 assert.throws(()=>validate({...d,tiles:[{q:200,r:200}]}))
 const [q,r]=fine.relief.paint[0]
 for(const relief of [{...d.relief,seed:0},{...d.relief,field:4},{...d.relief,base:true},
   ...[-1,101,1.1,undefined].map(regularity=>({...d.relief,regularity})),
   {...d.relief,paint:[[-200,-200,-1]]},{...d.relief,paint:[[q,r,1],[q,r,-1]]},
   {...d.relief,paint:[[-201,0,1]]},...[0,.5,-.25,maxDetail/3+1,-2,NaN,'1'].map(v=>({...d.relief,paint:[[q,r,v]]}))]){
  assert.throws(()=>validate({...d,relief}))
 }
}
// New detail points have persistent addresses. Test every seam across a
// high-contrast density boundary including the neighbors outside the art.
for(const d of unpaintedStudies()){
 const dab=(doc,mode='more',guard=true,strength=3)=>densityStroke(doc,[[0,0]],{mode,radius:2,strength},guard)
 const first=dab(d).doc
 const second=dab(first)
 assert(second.doc.tiles.length>first.tiles.length)
 const limited=dab(second.doc)
 assert.match(limited.limit,/Print limit/)
 assert(limited.doc.tiles.length>second.doc.tiles.length)
 assert.deepEqual(dab({...second.doc,numbers:false}).doc.tiles,limited.doc.tiles)
 assert(limited.doc.tiles.some(t=>t.r>200))
 const center=limited.doc.tiles.find(t=>t.r>200)
 validate({...limited.doc,tiles:tileBrush(limited.doc,'Wide draw',[center])})
 const stopped=dab(limited.doc)
 assert.equal(stopped.doc,limited.doc)
 const job=resolve(limited.doc),report=inspectDesign(limited.doc,job)
 assert.equal(report.groups,1);assert.deepEqual(report.issues,[])
 assert.deepEqual(report.conflicts,job.parts.filter(t=>t.printMark===null).map(t=>t.i+1))
 const plain=inspectDesign({...limited.doc,numbers:false},job)
 assert.deepEqual(plain.issues,[])
 checkPart(plain.fit,job.parts.find(t=>t.r>200))
 assert(dab({...limited.doc,width:120}).doc.tiles.length>limited.doc.tiles.length)
 assert(dab({...limited.doc,method:'panel'}).doc.tiles.length>limited.doc.tiles.length)
 const fine=painted(d.relief,[[0,0]],{mode:'more',radius:.55})
 assert.equal(fine.paint.length,1)
 let doc=first
 const layers=[d,doc]
 for(let i=6;i<=12;i+=3){
  doc=validate(dab(doc,'more',false).doc)
  assert(doc.tiles.length>layers.at(-1).tiles.length)
  assert.deepEqual(dab(doc,'less').doc,layers.at(-1))
  layers.push(doc)
 }
 const fineBrush={mode:'more',strength:3,radius:.55}
 let peak=doc
 const focus=[freeField(doc.relief).fixed(center)]
 for(let i=15;i<=maxDetail;i+=3){
  const denser=densityStroke(peak,focus,fineBrush,false).doc
  assert(denser.tiles.length>peak.tiles.length)
  peak=denser
 }
 assert.equal(densityStroke(peak,focus,fineBrush,false).doc,peak)
 assert.deepEqual(restoreDesign(snapshot({doc:peak}).design),peak)
 assert(doc.tiles.length>127)
 assert.deepEqual(dab(doc,'reset').doc,d)
 const reopened=restoreDesign(snapshot({doc}).design)
 assert.deepEqual(resolve(reopened),resolve(doc))
 const generated=doc.tiles.find(t=>t.r>200)
 assert.throws(()=>validate({...d,tiles:[generated]}))
 for(const regularity of [0,100]){
  const detail=validate({...doc,relief:{...doc.relief,regularity}})
  const f=freeField(detail.relief)
  for(const t of detail.tiles){
   const [x,y]=f.position(t),face=f.faces[f.index(t)]
   assert.deepEqual(screenCell(x,-y,1,'voronoi',detail),{q:t.q,r:t.r})
   assert(face.flat>0&&Number.isFinite(f.elevation(t)))
   for(const [i,[u,v]] of face.offsets.entries()){
    const other={q:t.q+u,r:t.r+v},b=f.faces[f.index(other)]
    const j=b.offsets.findIndex(([a,c])=>a===-u&&c===-v)
    assert(j>=0)
    const [a,c]=f.position(other)
    near(x+face.points[i][0],a+b.points[(j+1)%b.n][0])
    near(y+face.points[i][1],c+b.points[(j+1)%b.n][1])
   }
  }
 }
 const changed=structuredClone(doc)
 delete changed.relief.base
 changed.tiles.find(t=>t.r>200).height=27
 const clear=dab(changed,'reset').doc
 assert(validate(clear).tiles.some(t=>t.height===27))
}
{
 const d=unpaintedStudies()[0],tiles=[]
 freeField(d.relief).nearby(0,0,30,30,t=>tiles.push(t))
 tiles.sort((a,b)=>Math.hypot(...freeField(d.relief).position(a))-Math.hypot(...freeField(d.relief).position(b)))
 assert(tiles.length>tileLimit)
 const full=validate({...d,tiles:tiles.slice(0,tileLimit)})
 assert.equal(resolve(restoreDesign(snapshot({doc:full}).design)).parts.length,tileLimit)
 assert.throws(()=>validate({...d,tiles:tiles.slice(0,tileLimit+1)}))
 const edit=densityStroke(full,[[0,0]],{mode:'more',radius:2},false)
 assert(edit.limit.includes(String(tileLimit)));assert.equal(edit.doc,full)
}
console.log('Continuous fields, procedural density, print limits, restore, seams, height conflicts and print meshes passed.')
// Ordinary Voronoi remains an unbounded, repeating field.
const regular=validate({...gallery('voronoi')[0],seed:91,irregularity:65})
assert.equal(layoutId(regular),'voronoi')
const field=periodic('voronoi',regular)
assert.equal(field.faces.length,81)
assert.ok(screenCell(15,-20,1,'voronoi',regular))
assert.throws(()=>validate({...regular,pattern:'Terrain'}))
assert.deepEqual(resolve(restoreDesign(JSON.parse(JSON.stringify(regular)))),resolve(regular))
console.log('Relief designs passed geometry, editing, save/reopen, placement, sample CAD and drawing checks.')
