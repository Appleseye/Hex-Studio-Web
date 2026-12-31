import {sectionPlan,sectionGrid} from './section-plan.js'
import {printSignature} from './section-config.js'
import {sectionMesh,sectionKey} from './section-mesh.js'
import {sectionGuide} from './section-guide.js'
import {buildCustom} from './section-body.js'
import {sectionField} from './photo-face.js'
import {imageOf} from './heightmap.js'
import {plateSTL,checkPrintMesh} from './plates.js'
import {binary} from './cad.js'
import {designJSON} from './settings.js'
import {resolve} from './model.js'
import {zipSync,strToU8} from 'fflate'

const label=i=>String(i).padStart(2,'0')
export function sectionHeights(d,s,plan,field){
 if(!plan.rectangular)return buildCustom(d,s,s.tiles,plan.steps)
 // Sample in the original image frame so cuts do not restart the crop.
 return sectionGrid(d,s,plan.summary.step,field??sectionField(d,imageOf(d)))
}
let lastPlan
export function clearSectionPlan(){lastPlan=null}
export async function sectionExport({d,id,mode,inch,stem},getCAD){
 const send=(file,name)=>postMessage({mode,id,file,name},[file.buffer])
 if(!['kit','guide','plates','fit'].includes(mode))throw Error('Use the section map in Export review.')
 const signature=printSignature(d)
 if(lastPlan?.signature!==signature){
  clearSectionPlan()
  const plan=sectionPlan(d,resolve(d),{review:true})
  // Release the worker's duplicate preview once the material and fit
  // checks have run. A grid needs only its bounds. Custom meshes sample
  // their exact faces from the photo, one section at a time on export.
  for(const s of plan.sections){
   if(plan.rectangular||plan.summary.issue)s.tiles=null
   else for(const t of s.tiles)t.face=undefined
  }
  lastPlan={signature,heavy:!!d.heavyBacking,plan}
 }
 const plan=lastPlan.plan,{sections,keyCols,keyCapacity}=plan
 const summary=lastPlan.heavy===!!d.heavyBacking?plan.summary:{...plan.summary,...plan.summary.alternate}
 if(mode==='plates')return postMessage({id,mode,summary,count:sections.length+summary.keyPlates,large:[]})
 if(mode==='fit'){
  if(!summary.keys.length)throw Error(summary.issue||'This design has no section keys to test.')
  const key=summary.keys.reduce((a,b)=>b.wall<a.wall?b:a)
  const pair=[key.a,key.b].map(id=>sections[id-1])
  const build=await getCAD()
  const plate=build.sectionFitPlate({...d,...sectionKey},pair,key)
  checkPrintMesh(d,plate,'The joint test')
  const instructions=[
   'Section '+label(key.a)+' (left) and section '+label(key.b)+' (right) in the supplied plate layout.',
   'This sample checks the seam with the least material around a key. It reproduces the local edge and key pockets with a flat top in place of the relief.',
   'Print joint-test.stl at 100% in millimeters. Keep the supplied orientation, open rims on the bed. Use the same settings as the full sections.',
   'Inspect the edges before fitting. Turn both samples over top to bottom. Rest them on their flat faces and align the two recesses into a butterfly. Press the key straight in until flush. Stop if it binds or an edge cracks.'
  ].join('\n\n')
  return send(zipSync({'joint-test.stl':binary(plate),'PRINT.txt':strToU8(instructions)}))
 }
 if(summary.issue)throw Error(summary.issue)
 const guide=sectionGuide(d,summary,inch)
 if(mode==='guide')return send(guide,(stem||'Studio')+'-Build guide.pdf')
 const files={'00 - Start here - Build guide.pdf':guide,'90 - Edit in Studio/design.hex.json':strToU8(designJSON(d))}
 const folder='01 - Print plates/'
 const build=await getCAD(),field=plan.rectangular?sectionField(d,imageOf(d)):null
 let bytes=0
 for(const s of sections){
  postMessage({mode:'progress',id,progress:'Building section '+s.id+' / '+sections.length})
  const heights=sectionHeights(d,s,plan,field)
  const mesh=sectionMesh(d,s,heights,build)
  if(!mesh.triVerts.length)throw Error('The section mesh is empty. Check the output size and outline.')
  checkPrintMesh(d,mesh,'Section '+s.id)
  bytes+=84+mesh.triVerts.length/3*50
  if(bytes>150*1024*1024)throw Error('This kit exceeds the ZIP memory budget. Choose a coarser surface spacing or reduce tile count.')
  files[folder+'section-'+label(s.id)+'.stl']=binary(mesh)
 }
 if(summary.keys.length){
  const key=binary(build({...d,...sectionKey}))
  for(let i=0;i<summary.keyPlates;i++){
   const n=Math.min(summary.keys.length-i*keyCapacity,keyCapacity)
   const items=Array.from({length:n},(_,k)=>({id:0,c:1,s:0,x:(k%keyCols)*13,y:Math.floor(k/keyCols)*9}))
   files[folder+'keys'+(summary.keyPlates>1?'-'+label(i+1):'')+'.stl']=plateSTL({items},[],key,d)
  }
 }
 postMessage({mode:'progress',id,progress:'Packing STL files…'})
 return send(zipSync(files,{level:1}))
}
