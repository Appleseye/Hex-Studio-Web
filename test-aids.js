import assert from 'node:assert/strict'
import {shopPlan,aidFiles} from './aids.js'
import {validate,resolve} from './model.js'
import {gallery} from './gallery.js'
import {families} from './periodic.js'
import {patternsFor} from './templates.js'
import {inspector} from './inspector.js'
import {jigMarks} from './jigMarks.js'

import {rockerSpec,roll,band,beltRidges,reliefRadius} from './belt.js'
import {keyRuns} from './keyRuns.js'
import {markerLines} from './markerLines.js'
import {sheetPlan} from './sheets.js'
// Sorted intersections of a line parallel to X with the triangular mesh.
function rayHits({vertProperties:p,triVerts:idx,numProp:k},z,y){
 const hits=[]
 for(let i=0;i<idx.length;i+=3){
  const a=k*idx[i],b=k*idx[i+1],c=k*idx[i+2]
  const u=p[b+1]-p[a+1],v=p[c+1]-p[a+1],w=p[b+2]-p[a+2],q=p[c+2]-p[a+2]
  const det=u*q-v*w
  if(Math.abs(det)<1e-10)continue
  const dy=y-p[a+1],dz=z-p[a+2],r=(dy*q-dz*v)/det,s=(dz*u-dy*w)/det
  if(r< -1e-7||s< -1e-7||r+s>1+1e-7)continue
  hits.push(p[a]+r*(p[b]-p[a])+s*(p[c]-p[a]))
 }
 return hits.sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>1e-5)
}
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
  const locator=kit.items.find(j=>j.type==='bench-stop')
  assert.deepEqual(locator.dims,[10,20,8])
  assert.equal(locator.count,2)
  assert.equal(locator.refs.length,data.parts.length)
  assert(kit.files[locator.file])
  const strip=kit.items.find(j=>j.type==='strip')
  assert.equal(strip.targets.length,9)
  const r=runs[0]
  const marks=markerLines(strip)
  assert.equal(marks.length,2*r.blanks.length)
  for(const [i,b] of r.blanks.entries()){
   assert.deepEqual(marks[2*i+1],b.outline.slice(3,7))
   const k=r.vertical?1:0
   assert(marks[2*i].every(q=>q[k]===b.marks[0][k]))
  }
  for(const j of kit.items.filter(j=>j.wood&&j.targets.length)){
   const path=markerLines(j)
   for(const [x,y] of path.flat())assert(x>=-1e-6&&x<=j.wood[0]+1e-6&&y>=-1e-6&&y<=j.wood[1]+1e-6)
   if(j.type==='cap')assert.deepEqual(path[0],[...j.targets,j.targets[0]])
   if(j.type==='slot'||j.type==='notch')assert.deepEqual(path[0].slice(1,3),j.targets)
  }
  for(const [n,b] of r.blanks.entries()){
   assert(Math.abs((r.vertical?b.dy:b.dx)-n*(r.repeat+plan.gap))<1e-6)
   assert(Math.abs(b.marks[0][r.vertical?1:0]-n*(r.repeat+plan.gap)-r.repeat)<1e-6)
   assert.deepEqual(b.marks.slice(1),b.outline.slice(4,6))
   const p=plan.bins[0].items.find(p=>p.id===b.id)
   for(const [i,[x,y]] of b.outline.entries()){
    assert(Math.abs(x-b.dx-p.shape[i][0])<1e-6)
    assert(Math.abs(y-b.dy-p.shape[i][1])<1e-6)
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
 // The curved bearing crown must retain a continuous bridge over the
 // opening even at the midpoints of the polygonal arc segments.
 for(const n of [3,4,6,8,12]){
  assert(band.radius*Math.cos(Math.PI/(32*n))-reliefRadius>=8.9)
 }
 for(const inch of [true,false])for(const lid of ['miter','inset','overlay']){
  const d={method:'panel',inch,plate:false,join:'auto',numbers:false,lid,thickness:19.05,bed_x:220,bed_y:220,bed_z:200}
  const parts=[3,4,5].map((height,i)=>({i,n:6,h:25.4*height,sides:[],flat:100*Math.sqrt(3),points:Array.from({length:6},(_,k)=>[100*Math.cos(k*Math.PI/3),100*Math.sin(k*Math.PI/3)])}))
  const {list}=shopPlan(d,{parts,edges:[]},[])
  const j=list.find(j=>j.type==='corner')
  assert.equal(j.count,6)
  // Cross-section at the crown, from each real STL. Intersect the
  // horizontal centerline of each web with triangles at that height.
  const section=build.aid(j)
  for(const z of j.centers){
   const x=rayHits(section,z,.12)
   assert.equal(x.length,2)
   assert(x[0]<-16.99&&x[1]<=-8&&x[1]-x[0]>=8.9)
  }
  assert.deepEqual(j.upperRefs,['T01','T02','T03'])
  assert.equal(j.centers.length,4)
  assert.equal(j.levels.length,3)
  const ridges=beltRidges(j.centers,j.height)
  for(const l of j.levels){
   const top=j.centers[l.channel-1]
   assert(l.channel>1)
   assert(top+band.channel/2+band.lip<=l.wall-j.setback+1e-6)
   assert(top-j.centers[0]>=19-1e-6)
   assert(ridges.every(([a,b])=>b+band.lip<top-j.belt.width/2||a-band.lip>top+j.belt.width/2))
  }
  if(inch&&lid==='miter')assert(Math.abs(j.height/25.4-4.125)<1e-6)
  const limited=shopPlan({...d,bed_z:60},{parts,edges:[]},[]).list.find(j=>j.type==='corner')
  assert(limited.height<=60&&limited.levels[0].overHeight)
  assert.equal(limited.levels[0].channel,1)
  const mesh=build.aid(j),v=mesh.vertProperties
  for(const [lo,hi] of ridges)for(const z of [lo,hi]){
   let found=false
   for(let k=0;k<v.length;k+=mesh.numProp)if(Math.abs(v[k]+band.radius+band.lip)<1e-4&&Math.abs(v[k+2]-z)<1e-4)found=true
   assert(found,'Each ridge must be present on the exported STL')
  }
  for(const side of [-1,1])for(const center of j.centers){
   const a=side*j.angle*Math.PI/360
   let points=0
   for(let k=0;k<v.length;k+=mesh.numProp){
    const end=v[k]*Math.cos(a)+v[k+1]*Math.sin(a)
    if(Math.abs(end-j.arm+.55)<1e-4&&Math.abs(v[k+2]-center)<3)points++
   }
   assert(points>=4,'Each groove number must be recessed on both wing ends')
  }
  assert(!list.some(j=>j.type==='raised'&&j.upperRefs))
 }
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
  assert(!items.some(j=>j.bevelGauge))
  for(const stock of [2,3,6.35,19.05,24]){
   const doc={...d,width:185,lid:'miter',thickness:stock,join:'flat'}
   const resolved=resolve(doc),p=patternsFor(doc,resolved,inch)
   const gauges=shopPlan(doc,resolved,p).list.filter(j=>j.bevelGauge)
   assert.equal(gauges.length,stock>=3?1:0)
   if(!gauges.length)continue
   const g=gauges[0],m=build.aid(g)
   assert.equal(g.uses,14)
   assert.equal(g.refs.length,p.filter(a=>a.setup[4]||a.kind==='Cap').length)
   // At the contact faces, the long leg is x=0 and the short leg is
   // x=-y. The sharp long point must fit in the relief without touching.
   for(const y of [-stock*.55,-stock*.89]){
    const x=rayHits(m,3.71,y)
    assert.equal(x.length,4)
    assert(Math.abs(x[1])<1e-5&&Math.abs(x[2]+y)<1e-5)
   }
   const x=rayHits(m,4.2,-.01)
   assert(x[1]<-.7&&x[2]>.7)
   assert.equal(m.vertProperties.filter((v,i)=>i%m.numProp===2&&(v<0||v>g.height)).length,0)
  }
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
