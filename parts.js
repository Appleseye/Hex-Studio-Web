import {fitFork,base,forKey,fork,uKey,wallSet,openBack,lid,capSize,panelID,backing,blockDepth,seatLocations,checkSupports,slotProfile,keyProfile,straight} from './fabrication.js'
import {samplePath,keyDepth,keyScale,deepPrint} from './joints.js'
import {cutFrame} from './groups.js'
import {vertical} from './wood.js'

const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
function blank(id,stock,kind,points,group){
 const x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1]))
 const shape=points.map(([a,b])=>[a-x,b-y])
 return {id,stock,kind,shape,group,w:Math.max(...shape.map(p=>p[0])),h:Math.max(...shape.map(p=>p[1]))}
}

// Finished dimensions are in mm. Blanks face up, tile-local parts Z up.
// Keep the instance ID separate from the name of a repeated pattern.
export function panelTile(d,t){
 const id=t.i+1,w=d.thickness??3,u=uKey(d),sides=wallSet(t,d)
 const seats=seatLocations(t,w)
 const blocks=openBack(d)&&!u?checkSupports(t,w,d):[]
 const {rotate,degrees,c,s}=cutFrame(t)
 const panels=[]
 const plate=(name,stock,kind,points,z)=>{
  const path=points.map(rotate)
  panels.push({...blank(name+id,stock,kind,path),tile:id,localName:kind,points,z,degrees,c,s,
   back:kind==='cap'&&(lid(d)==='miter'||openBack(d)&&d.numbers),
   front:kind==='cap'&&lid(d)==='overlay'&&!!(d.bevel_enabled&&d.bevel_width),
   origin:path[0].map((_,i)=>Math.min(...path.map(p=>p[i])))})
 }
 plate('C',capSize(d),'cap',lid(d)==='inset'?sides.map(s=>s.inner):t.points,t.h-capSize(d))
 if(!openBack(d))plate('B',base,'base',t.points,0)
 const pads=blocks.map(b=>({...blank('P'+id+'-'+(b.side+1),blockDepth(w),'pad',rect(backing.width,backing.height)),
  localName:'block-'+panelID(id,b.side+1),tile:id,side:b.side,points:b.corners,seat:b,z:0}))
 const walls=sides.map((s,i)=>{
  const seat=seats.find(b=>b.side===i),p=rect(s.length,s.h)
  if(u&&seat){
   const f=fork(d),path=slotProfile(seat.offset-f.slot/2,f)
   p.splice(1,0,...(f.relief?samplePath(path):path))
  }
  const turn=vertical(d,t.i),name=panelID(id,i+1),j=(i+1)%t.n
  return {...blank(name,w,'wall',turn?p.map(([x,y])=>[s.h-y,x]):p,id),turn,localName:name,tile:id,side:i,
   seat,wall:s,face:p,points:[t.points[i],t.points[j],sides[j].inner,s.inner],z:openBack(d)?0:base}
 })
 return {t,sides,seats,panels,pads,walls,items:[...panels,...pads,...walls]}
}
export function partsList(design,{parts,edges,joint}){
 const d=fitFork(joint?{...design,resolvedKey:joint.id,jointDepth:joint.depth}:design,parts,edges)
 const panel=d.method==='panel',u=uKey(d)
 const tiles=parts.map(t=>{
  if(panel)return panelTile(d,t)
  const body={id:'T'+(t.i+1),localName:'body',kind:'body',tile:t.i+1,points:t.points,z:0,stock:t.h}
  return {t,items:[body],seats:seatLocations(t,1)}
 })
 const seams=edges.map(([i,j,s],k)=>{
  const t=parts[i],seat=tiles[i].seats[t.sides.indexOf(s)]
  return {id:'K'+(k+1),i,j,side:s,x:t.x+seat.x,y:t.y+seat.y,a:seat.angle*Math.PI/180,
   size:Math.min(t.flat,parts[j].flat),flat:d.plan?.[k]?.flat,integrated:!!t.tabs}
 })
 const keys=seams.filter(p=>!p.integrated).map(({id,flat},edge)=>{
  const f=u&&fork(forKey(d,flat))
  const variant=u?(flat?'flat':'u'):straight(d)?'straight':'butterfly'
  // The rectangular envelope below is stock for a pocket key, not its contour.
  const shape=u?(f.relief?samplePath(keyProfile(f)):f.outline):rect(16*keyScale(d),straight(d)?8:8.13*keyScale(d))
  const key=panel?blank(id,u?f.keyStock:straight(d)?6:keyDepth(d),'key',shape):{id,kind:'key',stock:keyDepth(d)}
  if(u||straight(d))key.repeatKey=variant
  return {...key,variant,edge,seam:seams[edge]}
 })
 const items=[...tiles.flatMap(t=>t.items),...keys],byId=new Map(items.map(p=>[p.id,p]))
 if(byId.size!==items.length)throw Error('Duplicate physical part ID')
 return {method:panel?'panel':deepPrint(d)?'print':'solid',tiles,keys,seams,items,byId}
}
