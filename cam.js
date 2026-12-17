import {fork,uKey,lid,straight,openBack,seatLocations} from './fabrication.js'
import {panelTile} from './parts.js'
import {butterfly,keyScale,keyDepth,stripKey} from './joints.js'
import {slotProfile,keyProfile} from './fabrication.js'
import {engraving,idLayer} from './engraving.js'
export {isCNC} from './engraving.js'
const rect=(x,y)=>[[-x,-y],[x,-y],[x,y],[-x,y]]
export function keyPart(d){
 const path=uKey(d)?keyProfile(fork(d)):straight(d)?stripKey(d):butterfly(keyScale(d))
 return {path,h:uKey(d)?fork(d).keyStock:straight(d)?6:keyDepth(d)}
}
export function cutterNote(d){
 if(d.sheetMode!=='cnc'||!uKey(d))return ''
 const bit=d.bit??6.35,w=fork(d).slot
 return bit>w+1e-6?'Sheet bit '+bit+' mm exceeds '+w+' mm slot width. Use a separate smaller tool for slots.':''
}
// Recover closed digit perimeters only at the bottom of the engraved recess.
// The manifold kernel has already united the overlapping digit segments.
export function marks(mesh,z){
 const {vertProperties:p,triVerts:f,numProp:n}=mesh,edges=new Map()
 for(let i=0;i<f.length;i+=3){
  const a=f[i],b=f[i+1],c=f[i+2]
  if([a,b,c].some(j=>Math.abs(p[j*n+2]-z)>.00008))continue
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   if(!edges.delete(v+','+u))edges.set(u+','+v,[u,v])
  }
 }
 const next=new Map(edges.values()),loops=[]
 while(next.size){
  const start=next.keys().next().value,path=[]
  let i=start
  do{
   if(!next.has(i))throw Error('Open number contour')
   path.push([p[i*n],p[i*n+1]])
   const j=next.get(i);next.delete(i);i=j
  }while(i!==start)
  loops.push(path)
 }
 return loops
}
const placed=(path,{x,y,angle})=>{
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 return path.map(([u,v,b])=>[x+c*u-s*v,y+s*u+c*v,b||0])
}
export function partsForCAM(d,t,mesh,record){
 const panel=d.method==='panel',open=openBack(d),style=lid(d),h=t.h
 const group=panel?(record??panelTile(d,t)):null
 const inner=group?.sides.map(w=>w.inner),[topPiece,bottom]=group?.panels??[]
 const top=topPiece?.points??t.points
 const bw=d.bevel_enabled&&style==='overlay'?d.bevel_width:0
 const cap={name:panel?'cap':'body',path:top,z:topPiece?.z??0,h:topPiece?.stock??h}
 if(bw){cap.bevel=d.bevel_height;cap.face=top.map(p=>p.map(x=>x*(1-2*bw/t.flat)))}
 if(style==='miter')cap.bottom=inner
 const parts=[cap],base=bottom?{name:'base',path:bottom.points,h:bottom.stock,z:bottom.z}:cap
 if(base!==cap)parts.push(base)
 if(d.numbers){
  base.engraving=engraving(d,t)
  if(!base.engraving)base.marks=marks(mesh,base.z+.6)
 }
 const seats=group?.seats??seatLocations(t,d.thickness||1),u=uKey(d)
 const wing=straight(d)?stripKey(d,.1):butterfly(keyScale(d),.1)
 // Clip the symmetric cutter at its waist for a closed, single-side DXF.
 const half=straight(d)?[[0,4.1],...(wing.length===8?wing.slice(5):[wing[3]]),wing[0],[0,-4.1]]:
  [[0,2.5*keyScale(d)+.1],...wing.slice(12),...wing.slice(0,4),[0,-2.5*keyScale(d)-.1]]
 const pockets=seats.map(seat=>({seat,full:placed(wing,seat),path:placed(half,seat),depth:keyDepth(d)}))
 if(!open)base.pockets=pockets
 if(panel){
  for(const {localName:name,points:path,z,wall:s,seat} of group.walls){
   const part={name,path,z,h:s.h}
   if(style==='miter')part.drop=d.thickness
   if(open&&seat){
    if(u){
     const f=fork(d),{slot,depth}=f,a=seat.offset-slot/2
     part.slot={path:placed([[-d.thickness-.1,-slot/2],[.1,-slot/2],[.1,slot/2],[-d.thickness-.1,slot/2]],seat),depth}
     part.slotFace=slotProfile(a,f)
     if(f.relief)part.slot.relief={seat,profile:slotProfile(-slot/2,f),thickness:d.thickness}
    }else part.pockets=pockets.filter(p=>p.seat===seat)
   }
   part.wall=s
   parts.push(part)
  }
  for(const pad of group.pads){
   parts.push({name:pad.localName,z:pad.z,h:pad.h,path:pad.points,pockets:pockets.filter(p=>p.seat.side===pad.side)})
  }
 }
 return parts
}
export function polyline(data,layer,path){
 if(path.length===2&&layer.startsWith('ID_CENTER_')){
  const [[x,y],[u,v]]=path
  if(!Number.isFinite(x+y+u+v)||Math.hypot(x-u,y-v)<1e-6)throw Error('Invalid ID stroke')
  const mm=n=>+n.toFixed(8)
  data.push(0,'LINE',100,'AcDbEntity',8,layer,100,'AcDbLine',10,mm(x),20,mm(y),30,0,11,mm(u),21,mm(v),31,0)
  return
 }
 if(path.length<3)throw Error('Incomplete '+layer)
 data.push(0,'LWPOLYLINE',100,'AcDbEntity',8,layer,100,'AcDbPolyline',90,path.length,70,1)
 for(const [x,y,b] of path){
  if(!Number.isFinite(x+y))throw Error('Invalid '+layer)
  data.push(10,+x.toFixed(8),20,+y.toFixed(8))
  if(b)data.push(42,+b.toFixed(12))
 }
}
export function camDXF(part,rotate){
 const data=header()
 contours(part,(layer,path)=>polyline(data,layer,rotate?path.map(rotate):path))
 return [...data,0,'ENDSEC',0,'EOF',''].join('\r\n')
}
function header(){
 const data=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 return data
}
export function contours(part,add){
 if(part.wall){
  const {length:w,h}=part.wall
  add('CUT_OUTSIDE_BLANK',[[0,0],[w,0],[w,h],[0,h]])
  if(part.slotFace)add('SLOT_THROUGH',part.slotFace)
 }else{
  add('CUT_OUTSIDE',part.path)
  if(part.face)add('REF_BEVEL_'+part.bevel+'MM_DO_NOT_CUT',part.face)
  if(part.bottom)add('REF_MITER_DO_NOT_CUT',part.bottom)
  for(const path of part.engraving?.strokes||[])add(idLayer(part.engraving),path)
  for(const p of part.pockets||[])add('POCKET_BOTTOM_'+p.depth+'MM',p.path)
 }
}
