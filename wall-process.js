import {binary} from './cad.js'
import {stockOperations,markedBoards,meshInFrame} from './cap-process.js'
import {openBack,lid,uKey,slotProfile,fork,panelID} from './fabrication.js'
import {patternsFor} from './templates.js'
import {shopPlan} from './aids.js'
import {stockSize,tapeMark} from './units.js'

// Bench coordinates run along the outside length, up from the rim, then
// out of the wall. The outside face is at Z = stock. No mirror operations.
function wallFrame({points:[a,b],stock:t,z,wall:{length}}){
 const dx=(b[0]-a[0])/length,dy=(b[1]-a[1])/length
 const u=-a[0]*dx-a[1]*dy,v=t-a[0]*dy+a[1]*dx
 return {
  matrix:[dx,0,dy,0, dy,0,-dx,0, 0,1,0,0, u,-z,v,1],
  at:(x,y,h)=>[dx*x+dy*y+u,h-z,dy*x-dx*y+v]
 }
}

function rimSlot(d,p){
 if(!uKey(d)||!p.seat)return null
 const s=d.plan.find(s=>s.i===p.tile-1&&s.a.side===p.side||s.j===p.tile-1&&s.b.side===p.side)
 if(!s)throw Error('Cannot match the wall slot to its key.')
 const mate=s.i===p.tile-1?panelID(s.j+1,s.b.side+1):panelID(s.i+1,s.a.side+1)
 const f=fork(d),center=p.seat.offset,left=center-f.slot/2
 const path=slotProfile(left,f).map(([x,y])=>[x,y,p.stock])
 return {left,right:left+f.slot,width:f.slot,depth:f.depth,center,path,id:s.id,mate,flat:s.flat}
}

function wallTools(build,d,job,plan,inch,p,slot,tools){
 const patterns=tools?.patterns??patternsFor(d,job,inch)
 const index=patterns.findIndex(g=>g.ids.includes(p.id))
 if(index<0)throw Error('Missing wall pattern for '+p.id+'.')
 const code='P'+String(index+1).padStart(3,'0')
 const list=tools?.list??shopPlan({...d,inch},job,patterns,plan).list
 const {stock:t,wall:{length,h,profile}}=p
 const marks=slot?slot.path.slice(1,3).map(([x,y])=>[x,y]):[]
 function tool(type,lift,at){
  const spec=list.find(j=>j.type===type&&j.refs.includes(code))
  if(!spec)return null
  if(type==='slot'&&!marks.every(([x,y])=>spec.targets.some(([u,v])=>Math.hypot(u-x,v-y)<1e-4)))
   throw Error('The marker does not match the wall slot.')
  const mesh=build.aid(spec)
  const seated=meshInFrame(mesh,(x,y,z)=>spec.rotate?at(y,-x,z,spec):at(x,y,z,spec))
  return {id:spec.id,name:spec.name,file:binary(mesh),seated,lift}
 }
 const marker=slot&&tool('slot',[0,0,1],(x,y,z,j)=>[-x,y,t+j.height-z])
 // The tabs on the printed comparator face the outside. With unequal
 // slopes, register on the still square cap edge before the top miter.
 const top=Math.abs(profile[3][0]-(length-profile[2][0]))>1e-6
 const ends=tool('profile',[0,top?1:-1,0],(x,y,z,j)=>top?
  [-x,h+j.height-z,t-y]:[length+x,z-j.height,t-y])
 if(ends)ends.top=top
 const mid=(profile[3][0]+profile[2][0])/2
 const gauge=tool('top-bevel',[0,1,1],(x,y,z,j)=>[mid+z-j.height/2,h+y,t-x])
 return {marker,ends,gauge,code,marks}
}

