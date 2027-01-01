import {strToU8,zipSync} from 'fflate'
import {binary} from './cad.js'
import {checkPrintMesh} from './plates.js'
import {solidSettings,solidName} from './solid-project.js'
import {buildSolid} from './solid-form.js'
import {repeatingQuill} from './solid-integrated.js'
import {buildFrame} from './solid-frame.js'
import {snapMount,snapDocument,snapSeat,snapTool,spring,clipDriver,snapFits,seatDepth,pilotIDs,quillGroups} from './solid-snap.js'
import {snapPress} from './solid-snap-press.js'
import {snapMap} from './solid-snap-map.js'
import {checkCrownPaths} from './solid-snap-clearance.js'
import {snapGuide,snapDiagram} from './solid-snap-guide.js'

const plain=body=>{
 const {vertProperties,triVerts,numProp}=body.getMesh()
 if(numProp!==3||!triVerts.length||body.status()!=='NoError')throw Error('The snap model needs a geometry check.')
 return {vertProperties,triVerts,numProp}
}
const onBed=({vertProperties:p,...rest})=>{
 const v=p.slice()
 let min=Infinity
 for(let i=2;i<v.length;i+=3)min=Math.min(min,v[i])
 for(let i=2;i<v.length;i+=3)v[i]-=min
 return {...rest,vertProperties:v}
}
export const snapGroups=['joint','pilot','frame']
export function snapBuild(m,source,group='frame',fit=0,download=false){
 if(!snapGroups.includes(group)||!Number.isInteger(fit)||!snapFits[fit])throw Error('Choose a clip and a frame.')
 const original=solidSettings(source),d=snapDocument(original),model=buildSolid(d)
 const joint=group==='joint',pilot=group==='pilot'
 const ids=joint?[30]:pilot?pilotIDs:model.order
 const owned=[],keep=o=>(owned.push(o),o),M=m.Manifold
 try{
  const seat=keep(snapSeat(m)),tool=keep(snapTool(m))
  const frame=joint?keep(seat.rotate([180,0,0])):keep(buildFrame(m,model,{seat,depth:seatDepth,ids}))
  const clip=keep(spring(m,snapFits[fit]))
  const section=joint&&!download?keep(keep(M.cube([44,.8,30])).translate([-22,0,-9])):null
  const shown=solid=>plain(section?keep(solid.intersect(section)):solid)
  const quill=keep(repeatingQuill(m,model,tool)),shared=plain(quill)
  const pieces=ids.map(id=>{
   const mount=snapMount(model.faces[id-1],model.thickness)
   if(joint){
    // The sample is an exact crop of the final part, printed in the same direction.
    const blank=keep(keep(M.cube([34,12,16])).translate([-17,-6,0]))
    const sample=keep(blank.intersect(quill))
    return {id,origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,-1,0],mesh:shown(sample)}
   }
   return {...mount,mesh:shared}
  })
  const meshes={frame:shown(frame),clip:plain(clip),pieces,diameter:joint?112:d.size,crownColor:d.crownColor,bite:snapFits[fit]}
  if(!joint)Object.assign(meshes,{rise:d.rise,tip:d.tip,base:d.thickness})
  if(group==='frame')meshes.groups=quillGroups(model)
  const clearance=joint?null:checkCrownPaths(model,meshes)
  // Point the central seat toward the bed. The unflipped pilot starts
  // on two sharp corners. Both frames still require removable support.
  const frameFile=onBed(plain(pilot?keep(frame.rotate([180,0,0])):frame))
  const press=joint?null:snapPress(m,model,ids)
  const driver=plain(keep(clipDriver(m)))
  if(press){
   meshes.sleeve=plain(keep(press.body))
   for(const piece of pieces)piece.contact=press.offsets.get(piece.id)+model.thickness
  }
  const clips=(joint?[0,1,2]:[fit]).map(i=>{
   const body=i===fit?clip:keep(spring(m,snapFits[i]))
   return {file:'Clip '+('ABC'[i]),mesh:onBed(plain(keep(body.rotate([-90,0,0]))))}
  })
  let dims,issue=''
  try{
   dims=checkPrintMesh(d,frameFile,joint?'Seat':'Frame')
   checkPrintMesh(d,driver,'Clip pusher')
   if(press)checkPrintMesh(d,meshes.sleeve,'Seating sleeve')
   checkPrintMesh(d,pieces[0].mesh,joint?'Socket sample':'Quill')
   for(const {file,mesh} of clips)checkPrintMesh(d,mesh,file)
  }catch(e){issue=e.message+' Check the printer and margin in Build. Do not scale the STL.'}
  if(!issue&&!joint&&!press)issue='No safe seating surface for the sleeve. Try the original Quills shape at 8 inches (203.2 mm).'
  if(!download)return {meshes,issue,dims,gap:d.gap,clearance}
  if(issue)throw Error(issue)
  const entries={
   '00 - Start here.txt':strToU8(snapGuide({d,ids,group,fit,dims,press,clearance})),
   '01 - How it clicks.svg':strToU8(snapDiagram(fit)),
   '03 - Clip pusher.stl':binary(driver),
   [joint?'02 - Seat.stl':'02 - Frame.stl']:binary(frameFile)
  }
  if(!joint)entries['02 - Seat map.svg']=strToU8(snapMap(model,ids))
  if(press)entries['03 - Seating sleeve.stl']=binary(meshes.sleeve)
  for(const {file,mesh} of clips)entries['03 - '+file+(joint?'':' - print '+ids.length)+'.stl']=binary(mesh)
  entries[joint?'04 - Socket sample.stl':'04 - Quill - print '+ids.length+'.stl']=binary(pieces[0].mesh)
  const editable={...original,quill:{rise:d.rise,tip:d.tip}}
  entries['05 - Edit in Studio/design.hex.json']=strToU8(JSON.stringify(editable,null,2))
  return {file:zipSync(entries,{level:4}),name:solidName(d)+'-snap-'+group+(joint?'':'-'+('ABC'[fit]))+'.zip'}
 }finally{for(const s of owned.reverse())s.delete()}
}
