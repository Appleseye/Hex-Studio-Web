import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {snapFits,snapSeat,snapTool,spring,springProfile,clipDriver} from './solid-snap.js'

const m=await init()
m.setup()
const M=m.Manifold,refs=[],keep=o=>(refs.push(o),o)
const clear=(a,b)=>assert.ok(Math.abs(keep(a.intersect(b)).volume())<1e-7,'Unexpected contact')

// A geometric compression test, not a force or fatigue prediction. Apply
// the same lateral offset to both edges of each prong at each station.
// Keep the web fixed, curve the stem, and translate the entire barb.
function squeezed(profile,root,hook,travel){
 const stations=Array.from({length:9},(_,i)=>root+(hook-root)*i/8)
 return profile.flatMap(([x,z],i)=>{
  const [u,v]=profile[(i+1)%profile.length]
  const cuts=stations.filter(h=>(z-h)*(v-h)<0)
  if((hook-root)*(v-z)<0)cuts.reverse()
  return [z,...cuts].map(h=>{
   const t=Math.max(0,Math.min(1,(h-root)/(hook-root)))
   const a=h===z?x:x+(u-x)*(h-z)/(v-z)
   return [a-Math.sign(a)*travel*t*t*(3-t)/2,h]
  })
 })
}

// The entire stroke is the union of the starting profile and the
// parallelogram swept by each edge. Give them all positive winding.
function sweep(profile,dz){
 const rings=[profile]
 if(dz)for(const [i,a] of profile.entries()){
  const b=profile[(i+1)%profile.length],area=dz*(b[0]-a[0])
  if(!area)continue
  const ring=[a,b,[b[0],b[1]+dz],[a[0],a[1]+dz]]
  rings.push(area>0?ring:ring.reverse())
 }
 const side=keep(new m.CrossSection(rings,'NonZero'))
 const prism=keep(side.extrude(3.4))
 return keep(keep(prism.rotate([90,0,0])).translate([0,1.7,0]))
}

function catches(clip,mate){
 const hits=keep(clip.intersect(mate)).decompose().map(keep)
 assert.equal(hits.length,2,'Both barbs should engage')
 assert.ok(hits.every(p=>p.volume()>1e-6))
 assert.ok(hits.some(p=>p.boundingBox().max[0]<0))
 assert.ok(hits.some(p=>p.boundingBox().min[0]>0))
}

try{
 // Work in the spring's frame. Turn over the frame seat, leaving the
 // crown cutter in its native print coordinates with its mouth at Z=0.
 const seat=keep(keep(snapSeat(m)).rotate([180,0,0]))
 const driver=keep(keep(keep(clipDriver(m)).rotate([180,0,0])).translate([0,0,19+3.25]))
 clear(driver,seat)
 const stock=keep(keep(M.cube([36,22,18])).translate([-18,-11,0]))
 const crown=keep(stock.subtract(keep(snapTool(m))))
 clear(seat,crown)
 for(const bite of snapFits){
  const clip=keep(spring(m,bite)),profile=springProfile(bite)
  clear(driver,clip)
  assert.ok(keep(keep(driver.translate([0,0,-.1])).intersect(clip)).volume()>2)
  const neutral=sweep(profile,0)
  assert.ok(keep(clip.subtract(neutral)).volume()<1e-7)
  assert.ok(keep(neutral.subtract(clip)).volume()<1e-7)
  assert.equal(clip.decompose().map(keep).length,1)
  // Measure the arms and the bridge between the two root fillets on
  // the actual spring, independent of the profile point ordering.
  for(const [height,width] of [[-1,1.2],[6,1.3]]){
   const arms=keep(clip.slice(height)).decompose().map(keep)
   assert.equal(arms.length,2)
   for(const arm of arms)assert.ok(Math.abs(arm.area()/3.4-width)<1e-6)
  }
  const web=keep(keep(clip.rotate([0,90,0])).slice(0))
  assert.ok(Math.abs(web.area()/3.4-1.7)<1e-6)
  for(const [mate,direction,root,hook,compression] of [
   [seat,1,0,-5.37,.45],[crown,-1,4.25,10.55,bite]
  ]){
   const withdraw=distance=>keep(clip.translate([0,0,direction*distance]))
   clear(clip,mate)
   clear(withdraw(.1),mate)
   catches(withdraw(.4),mate)
   clear(withdraw(15),mate)

   // Pinching each arm 0.02 mm beyond its bite clears the full path.
   // Just short of that bite, both hooks still foul the narrow throat.
   const stroke=amount=>sweep(squeezed(profile,root,hook,amount),direction*15)
   clear(stroke(compression+.02),mate)
   catches(stroke(compression-.02),mate)
  }
 }
 console.log('Both clip forks passed full insertion sweeps, seated fit and retention checks for all three sizes.')
}finally{for(const ref of refs.reverse())ref.delete()}
