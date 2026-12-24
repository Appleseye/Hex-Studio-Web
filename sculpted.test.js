import assert from 'node:assert/strict'
import {sculptPatch} from './sculpted.js'

const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const square={x:0,y:0,points:[[-1,-1],[1,-1],[1,1],[-1,1]]}
const plane=(x,y)=>.5+.12*x-.15*y
const bowl=(x,y)=>.3+.2*(x*x+y*y)
const saddle=(x,y)=>.5+.13*(x*x-y*y)-.05*x*y
const ramp=sculptPatch(square,plane,1)
const dish=sculptPatch(square,bowl,1)
const cross=sculptPatch(square,saddle,1)
for(const [x,y] of [[0,0],[.4,.9],[-.6,.3],...square.points]){
 near(ramp(x,y),plane(x,y)-.5)
 near(ramp(x,y,0),0)
 near(ramp(x,y,2),2*(plane(x,y)-.5))
 // The mean of x²+y² over this square is 2/3.
 near(dish(x,y),bowl(x,y)-(.3+.2*2/3))
 near(dish(x,y,1,0),0)
 near(dish(x,y,0,2,1),2*dish(x,y))
 near(cross(x,y,1,1,0),saddle(x,y)-.5)
 near(cross(x,y,1,1,1),0)
 near(cross(x,y),.75*(saddle(x,y)-.5))
}

// An off-center seed, mixed slopes and a rotated saddle all survive
// rescaling and translation. No fits depend on mesh subdivision or order.
const shapes=[
 [[-.3,-.2],[.7,-.2],[-.3,.8]],
 [[-1,-.4],[.1,-.9],[.86,-.2],[.75,.8],[-.45,.95]],
 [[-1,-.9],[1,.89],[1,.9],[-1,-.89]],
 ...[3,4,6,8,12].map(n=>Array.from({length:n},(_,i)=>[Math.cos(2*Math.PI*i/n),Math.sin(2*Math.PI*i/n)]))
]
const field=(x,y)=>.5+.07*x-.06*y+.08*x*y-.09*x*x
for(const shape of shapes)for(const width of [.3,30,300]){
 const points=shape.map(([x,y])=>[x*width,y*width])
 const tile={x:.12*width,y:-.13*width,points}
 let calls=0
 const patch=sculptPatch(tile,(x,y)=>{calls++;return field(x,y)},width)
 const reverse=sculptPatch({...tile,points:points.slice().reverse()},field,width)
 for(const [x,y] of shape){
  const v=patch(x*width,y*width,1,1,0)
  near(v-patch(0,0,1,1,0),field(.12+x,y-.13)-field(.12,-.13))
  near(v,reverse(x*width,y*width,1,1,0))
  near(patch(x*width,y*width,0,0),0)
 }
 assert.equal(calls,3*points.length)
}
// A constant source has no artificial crown. A rising edge in the
// adjacent cell cannot change the curve on this side of the boundary.
assert.equal(sculptPatch(square,()=>.2,1)(0,0),0)
const left=sculptPatch({...square,x:-1},x=>.2+.15*Math.max(0,x),1)
const right=sculptPatch({...square,x:1},x=>.2+.15*Math.max(0,x),1)
near(left(1,0),0)
near(right(-1,0),-.15)
// An arbitrary Voronoi cell can follow a different cell with the same
// side count. Reusing temporary fit matrices must not change either fit.
const workspace=[]
const shifted={...square,points:[[-1,-1],[.8,-1],[1.2,.6],[-.7,1.1]]}
const first=sculptPatch(square,plane,1,workspace)
const second=sculptPatch(shifted,bowl,1,workspace)
const independent=sculptPatch(shifted,bowl,1)
for(const [x,y] of shifted.points){
 assert.equal(first(x,y),ramp(x,y))
 assert.equal(second(x,y),independent(x,y))
}
// High frequency image detail yields a finite, independent, zero-mean patch.
const ripple=sculptPatch(square,(x,y)=>.5+.4*Math.sin(6*x+1.5*y+1),1)
for(const settings of [[2,1,0],[1,2,.5],[0,1,1]]){
 const a=1/Math.sqrt(3)
 near(ripple(a,a,...settings)+ripple(-a,a,...settings)+ripple(a,-a,...settings)+ripple(-a,-a,...settings),0)
}
console.log('Independent sculpted planes, bowls, saddles, tilt, bend and irregular cells passed.')
