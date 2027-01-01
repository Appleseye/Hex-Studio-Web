// A joint test represents a slice through the middle of a seam. All lengths
// are in mm. The print files and the end view use the same two profiles.
import {Earcut} from 'three/src/extras/Earcut.js'
import {strToU8} from 'fflate'
import {binary} from './cad.js'
import {checkPrintMesh,gap as spacing} from './plates.js'
import {printBed} from './printer-bed.js'
import {faceID,solidMeasure} from './solid-project.js'

const degrees=n=>+n.toFixed(3)+'°'
const relief=6,cradleDepth=18,sampleDepth=22
function profiles(edge,thickness,index){
 const angle=edge.bevel*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 // Shallow bipyramids can have over 100 mm of run. Carry the seat
 // past the sample's centre of mass even on these long bevels.
 const run=thickness*s/c,width=Math.max(24,run+5),seat=Math.max(22,run*.4+3)
 // Even on a nearly flat seam, leave 1 mm of side above the last
 // identification notch. Shift the seat and both coupons together.
 const datum=Math.max(5,3.1+(index-1)*2.8+1-seat*s)
 // The two outer planes would meet at [0,datum]. Stop each seating
 // surface short of that line so the tips and tape cannot bottom out.
 const x=seat*c,y=datum+seat*s,w=x+2.4,g=relief*c,h=datum+relief*s
 const cradle=[[-w,0],[w,0]]
 for(let i=0;i<index;i++){
  const v=2+i*2.8
  cradle.push([w,v-1.1],[w-1.4,v],[w,v+1.1])
 }
 cradle.push([w,y],[x,y],[g,h],[g,3],[-g,3],[-g,h],[-x,y],[-w,y])
 // Keep at least 5 mm of flat behind the heel even on deep bevels.
 const sample=[[0,0],[width,0],[width,thickness],[run,thickness]]
 return {cradle,sample,c,s,datum}
}

// Extrude the CCW end profile. Print a cradle on end to avoid steps on
// its seats. Coupons rotate 90° about X, just like the panels, outside down.
function printable(d,profile,coupon=false,copies=1){
 const bed=printBed(d)
 const depth=coupon?sampleDepth:cradleDepth
 const x=profile.map(p=>p[0]),y=profile.map(p=>p[1])
 const min=Math.min(...x),width=Math.max(...x)-min,height=Math.max(...y)
 const length=coupon?copies*depth+(copies-1)*spacing:height
 if((coupon?height:depth)>bed.z)return null
 const rotate=width>bed.x||length>bed.y
 if(rotate&&(length>bed.x||width>bed.y))return null
 const n=profile.length,faces=Earcut.triangulate(profile.flat())
 const p=[],tri=[]
 for(let part=0;part<copies;part++){
  const offset=p.length/3
  for(const t of [0,depth])for(const [u,v] of profile){
   const a=u-min-width/2
   const b=coupon?length/2-part*(depth+spacing)-t:v-height/2
   p.push(rotate?-b:a,rotate?a:b,coupon?v:t)
  }
  for(let i=0;i<faces.length;i+=3){
   const a=offset+faces[i],b=offset+faces[i+1],c=offset+faces[i+2]
   tri.push(c,b,a,a+n,b+n,c+n)
  }
  for(let i=0;i<n;i++){
   const a=offset+i,b=offset+(i+1)%n
   tri.push(a,b,b+n,a,b+n,a+n)
  }
 }
 const mesh={numProp:3,vertProperties:new Float32Array(p),triVerts:new Uint32Array(tri)}
 checkPrintMesh(d,mesh,'Joint test')
 return binary(mesh)
}

function seated({cradle,sample,c,s,datum},gap){
 // The bevel plane is vertical in this view. Slide the samples along
 // the seats until their bevel planes are gap mm apart horizontally.
 const right=sample.map(([x,y])=>[(x+gap/(2*c))*c-y*s,datum+(x+gap/(2*c))*s+y*c])
 const left=right.map(([x,y])=>[-x,y])
 return {cradle,left,right}
}
// Share the exact coupon and cradle contours with the workholding sheet.
export function fixtureView(edge,thickness,index,gap=0){
 return seated(profiles(edge,thickness,index),gap)
}
function endView(shape,gap,id,edge,inch){
 const {sample}=shape,{cradle,left,right}=seated(shape,gap)
 const top=Math.max(...right.concat(cradle).map(p=>p[1]))
 const scale=Math.min(400/top,408/Math.max(cradle[1][0],right[1][0]))
 const X=x=>(480+scale*x).toFixed(3),Y=y=>(530-scale*y).toFixed(3)
 const polygon=(p,fill,stroke)=>'<polygon points="'+p.map(([x,y])=>X(x)+','+Y(y)).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1" />'
 const seam=gap?'Spacer · '+solidMeasure(gap,inch):'Full bevel contact'
 const subtitle=degrees(edge.dihedral)+' inside   /   '+degrees(edge.bevel)+' off square on each piece   /   '+solidMeasure(sample[2][1],inch)+' stock'
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 650" font-family="Arial, sans-serif" fill="#1f3040">'+
  '<title>'+id+' dry fit from the end</title><rect width="960" height="650" fill="#faf8f2"/>'+
  '<text x="44" y="52" font-size="30" font-weight="bold">'+id+'   /   Dry fit from the end</text>'+
  '<text x="44" y="87" font-size="20">'+subtitle+'</text>'+
  '<path d="M44 531 H916" stroke="#637080" stroke-width="2"/>'+
  polygon(cradle,'#9dc8d7','#2b5968')+polygon(left,'#d8b48d','#714b30')+polygon(right,'#eccda8','#714b30')+
  (gap?polygon([left[0],right[0],right[3],left[3]],'#be492b','none'):'')+
  '<path d="M480 '+Y(right[3][1])+' V111" stroke="#a13e23" stroke-dasharray="4 4"/>'+
  '<text x="492" y="119" font-size="18" fill="#a13e23">'+seam+'</text>'+
  '<text x="480" y="575" font-size="21" text-anchor="middle">Seat both outside faces on the blue cradle. Keep the joint over the recess.</text>'+
  '<text x="480" y="608" font-size="17" text-anchor="middle" fill="#53606b">End view only · Check both ends for daylight and rocking.</text></svg>'
}

