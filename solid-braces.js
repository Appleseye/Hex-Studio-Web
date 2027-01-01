// Files for a bench dry fit. The viewer uses the same seating geometry.
import {strToU8} from 'fflate'
import {binary} from './cad.js'
import {checkPrintMesh} from './plates.js'
import {faceID,solidMeasure} from './solid-project.js'
import {braceInfo,braceMesh,orientation} from './solid-support.js'
export {braceInfo}

const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)
function printable(w,d){
 const {profile}=w,rotate=orientation(w,d)
 const mesh=braceMesh(w,(a,b,z)=>{
  const x=a-profile[1][0]/2,y=b-profile[4][1]/2
  return rotate?[-y,x,z]:[x,y,z]
 })
 checkPrintMesh(d,mesh,'Bench brace')
 return binary(mesh)
}

function plan(model,braces){
 const base=model.faces[0],n=base.edgeIds.length
 const ring=base.vertexIds.map(i=>model.vertices[i-1])
 const routes=braces.flatMap(w=>w.footprint)
 const radius=Math.max(...ring.concat(routes).map(([x,y])=>Math.hypot(x-base.center[0],y-base.center[1])))
 const project=([x,y])=>[299+184*(x-base.center[0])/radius,365-184*(y-base.center[1])/radius]
 const ink='#223546',blue='#196674',red='#ba492b',sand='#f0debe'
 const xy=p=>p.map(x=>+x.toFixed(2)).join(',')
 const poly=(p,fill,color=ink)=>'<polygon points="'+p.map(xy).join(' ')+'" fill="'+fill+'" stroke="'+color+'" stroke-width="1.5"/>'
 const line=(a,b,color=ink,width=1)=>'<path d="M'+xy(a)+' L'+xy(b)+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>'
 const text=(x,y,msg,size=17,color=ink,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" text-anchor="'+anchor+'">'+msg+'</text>'
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" font-family="Arial, sans-serif">'+
  '<title>Bench braces for the first ring</title><rect width="1000" height="700" fill="#faf8f2"/>'+
  text(42,52,'F01   /   Bench braces',31)+text(42,87,'Inside up. Edge 1 toward you. Blue marks show alternate positions for one brace at a time.')+
  text(42,112,'Manual rows need padded blocks. Use the map for orientation only.',15)+
  poly(base.outer.map(project),sand)+text(299,370,'F01',14,ink,'middle')
 for(const w of braces)s+=poly(w.footprint.map(project),'#d0e5e9',blue)+poly([0,1,3,2].map(i=>project(w.contact[i])),'#72afbb',blue)
 for(const [x,t] of [[577,'SIDE'],[664,'PANEL'],[770,'BRACE'],[866,'SLOPE']])s+=text(x,164,t,15,blue)
 s+=line([577,175],[957,175],blue)
 for(let i=0;i<n;i++){
  const w=braces.find(b=>b.side===i+1),y=200+24*i
  const a=ring[i],b=ring[(i+1)%n],color=i?ink:red
  const goal=project(w?mid(w.footprint[1],w.footprint[2]):mid(a,b))
  const angle=Math.atan2(goal[1]-365,goal[0]-299)
  const x1=299+224*Math.cos(angle),y1=365+224*Math.sin(angle)
  s+=line(goal,[x1,y1],color)+
   '<circle cx="'+x1+'" cy="'+y1+'" r="15" fill="'+color+'"/>'+text(x1,y1+5,i+1,15,'#fff','middle')+
   text(577,y,i+1,17,color)+text(664,y,faceID(base.neighbors[i]))+
   text(770,y,w?.id??'Manual',17,w?blue:ink)+(w?text(866,y,+w.angle.toFixed(2)+'°'): '')
 }
 // An end view of one seam relates the two blue patches on the map to
 // the sloping seat and the long heel. Only the area at the seam is shown.
 const w=braces[0],theta=w.angle*Math.PI/180,c=Math.cos(theta),q=Math.sin(theta)
 const toe=w.toe,t=model.thickness,run=t*Math.tan(theta/2),gap=model.gap/(2*Math.cos(theta/2))
 const end=Math.max(27,run+gap+6),block=w.profile.map(([x,y])=>[x+toe,y])
 const rim=[[-run-gap-14,0],[-gap,0],[-gap-run,t],[-run-gap-14,t]]
 const panel=[[gap,0],[end,0],[end,t],[gap+run,t]].map(([x,y])=>[x*c-y*q,x*q+y*c])
 const span=block.concat(panel,rim),right=block[1][0]
 const k=Math.min(130/Math.max(...span.map(p=>p[1])),338/(right-rim[0][0]))
 const pos=([x,y])=>[770+k*(x-(right+rim[0][0])/2),592-k*y]
 s+=text(577,447,w.id+'   /   End view at side '+w.side,16,blue)+
  line([577,592],[957,592])+poly(rim.map(pos),sand)+poly(panel.map(pos),sand)+
  poly(block.map(pos),'#d0e5e9',blue)+line(pos(block[4]),pos(block[5]),blue,4)+
  poly([[right,0],[right+5,0],[right+5,3],[right,3]].map(pos),ink)+
  text(pos([right,0])[0],611,'Low stop',14,ink,'middle')
 const [a,b]=base.outer.map(project)
 return s+line(a,b,red,4)+line([42,619],[957,619],blue)+
  text(42,647,'Seat and support the panel first. Slide the low end inward until it touches. Never drive it tight.')+
  text(42,673,'Support the panel again and pull the brace straight out before moving any panel or gluing.')+'</svg>'
}

export function solidBraces(model,d,inch){
 const braces=braceInfo(model,d),files={}
 const types=new Map(braces.map(w=>[w.id,w]))
 const lines=['HEX STUDIO  /  FIRST RING','',
  'Start with F01 exterior down on a flat board.'+(model.crowns?.length?' Keep the crowns off.':''),
  'Secure the base without raising it. Have padded blocks ready to support the loose panels.',
  'Brace early joints before letting go. Even a taped shell can tip while incomplete.','']
 if(braces.length){
  files['Brace positions.svg']=strToU8(plan(model,braces))
  lines.push('OPTIONAL DRY FIT','Open Brace positions.svg. Reuse each B number at every matching side.',
   'Print one per number at 100% in mm, lying on its side as supplied. Mark the ID before lifting.',
   'Check for first-layer flare. Stand the long, flat bottom on the board with the thin heel outward.','')
  for(const [id,w] of types){
   files[id+' - brace.stl']=printable(w,d)
   lines.push(id+'   /   '+(+w.angle.toFixed(3))+'° from the bench   /   '+solidMeasure(w.width,inch)+' wide')
   for(const p of braces.filter(p=>p.id===id))lines.push('F01 side '+p.side+' to '+faceID(p.faceId)+'   /   E'+p.edgeId)
   lines.push('')
  }
  lines.push('Use one brace at a time. Leave the seating surface clear of tape.',
   '1. Support and seat the neighboring panel by hand, with no wedge in its path.',
   '2. Center the low end on the seam midpoint. Slide it inward, square to the seam, until it just touches.',
   '3. Secure a removable stop behind the heel, up to '+solidMeasure(3,inch)+' high. Never force the joint or lift the base.',
   '4. Check the seam. Support the panel, release the stop and pull the wedge out before moving any panel.',
   '5. Switch to padded blocking for bonding. Remove the brace before glue or turning the shell.','')
 }else lines.push('Use padded blocking. The first ring and selected printer do not allow a suitable wedge.','')
 if(model.gap)lines.push('Use separate measured spacers for the '+solidMeasure(model.gap,inch)+' seam gap. A brace does not set clearance.')
 lines.push('Use padded supports for all other joints. No brace is a clamp or a cutting fixture.')
 files['Use the braces.txt']=strToU8(lines.join('\r\n')+'\r\n')
 return files
}
