import assert from 'node:assert/strict'
import {shopPlan,aidFiles} from './aids.js'
import {validate,resolve} from './model.js'
import {gallery} from './gallery.js'
import {families} from './periodic.js'
import {patternsFor} from './templates.js'
import {inspector} from './inspector.js'
import {jigMarks} from './jigMarks.js'

import {rockerSpec,roll,band} from './belt.js'
import {keyRuns} from './keyRuns.js'
import {sheetPlan} from './sheets.js'
function testBench(build){
 let poses=0,sets=0
 for(const n of [3,4,6,8,12])for(const edge of [35,58.65,78,120,200])for(const stock of [3,6.35,12.7,18,24])for(const h of [24,45,60,100]){
  const r=rockerSpec(n,edge,stock,h,6.35,false)
  if(!r)continue
  sets++
  assert(Math.min(...r.margins)>=.35)
  for(let k=0;k<=44;k++){
   const {a,x,z}=roll(r,k/4),c=Math.cos(a),s=Math.sin(a)
   // Signed distance from the bench and adjacent wall bisectors.
   const dz=r.p.map(([u,v])=>z+v*c-u*s)
   assert(Math.min(...dz)>-1e-6&&Math.min(...dz)<.0004)
   if(k===0||k===44)assert(dz.filter(v=>Math.abs(v)<.00001).length>=2)
   for(const [u,v] of r.p)assert((edge-r.span)/2+(x+u*c+v*s)*Math.tan(Math.PI/n)>2.99)
   for(const u of [-stock,0])for(const v of [r.base,r.base+h]){
    const move=x+u*(c-1)+v*s
    assert(move>=-1e-7)
    assert(z+v*c-u*s>=0)
   }
   poses++
  }
 }
 assert(sets>60)
 for(const inch of [false,true]){
  const d={...validate({...gallery(undefined)[0],method:'panel',plate:false,join:'auto',thickness:6.35,kerf:3.175,width:101.6,minimum:50.8,maximum:101.6,pattern:'Level',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}]}),inch}
  const data=resolve(d),groups=patternsFor(d,data,inch),plan=sheetPlan(d,data)
  const runs=keyRuns(plan,groups,inch)
  assert.equal(runs.length,1)
  assert.equal(runs[0].blanks.length,3)
  assert(!keyRuns({...plan,cnc:true},groups,inch).length)
  const kit=aidFiles(build,d,data,groups,'',plan)
  const strip=kit.items.find(j=>j.type==='strip')
  assert.equal(strip.targets.length,12)
  const inset=inch?25.4/32:1
  for(const b of runs[0].blanks){
   const p=plan.bins[0].items.find(p=>p.id===b.id)
   for(const [i,[x,y]] of b.outline.entries()){
    assert(Math.abs(x-b.dx-inset-p.shape[i][0])<1e-6)
    assert(Math.abs(y-b.dy-inset-p.shape[i][1])<1e-6)
    assert(x>=b.dx&&y>=b.dy&&x<b.dx+p.w&&y<b.dy+p.h)
   }
  }
  const j=kit.items.find(j=>j.type==='raised')
  assert(j.belt.channel>j.belt.width+1&&j.belt.lip>=2)
  assert(Math.abs(j.belt.path-6*j.edge-2*Math.PI*band.radius)<1e-6)
  assert(j.belt.buy>j.belt.path+200)
  assert(kit.items.some(j=>j.rock&&j.edge===j.rock.edge&&j.stock===j.rock.stock))
  for(const j of kit.items){
   const bytes=kit.files[j.file],v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
   const edges=new Map()
   for(let i=84;i<v.byteLength;i+=50){
    const pts=[0,1,2].map(j=>[0,4,8].map(k=>v.getFloat32(i+12+12*j+k,true)).join(','))
    assert.equal(new Set(pts).size,3)
    for(let k=0;k<3;k++){
     const id=[pts[k],pts[(k+1)%3]].sort().join(';')
     edges.set(id,(edges.get(id)||0)+1)
    }
   }
   assert([...edges.values()].every(v=>v===2))
  }
 }
 console.log(sets+' rocker setups, '+poses+' poses, metric and inch STLs and strip datums passed')
}

