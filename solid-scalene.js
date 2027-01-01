// Base endpoints (0,0), (1,0). Keep a little clearance from the
// right-angle semicircle, where the tetrahedron collapses to a plane.
export function validScalene(x,y){
 return Number.isFinite(x)&&Number.isFinite(y)&&x>=.08&&x<=.92&&
  y>=Math.sqrt(x*(1-x))+.04&&y<=2.25
}

export function disphenoid(x,y){
 if(!validScalene(x,y))throw Error('Move the tip closer to the center of the allowed area.')
 // Take alternate corners of a box. The squared face diagonals match
 // the triangle's squared side lengths 1, x² + y² and (1 − x)² + y².
 const a=Math.sqrt(x)/2,b=Math.sqrt(1-x)/2,c=Math.sqrt(y*y-x*(1-x))/2
 const points=[[a,b,c],[-a,-b,c],[-a,b,-c],[a,-b,-c]]
 // Half-turns about the box axes map the first panel to the other
 // three, preserving the base, the winding and the bevel at each edge.
 const faces=[[0,1,2],[1,0,3],[2,3,0],[3,2,1]]
 return {points,faces,ordered:true}
}
