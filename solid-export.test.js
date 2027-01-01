import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {solidExport} from './solid-export.js'
import {buildSolid,example,studies} from './solid-form.js'
import {solidCatalog} from './solid-geometry.js'
import {partID,restoreSolid} from './solid-project.js'
import {solidPlan} from './solid-plan.js'
import {solidColor} from './solid-colors.js'
import {gap} from './plates.js'

const near=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0)
const diff=(a,b)=>a.map((v,i)=>v-b[i])
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const label=n=>String(n).padStart(2,'0')
const rows=bytes=>strFromU8(bytes).trimEnd().split('\r\n').map(r=>r.split(','))
const fileNames=(files,folder)=>Object.keys(files).filter(f=>f.startsWith(folder+'/'))

// Build each XY silhouette from actual STL coordinates at every height.
// Monotone chain gives a conservative convex envelope independent of the packer.
function hull(vertices){
 const points=vertices.map(([x,y])=>[x,y]).sort(([x,y],[a,b])=>x-a||y-b)
 const half=()=>{
  const side=[]
  for(const p of points){
   while(side.length>=2){
    const [x,y]=side.at(-2),[u,v]=side.at(-1)
    if((u-x)*(p[1]-y)>(v-y)*(p[0]-x))break
    side.pop()
   }
   side.push(p)
  }
  return side.slice(0,-1)
 }
 const first=half()
 points.reverse()
 return first.concat(half())
}
// A separating edge rejects containment and crossing. Distances from each
// vertex to the opposite polygon also catch corner-to-corner near misses.
function checkGap(a,b){
 let separated=false
 for(const [one,two] of [[a,b],[b,a]])for(const [i,p] of one.entries()){
  const [u,v]=diff(one[(i+1)%one.length],p)
  const len=u*u+v*v
  let outside=true
  for(const q of two){
   const [x,y]=diff(q,p)
   if(u*y-v*x>=0)outside=false
   const t=Math.max(0,Math.min(1,(x*u+y*v)/len))
   assert.ok(Math.hypot(x-u*t,y-v*t)>=gap-.0001,'Lost clearance on the packed plate')
  }
  if(outside)separated=true
 }
 assert.ok(separated,'Overlapping parts on the packed plate')
}
function stl(bytes){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const count=data.getUint32(80,true)
 assert.equal(data.byteLength,84+50*count)
 const vector=start=>[0,4,8].map(k=>data.getFloat32(start+k,true))
 return Array.from({length:count},(_,i)=>[0,12,24,36].map(k=>vector(84+50*i+k)))
}
function inspect(triangles,part){
 const edges=new Set(),vertices=new Map()
 let volume=0
 for(const [normal,a,b,c] of triangles){
  const axis=cross(diff(b,a),diff(c,a))
  const norm=Math.hypot(...axis)
  assert.ok(norm>0)
  near(dot(axis,normal)/norm,1,.001)
  volume+=dot(a,axis)/6
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   vertices.set(u.join(),u)
   const key=u+'>'+v
   assert.ok(!edges.has(key))
   edges.add(key)
  }
 }
 for(const e of edges)assert.ok(edges.has(e.split('>').reverse().join('>')))
 assert.equal(vertices.size-triangles.length/2,2)
 assert.ok(volume>0)
 near(volume/part.volume,1)
 const points=[...vertices.values()]
 near(Math.min(...points.map(v=>v[2])),0)
 return points
}