export function checkAids(build){
 testBench(build)
 const base={method:'panel',plate:false,join:'auto',width:145,thickness:6.35,numbers:false,minimum:51,maximum:80}
 for(const layout of [undefined,'square','mixed','triangle','strip','weave',...Object.keys(families),'voronoi']){
  const d=validate({...gallery(layout)[0],...base,...(layout==='voronoi'?{width:230,thickness:3}: {})})
  const data=resolve(d),groups=patternsFor(d,data),{list}=shopPlan(d,data,groups)
  const shoes=list.filter(j=>j.angle)
  if(layout==='voronoi'){assert.equal(shoes.length,0);continue}
  assert.equal(shoes.length,new Set(data.parts.map(t=>t.n)).size*2)
  assert.equal(shoes.reduce((n,j)=>n+j.uses,0),2*data.parts.length)
  for(const j of list.filter(j=>j.guide)){
   const g=groups[Number(j.refs[0].slice(1))-1]
   const min=k=>Math.min(...g.outline.map(p=>p[k]))
   for(const [x,y] of j.guide)assert(g.outline.some(([u,v])=>Math.hypot(u-min(0)-x,v-min(1)-(g.outline.length===3?j.wood[1]-y:y))<1e-5))
  }
 }
 for(const inch of [false,true])for(const n of [3,4,6,8,12])for(const edge of [30,32,34,45,58.65878,240]){
  const d={...base,inch,bed_x:256,bed_y:256,bed_z:256}
  const r=edge/(2*Math.sin(Math.PI/n))
  const t={n,i:0,h:65,sides:[],flat:edge/Math.tan(Math.PI/n),points:Array.from({length:n},(_,i)=>[r*Math.cos(2*Math.PI*i/n),r*Math.sin(2*Math.PI*i/n)])}
  const {list}=shopPlan(d,{parts:[t],edges:[]},[])
  if(edge>=40||edge>=34&&n>3)assert(list.length)
  if(edge>=58)assert.equal(list.filter(j=>j.angle).length,2)
  for(const j of list.filter(j=>j.angle)){
   assert.equal(j.count,n)
   assert.equal(j.mark.unit,inch?'IN':'MM')
   assert(j.minEdge<=edge+1e-5)
   const a=j.angle*Math.PI/360,c=Math.cos(a),s=Math.sin(a)
   for(const [x,y] of jigMarks(j).flat()){
    assert((x<0||Math.abs(y)>6.1)&&Math.hypot(x,y)>8.1&&x*c+Math.abs(y)*s<j.arm)
    assert(Math.abs(y)*c-x*s>.25&&Math.abs(y)*c-x*s<12.9)
   }
   if(j.feet)assert(j.stop*2+j.slotWidth+2<=j.minEdge+1e-6)
   const m=build.aid(j),p=m.vertProperties,top=j.height+(j.lift||0)
   if(j.feet)for(const foot of j.feet)for(const [u,v] of foot.slice(2)){
    let hit=false
    for(let i=0;i<p.length;i+=m.numProp)if(Math.hypot(u-p[i],v-p[i+1],j.lift-p[i+2])<1e-4)hit=true
    assert(hit,'Both support pads must be present on the printed part')
   }
   let cut=false
   for(let i=0;i<p.length;i+=m.numProp){
    const [x,y,z]=p.subarray(i,i+3)
    // Each adjacent pair lies on opposite sides of the edge bisector.
    assert(x*c+Math.abs(y)*s<=edge/2-1.999)
    assert(x<0?Math.hypot(x,y)>7.99:Math.abs(y)>5.99,JSON.stringify({n,edge,x,y,z}))
    if(z>(j.lift||0)+.001)assert(x*s-Math.abs(y)*c<.001)
    if(Math.abs(z-top+.6)<.001)cut=true
   }
   assert(cut,'recesses reach the label floor')
  }
 }
 for(const inch of [false,true]){
  const d={...validate({...gallery(undefined)[0],...base,width:101.6,tiles:[{q:0,r:0},{q:1,r:0}]}),inch}
  const data=resolve(d),groups=patternsFor(d,data,inch)
  const result=aidFiles(build,d,data,groups)
  const {items,files}=result
  assert(inspector(result,'').includes('"inch":'+inch))
  const text=new TextDecoder().decode(files['Read first.txt'])
  assert(!text.includes(inch?' mm':' in.'))
  const profile=items.filter(j=>j.ends)
  assert.equal(profile.length,1)
  assert.equal(profile[0].uses,12)
  assert(Math.abs(profile[0].ends[0]-d.thickness/Math.sqrt(3))<1e-5)
  const setup=items.find(j=>j.guide)
  assert.equal(setup.guide.length,2)
  assert(Math.abs(setup.guide[0][0]-setup.wood[0]/4)<1e-5)
  assert(Math.abs(setup.guide[1][1]-setup.wood[1]/2)<1e-5)
  for(const j of items.filter(j=>j.targets.length&&!j.angle)){
   const mesh=build.aid(j),p=mesh.vertProperties
   for(const [u,v] of j.targets){
    let hits=0
    for(let i=0;i<p.length;i+=mesh.numProp){
     const [x,y,z]=p.subarray(i,i+3)
     if(Math.abs(z-j.height)<.001&&Math.abs(Math.hypot(u+x,v-y)-.488)<.001)hits++
    }
    assert(hits>=30)
   }
  }
  const narrow=shopPlan({...d,bed_x:124,bed_y:160},data,groups)
  assert(narrow.list.find(j=>j.type==='cap').rotate)
  assert(!shopPlan({...d,bed_x:100,bed_y:100},data,groups).list.some(j=>j.type==='cap'))
 }
 console.log('Shop aids passed layout, contact, drip clearance, engraving, stop gauge and marker checks.')
}
