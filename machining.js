import {capSize,lid,openBack,straight,uKey,fork,wallSet,panelID} from './fabrication.js'
import {polyline} from './cam.js'

const deg=180/Math.PI
const round=v=>+v.toFixed(7)
const mm=v=>+v.toFixed(5)
export const stepBatchSize=72
const tag=n=>'sheet-'+String(n).padStart(3,'0')
const edge=(path,i)=>[path[i],path[(i+1)%path.length]]
const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]

// Measure perpendicular to each long point line. A scaled Voronoi face can
// have a different run on every edge even though the bevel drop is constant.
export function edgeSpecs(d,t,walls=wallSet(t,d)){
 const result=[]
 const add=(id,kind,side,depth,run,a,b)=>{
  if(run>1e-8)result.push({id,kind,side,depth,run,angle:Math.atan2(run,depth)*deg,a,b})
 }
 walls.forEach((s,i)=>{
  const w=s.length,h=s.h,stock=d.thickness,id=panelID(t.i+1,i+1)
  add(id,'left','B',stock,s.profile[3][0],[0,0],[0,h])
  add(id,'right','B',stock,w-s.profile[2][0],[w,0],[w,h])
  if(lid(d)==='miter')add(id,'top','B',stock,stock,[0,h],[w,h])
  const [p,q]=edge(t.points,i),name='C'+(t.i+1),kind='edge-'+(i+1)
  if(lid(d)==='miter')add(name,kind,'B',capSize(d),stock,p,q)
  if(lid(d)==='overlay'&&d.bevel_enabled&&d.bevel_width){
   const run=2*d.bevel_width*Math.abs(p[0]*q[1]-p[1]*q[0])/(s.length*t.flat)
   add(name,kind,'A',d.bevel_height,run,p,q)
  }
 })
 return result
}

export function cncPlan(d,parts){
 const edges=parts.flatMap(t=>edgeSpecs(d,t))
 const angles=[...new Set(edges.map(e=>mm(2*e.angle)))].sort((a,b)=>a-b)
 const variable=d.layout==='voronoi'||parts.some(t=>!!t.joints)
 const bit=d.bit??6.35
 // A full included V angle is twice the off-square angle. Space each
 // envelope independently. Account for the cutter projecting into waste.
 // Irregular facets use the finished surfaces instead of assumed V tools.
 const run=edges.reduce((n,e)=>Math.max(n,e.run),0)
 const gap=Math.max(bit+2,variable?0:2*run+2,d.cncGap??0)
 return {edges,angles,variable,gap,bit,run}
}
export function setupFor(bin){
 const back=bin.items.some(p=>p.kind==='wall'||p.kind==='base'||p.back)
 const flip=back&&bin.items.some(p=>p.front)
 return {face:back?'B':'A',flip}
}
export function cncNotes(d,plan,measure){
 const {angles,variable,gap}=plan.machining
 const flip=plan.bins.filter(b=>setupFor(b).flip).length
 const notes=[variable?'Variable angles. Use STEP surfaces for 3D finishing.':
  'Included V angles · '+angles.map(a=>+a.toFixed(3)+'°').join(' / ')+'. Use STEP surfaces for unmatched angles.',
  'Part gap '+measure(gap)+' · '+(flip?flip+' stock flip'+(flip===1?'':'s'):'One face per board')+'. Check the tool and holder in CAM.']
 if(uKey(d)&&d.plan?.length){
  const f=fork(d)
  notes.push(f.relief?'Slot relief R '+measure(f.relief)+' · detail cutter '+measure(f.detailBit)+' or smaller.':'Square corners remain. Change stock or plan a separate squaring operation.')
 }
 if(!uKey(d)&&d.tiles.length>1){
  notes.push(straight(d)?'Rounded straight keys · R '+measure(1.8)+'.':'Check inside radii with a detail cutter.')
  if(openBack(d))notes.push('Rim pockets need machining after bonding. Choose Auto for flat work before glue-up.')
 }
 return notes
}

// Rigid, right-handed transforms only. Face A matches the printed placement
// map. B turns the entire stock over about the long grain axis at mid-width.
export function nestPose(p,item,bin,side){
 const moves=[]
 let left=0,bottom=0
 if(p.origin){
  moves.push(['translate',0,0,-(item.z||0)],['rotate',Math.atan2(p.s,p.c)*deg])
  ;[left,bottom]=p.origin
 }else if(p.kind==='wall'||p.kind==='pad'){
  const [[x,y],[u,v]]=item.path
  moves.push(['translate',-x,-y,-item.z],['rotate',-Math.atan2(v-y,u-x)*deg],
   ['rotate',-90,[0,0,0],[1,0,0]],['translate',0,0,p.stock])
  if(p.turn)moves.push(['rotate',90],['translate',p.w,0,0])
 }else{
  left=-p.w/2
  bottom=item.path.some(pt=>pt[1]<0)?-p.h/2:0
 }
 moves.push(['translate',p.x-left,p.y-bottom,0])
 if(side==='B')moves.push(['rotate',180,[0,0,0],[1,0,0]],['translate',0,bin.boardH,p.stock])
 return moves
}

