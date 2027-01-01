import assert from 'node:assert/strict'
import {solidMatches,diamondAngles,kiteAngle} from './solid-matches.js'
import {newSolid,restoreSolid} from './solid-project.js'
import {solidGeometry} from './solid-geometry.js'

const distance=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const lengths=points=>points.flatMap((p,i)=>points.slice(i+1).map(q=>distance(p,q))).sort((a,b)=>a-b)
const kinds=matches=>matches.map(m=>m.settings.kind)
function check(input){
 const result=solidMatches(input),{outline,exact,mixed,near:adjusted}=result
 near(distance(outline[0],outline[1]),input.edge??63.5)
 const keys=new Set()
 for(const item of [...exact,...mixed,...adjusted]){
  const {count,total,groups,group,dimensions,delta,settings,model}=item
  const key=JSON.stringify(settings)
  assert.ok(!keys.has(key),'Duplicate result '+key)
  keys.add(key)
  assert.equal(model.kind,settings.kind)
  assert.equal(settings.gap,0)
  assert.equal(settings.thickness,input.thickness??3.175)
  assert.ok(settings.size>=40&&settings.size<=1200)
  assert.ok(groups.includes(group))
  assert.deepEqual(model.dimensions,dimensions)
  assert.equal(total,model.faces.length)
  assert.equal(count,model.faces.filter(f=>groups.includes(f.group)).length)
  if(exact.includes(item))assert.equal(count,total)
  if(mixed.includes(item))assert.ok(count>0&&count<total)
  let expected=outline
  if(adjusted.includes(item)){
   const prop=input.shape==='kite'?'sides':input.shape==='rectangle'?'ratio':'angle'
   near(item[prop],(input[prop]??diamondAngles[0])+delta)
   assert.notEqual(delta,0)
   if(input.shape==='kite'){
    near(item.angle,kiteAngle(item.sides,item.ratio))
    const before=kiteAngle(input.sides,input.ratio)
    assert.equal(item.sameAngle,Math.abs(before-item.angle)<1e-8)
    if(!item.sameAngle)assert.ok([.35,2].includes(item.ratio))
    expected=solidMatches({...input,sides:item.sides,ratio:item.ratio}).outline
   }else expected=solidMatches({...input,[prop]:item[prop]}).outline
  }else assert.equal(delta,0)
  // Independent comparison of every world-space outer polygon. Include
  // diagonals so a wrong diamond angle cannot look like a match.
  const target=lengths(expected)
  for(const f of model.faces){
   const actual=lengths(f.outer)
   const fit=target.length===actual.length&&target.every((v,i)=>Math.abs(v-actual[i])<1e-7)
   assert.equal(groups.includes(f.group),fit,settings.kind+' / '+f.group)
  }
 }
 return result
}

const gold=check({shape:'diamond'})
assert.deepEqual(check({shape:'free'}).exact.map(m=>m.count),[4,8,12])
for(const apex of [.08,.34,.5,.92]){
 const matches=check({shape:'free',apex,altitude:2.18,edge:57,thickness:1.4})
 assert.deepEqual(matches.exact.map(m=>m.count),[4,8,12,16,20,24])
 for(const {settings,groups,dimensions} of matches.exact){
  const doc=restoreSolid({...newSolid(settings.kind),...settings})
  assert.deepEqual(solidGeometry(doc).dimensions,dimensions)
  assert.equal(groups.length,apex===.5||settings.kind==='disphenoid'?1:2)
 }
}
assert.throws(()=>solidMatches({shape:'free',apex:.5,altitude:.51}),/tip/)
assert.throws(()=>solidGeometry({kind:'triangle-ring',sides:7}),/even/)
assert.throws(()=>solidGeometry({kind:'triangle-ring',sides:12,altitude:1.2}),/Raise/)
assert.deepEqual(kinds(gold.exact),['rhombic-triacontahedron','rhombohedron','oblate-rhombohedron','golden-dodecahedron','golden-icosahedron'])
assert.deepEqual(gold.exact.map(m=>m.groups.length),[1,1,1,4,2])
assert.deepEqual(gold.exact.map(m=>m.total),[30,6,6,12,20])
for(const item of gold.exact){
 const saved={...newSolid(item.settings.kind),...item.settings}
 const model=solidGeometry(restoreSolid(JSON.parse(JSON.stringify(saved))))
 assert.deepEqual(model.dimensions,item.dimensions)
 for(const f of model.faces)assert.deepEqual(f.outline,item.model.faces[f.id-1].outline)
}
const thin=check({shape:'diamond',angle:60.5,edge:25.4,thickness:1.5})
const thick=check({shape:'diamond',angle:60.5,edge:25.4,thickness:3.175})
assert.ok(kinds(thin.exact).includes('oblate-rhombohedron'))
assert.ok(!kinds(thick.exact).includes('oblate-rhombohedron'))
assert.deepEqual(kinds(check({shape:'diamond',angle:60}).exact),['rhombohedron'])
assert.deepEqual(kinds(check({shape:'diamond',angle:90}).exact),['cube'])
assert.ok(kinds(check({shape:'diamond',angle:diamondAngles[1]}).exact).includes('rhombic-dodecahedron'))
assert.ok(!kinds(check({shape:'diamond',angle:63.435}).exact).includes('rhombic-triacontahedron'))
assert.equal(solidMatches({shape:'diamond',edge:500,angle:30}).exact.length,0)

