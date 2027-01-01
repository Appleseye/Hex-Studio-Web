import {faceID} from './solid-project.js'

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
// Bounds of the pad, locating pins and both relaxed or compressed forks,
// in the quill's print coordinates. Ribs are checked in buildFrame.
const halfX=17,halfY=10,back=8,front=14

function clearance(piece,axis,other,gap){
 const {id,origin,u,v,normal,mesh}=piece
 const x=dot(u,axis),y=-dot(v,axis),z=dot(normal,axis),base=dot(origin,axis)
 const pair=faceID(id)+' and '+faceID(other)
 // At any outward lift h, every crown vertex gains exactly h*z in
 // signed distance. The minimum over the entire path is at the seat.
 if(!(z>0))throw Error('Check the insertion directions of '+pair+'.')
 // The minimum over all eight hardware box corners is at the back,
 // on the side opposite each projected axis.
 const hardware=base-halfX*Math.abs(x)-halfY*Math.abs(y)-back*z
 if(!(hardware>0))throw Error('Enlarge the shell to separate the mounts on '+pair+'.')
 const p=mesh.vertProperties
 let crown=Infinity
 for(let i=0;i<p.length;i+=3)crown=Math.min(crown,base+x*p[i]+y*p[i+1]+z*p[i+2])
 if(!Number.isFinite(crown)||crown<=0||crown<gap/2-.0001)
  throw Error('The quills on '+pair+' lack clearance. Increase the shell diameter or reduce the quill width.')
 return Math.min(hardware,crown)
}

// All 30 Quills faces sit at the same distance from the shell center.
// Their pairwise bisectors pass through that center, with normals given
// by the difference of the face normals. Whole triangles stay on the
// same side as their vertices. Check every pair, in either assembly order.
export function checkCrownPaths(model,{pieces,clip}){
 const p=clip.vertProperties
 for(let i=0;i<p.length;i+=3){
  if(!(Math.abs(p[i])<=halfX&&Math.abs(p[i+1])<=halfY&&p[i+2]>=-back&&p[i+2]<=front))
   throw Error('The clip extends outside its reserved space. Check the mount dimensions.')
 }
 let minimum=Infinity
 for(let i=0;i<pieces.length;i++)for(let j=0;j<i;j++){
  const a=pieces[i],b=pieces[j]
  const delta=model.faces[a.id-1].normal.map((v,k)=>v-model.faces[b.id-1].normal[k])
  const length=Math.hypot(...delta),axis=delta.map(v=>v/length)
  const left=clearance(a,axis,b.id,model.gap)
  const right=clearance(b,axis.map(v=>-v),a.id,model.gap)
  minimum=Math.min(minimum,left+right)
 }
 return minimum
}