export function fixtureGroups(model){
 const groups=[]
 for(const edge of model.edges){
  const alike=groups.find(([first])=>Math.abs(first.dihedral-edge.dihedral)<1e-7)
  if(alike)alike.push(edge)
  else groups.push([edge])
 }
 return groups
}

export function solidFixtures(model,d,inch){
 const files={},groups=fixtureGroups(model),wood=d.method==='wood'
 const measure=v=>solidMeasure(v,inch)
 const lines=['HEX STUDIO  /  DRY FIT ONE SEAM','',
  'Each gauge checks one seam angle. Open its SVG for the end view.',
  'The notch count on the side identifies the cradle. Mark the matching samples as they come off the bed.','']
 const {thickness,gap}=model
 if(model.crowns?.length||d.rise||Object.values(d.heights??{}).some(h=>h>0))
  lines.push('Check the bare panels before attaching crowns. Keep the outside faces flat against the cradle.','')
 if(wood&&(gap||model.faces.some(f=>f.cornerCuts.length)))
  lines.push('Wood kit unavailable for these settings. This test checks a single edge only.','')
 let index=0
 for(const edges of groups){
  const edge=edges[0],id='G'+String(++index).padStart(2,'0')
  const example=edge.faces.map(i=>faceID(i)+' side '+(1+model.faces[i-1].edgeIds.indexOf(edge.id))).join(' to ')
  const shape=profiles(edge,thickness,index)
  files[id+' - end view.svg']=strToU8(endView(shape,gap,id,edge,inch))
  const cradle=printable(d,shape.cradle)
  const pair=printable(d,shape.sample,true,2)
  const sample=pair||printable(d,shape.sample,true)
  lines.push(id+'   /   '+index+(index===1?' notch':' notches')+'   /   '+degrees(edge.bevel)+' off square on each piece   /   '+degrees(edge.dihedral)+' inside',
   edges.length+' seams, including E'+edge.id+' from '+example+'.')
  if(cradle&&sample){
   files[id+' - cradle.stl']=cradle
   files[id+(pair?' - test pair.stl':' - test piece - print two.stl')]=sample
   lines.push(pair?'Print one cradle and one test pair.':'Print one cradle and two copies of the test piece.')
  }else lines.push('No STL for '+id+'. The test set needs more usable bed space. Choose a larger printer and export again.')
  lines.push('')
 }
 lines.push('1   PREPARE',
  'Import the STLs in mm at 100%. Keep the supplied orientation. The cradle prints on end.',
  'The samples print outside down at your panel thickness of '+measure(thickness)+'.',
  wood?'For a wood trial, bevel two long scraps of the same thickness with your planned setup. Use the gauge at the bench only.':
   'Use the same material and slicer settings as the panels. Check the long points for first-layer flare.','',
  '2   SEAT',
  'Turn the cradle onto its broad base, V up. Rest both outside faces on the slopes.',
  'Center the long points over the recess. Keep tape within the recess, up to '+measure(8)+' wide across the seam.',
  gap?'Slip a measured '+measure(gap)+' spacer between the bevels. This is the total gap, set by the spacer. Remove it after the test.':
   'The seam gap is zero. Bring the bevels into contact from long point to heel.','',
  '3   CHECK',
  'Sight along the seam from both ends. Both pieces should sit flat without rocking or forcing the joint.',
  'Support overhangs. Use samples if adjacent edges interfere. The cradle checks the angle only.',
  'Dry-fit the actual panels and corners before glue. Use separate workholding for cutting and assembly.')
 return {...files,'Use the gauges.txt':strToU8(lines.join('\r\n')+'\r\n')}
}