async function kit(doc,inch){
 const model=buildSolid(doc),plan=solidPlan(doc,model,inch)
 assert.equal(plan.issue,'')
 const {file,name}=await solidExport(doc,inch,'kit')
 assert.match(name,doc.method==='wood'?/-wood\.zip$/ : /-print\.zip$/)
 const files=unzipSync(file)
 assert.ok(files['02 - Test the joint/Support the shell/Use the braces.txt'])
 assert.equal(strFromU8(files['00 - Build guide.pdf'].subarray(0,5)),'%PDF-')
 assert.deepEqual(restoreSolid(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json']))),doc)
 const [head,...cuts]=rows(files['03 - Reference/Edges.csv'])
 assert.equal(cuts.length,model.edges.length*2)
 const edgeIndex=doc.method==='print'?5:4
 const paired=new Map()
 for(const row of cuts){
  const edge=row[edgeIndex],from=row[1],to=row[edgeIndex+1]
  if(!paired.has(edge))paired.set(edge,[to,from])
  else{
   assert.deepEqual(paired.get(edge),[from,to])
   paired.delete(edge)
  }
 }
 assert.equal(paired.size,0)
 assert.ok(head.includes(inch?'Length (in)':'Length (mm)'))
 assert.equal(head.includes('Plate'),doc.method==='print')
 const replacements='03 - Reference/Single replacements'
 assert.equal(fileNames(files,'01 - Print plates').length,plan.plates.length)
 assert.equal(fileNames(files,replacements).length,doc.method==='wood'?0:model.parts.length)
 if(doc.method==='wood'){
  const patterns=fileNames(files,'01 - Trace panels')
  assert.ok(patterns.some(f=>f.endsWith(inch?'Letter.pdf':'A4.pdf')))
  assert.equal(patterns.filter(f=>f.endsWith('.svg')).length,new Set(model.faces.map(f=>f.group)).size)
  return
 }

 // Use the hardware limit and margin directly, including asymmetrical profiles.
 const [width,height]=(doc.printer?.area??[doc.bed_x,doc.bed_y]).map(v=>v-2*doc.bedMargin)
 const locations=new Map()
 for(const [i,plate] of plan.plates.entries()){
  const records=stl(files['01 - Print plates/Plate '+label(i+1)+'.stl'])
  const outlines=[],bounds=[[],[]]
  let first=0
  for(const t of plate.items){
   const part=model.parts[t.id-1],id=partID(part)
   assert.ok(!locations.has(id))
   locations.set(id,i+1)
   assert.equal(plate.caps,id.startsWith('C'))
   const ink=plate.caps?doc.crownColor:solidColor(part,doc.palette,doc.colors)
   assert.equal(plate.color,doc.byColor?ink:null)
   const single=stl(files[replacements+'/'+id+'.stl'])
   const packed=records.slice(first,first+single.length)
   first+=single.length
   inspect(single,part)
   const points=inspect(packed,part)
   near(Math.max(...points.map(v=>v[2])),t.h)
   for(const [x,y,z] of points){
    assert.ok(2*Math.abs(x)<=width+.0001&&2*Math.abs(y)<=height+.0001&&z>=0&&z<=doc.bed_z+.0001)
    bounds[0].push(x);bounds[1].push(y)
   }
   // Every triangle must be the exact single replacement rotated and
   // translated to the position shown in the centered plate drawing.
   for(const [j,triangle] of single.entries())for(const [k,[x,y,z]] of triangle.entries()){
    const [u,v,w]=packed[j][k]
    near(u,x*t.c-y*t.s+(k?t.x-width/2:0))
    near(v,x*t.s+y*t.c+(k?t.y-height/2:0))
    near(w,z)
   }
   const poly=hull(points)
   for(const old of outlines)checkGap(old,poly)
   outlines.push(poly)
  }
  assert.equal(first,records.length)
  for(const values of bounds)near(Math.min(...values)+Math.max(...values),0)
 }
 assert.equal(locations.size,model.parts.length)
 for(const [,id,,plate] of cuts)assert.equal(locations.get(id),+plate)
 if(model.crowns.length){
  const [, ...caps]=rows(files['03 - Reference/Crowns.csv'])
  assert.equal(caps.length,model.crowns.length)
  assert.ok(fileNames(files,'03 - Reference/Crown patterns').length)
  for(const [i,[id,face,plate,h]] of caps.entries()){
   assert.equal(id,partID(model.crowns[i]))
   assert.equal(face,'F'+id.slice(1))
   assert.equal(locations.get(id),+plate)
   near(+h,model.crowns[i].height)
  }
 }else assert.ok(!files['03 - Reference/Crowns.csv'])
}

// Every gallery choice must round-trip through the actual downloadable
// kit. Include the crowns, so each test exercises both print orientations.
for(const [i,s] of solidCatalog.entries())await kit({...example(s.id),rise:25},!!(i%2))
for(const s of studies)await kit(example(s.id),true)
await kit({...example('golden-dodecahedron'),size:120,rise:18,steps:3,tip:.02,bed_x:100,bed_y:100},false)
const printer={id:'fixture',name:'Small plate',version:'0123456789abcdef',x:256,y:256,z:256,area:[135,150]}
const custom={...example('antiprism'),size:120,sides:9,aspect:.35,gap:.35,rise:24,steps:4,twist:40,
 heights:{1:0,5:7},colors:{4:'#fedcba'},byColor:true,printer,bedMargin:9}
assert.ok(buildSolid(custom).faces.some(f=>f.cutOutline))
await kit(custom,false)
// Neither 0° nor a quarter turn fits this 88 mm square printable area.
const diagonal={...example('rhombic-dodecahedron'),size:155,bed_x:100,bed_y:100}
assert.ok(solidPlan(diagonal,buildSolid(diagonal),false).plates.every(p=>p.items.every(t=>Math.abs(t.c*t.s)>.001)))
await kit(diagonal,false)
// Repeated pentagons, triangles and their crowns on a large machine.
const large={...example('icosidodecahedron'),size:1200,bed_x:1000,bed_y:1000,rise:80}
assert.ok(solidPlan(large,buildSolid(large),false).plates.length<=12)
await kit(large,false)
const cube={...example('cube'),bed_x:100,bed_y:100,size:88*Math.sqrt(3)}
await kit(cube,true)
await kit({...example('prism'),sides:7,method:'wood'},false)
await kit({...example('rhombic-triacontahedron'),method:'wood'},true)
await kit({...example('triangle-ring'),sides:12,apex:.26,altitude:2.1,rise:15,twist:12},false)
await kit({...example('disphenoid'),method:'wood'},true)
for(const [doc,why] of [
 [{...cube,size:cube.size+.1},/F01/],
 [{...cube,bed_z:100,heights:{4:100.1}},/C04/],
 [{...example('quills'),method:'wood'},/Crowns/],
 [{...example('golden-icosahedron'),method:'wood'},/corner cuts/],
 [{...cube,method:'wood',gap:.1},/gap/]
]){
 assert.match(solidPlan(doc,buildSolid(doc),true).issue,why)
 await assert.rejects(solidExport(doc,true,'kit'),why)
 await assert.rejects(solidExport(doc,true,'guide'),why)
}
const trial=await solidExport({...cube,size:320},true,'test')
assert.ok(unzipSync(trial.file)['G01 - cradle.stl'])
assert.ok(!unzipSync(trial.file)['Try one panel/Try one panel.txt'])
const testKit=unzipSync((await solidExport(example('quills'),true,'test')).file)
for(const file of ['Support the shell/Brace positions.svg','Support the shell/B01 - brace.stl','Try one panel/Try one panel.txt'])
 assert.ok(testKit[file],file)
for(const part of ['C','F'])assert.ok(Object.keys(testKit).some(k=>k.startsWith('Try one panel/'+part)&&k.endsWith('.stl')))
console.log('Solid kits passed STL fit, separation, winding, plate maps, replacement, edit, schedule and wood checks.')
