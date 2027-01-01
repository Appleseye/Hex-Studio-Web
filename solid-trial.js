import {strToU8} from 'fflate'
import {binary} from './cad.js'
import {plateSTL} from './plates.js'
import {solidStencils} from './solid-guide.js'
import {groupsOf} from './solid-plan.js'
import {partID,solidMeasure} from './solid-project.js'

// Take one example of the most repeated pattern, preferring crowned
// panels. The two parts may need different rotations to fit the same bed.
export function solidTrial(model,d,inch,plates){
 if(d.method!=='print'||!plates?.length)return {}
 const {faces,crowns,parts}=model
 const candidates=crowns.length?crowns.map(c=>faces[c.id-1]):faces
 const [{face}]=groupsOf({faces:candidates}).sort((a,b)=>b.count-a.count)
 const crown=model.caps[face.id-1]
 const items=plates.flatMap(p=>p.items),files={}
 for(const part of crown?[face,crown]:[face]){
  // Plate IDs index the compact parts list. A crown keeps its host ID
  // even when the preceding faces have no crowns.
  const pose=items.find(t=>parts[t.id-1]===part)
  if(!pose)return {}
  const single={items:[{id:1,c:pose.c,s:pose.s,x:0,y:0}]}
  files[partID(part)+'.stl']=plateSTL(single,[binary(part.flat)],null,d)
 }
 const measure=v=>solidMeasure(v,inch)
 const lines=['HEX STUDIO  /  TRY ONE PANEL','',
  'Print each STL separately in mm at 100%. Keep the supplied orientation.',
  'Use the material and settings planned for the complete kit.',
  partID(face)+'   /   Pattern '+face.group+'   /   '+measure(model.thickness)+' thick. Print exterior down.']
 if(crown){
  const patterns=solidStencils({...model,crowns:[crown]},{inch})
  for(const [name,svg] of Object.entries(patterns))files[name]=strToU8(svg)
  lines.push(partID(crown)+'   /   '+measure(crown.height)+' high. Print flat base down.','',
   'Print the placement SVG on paper at actual size. Check the scale bar.',
   'Turn the panel exterior up. Align the perimeter, mark through the dots and remove the paper.',
   'Dry-fit the crown against the marks. Check for rocking. Attach crowns only after closing the shell.')
 }
 lines.push('','Check the bevels for first-layer flare. The complete kit includes these parts again.')
 files['Try one panel.txt']=strToU8(lines.join('\r\n')+'\r\n')
 return files
}