// Same XY map for both setups, including the handedness of DXF arc bulges.
export function placeXY(p,bin,side,[u,v,b=0]){
 let a=u,c=v
 if(p.origin){a=p.c*u-p.s*v-p.origin[0];c=p.s*u+p.c*v-p.origin[1]}
 else if(p.turn){a=p.w-v;c=u}
 else if(p.kind==='key'){a+=p.w/2;if(!['flat','u'].includes(p.repeatKey))c+=p.h/2}
 return [p.x+a,side==='B'?bin.boardH-p.y-c:p.y+c,side==='B'?-b:b]
}
function guideLine(data,layer,a,b){
 data.push(0,'LINE',100,'AcDbEntity',8,layer,100,'AcDbLine',10,round(a[0]),20,round(a[1]),11,round(b[0]),21,round(b[1]))
}
function setupDXF(bin,items,side,release,edges,rows){
 const dx=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 polyline(dx,'REF_STOCK_DO_NOT_CUT',rect(bin.boardW,bin.boardH))
 for(const {p,item} of items){
  const at=v=>placeXY(p,bin,side,v)
  const outline=item.wall?rect(item.wall.length,item.wall.h):p.kind==='pad'?rect(p.w,p.h):item.path
  const ops=edges.get(p.id)||[]
  const sloped=ops.some(e=>e.side==='B')
  if(release||p.front)polyline(dx,release&&!sloped?'PROFILE_OUTSIDE':'REF_LONG_FACE_DO_NOT_CUT',outline.map(at))
  if(side==='B'){
   for(const path of item.marks||[])polyline(dx,'ENGRAVE_0.6MM',path.map(at))
   if(item.slotFace)polyline(dx,'SLOT_THROUGH',item.slotFace.map(at))
   if(p.kind==='base')for(const q of item.pockets||[])polyline(dx,'POCKET_'+q.depth+'MM',q.path.map(at))
  }
  for(const e of ops)if(e.side===side){
   const a=at(e.a),b=at(e.b)
   const type=side==='A'?'BEVEL':'MITER'
   guideLine(dx,'REF_'+type+'_'+mm(2*e.angle)+'DEG',a,b)
   rows.push([bin.number,side,p.id,e.kind,...[a[0],a[1],b[0],b[1],e.depth,e.run,e.angle,e.angle*2].map(round)].join(','))
  }
 }
 return [...dx,0,'ENDSEC',0,'EOF',''].join('\r\n')
}
export async function finishSheets(plan,cam,write,progress){
 const files={},edges=new Map()
 for(const e of plan.machining.edges){
  if(!edges.has(e.id))edges.set(e.id,[])
  edges.get(e.id).push(e)
 }
 const rows=['sheet,setup,id,edge,x1_mm,y1_mm,x2_mm,y2_mm,drop_mm,run_mm,off_square_deg,included_V_deg']
 const positions=['sheet,setup,id,kind,x_min_mm,y_min_mm,width_mm,height_mm,stock_mm,step_group']
 const schedule=['sheet,stock_mm,X_mm,Y_mm,first_face,flip_about_X,release_face,parts,step_files']
 for(const bin of plan.bins){
  const {face,flip}=setupFor(bin),name=tag(bin.number)
  const items=bin.items.map(p=>{
   const item=cam.get(p.id)??(p.kind==='key'?cam.get('key'):null)
   if(!item)throw Error('Missing part '+p.id)
   return {p,item}
  })
  for(const [i,{p}] of items.entries()){
   for(const side of flip?['A','B']:[face]){
    const y=side==='B'?bin.boardH-p.y-p.h:p.y
    positions.push([bin.number,side,p.id,p.kind,...[p.x,y,p.w,p.h,p.stock].map(round),Math.floor(i/stepBatchSize)+1].join(','))
   }
  }
  if(flip)files[name+'-A-bevel.dxf']=setupDXF(bin,items,'A',false,edges,rows)
  files[name+'-'+face+'-finish.dxf']=setupDXF(bin,items,face,true,edges,rows)
  // Split large compounds without changing registration or stock coordinates.
  const count=Math.ceil(items.length/stepBatchSize)
  for(let i=0;i<count;i++){
   progress?.(bin.number,i+1,count)
   const parts=items.slice(i*stepBatchSize,(i+1)*stepBatchSize).map(({p,item})=>({...item,moves:nestPose(p,item,bin,face),
    envelope:[p.x,face==='B'?bin.boardH-p.y-p.h:p.y,p.w,p.h,p.stock],id:p.id}))
   const file=name+'-'+face+'-finish'+(count>1?'-'+String(i+1).padStart(2,'0'):'')+'.step'
   files[file]=(await write(parts)).bytes
  }
  schedule.push([bin.number,bin.stock,bin.boardW,bin.boardH,flip?'A':face,flip?'yes':'no',face,items.length,count].join(','))
 }
 files['edge-operations.csv']=rows.join('\n')
 files['part-positions.csv']=positions.join('\n')
 files['setups.csv']=schedule.join('\n')
 return files
}
