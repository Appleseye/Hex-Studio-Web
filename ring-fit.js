import {binary} from './cad.js'
import {meshInFrame} from './cap-process.js'
import {reliefRadius,reliefSlot} from './belt.js'
import {uKey,openBack} from './fabrication.js'
import {stockSize} from './units.js'

// Use a shoe already in this kit. The open rim is the bench plane. Raised
// shoes, independent rockers and irregular polygons require other setups.
export function makeRingFit(build,d,group,inch,list){
 const {t,walls}=group,{n,points}=t
 if(!openBack(d)||!uKey(d)||t.joints||d.sheetMode==='cnc')return null
 const tile='T'+String(t.i+1).padStart(2,'0')
 const spec=list?.find(j=>j.type==='corner'&&j.belt&&j.refs.includes(tile))
 const row=spec?.levels.find(l=>l.refs.includes(tile))
 if(!row||row.overHeight||spec.count!==n)return null
 const {id,centers,belt,height,arm}=spec
 const grooves=row.channel>1?[1,row.channel]:[1]
 const levels=grooves.map(g=>centers[g-1])
 if(!levels.every(z=>z>=belt.width/2&&z+belt.width/2<=row.wall-spec.setback+1e-6))return null
 const contact=Math.max(reliefRadius,reliefSlot(n)/Math.cos(Math.PI/n))
 const poses=[]
 for(const [i,[x,y]] of points.entries()){
  const {wall,face}=walls[i]
  const angle=Math.atan2(y,x),[u,v]=points[(i+1)%n]
  const tangent=angle+Math.PI/n+Math.PI/2
  if(Math.hypot(x+spec.edge*Math.cos(tangent)-u,y+spec.edge*Math.sin(tangent)-v)>1e-5||
    Math.abs(wall.h-row.wall)>1e-5||wall.length<2*arm)return null
  // At the lower band each wing needs contact beyond the seam relief.
  if(face.length>4&&face[2][1]>levels[0]-belt.width/2&&
    Math.min(face[1][0],wall.length-face[4][0])<=contact)return null
  poses.push({x,y,angle})
 }
 const mesh=build.aid(spec)
 const seated=meshInFrame(mesh,(x,y,z)=>spec.rotate?[y,-x,z]:[x,y,z])
 const release=Math.max(12,arm*.65)
 const bands=levels.length>1?'groove 1 first, then groove '+row.channel:'groove 1'
 const step={phase:'Dry fit',kind:'band',title:'Check the taped ring · '+n+' × '+id,
  detail:'Center each open relief on a seam. Seat '+stockSize(belt.width,inch)+' webbing in '+bands+
   '. Hand tension only. Release the bands and slide the shoes outward before fitting the cap.',
  compare:'Release shoes',compared:'Seat shoes'}
 return {id,name:spec.name,file:binary(mesh),seated,poses,height,release,grooves,levels,
  radius:belt.radius,width:belt.width,step}
}
