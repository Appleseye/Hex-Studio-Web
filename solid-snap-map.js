import {faceID} from './solid-project.js'
import {snapMount} from './solid-snap.js'

const ink='#172e40',teal='#0a6766',rust='#874218',rule='#b3c6c9'
const num=x=>+x.toFixed(2)
const text=(x,y,value,size=18,color=ink,weight=400,anchor='start')=>
 '<text x="'+num(x)+'" y="'+num(y)+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+value+'</text>'
const center=(x,y,value,size,color,weight)=>text(x,y,value,size,color,weight,'middle')
const line=(x,y,u,v,w=1,color=rule)=>
 '<path d="M'+num(x)+' '+num(y)+' L'+num(u)+' '+num(v)+'" stroke="'+color+'" stroke-width="'+w+'"/>'
const dot=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>'

// Use a constant-size pad symbol so the pins remain distinguishable on
// seats viewed edge-on. Its axis and the seat centers are projections.
function pad(x,y,angle,scale,rim,pole){
 const stroke=rim?rust:pole?teal:ink,fill=rim?'#ffdfae':pole?'#b2ebe1':'#e3eff4'
 return '<g transform="translate('+num(x)+' '+num(y)+') rotate('+num(angle)+') scale('+scale+')">'+
  '<path d="M-15 -10 H15 L17 -8 V8 L15 10 H-15 L-17 8 V-8 Z" stroke="'+stroke+'" stroke-width="1.2" fill="'+fill+'"/>'+
  line(-12.5,0,12.5,0,1.4,stroke)+dot(-12.5,0,2.4,stroke)+dot(12.5,0,2.4,stroke)+'</g>'
}

function view(seats,edges,side,pilot){
 const ox=pilot?359:600-side*346,oy=pilot?344:357,r=pilot?315:211
 const points=new Map()
 for(const {id,origin:[x,y,z],u} of seats){
  if(side*z< -1e-6)continue
  const k=r/Math.hypot(x,y,z)
  points.set(id,{x:ox+side*k*x,y:oy-k*y,angle:Math.atan2(-u[1],side*u[0])*180/Math.PI,
   rim:Math.abs(z)<1e-6,pole:id===1||id===30})
 }
 let s=center(ox,116,side===1?'Front   /   F30 facing you':'Back   /   F01 facing you',22,ink,700)
 for(const [a,b] of edges){
  const p=points.get(a),q=points.get(b)
  if(p&&q)s+=line(p.x,p.y,q.x,q.y,pilot?13:7,'#8daab4')
 }
 for(const {x,y,angle,rim,pole} of points.values())s+=pad(x,y,angle,pilot?2.9:1.45,rim,pole)
 for(const [id,{x,y,rim,pole}] of points){
  // Keep the numbers beside the three vertical runs of ribs.
  let dx=0,dy=45
  if(pilot){
   dx=id===28?87:pole?-62:0
   dy=id===28?9:id===26?62:pole?61:80
  }else if(Math.abs(x-ox)<1&&y<oy+r*.9){
   dx=side*(id===28||id===4?32:-32)
   dy=42
  }else if(Math.abs(x-ox)>.8*r&&y<oy+r*.4){
   dx=Math.sign(x-ox)*28
   dy=43
  }
  s+=center(x+dx,y+dy,faceID(id),pilot?26:18,rim?rust:pole?teal:ink,700)
 }
 return s
}

function instructions(seats,edges,pilot){
 if(pilot)return text(692,174,'01    Leave the center open',22,teal,700)+
  text(692,208,'Face the pins toward you. F30 has four ribs.')+
  text(692,234,'Turn the frame until F28 sits level above it.')+
  text(692,312,'02    Fill the outer seats',22,teal,700)+
  text(692,346,'Fit one quill at each seat from F26 to F29.')+
  text(692,372,'Align the holes with the two pins shown as dots.')+
  text(692,450,'03    Test the final fit',22,teal,700)+
  text(692,484,'Guide the last copy straight into F30.')+
  text(692,510,'Check that the base sits flat without rocking.')
 const z=new Map(seats.map(p=>[p.id,p.origin[2]]))
 // Four pairs project to exactly the same spot along the viewing axis.
 // Name each physical rib once, with the front seat on the left.
 const hidden=edges.filter(([i,j])=>z.get(i)*z.get(j)<-1e-6)
 let s=center(600,134,'01   •   Reserve F30',19,teal,700)
 const rows=(y,lines)=>lines.map((t,i)=>center(600,y+i*23,t,17)).join('')
 s+=rows(164,['Choose any seat as F30.','Align its pins as shown.','The seat directly above','is F28. Its pins sit level.'])
 s+=center(600,287,'02   •   Start at F01',19,teal,700)
 s+=rows(317,['Turn the frame left to right.','F16 moves from upper left','to upper right. Both views','show F14–F17 in gold.'])
 s+=center(600,441,'Ribs seen end-on',19,teal,700)
 s+=center(536,465,'Front',16)+center(664,465,'Back',16)
 for(const [k,[i,j]] of hidden.entries()){
  const y=494+28*k,[a,b]=z.get(i)>0?[i,j]:[j,i]
  s+=center(536,y,faceID(a),18,ink,700)+line(564,y-6,636,y-6,6,'#8daab4')+center(664,y,faceID(b),18,ink,700)
 }
 return s
}

// Hold +Y upright and look down +Z toward the origin. Turning the frame
// around its vertical axis reverses X in the second outside view.
export function snapMap(model,ids=model.order){
 const pilot=ids.length===5
 const seats=ids.map(id=>snapMount(model.faces[id-1],model.thickness))
 const edges=model.edges.map(e=>e.faces).filter(pair=>pair.every(id=>ids.includes(id)))
 const title=pilot?'Quills   /   Pilot seat map':'Quills   /   Frame seat map'
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 830" width="258mm" height="178.45mm" font-family="Arial, sans-serif">'+
  '<title>'+title+'</title><rect width="1200" height="830" fill="white"/>'+
  text(34,43,title,31,ink,700)+text(1166,40,ids.length+' seats   /   '+edges.length+' ribs   /   Outside view',18,teal,700,'end')+
  text(34,73,'Print '+ids.length+' copies of the same quill. All copies are interchangeable. F-numbers identify seats.')+line(34,88,1166,88)
 s+=view(seats,edges,1,pilot)
 if(!pilot)s+=view(seats,edges,-1,false)
 s+=instructions(seats,edges,pilot)
 s+=line(34,638,1166,638)+text(34,677,'Seat order',23,ink,700)+
  text(1166,675,'Check off each seat as you go. Fit F30 last to test closure.',17,ink,400,'end')
 for(const [i,id] of ids.entries()){
  const x=pilot?107+222*i:49+114*(i%10),y=pilot?758:718+39*Math.floor(i/10)
  s+='<rect x="'+x+'" y="'+(y-16)+'" width="18" height="18" fill="white" stroke="'+ink+'" stroke-width="1.5"/>'+
   text(x+30,y,faceID(id),pilot?24:19,ink,700)
 }
 return s+'</svg>'
}
