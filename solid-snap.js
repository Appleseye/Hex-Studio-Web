import {defaultQuill} from './solid-project.js'

// The inner panel surface is Z=0. In clip and cutter space +Z points
// out toward the tip. In frame space +Z points into the sculpture.
// mm. The prototype uses a separate flat-printed, double-ended spring.
export const seatDepth=5
export const snapFits=[.35,.5,.65]
// The pin has about .25 mm radial clearance. Two neighboring parts
// can shift toward one another. Leave a visible reveal on the trial.
export const snapGap=.5
export const snapSize={min:180,max:235}
export const pilotIDs=[26,27,28,29,30]

// Illustrate how much the hooks must move to clear the throat. This
// interpolates travel for the cutaway, it does not predict spring force.
export function springDeflection(z,lift,shortEnd,bite){
 const [root,tip,engage,stroke,start,end]=shortEnd?[0,-5.37,.45,5,5.57,6.27]:[4.25,10.55,bite,10,10.85,10.85+2.15*bite/(.9+bite)]
 const t=Math.min(1,Math.max(0,(z-root)/(tip-root)))
 const span=shortEnd?.55*engage:.39
 const release=Math.min(1,Math.max(0,(lift-(Math.abs(tip)-stroke-span))/span))
 const ramp=Math.min(1,Math.max(0,(end-lift)/(end-start+.55)))
 return (engage+.02)*t*t*(1.5-.5*t)*Math.min(release,ramp)
}

// The spring is extruded sideways. Both forks bend in the print plane.
// Arcs at the web blend into each cantilever instead of leaving a sharp notch.
export function springProfile(bite=.5){
 if(!snapFits.includes(bite))throw Error('Choose a trial clip.')
 const arc=(x,z,r,dir)=>Array.from({length:7},(_,i)=>{
  const t=i*Math.PI/12
  return [x+r*Math.cos(t),z+dir*r*Math.sin(t)]
 })
 // Trace the right half, from the root of the short prong up to the
 // root of the long prong. Both hooks relax after passing their lips.
 const right=[[2,1.55],...arc(2, .65,.9,1).reverse().slice(1),[2.9,-7.35],[3.8,-7.35],
  [4.95,-5.57],[4.95,-5.37],[4.1,-5.05],[4.1,-.5],[4.6,0],
  [5.85,0],[5.85,10],[6.35+bite,10.55],[6.35+bite,10.85],[5.45,13],[4.55,13],
  ...arc(3.55,4.25,1,-1)]
 return right.concat(right.slice().reverse().map(([x,z])=>[-x,z]))
}
function side(m,points,thickness){
 const shape=new m.CrossSection([points])
 const blank=shape.extrude(thickness)
 const upright=blank.rotate([90,0,0])
 try{return upright.translate([0,thickness/2,0])}
 finally{shape.delete();blank.delete();upright.delete()}
}
export const spring=(m,bite)=>side(m,springProfile(bite),3.4)
// Print handle down. Turn the tool over to press the solid web, leaving
// both long arms unloaded. The narrow end fits inside the root fillets.
export function clipDriver({Manifold:M}){
 const palm=M.cube([18,14,4],true),stem=M.cube([6,5,16],true)
 const handle=palm.translate([0,0,2]),tip=stem.translate([0,0,11])
 try{return handle.add(tip)}
 finally{for(const body of [palm,stem,handle,tip])body.delete()}
}
export const socketWall=[[6.9,0],[6.35,.55],[6.35,10],[7.3,10.53],[7.3,11.25],[6.35,12.6],[6.35,14]]
export function snapTool(m){
 const M=m.Manifold,owned=[],keep=o=>(owned.push(o),o)
 try{
  const path=[[6.9,-.4],...socketWall]
  const center=keep(side(m,path.concat(path.slice().reverse().map(([x,z])=>[-x,z])),4))
  // Slightly slot the second locating hole along X to avoid binding as
  // the printed distance between holes varies. Leave the first round.
  const hole=x=>{
   const pin=keep(M.cylinder(2.6,2.1,2.1,28))
   return keep(pin.translate([x,0,-.4]))
  }
  return M.union([center,hole(-12.5),keep(M.hull([hole(12.2),hole(12.8)]))])
 }finally{for(const s of owned.reverse())s.delete()}
}
export function snapSeat(m){
 const M=m.Manifold,owned=[],keep=o=>(owned.push(o),o)
 try{
  const outline=keep(new m.CrossSection([[[-15,-10],[15,-10],[17,-8],[17,8],[15,10],[-15,10],[-17,8],[-17,-8]]]))
  const pad=keep(outline.extrude(seatDepth))
  const pin=x=>keep(keep(M.cylinder(1.95,1.35,1.88,28)).translate([x,0,-1.7]))
  // A shallow lead-in clears the radius at the foot of the short arms.
  const throat=keep(side(m,[[5.1,-.3],[5.1,0],[4.5,.6],[4.5,5.3],[-4.5,5.3],[-4.5,.6],[-5.1,0],[-5.1,-.3]],4))
  return keep(M.union([pad,pin(12.5),pin(-12.5)])).subtract(throat)
 }finally{for(const s of owned.reverse())s.delete()}
}
export function snapDocument(doc){
 if(doc.kind!=='rhombic-triacontahedron'||doc.method!=='print')
  throw Error('Use the 3D printed Quills shell for this prototype.')
 if(doc.size<snapSize.min||doc.size>snapSize.max)throw Error('Try a shell diameter between 180 and 235 mm for the prototype.')
 if(doc.thickness<2.4||doc.thickness>5)throw Error('Use a panel thickness of 2.4 to 5 mm for this prototype.')
 return {...doc,...(doc.quill||defaultQuill),gap:Math.max(doc.gap,snapGap),
  foot:1,heights:{},pattern:'even',strength:0,steps:1,twist:0}
}
// The two kinds of junction actually found on this shell. Count
// members from the shared vertex, not a hand-placed ring of copies.
export function quillGroups(model){
 const top=model.faces[29],groups={1:[top.id],30:model.order}
 for(const v of top.vertexIds){
  const ids=model.faces.filter(f=>f.vertexIds.includes(v)).map(f=>f.id)
  groups[ids.length]??=ids
 }
 if(!groups[3]||!groups[5])throw Error('Check the Quills corner layout.')
 return groups
}
export function snapMount(f,thickness){
 const origin=f.center.map((v,i)=>v-f.normal[i]*thickness)
 return {origin,normal:f.normal,u:f.u,v:f.v,id:f.id}
}
export function snapMatrix({origin,u,v,normal},lift=0){
 return [...u,0,...v.map(x=>-x),0,...normal,0,...origin.map((x,i)=>x+lift*normal[i]),1]
}
