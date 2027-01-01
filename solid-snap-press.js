// The sleeve slides straight over a quill in the quill's print axes.
// Distances across a diamond are measured from the center to a flat.
const outside=21,bore=18,halfWidth=5
// A curved bearing on each flat gives each taper its own contact height.
// Printing mouth down, the inward step is at most one layer height.
const bearing=[[17,0],...Array.from({length:14},(_,i)=>{
 const z=i/2
 return [16-z+z*z/20,1+z]
})]
function instructions(ids){
 const pair=ids.includes(1)&&ids.includes(30)
 return [
 'Print the sleeve with the wide opening and four short pads on the bed.',
 ...(pair?['Print a second copy if you want to support F01 when seating F30.']:[]),
 'Remove any first-layer flare. Try it on each loose quill before fitting a clip.',
 'Match the long diagonals. All four pads should rest evenly on the slopes.',
 'For extra protection you can add matching 8 × 6 mm felt patches up to 1 mm',
 'thick, one centered on each pad. Check the fit again. Keep the bore open.',
 'Support the frame in a padded cradle. Start the quill squarely on its clip.',
 ...(pair?[
  'For F30, you can rest the opposite seated quill F01 in the second sleeve.',
  'Set its palm rim on a flat nonslip pad, wide opening up. Steady the frame',
  'against tipping and make sure every point clears the bench.'
 ]:[]),
 'Slide the sleeve over the quill. Check that the point is clear below the rim.',
 'Press evenly on the broad rim with your palm. Keep fingers out of the opening.',
 'Stop if the sleeve rocks, binds or touches another quill. Lift straight off.'
 ].join('\r\n')
}

// At any insertion height the entire tool fits inside the outward face
// prism. The projected height check also keeps a palm above every point.
function layout(model,ids){
 if(model.kind!=='rhombic-triacontahedron'||!ids.length)return null
 const offsets=new Map()
 let ring,height=46
 for(const id of ids){
  const crown=model.caps[id-1],face=model.faces[id-1]
  if(!crown||crown.effectiveSteps!==1||crown.effectiveTwist!==0)return null
  const r=crown.baseWidth/2,k=r*(1-crown.effectiveTip)/crown.height
  if(r/crown.effectiveScale<outside+3||k<.44||k>.9)return null
  // Normalize roundoff so a pilot and a full frame use the same sleeve.
  const outline=crown.outline.map(pair=>pair.map(x=>Math.round(x/r*1e9)/1e9))
  ring??=outline
  if(outline.some(([x,y],i)=>Math.hypot(x-ring[i][0],y-ring[i][1])>1e-6))return null
  // At axial offset h the crown radius is r-k(h+z). The last position
  // with every land clear has equality on at least one section of each.
  const h=(r-Math.min(...bearing.map(([a,z])=>a+k*z)))/k
  if(h<.2*crown.height||h+7.5>.8*crown.height)return null
  offsets.set(id,h)
  const [u,v,w]=face.normal,[x,y,z]=face.center
  for(const part of model.parts){
   const p=part.mesh.vertProperties
   for(let i=0;i<p.length;i+=3){
    const top=u*(p[i]-x)+v*(p[i+1]-y)+w*(p[i+2]-z)
    height=Math.max(height,Math.ceil(top-h+15))
   }
  }
 }
 return height<=60?{ring,height,offsets}:null
}

// The caller owns body. Offsets measure the bottom of the bare sleeve
// outward from each panel's exterior plane when touching the quill.
export function snapPress(m,model,ids=model.order){
 const plan=layout(model,ids)
 if(!plan)return null
 const {ring,height,offsets}=plan,M=m.Manifold,refs=[],keep=o=>(refs.push(o),o)
 try{
  const shape=points=>keep(new m.CrossSection([points]))
  const end=(r,z)=>ring.map(([x,y])=>[x*r,y*r,z])
  const tube=(r,z,s,t)=>keep(M.hull(end(r,z).concat(end(s,t))))
  // Round all four corners and ease both edges under the palm.
  const core=shape(ring.map(([x,y])=>[x*bore,y*bore]))
  const rim=keep(core.offset(outside-bore,'Round',2,40))
  const wall=keep(rim.extrude(height-1.5))
  const bevel=keep(keep(rim.extrude(1.5,0,0,.95)).translate([0,0,height-1.5]))
  // Above the pads the bore narrows by 8/22 mm per mm, slower than
  // even the shallowest permitted taper. The tip always stays clear.
  const hole=keep(M.union([tube(bore,-1,bore,12),tube(bore,12,10,34),
   tube(10,34,10,height-1.5),tube(10,height-1.5,12,height+.5)]))
  const sleeve=keep(keep(wall.add(bevel)).subtract(hole))
  // Each pad occupies the middle of one flat. Leave all corners open.
  const profile=shape([[19,0],[19,10],...bearing.slice().reverse()])
  const pad=keep(profile.extrude(2*halfWidth))
  const pads=ring.map(([x,y],i)=>{
   const [u,v]=ring[(i+1)%ring.length],length=Math.hypot(u-x,v-y)
   const a=(u-x)/length,b=(v-y)/length
   return keep(pad.transform([b,-a,0,0,0,0,1,0,-a,-b,0,0,a*halfWidth,b*halfWidth,0,1]))
  })
  const body=M.union([sleeve,...pads])
  return {body,height,offsets,instructions:instructions(ids)}
 }finally{for(const ref of refs.reverse())ref.delete()}
}