function wallOperations(bin,p,kerf,inch,blank,slot,miter,{marker,ends,gauge,code}){
 const {cuts,steps,step,cut}=stockOperations(bin,p,kerf)
 const {w,t,turn}=blank
 const {length:L,h:H,profile,left,right,short}=p.wall
 const size=v=>stockSize(v,inch)
 const angle=v=>+v.toFixed(2)+'°'
 const firstTrim=cuts.length
 const strip='R'+String(p.strip).padStart(2,'0')
 steps[0].detail='Mark '+p.id+' on strip '+strip+' and tick the cap edge. Keep the outside face up.'
 for(const s of steps.slice(1)){
  const origin=s.axis==='squared end'?'left end':'bottom edge'
  const mark=tapeMark(s.offset,inch)+(inch?' in':' mm')
  s.detail=s.reference?'From the original '+origin+', mark '+mark+'. The far edge of the kerf starts the new reference.':
   'Mark '+mark+' from the original '+origin+'. Allow '+size(kerf)+' beyond the line for the kerf.'
 }
 step('Size','Rough blank · '+p.id,{kind:'blank',detail:(turn?'Turn the blank clockwise a quarter turn. ':'')+
  'Outside face up, cap edge at the top. '+(slot?'Slot this wall before mitering.':'Leave the rim uncut.')})
 // The finished rectangle shares the packed blank's lower-left corner.
 // With vertical grain this leaves the trim at the rim after turning.
 cut('Size','Trim to height',[0,turn?1:-1,0],turn?0:-H,{
  kind:'trim',edge:turn?'rim':'top',line:[[0,turn?0:H,t],[w,turn?0:H,t]],
  detail:'Set the outside height to '+size(H)+' from the '+(turn?'cap edge.':'rim.')})
 if(turn)cuts[firstTrim].turnBefore=H
 cut('Size','Square to length',[-1,0,0],-L,{kind:'trim',edge:'right',line:[[L,0,t],[L,H,t]],
  detail:'Finish at '+size(L)+' between square ends. These edges set the long points of both miters.'})
 if(slot){
  step('Slot',marker?'Register the slot marker':'Register the paper pattern',{kind:'register',
   detail:marker?'Seat '+marker.id+' against the left end and rim. Prick the two inside corners.':
    'Use '+code+' at actual size. Align the left end and rim, then prick the two inside corners.'})
  const center=Math.abs(slot.center-L/2)<1e-5?'Centered between ends.':'Slot center '+size(slot.center)+' from the left end.'
  step('Slot','Lay out the rim slot',{kind:'transfer',
   detail:(marker?'Lift the marker. ':'Lift the pattern. ')+'Square both marks to the rim. '+center})
  cuts.push({slot})
  step('Slot','Open the slot through the wall',{kind:'slot',cut:cuts.length-1,path:slot.path,line:slot.path.slice(1,3),
   detail:size(slot.width)+' wide × '+size(slot.depth)+' from the rim, through the full '+size(t)+' thickness. Square the inside corners.'})
 }
 const a=profile[3][0],b=profile[2][0]
 for(const end of ['left','right']){
  const first=end==='left',x=first?0:L,u=first?a:b,s=first?1:-1
  cut('Miters','Miter the '+end+' end',[s,0,s*(u-x)/t],s*u,{
   kind:'profile',edge:end,line:[[u,0,0],[u,H,0]],longLine:[[x,0,t],[x,H,t]],
   detail:angle(first?left:right)+' off square. '+(first?'Keep the outside long point intact.':'Inside length between short points '+size(short)+'.')})
 }
 if(ends)step('Miters','Check both ends',{kind:'ends',detail:'Seat '+ends.id+' on the '+
  (ends.top?'square cap edge':'rim')+', tabs on the outside face. Check both slopes and the long points.'})
 if(miter){
  cut('Miters','Miter the cap edge',[0,-1,1],t-H,{
   kind:'profile',edge:'top',line:[[a,H-t,0],[b,H-t,0]],longLine:[[0,H,t],[L,H,t]],
   detail:'45° across the top. Preserve the outside height of '+size(H)+'. The inside edge finishes at '+size(H-t)+'.'})
  if(gauge)step('Miters','Check the top miter',{kind:'gauge',
   detail:'Rest the long leg of '+gauge.id+' on the outside face. Check contact along the bevel, clear of both corners.'})
 }
 step('Finish','Finished wall · '+p.id,{kind:'finished',
  detail:'Match '+p.id.split('-')[1]+' to cap C'+p.tile+'. '+(slot?'Dry-fit '+slot.id+' with '+slot.mate+' at the rim.':'The rim stays plain.')})
 return {cuts,steps,firstTrim}
}

