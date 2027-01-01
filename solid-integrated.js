import {faceID} from './solid-project.js'

// Quills use one diamond in the same local orientation at all 30 seats.
// At full width the two outer rings coincide, so the union removes the
// whole shared face and the taper starts directly at the miter.
export function repeatingQuill(m,model,tool){
 const first=model.caps[0]
 if(model.kind!=='rhombic-triacontahedron'||!first||model.caps.some(c=>
  !c||c.height!==first.height||c.tip!==first.tip||c.effectiveScale!==1||c.effectiveSteps!==1||c.effectiveTwist!==0))
  throw Error('Use one full-width quill shape and height for all 30 seats.')
 return integratedCrown(m,model,1,tool)
}

// Print the inner panel face on Z = 0. The print axes in the assembly are
// face.u, -face.v, face.normal. The caller owns both tool and the result.
export function integratedCrown(m,model,id,tool){
 const face=model.faces[id-1],cap=model.caps[id-1]
 if(!face||!cap)throw Error(faceID(id)+' needs a quill for the mount.')
 const M=m.Manifold,owned=[],keep=o=>(owned.push(o),o)
 let result
 try{
  // Turn the face over about X. Use the mesh's Float32 thickness so the
  // bed and the shared face are exact even for fractional-inch stock.
  const t=Math.fround(model.thickness)
  const panel=keep(new M(new m.Mesh(face.flat)))
  const base=keep(keep(panel.rotate([180,0,0])).translate([0,0,t]))
  const crown=keep(keep(new M(new m.Mesh(cap.flat))).translate([0,0,t]))
  const body=keep(base.add(crown))

  // Reserve material above and beside each cut, including at a taper or
  // ledge. Shallow locating holes need this width only near the bed.
  const wall=1.6,holes=tool.decompose().map(keep)
  if(!holes.length)throw Error('Missing mounting socket.')
  for(const hole of holes){
   const {min,max}=hole.boundingBox()
   if(min[2]>0||max[2]<=0)throw Error('The mount must open on the inside face.')
   const size=[max[0]-min[0]+2*wall,max[1]-min[1]+2*wall,max[2]+wall]
   const box=keep(keep(M.cube(size)).translate([min[0]-wall,min[1]-wall,0]))
   if(!keep(box.subtract(body)).isEmpty())
    throw Error(faceID(id)+' needs more room for the mount. Increase the quill height or width, or the shell diameter.')
  }
  const part=keep(body.subtract(tool))
  if(part.decompose().map(keep).length!==1||part.genus()!==0||!(part.volume()<body.volume()))
   throw Error('Check the mounting socket on '+faceID(id)+'.')
  result=part
  return result
 }finally{for(const object of owned.reverse())if(object!==result)object.delete()}
}
