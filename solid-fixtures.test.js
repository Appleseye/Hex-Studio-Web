import assert from 'node:assert/strict'
import {strFromU8} from 'fflate'
import {solidFixtures} from './solid-fixtures.js'
import {solidCatalog,solidGeometry} from './solid-geometry.js'
import {newSolid} from './solid-project.js'
import {printBed} from './printer-bed.js'
import {minimumAltitude} from './solid-ring.js'

const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]

// Read the emitted STL. Each shell must be positively wound, have exactly
// one mate for every edge, sit on the bed and fit the usable envelope.
function inspect(bytes,d,components){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),n=data.getUint32(80,true)
 assert.equal(bytes.length,84+50*n)
 const point=p=>[0,4,8].map(i=>data.getFloat32(p+i,true))
 const edges=new Set(),vertices=new Map(),tri=[]
 for(let i=0;i<n;i++){
  const p=84+50*i,normal=point(p),a=point(p+12),b=point(p+24),c=point(p+36)
  const axis=cross(sub(b,a),sub(c,a)),area=Math.hypot(...axis)/2
  assert.ok(area>1e-6)
  near(dot(axis,normal)/(2*area),1)
  tri.push({normal,area,points:[a,b,c]})
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const key=u+'>'+v
   assert.ok(!edges.has(key))
   edges.add(key)
   vertices.set(u.join(),u)
  }
 }
 for(const e of edges)assert.ok(edges.has(e.split('>').reverse().join('>')))
 assert.equal(vertices.size-n/2,2*components)
 const {x,y,z}=printBed(d)
 const bounds=[x,y,z].map((limit,i)=>{
  const values=Array.from(vertices.values(),v=>v[i]),lo=Math.min(...values),hi=Math.max(...values)
  assert.ok(hi>lo&&hi-lo<=limit+.0001)
  near(i<2?lo+hi:lo,0)
  return hi-lo
 })
 // A pair has two copies on opposite sides of one axis, with air between.
 const separator=[0,1].find(i=>tri.every(t=>t.points.every(v=>v[i]>0)||t.points.every(v=>v[i]<0)))
 assert.equal(separator!==undefined,components===2)
 for(let j=0;j<components;j++){
  const shell=components===1?tri:tri.filter(t=>Number(t.points[0][separator]>0)===j)
  assert.ok(shell.some(({points:p})=>p.every(v=>v[2]===0)))
  const volume=shell.reduce((v,{points:[a,b,c]})=>v+dot(a,cross(b,c))/6,0)
  assert.ok(volume>0)
 }
 return {tri,bounds}
}

