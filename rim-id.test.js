import assert from 'node:assert/strict'
import {rimID,ledgeThickness} from './rim-id.js'
import {markRects,marksInside,seatLocations} from './fabrication.js'
import {profile} from './model.js'
import {tabSpec} from './assembly.js'
import {butterfly,samplePath} from './joints.js'

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
function check(t){
 const m=rimID(t)
 assert.ok(m)
 assert.deepEqual(m,rimID(t))
 const marked={...t,printMark:m},outline=rect(...m.ledge)
 assert.ok(marksInside(marked,outline,.45))
 assert.ok(marksInside(marked,t.points,.45))
 assert.ok(t.points.some(([x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return outline.some(([a,b])=>(u-x)*(b-y)-(v-y)*(a-x)<=1.4*Math.hypot(u-x,v-y))
 }))
 const strokes=markRects(marked),upright=markRects({...t,printMark:{size:'micro'}})
 for(const [i,[x,y,w,h]] of strokes.entries()){
  const [a,b,c,d]=upright[i]
  assert.ok(Math.hypot(x-m.x-a,y-m.y-b)<1e-8&&w===c&&h===d)
 }
 // Check every segment against a fine sampling of the actual offset
 // butterfly. Use a separating axis of the socket or the segment.
 const clearance=t.tabs?tabSpec.clearance:.1
 const path=samplePath(butterfly(t.resolvedKey/16,clearance),Math.PI/64)
 for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
  if(t.tabs?.includes(t.sides[i]))continue
  const theta=angle*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta)
  const socket=path.filter(([u])=>u<=0).map(([u,v])=>[x+c*u-s*v,y+s*u+c*v])
  for(const [a,b,w,h] of strokes){
   assert.ok([[1,0],[0,1],[c,s],[-s,c]].some(([nx,ny])=>{
    const extent=(Math.abs(nx)*w+Math.abs(ny)*h)/2+.45
    const rel=socket.map(([u,v])=>(a-u)*nx+(b-v)*ny)
    return Math.min(...rel)>extent||Math.max(...rel)<-extent
   }))
  }
 }
}
assert.ok(ledgeThickness>=1.6)
const square=(width,sides=[])=>({...profile('square',{q:0,r:0},width),sides,h:18,i:1887,resolvedKey:8})
assert.equal(rimID(square(6)),null)
assert.equal(rimID(square(8,[0])),null)
check({...square(8,[0]),tabs:[0]})
check({...square(8),i:2047})
check(square(16,[0,1,2,3]))
check({...square(33,[0,1,2,3]),resolvedKey:16})
for(const i of [0,7,87,887,1887,2047]){
 const hex={...profile(undefined,{q:0,r:0},18),i,h:30,resolvedKey:8,sides:[0,1,2,3,4,5]}
 check(hex)
 check({...hex,tabs:[1,2,3]})
}
// Off-centre Voronoi seat, rotated from the local X and Y axes.
const points=[[-7,-8],[6,-9],[9,3],[0,10],[-10,4]]
const joint=i=>{
 const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
 return {x:(x+u)/2,y:(y+v)/2,angle:Math.atan2(x-u,v-y)*180/Math.PI}
}
check({points,n:5,h:25,i:2015,sides:[1,3],resolvedKey:8,joints:[joint(1),joint(3)]})
