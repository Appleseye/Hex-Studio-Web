import {drawingPDF} from './pdf.js'
import {guideArt,guideBed} from './guide.js'
import {navy,ink,grey,accent} from './partViews.js'
import {butterfly,samplePath} from './joints.js'
import {sectionKey} from './section-mesh.js'
import {inches} from './units.js'

const {frame,mono,label,line,poly,pad}=guideArt
const wing=samplePath(butterfly(sectionKey.resolvedKey/16,.05))
const count=(n,s)=>n+' '+s+(n===1?'':'s')
const keyColor='#aa431e',sand='#faeee4'
const artwork=(x,y,b)=>poly(wing.map(([a,c])=>[x+a*b,y+c*b]),keyColor,ink,1)
const hand=(d,s)=>!d.numbers||s.mark===null
function focus(s){
 const p=s.mark??s.label
 return p?[s.x+p.x,s.y+p.y]:[s.x,s.y]
}

// Keep the same orientation as the existing plate and underside maps.
// Split unusually long layouts at section centres instead of reducing the
// lettering to fit an entire wall on one sheet.
function mapPages(parts){
 const pages=[]
 function add(group){
  const x0=Math.min(...group.map(s=>s.x-s.w/2)),x1=Math.max(...group.map(s=>s.x+s.w/2))
  const y0=Math.min(...group.map(s=>s.y-s.h/2)),y1=Math.max(...group.map(s=>s.y+s.h/2))
  const w=x1-x0,h=y1-y0,k=Math.min(478/w,388/h)
  const small=group.some(s=>s.w*k<36||s.h*k<28)
  if(small&&group.length>1){
   const byX=w>h*1.2
   const sorted=group.slice().sort((a,b)=>byX?a.x-b.x:b.y-a.y)
   const n=Math.floor(sorted.length/2)
   add(sorted.slice(0,n))
   add(sorted.slice(n))
  }else pages.push({group,x:(x0+x1)/2,y:(y0+y1)/2,k})
 }
 add(parts)
 return pages
}

function mapArt(d,{keys},{group,x,y,k},back){
 const ids=new Set(group.map(s=>s.id))
 const at=([a,b])=>[318+(a-x)*k,389+(b-y)*k*(back?1:-1)]
 // Holes wind clockwise. Draw larger loops first, so an island inside a
 // hole remains visible regardless of the section numbering.
 let art=''
 const outlines=[]
 for(const s of group){
  for(const loop of s.loops){
   let a=loop.at(-1),area=0
   for(const b of loop){
    area+=a[0]*b[1]-a[1]*b[0]
    a=b
   }
   outlines.push({loop,area,fill:area<0?'#ffffff':s.id%2?sand:'#fff8f0'})
  }
 }
 outlines.sort((a,b)=>Math.abs(b.area)-Math.abs(a.area))
 for(const {loop,fill} of outlines)art+=poly(loop.map(at),fill,ink,1.25)
 if(back){
  for(const {x,y,angle,a,b} of keys){
   if(!ids.has(a)&&!ids.has(b))continue
   const [u,v]=at([x,y])
   const width=Math.min(3.3,Math.max(1.2,k))
   art+='<g transform="translate('+u+' '+v+') rotate('+angle+')">'+artwork(0,0,width)+'</g>'
  }
 }
 for(const s of group){
  const [u,v]=at(focus(s))
  const type=Math.max(12,Math.min(26,k*Math.min(s.h,s.w)*.33))
  const tag=hand(d,s)&&d.numbers
  art+=mono(u,v+type*.32,String(s.id)+(tag?'*':''),type,tag?accent:navy,'middle')
 }
 return art
}

