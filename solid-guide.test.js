import assert from 'node:assert/strict'
import {strFromU8,unzlibSync} from 'fflate'
import {solidCatalog,solidGeometry} from './solid-geometry.js'
import {faceID,newSolid,partID,solidMeasure} from './solid-project.js'
import {buildSolid,example,studies} from './solid-form.js'
import {solidGuide,solidPaper,solidTemplates,solidStencils} from './solid-guide.js'
import {groupsOf,solidPlan} from './solid-plan.js'
import {fixtureGroups} from './solid-fixtures.js'
import {braceInfo} from './solid-support.js'
import {solidExport} from './solid-export.js'

// Read the actual WinAnsi text and drawing commands, including after zlib
// compression. Check the headings and face references in their sheet order.
function sheets(pdf){
 const data=Buffer.from(pdf),out=[]
 assert.equal(data.subarray(0,8).toString(),'%PDF-1.4')
 for(let i=0;;){
  const start=data.indexOf('stream\n',i)
  if(start<0)break
  const end=data.indexOf('\nendstream',start)
  assert.ok(end>start)
  const commands=strFromU8(unzlibSync(data.subarray(start+7,end)))
  const labels=Array.from(commands.matchAll(/<([0-9a-f]+)> Tj/g),m=>Buffer.from(m[1],'hex').toString('latin1'))
  assert.doesNotMatch(commands+' '+labels.join(' '),/undefined|Infinity|NaN/)
  out.push({commands,labels,has:s=>labels.some(t=>t.includes(s))})
  i=end+10
 }
 assert.ok(out.length>0)
 return out
}
function checkGuide(m,settings,inch){
 const plan=solidPlan(settings,m,inch)
 assert.equal(plan.issue,'')
 const braces=braceInfo(m,settings)
 const pages=sheets(solidGuide(m,{...settings,...plan,inch,braces}))
 const [front,edges]=pages
 const wood=settings.method==='wood'
 const joinIndex=1+Math.ceil(groupsOf(m).length/2)+Number(wood)
 const join=pages[joinIndex]
 const n=pages.findIndex(p=>p.has('Match the seams'))
 assert.ok(n>joinIndex)
 assert.ok(front.has(m.name)&&front.has('Test one pair')&&front.has('page '+String(n+1).padStart(2,'0')))
 assert.ok(front.has('CLOSURE '+String(joinIndex+1).padStart(2,'0')))
 for(const {face} of groupsOf(m))assert.ok(pages.slice(1,joinIndex).some(p=>p.has('Pattern '+face.group)))
 assert.ok(front.has(inch?' in thick':' mm thick'))
 assert.ok(edges.has('counterclockwise')&&edges.has('OFF SQUARE'))
 if(wood)assert.ok(pages[joinIndex-1].has('Hold the work')&&front.has('FIXTURES'))
 for(const [i] of fixtureGroups(m).entries()){
  const gauge='G'+String(i+1).padStart(2,'0')
  assert.ok(pages.slice(1,joinIndex-Number(wood)).some(p=>p.has(gauge)))
  if(wood)assert.ok(pages[joinIndex-1].has(gauge))
 }
 const a=m.faces[m.order[0]-1],b=m.faces[m.order[1]-1]
 assert.ok(join.has(faceID(a.id)+' edge '+(a.neighbors.indexOf(b.id)+1)+' to '+faceID(b.id)+' edge '+(b.neighbors.indexOf(a.id)+1)))
 assert.ok(join.has('Seat '+faceID(m.order.at(-1))+' last'))
 const example=braces.find(w=>w.faceId===b.id)??braces[0]
 assert.equal(join.has('DRY FIT ONLY'),!!example)
 if(example){
  assert.ok(join.has(example.id+' UNDER '+faceID(example.faceId)))
  assert.ok(join.has('center of F01 edge '+example.side))
  assert.ok(join.has('Release the stop and pull '+example.id))
  assert.ok(join.has('straight out before moving any panel or gluing'))
 }
 const ref=/^[CF]\d+$/
 const ids=pages.slice(joinIndex+1,n).flatMap(p=>p.labels.filter(a=>ref.test(a)))
 const parts=plan.plates.flatMap(p=>p.items.map(t=>partID((m.parts??m.faces)[t.id-1])))
 assert.deepEqual(ids.sort(),parts.sort())
 const end=n+Math.ceil(m.faces.length/8)
 const assembly=pages.slice(n,end).flatMap(p=>p.labels.filter(a=>ref.test(a)||a.startsWith('BRACE ')))
 assert.deepEqual(assembly,m.order.flatMap(id=>{
  const labels=[...m.faces[id-1].neighbors,id].map(faceID)
  const brace=braces.find(w=>w.faceId===id)
  if(brace)labels.unshift('BRACE '+brace.id)
  return labels
 }))
 if(m.crowns?.length){
  assert.ok(front.has('PAGE '+String(end+1).padStart(2,'0')))
  assert.ok(pages[end].has('Center the crowns'))
  const checklist=pages.filter(p=>p.has('Match crowns to faces'))
  assert.equal(checklist.length,Math.ceil(m.crowns.length/32))
  assert.deepEqual(checklist.flatMap(p=>p.labels.filter(v=>ref.test(v))),m.crowns.flatMap(c=>[partID(c),faceID(c.id)]))
  const l=checklist.flatMap(p=>p.labels)
  for(const [k,c] of m.crowns.entries()){
   const plate=plan.plates.findIndex(p=>p.items.some(x=>x.id===k+1+m.faces.length))+1
   const i=l.indexOf(partID(c))
   assert.deepEqual(l.slice(i+1,i+5),[faceID(c.id),m.faces[c.id-1].group,String(plate).padStart(2,'0'),solidMeasure(c.height,inch)])
  }
 }else assert.equal(pages.length,end)
 return pages
}
function checkPaper(m,inch){
 const files=solidTemplates(m,{inch}),groups=groupsOf(m)
 assert.equal(Object.keys(files).length,groups.length)
 for(const {face:f,count} of groups){
  const svg=files['Face-'+f.group+'.svg']
  assert.match(svg,/width="(\d+)mm" height="(\d+)mm" viewBox="0 0 \1 \2"/)
  assert.ok(svg.includes('Make '+count+'<'))
  assert.ok(svg.includes(inch?'1 in<':'25 mm<'))
  const paths=Array.from(svg.matchAll(/<polygon points="([^"]+)"/g),m=>m[1].split(' ').map(v=>v.split(',').map(Number)))
  // Exterior template mirrors X from the inside plate map. SVG Y is down.
  const x=paths[0][0][0]+f.outline[0][0],y=paths[0][0][1]+f.outline[0][1]
  for(const [i,p] of [f.outline,f.inner].entries()){
   assert.equal(paths[i].length,p.length)
   for(const [j,[u,v]] of p.entries()){
    const [a,b]=paths[i][j]
    assert.ok(Math.hypot(x-u-a,y-v-b)<.00002)
   }
  }
 }
 const pdf=solidPaper(m,{inch})
 assert.ok(Buffer.from(pdf).includes(inch?'0 0 612 792':'0 0 841.89 595.28'))
 const pages=sheets(pdf)
 for(const p of pages){
  assert.ok(p.has(inch?'1 in':'25 mm'))
  const [base,scale]=[...p.commands.matchAll(/q ([.\d]+) 0 0 /g)].map(m=>Number(m[1]))
  assert.ok(Math.abs(base*(inch?1:scale)-72/25.4)<.00001)
 }
 return pages
}
for(const item of solidCatalog){
 const d=newSolid(item.id),m=solidGeometry(d)
 checkGuide(m,d,true)
 if(m.faces.some(f=>f.cornerCuts.length)){
  assert.throws(()=>solidTemplates(m),/relief cuts/)
  assert.throws(()=>solidPaper(m),/relief cuts/)
  continue
 }
 checkGuide(m,{...d,method:'wood'},false)
 checkPaper(m,false)
}
const d={...newSolid('truncated-dodecahedron'),gap:.2,trim:.18,byColor:true}
const mixed=solidGeometry(d)
assert.ok(checkGuide(mixed,d,false)[2].has('0.2 mm shims'))
// Optional braces in a wood kit must still fit the chosen printer.
const wood={...newSolid('dodecahedron'),method:'wood'}
const small={...wood,bedMargin:25,printer:{id:'test',name:'Test',version:'0123456789abcdef',x:256,y:256,z:256,area:[60,60]}}
for(const settings of [wood,small]){
 const pdf=await solidExport(settings,true,'guide')
 const pages=sheets(pdf.file)
 assert.equal(pages.some(p=>p.has('BRACE B01')),settings===wood)
 assert.equal(pages.some(p=>p.has('DRY FIT ONLY')),settings===wood)
}
assert.throws(()=>solidPaper(mixed),/gap/)
const large=solidGeometry({kind:'cube',size:800})
for(const inch of [true,false]){
 const sheets=checkPaper(large,inch)
 assert.ok(sheets.length>1&&sheets.every(p=>p.has('ROW')&&p.has('COL')&&p.commands.includes('re W n')))
}