const equilateral=check({shape:'triangle',angle:60})
const freeEqual=check({shape:'free',apex:.5,altitude:Math.sqrt(3)/2})
assert.deepEqual(freeEqual.outline[0],[0,0])
assert.deepEqual(kinds(freeEqual.exact),kinds(equilateral.exact))
assert.deepEqual(equilateral.exact.map(m=>m.total).sort((a,b)=>a-b),[4,6,8,10,20])
assert.deepEqual(kinds(check({shape:'regular',sides:3}).exact),kinds(equilateral.exact))
assert.equal(check({shape:'triangle',angle:110}).exact.length,0)
for(const angle of [15,25,36,45,60.1,75,90]){
 const matches=check({shape:'triangle',angle})
 assert.ok(matches.exact.length>0)
 assert.ok(matches.exact.every(m=>m.settings.kind==='bipyramid'))
}
for(const ratio of [.35,.5,1,1.5,2,3]){
 const matches=check({shape:'rectangle',ratio})
 assert.equal(matches.exact.length,Number(ratio===1))
 assert.ok(matches.mixed.length>0)
}
for(let sides=4;sides<=12;sides++){
 const matches=check({shape:'regular',sides})
 assert.equal(matches.exact.length,Number(sides===4||sides===5))
 assert.ok(matches.mixed.length>=2)
}
for(const sides of [3,4,5,8,12])for(const ratio of [.35,1,2]){
 const {outline,exact,near:options}=check({shape:'kite',sides,ratio})
 const [[x,y],[u,v],,[l,r]]=outline
 const cosine=((u-x)*(l-x)+(v-y)*(r-y))/63.5**2
 near(Math.acos(cosine)*180/Math.PI,kiteAngle(sides,ratio))
 assert.ok(exact.length)
 assert.equal(exact[0].total,sides*2)
 assert.equal(exact[0].settings.aspect,ratio)
 if(sides>3)assert.equal(exact.length,1)
 assert.equal(options.length,9)
 for(const {settings} of [...exact,...options]){
  const d={...newSolid(settings.kind),...settings}
  assert.deepEqual(restoreSolid(JSON.parse(JSON.stringify(d))),d)
 }
}
assert.ok(solidMatches({shape:'kite',sides:5,ratio:1}).near.some(x=>x.sameAngle))
const kiteRatio=angle=>.75*Math.sqrt(3/Math.tan(angle*Math.PI/360)**2-1)
assert.deepEqual(kinds(check({shape:'kite',sides:3,ratio:kiteRatio(90)}).exact),['trapezohedron'])
assert.ok(kinds(check({shape:'kite',sides:3,ratio:kiteRatio(diamondAngles[0])}).exact).includes('rhombic-triacontahedron'))
assert.ok(kinds(check({shape:'kite',sides:3,ratio:kiteRatio(diamondAngles[1])}).exact).includes('rhombic-dodecahedron'))
for(const input of [{shape:'unknown'},{edge:NaN},{edge:0},{thickness:40.1},{angle:29.999},{angle:91},
 {shape:'kite',ratio:2.01},{shape:'kite',sides:2},{shape:'kite',ratio:null},
 {shape:'triangle',angle:null},{shape:'rectangle',ratio:-1},{shape:'regular',sides:3.5}])
 assert.throws(()=>solidMatches(input))
console.log('Face-first matches passed world-space outlines, mixed patterns, finite stock, correction and restore checks.')