// The key and the section STL filenames come from the same plan that
// generated the meshes. A section can exist without any shared pockets.
export function sectionGuide(d,summary,inch){
 const {sections,keys,keyPlates=1,grams,step,width,height}=summary
 const qty=sections.length,total=keys.length,manual=sections.filter(s=>hand(d,s)).length
 const units=inch?' in':' mm'
 const len=v=>inch?inches(v):String(+v.toFixed(2))
 const name=String(d.name||'Untitled').trim().slice(0,44)
 const maps=mapPages(sections)
 const bed=guideBed(d,inch)
 const dimensions=bed?bed.printer(403,67)+
  label(403,88,bed.volume,16,navy,true,553)+label(403,109,bed.area,16,grey,false,553):''
 const title=(back,i)=>{
  const region=maps.length>1?'   /   MAP '+(i+1)+' OF '+maps.length:''
  const size=len(width)+' × '+len(height)+units
  const subtitle=[size+' overall',count(qty,'section')]
  if(total)subtitle.push(count(total,'key'))
  if(!back){
   subtitle.push(d.heavyBacking?'Thicker backing':'Light backing')
   if(grams>0)subtitle.push('Est. '+Math.round(grams)+' g PLA')
  }
  const headline=back?'Join the sections':qty>1?'Print the sections':'Print the relief'
  return label(44,101,headline,37,navy,true)+(back?'':dimensions)+
   label(44,131,subtitle.join('    /    '),17,grey,false,911)+line([44,149],[956,149])+
   mono(45,177,(back?'UNDERSIDE':'FRONT')+region,14,accent)+line([598,171],[598,617])+
   mono(45,613,back?'TOP OF IMAGE FACES DOWN':'TOP OF IMAGE FACES UP',13,grey)
 }
 const note=(y,heading,lines)=>{
  let text=label(625,y,heading,20,navy,true,330)
  lines.forEach((s,i)=>text+=label(625,y+27+21*i,s,16,grey,false,331))
  return text
 }
 const folder='01 - Print plates'
 const badge=!d.numbers?'Mark each ID on the underside.':manual?'Mark starred IDs by hand.':'The ID is recessed on the underside.'
 const files=qty===1?'section-01.stl':'section-01.stl to section-'+pad(qty)+'.stl'
 const keyFiles=keyPlates>1?'keys-01.stl to keys-'+pad(keyPlates)+'.stl':'keys.stl'
 const face=step?'Relief up. Open rim on the bed.':'Tile faces up. Open rim on the bed.'
 const setup=['STL units are millimeters. Use 100%.',face,'Keep the supplied orientation.']
 if(bed)setup.push('Center each STL as one object.','Check brim clearance in the slicer.')
 const prints=note(196,folder,[files,...(total?[keyFiles]:[]),'Print each file once.'])+
  note(bed?294:310,'Slicer setup',setup)+
  note(bed?434:423,'First print',total?['Check the rib and socket bridges.','Dry-fit two adjoining sections and','one key before printing the rest.']:['Inspect the rim in the first layer.','Preview the spans over the ribs','before starting the print.'])+
  note(537,'Section IDs',[badge,'Match each ID to the section file.','Keep the top edge marked as you work.'])
 const keySize=len(sectionKey.resolvedKey+.1)+' × '+len(sectionKey.jointDepth)+units
 const backs=artwork(658,202,7)+label(706,208,'Butterfly key',21,navy,true)+
  label(625,245,keySize+'   /   length × depth',15,grey,false,331)+
  note(300,'Match the layout',['Turn each section over top to bottom.','Set the relief on a padded support.','Align the rims along the seams.'])+
  note(415,'Seat the keys',['Match the angle of each pocket.','Press straight in until flush.',maps.length>1?'Seams repeat on adjacent maps.':'Stop if a key binds or the rim cracks.'])+
  note(530,'Support the relief',['Keys align adjoining sections.','They are not mounting hardware.','Support every section independently.'])
 const pages=[]
 for(const back of total?[false,true]:[false]){
  for(const [i,region] of maps.entries()){
   const art=title(back,i)+mapArt(d,summary,region,back)+(back?backs:prints)
   pages.push({art,back})
  }
 }
 return drawingPDF(pages.map(({art,back},i)=>frame(name,art,i,pages.length,'3D PRINT   /   '+(back?'ASSEMBLY':'SECTION PLAN'))))
}