// SVG templates are outside up, cap plate maps are viewed from the tip.
// The red crown edge in print coordinates runs from vertex n−1 back to
// vertex zero. Test registration against both meshes in every pattern.
function checkStencils(m,inch){
 const files=solidStencils(m,{inch})
 const groups=new Set(m.crowns.map(c=>m.faces[c.id-1].group))
 assert.equal(Object.keys(files).length,groups.size)
 for(const c of m.crowns){
  const f=m.faces[c.id-1],svg=files['Crown-'+f.group+'.svg']
  assert.ok(svg.includes(inch?'1 in<':'25 mm<'))
  assert.equal((svg.match(/<circle /g)??[]).length,c.outline.length)
  const [panel,base]=Array.from(svg.matchAll(/<polygon points="([^"]+)"/g),m=>m[1].split(' ').map(v=>v.split(',').map(Number)))
  const shape=f.cutOutline??f.outline
  assert.equal(panel.length,shape.length)
  assert.equal(base.length,c.outline.length)
  const x=panel[0][0]+shape[0][0],y=panel[0][1]+shape[0][1]
  for(const [j,[a,b]] of panel.entries())assert.ok(Math.hypot(x-shape[j][0]-a,y-shape[j][1]-b)<.002)
  for(const [j,[a,b]] of base.entries())assert.ok(Math.hypot(x-c.outline[j][0]-a,y+c.outline[j][1]-b)<.002)
  assert.ok(Math.abs(base[0][1]-base.at(-1)[1])<.002)
  assert.ok(Math.abs(panel[0][1]-panel[1][1])<.002)
  assert.ok(base[0][1]<panel[0][1])
 }
}
for(const [i,d] of [
 ...studies.map(s=>example(s.id)),
 {...newSolid('prism'),sides:12,aspect:2,rise:30},
 {...newSolid('antiprism'),sides:5,aspect:.35,rise:20,gap:.5,foot:.98},
 {...newSolid('bipyramid'),sides:3,aspect:2,rise:10,heights:{2:0,3:4.5,6:0}},
 {...newSolid('oblate-rhombohedron'),angle:60.5,rise:24,gap:.3},
 {...newSolid('golden-dodecahedron'),rise:17,gap:.5,heights:{5:0}},
 {...newSolid('golden-icosahedron'),rise:18,byColor:true},
 {...newSolid('truncated-icosahedron'),rise:55,bed_x:100,bed_y:100,byColor:true}
].entries()){
 const m=buildSolid(d)
 const inch=!!(i%2)
 const pages=checkGuide(m,d,inch)
 if(d.bed_x===100)assert.ok(pages.filter(p=>p.has('Mark the plates')).length>=11)
 checkStencils(m,inch)
 assert.throws(()=>solidPaper(m),/Crowns/)
}
console.log('Solid guide maps, plate IDs, seam order, crown placement and 1:1 templates passed.')
