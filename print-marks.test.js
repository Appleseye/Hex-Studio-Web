import assert from 'node:assert/strict'
import {sample} from './gallery.js'
import {markRects,marksInside} from './fabrication.js'
import {inspectDesign} from './checks.js'
import {meshKey,profile,resolve,validate} from './model.js'
import {printMark} from './print-marks.js'

const d=validate({...sample('square'),method:'print',numbers:true,integrated:true,
 tiles:[{q:0,r:0}],width:8.4})
const part=resolve(d).parts[0]
assert.equal(part.printMark.size,'micro')
assert.ok(part.printMark.y<0)
assert.ok(marksInside(part,part.points,2.4))
assert.notEqual(meshKey(d,part),meshKey(d,{...part,printMark:undefined}))
assert.deepEqual(resolve({...d,numbers:false}).parts[0].printMark,undefined)

// The underline stays below the digits in underside coordinates, with a
// minimum clear gap even when the longest supported ID is squeezed in.
function tile(width,i,overrides={}){
 const t={...profile('square',{q:0,r:0},width),resolvedKey:8,i,h:18,sides:[],...overrides}
 return {...t,printMark:printMark(t,d)}
}
for(const t of [tile(12.2,1887),tile(13,2047),tile(10,87),tile(8.4,7)]){
 assert.notEqual(t.printMark,null)
 const [bar,...digits]=markRects(t)
 assert.ok(bar[1]-bar[3]/2-Math.max(...digits.map(([,y,,h])=>y+h/2))>=.45-1e-7)
 assert.ok(digits.every(([,,w,h])=>Math.min(w,h)>=.45))
 assert.ok(marksInside(t,t.points,2.4))
}
// Check the ramp at the opening, where it is widest. The outgoing tab
// on the very same side requires no keep-out inside the tile.
for(const [width,h,key,i,limit] of [[12.4,10,8,7,.4],[28,16,16,87,3]]){
 const settings={h,resolvedKey:key,sides:[0]}
 const socket=tile(width,i,settings)
 assert.ok(socket.printMark.x<0)
 assert.ok(markRects(socket).every(([x,,w])=>x+w/2<limit))
 assert.equal(tile(width,i,{...settings,tabs:[0]}).printMark,undefined)
 assert.equal(tile(width,i,{...settings,h:40}).printMark,undefined)
}
const tiny={...d,width:7.9},data=resolve(tiny)
assert.equal(data.parts[0].printMark,null)
assert.deepEqual(markRects(data.parts[0]),[])
const report=inspectDesign(tiny,data)
assert.deepEqual(report.conflicts,[1])
assert.deepEqual(report.issues,[])
console.log('Printed IDs retain orientation and clear walls and socket ramps at all sizes.')