function verify(d,inch=false){
 const model=solidGeometry(d),files=solidFixtures(model,d,inch)
 const angles=Array.from(new Set(model.edges.map(e=>e.bevel.toFixed(6))))
 const notes=strFromU8(files['Use the gauges.txt'])
 assert.equal(Object.keys(files).length,angles.length*3+1)
 for(const [i,angle] of angles.entries()){
  const id='G0'+(i+1),edge=model.edges.find(e=>e.bevel.toFixed(6)===angle)
  assert.ok(notes.includes('including E'+edge.id+' '))
  const cradle=inspect(files[id+' - cradle.stl'],d,1)
  const pair=inspect(files[id+' - test pair.stl'],d,2)
  const beta=edge.bevel*Math.PI/180,c=Math.cos(beta),s=Math.sin(beta)
  near(pair.bounds[2],d.thickness)
  // Measure actual normals. Small sloping facets on the right wall are
  // identification marks. The two long seats give the inside angle.
  const slopes=cradle.tri.filter(({normal:[x,y,z]})=>!z&&x&&y)
  const seats=slopes.filter(t=>t.area>80)
  assert.equal(slopes.length-seats.length,4*(i+1))
  assert.equal(seats.length,4)
  assert.equal(seats.filter(t=>t.normal[0]>0).length,2)
  for(const {normal:[x,y]} of seats){
   near(Math.abs(x),s)
   near(y,c)
  }
  const bevels=pair.tri.filter(({normal:[,,z]})=>z>0&&z<1)
  assert.equal(bevels.length,4)
  for(const {normal:[,,z],area} of bevels){
   near(z,s)
   near(2*area/22,d.thickness/c)
  }
  const svg=strFromU8(files[id+' - end view.svg'])
  assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
  const profiles=Array.from(svg.matchAll(/<polygon points="([^"]+)"/g),m=>m[1].split(' ').map(p=>p.split(',').map(Number)))
  const [gauge,left,right]=profiles,scale=(gauge[1][0]-gauge[0][0])/cradle.bounds[0]
  assert.equal(profiles.length,d.gap?4:3)
  // The side must not double back through the last notch before
  // reaching the shoulder, including on almost horizontal seats.
  assert.ok(gauge.at(-9)[1]-gauge.at(-8)[1]>=scale-.002)
  // Both beveled ends are vertical, separated by the selected gap. The
  // drawing's seat lines coincide with the samples, with air at the tips.
  for(const k of [0,3])near((right[k][0]-left[k][0])/scale,d.gap,.001)
  near(right[0][0],right[3][0])
  for(const [x,y] of [gauge.at(-7),gauge.at(-6)]){
   near((right[0][1]-y)/(x-right[0][0]),s/c,.001)
  }
  assert.ok(gauge.at(-5)[1]>right[0][1])
  // Check that the projected centre of mass falls on the supported length.
  const t=d.thickness,run=t*s/c,w=pair.bounds[0]
  const u=(w*w/2-run*run/6)/(w-run/2),v=t*(w/2-run/3)/(w-run/2)
  const x=right[0][0]+(u*c-v*s)*scale
  assert.ok(x>gauge.at(-6)[0]&&x<gauge.at(-7)[0])
 }
 return notes
}

for(const {id} of solidCatalog){
 const d=newSolid(id)
 verify(d,true)
 verify({...d,thickness:1,gap:.5})
 if(d.aspect)for(const sides of [3,4,12])for(const aspect of [.35,2]){
  verify({...d,sides,aspect,thickness:40,gap:.5,size:1200})
 }
}
for(const apex of [.08,.34,.92])for(const sides of [4,6,8,10,12]){
 const d={...newSolid('triangle-ring'),sides,apex,altitude:minimumAltitude(apex,sides),size:200,thickness:1}
 verify(d)
 verify({...d,gap:.5})
}
const tetra=newSolid('tetrahedron')
verify({...tetra,thickness:40,gap:.5,size:1200})
assert.match(verify({...tetra,method:'wood'},true),/scraps of the same thickness/)
assert.match(verify({...tetra,method:'wood',gap:.2}),/Wood kit unavailable/)
assert.match(verify({...tetra,gap:.15}),/0.15 mm spacer/)
assert.match(verify(tetra,true),/1\/8 in/)
assert.match(verify({...tetra,rise:5}),/before attaching crowns/)
const limited={...tetra,bedMargin:20,printer:{area:[71,71]}}
const small=solidFixtures(solidGeometry(limited),limited,false)
inspect(small['G01 - test piece - print two.stl'],limited,1)
assert.match(strFromU8(small['Use the gauges.txt']),/two copies/)
const narrow={...newSolid('cube'),bedMargin:25,printer:{area:[75,100]}}
const rotated=solidFixtures(solidGeometry(narrow),narrow,false)
inspect(rotated['G01 - cradle.stl'],narrow,1)
inspect(rotated['G01 - test pair.stl'],narrow,2)
const tiny={...tetra,bedMargin:25,printer:{area:[60,60]}}
const omitted=solidFixtures(solidGeometry(tiny),tiny,false)
assert.ok(!Object.keys(omitted).some(f=>f.endsWith('.stl')))
assert.match(strFromU8(omitted['Use the gauges.txt']),/No STL for G01/)
console.log('Joint gauges passed mesh, seat angle, sample balance, thickness, clearance and usable bed checks.')