export function makeWallReview(build,d,job,plan,inch,id,tools){
 if(d.method!=='panel'||!plan||plan.cnc||d.sheetMode==='cnc')throw Error('Choose saw-cut panels for the wall preview.')
 const {list}=job
 const slotted=uKey(d),pockets=openBack(d)&&!slotted
 const wall=id!=null?list.byId.get(id):(slotted&&list.items.find(p=>p.kind==='wall'&&p.seat))||
  list.items.find(p=>p.kind==='wall'&&(!pockets||!p.seat))
 if(wall?.kind!=='wall')throw Error('Select a wall from the cut list.')
 if(pockets&&wall.seat)throw Error('This wall receives a pocket after glue-up. Choose a plain or slotted wall.')
 const group=list.tiles[wall.tile-1]
 const bin=plan.bins.find(b=>b.items.some(p=>p.id===wall.id))
 if(!bin)throw Error('Cannot find '+wall.id+' in the stock layout.')
 const p=bin.items.find(q=>q.id===wall.id)
 const {x,y,stock:t,turn,strip,tile,side,wall:{length,h:height,left,right}}=p
 const w=turn?p.h:p.w,h=turn?p.w:p.h
 const blank={x,y,w,h,t,strip,turn,netW:length,netH:height,stockW:p.w,stockH:p.h,y0:turn?height-h:0}
 const slot=rimSlot(d,p),miter=lid(d)==='miter'
 const aids=wallTools(build,d,job,plan,inch,p,slot,tools)
 const {steps,cuts,firstTrim}=wallOperations(bin,p,plan.gap,inch,blank,slot,miter,aids)
 const frame=wallFrame(p),pieces=[]
 build(d,group.t,pieces,false,group)
 const reference=pieces.find(a=>a.name===wall.localName).mesh
 const {states,mismatch}=build.sawSequence([bin.boardW,bin.boardH,t],[-x,-y,0],cuts,reference,frame)
 const final=meshInFrame(reference,frame.at)
 const stock=states[firstTrim].part
 const rough=turn?{...meshInFrame(stock,(u,v,z)=>[v,height-u,z]),volume:stock.volume}:stock
 // Project all pieces, including waste, back onto the uncut board.
 function grain(mesh,turned){
  if(!mesh)return
  const v=mesh.vertProperties,fiber=new Float32Array(v.length/3*2)
  for(let i=0;i<v.length;i+=3){
   const u=turned?height-v[i+1]:v[i],a=turned?v[i]:v[i+1]
   fiber.set([x+u+bin.number*319,y+a+bin.number*173],i/3*2)
  }
  mesh.fiber=fiber
 }
 for(const [i,s] of states.entries())for(const mesh of [s.part,s.kerf,s.offcut])grain(mesh,turn&&i>firstTrim)
 if(turn)grain(rough,true)
 grain(final,turn)
 const boards=markedBoards(plan),board=boards.find(b=>b.number===bin.number)
 const edgeDir=wall.points[1][0]-wall.points[0][0]>=-1e-6?1:-1
 return {kind:'wall',id:p.id,tile,side,edgeDir,board,boards,blank,slot,length,height,left,right,miter,kerf:plan.gap,
  steps,cuts,states,mismatch,rough,final,...aids}
}
