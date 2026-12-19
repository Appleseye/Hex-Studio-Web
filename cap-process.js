import {lid,openBack} from './fabrication.js'
import {markerInset} from './cap-marker.js'
import {shopPlan} from './aids.js'
import {patternsFor} from './templates.js'
import {binary} from './cad.js'
import {sawMarks} from './sheets.js'
import {shopLayout} from './keyRuns.js'

// Share the actual board breakdown across workpieces. The lower-left
// corner of the rough blank is (0,0), with the show face at Z = thickness.
export function stockOperations(bin,p,kerf){
 const {stock:t,x,y,w,h}=p
 const cuts=[],steps=[]
 const step=(phase,title,detail={})=>steps.push({phase,title,state:cuts.length,...detail})
 const cut=(phase,title,normal,distance,detail)=>{
  const len=Math.hypot(...normal)
  cuts.push({normal:normal.map(v=>v/len),distance:distance/len,kerf})
  step(phase,title,{cut:cuts.length-1,...detail})
 }
 const strip=sawMarks(bin).find(s=>s.id===p.strip)
 const ranges=[[-x,bin.boardW-x],[-y,bin.boardH-y]]
 step('Stock','Lay out the blanks',{kind:'stock'})
 const a=bin.across?0:1,b=1-a
 function isolate(k,span){
  const [lo,hi]=ranges[k]
  const endpoints=[0,span]
  for(const side of [0,1]){
   const v=endpoints[side],sign=side?-1:1
   if(Math.abs([lo,hi][side]-v)<1e-5)continue
   const n=[0,0,0];n[k]=sign
   const line=ranges[1-k].map(u=>k?[u,v,t]:[v,u,t])
   const operation=k?'Rip':'Crosscut'
   const axis=k?'reference edge':'squared end'
   const offset=(k?y:x)+v
   const stripCut=k===a&&span===strip.width
   const target=stripCut?'strip R'+String(strip.id).padStart(2,'0'):p.id
   const title=side?operation+' '+target+' to '+(k?'width':'length'):'Establish the '+axis+' for '+target
   // At the start of a non-first strip the guide marks the preceding
   // blank's end. The far bank of that kerf becomes our new reference.
   cut('Stock',title,n,sign*v,{kind:'separate',axis,offset:side?offset:offset-kerf,line,strip:stripCut,dimension:k?'Width':'Length',
    start:side?(k?y:x):0,span:side?span:null,reference:!side})
  }
  ranges[k]=endpoints
 }
 isolate(a,strip.width)
 isolate(b,b?h:w)
 if(strip.width-(a?h:w)>1e-5)isolate(a,a?h:w)
 return {steps,cuts,step,cut}
}

export function capOperations(d,bin,p,kerf,inch){
 const {stock:t,w,h}=p
 const {steps,cuts,step,cut}=stockOperations(bin,p,kerf)
 const inset=markerInset(inch)
 const marks=p.shape.map(([a,b])=>[a+inset,b+inset])
 const outline=marks.map((a,i)=>[a,marks[(i+1)%marks.length]])
 step('Layout',p.id+' · Face and reference edge',{kind:'blank'})
 step('Layout','Register the marking jig',{kind:'register'})
 step('Layout','Prick the corners',{kind:'transfer'})
 step('Layout','Strike the perimeter',{kind:'rule'})
 // Establish both flats and square the ends at the actual tip marks.
 // The rough allowance is asymmetric. Neither rough end is a stop datum.
 const edges=outline.map(([[x,y],[u,v]],i)=>{
  const len=Math.hypot(u-x,v-y)
  const nx=(y-v)/len,ny=(u-x)/len
  return {nx,ny,c:nx*x+ny*y,i,len,line:[[x,y,t],[u,v,t]],mx:(x+u)/2,my:(y+v)/2}
 })
 const flats=edges.filter(e=>Math.abs(e.nx)<1e-6).sort((u,v)=>u.my-v.my)
 const corners=edges.filter(e=>!flats.includes(e)).sort((u,v)=>Math.abs(u.mx-v.mx)<1e-5?u.my-v.my:u.mx-v.mx)
 if(flats.length!==2||corners.length!==4)throw Error('This cap needs a different cutting sequence.')
 const left=Math.min(...marks.map(p=>p[0])),right=Math.max(...marks.map(p=>p[0]))
 const bottom=flats[0].my,top=flats[1].my
 for(const [j,e] of flats.entries()){
  const title=['True the first flat','Size across the flats'][j]
  cut('Outline',title+' · S'+String(e.i+1).padStart(2,'0'),[e.nx,e.ny,0],e.c,
   {kind:'outline',line:[[0,e.my,t],[w,e.my,t]],edge:e.i,number:j+1})
 }
 for(const [i,v] of [left,right].entries()){
  const sign=i?-1:1
  cut('Outline',i?'Size to the tip span':'Square the first end',[sign,0,0],sign*v,
   {kind:'end',line:[[v,bottom,t],[v,top,t]],second:!!i})
 }
 const cornersPlan=cornerStations(corners,flats,left,right,bottom,top)
 step('Corners','Check the corner layout',{kind:'gauge',setup:cornersPlan[0]})
 for(const [i,e] of corners.entries()){
  const station=cornersPlan[i],label='S'+String(e.i+1).padStart(2,'0')
  step('Corners',station.action+' · '+label,{kind:'seat',station,edge:e.i})
  cut('Corners','Trim '+label,[e.nx,e.ny,0],e.c,
   {kind:'outline',line:e.line,edge:e.i,sloped:true,station})
 }
 const miter=lid(d)==='miter',bevel=lid(d)==='overlay'&&d.bevel_enabled&&d.bevel_width>0
 if(miter||bevel){
  const phase=miter?'Miter':'Bevel'
  step(phase,miter?'Lay out the short points':'Lay out the face bevel',{kind:'inspect',miter})
  for(const e of edges){
   // miter: distance inwards >= t-z. Top bevel: distance inwards
   // >= width/height * (z-(t-height)). Preserve the long point.
   const slope=miter?1:-d.bevel_width/d.bevel_height
   const z=miter?t:t-d.bevel_height
   cut(phase,phase+' · S'+String(e.i+1).padStart(2,'0'),[e.nx,e.ny,slope],e.c+slope*z,
    {kind:'profile',edge:e.i,miter,line:e.line.map(([x,y])=>[x,y,z])})
  }
 }
 const numbered=!!(openBack(d)&&d.numbers)
 if(numbered)step('Finish','Recess the tile number',{kind:'mark'})
 step('Finish','Finished cap · '+p.id,{kind:'finished'})
 if(miter)step('Finish','Match the miters',{kind:'match'})
 return {cuts,steps,marks,inset,numbered,miter,bevel,edge:edges[0].len}
}

// One fixed sled frame. The fence is y=0, the finished kerf bank meets it
// at x=run. Stock moves by half turns only, never by a mirror transform.
function cornerStations(corners,flats,left,right,bottom,top){
 const width=right-left,height=top-bottom
 const run=flats[0].line[0][0]-left
 const rise=height/2
 return corners.map((edge,i)=>{
  const flipX=edge.mx>(left+right)/2,flipY=edge.my>(bottom+top)/2
  const stop=flipX?'B':'A'
  // The wedge seats on the lower finished slope at the far end. The
  // stop dimension ends at the toe on the fence, never the pointed tip.
  const bearing=flipX?corners[+flipY].i:null
  const station={index:i,stop,bearing,flat:flats[+flipY].i,flipX,flipY,faceDown:flipX!==flipY,
   action:['Set the square stop','Flip across the flats','Set the angled stop','Repeat at stop B'][i],
   left,right,bottom,top,width,height,run,rise,
   travel:width-run-(flipX?run:0)}
  const line=edge.line.map(p=>toStation(station,p)).sort((p,q)=>p[1]-q[1])
  if(Math.hypot(line[0][0]-run,line[0][1],line[1][0],line[1][1]-rise)>1e-5)
   throw Error('The four cap corners do not share a cut line.')
  return station
 })
}

export function toStation(s,[x,y,z],t=0){
 return [s.flipX?s.right-x:x-s.left,s.flipY?s.top-y:y-s.bottom,s.faceDown?t-z:z]
}

export function meshInFrame(mesh,transform){
 const {triVerts,vertProperties:v,numProp=3}=mesh,positions=new Float32Array(v.length/numProp*3)
 for(let i=0;i<v.length;i+=numProp)positions.set(transform(v[i],v[i+1],v[i+2]),i/numProp*3)
 return {triVerts,vertProperties:positions}
}

// Key strips stay together until their own operation. Each blank is marked
// at the repeat pitch without cutting a crosscut line through the strip.
export function markedBoards(plan){
 return shopLayout(plan).bins.map(b=>({w:b.boardW,h:b.boardH,number:b.number,lumber:b.lumber,t:b.stock,
  map:b.items.map(({x,y,w,h,id,kind,turn,run,netW,netH})=>({x,y,w,h,id,kind,turn,
   keys:run?.blanks.map(k=>({id:k.id,x:k.dx,y:k.dy,w:netW,h:netH}))}))}))
}

export function makeCapReview(build,d,job,plan,inch,tile){
 if(!plan||plan.cnc)throw Error('Choose saw-cut panels for the cap preview.')
 const group=job.list.tiles.find(({t})=>t.n===6&&!t.joints&&(tile==null||t.i+1===tile))
 if(!group)throw Error(tile==null?'Add a regular hexagon for the cap preview.':'Choose a tile with a regular hexagonal cap.')
 const id=group.panels[0].id
 const bin=plan.bins.find(b=>b.items.some(p=>p.id===id))
 const p=bin.items.find(p=>p.id===id)
 const ops=capOperations(d,bin,p,plan.gap,inch)
 const {x,y,w,h,stock:t,origin,c,s,z}=p
 const delta=[ops.inset-origin[0],ops.inset-origin[1],-z]
 function piecesFor(numbers){
  const pieces=[]
  build({...d,numbers},group.t,pieces,false,group)
  return new Map(pieces.map(p=>[p.name,p.mesh]))
 }
 const plain=piecesFor(false),reference=plain.get('cap')
 const {states,mismatch}=build.sawSequence([bin.boardW,bin.boardH,t],[-x,-y,0],ops.cuts,reference,{angle:p.degrees,delta})
 const toBench=(a,b,v)=>[a*c-b*s+delta[0],a*s+b*c+delta[1],v-z]
 const final=meshInFrame(ops.numbered?piecesFor(true).get('cap'):reference,toBench)
 const patterns=patternsFor(d,job,inch)
 const pattern=patterns.findIndex(g=>g.ids.includes(id))
 if(pattern<0)throw Error('No matching cap pattern for '+id+'.')
 const code='P'+String(pattern+1).padStart(3,'0')
 const {list}=shopPlan({...d,inch},job,patterns,plan)
 const spec=list.find(j=>j.type==='cap'&&j.refs.includes(code))
 const gaugeSpec=list.find(j=>j.type==='setup'&&j.refs.includes(code))
 function benchTool(tool){
  const mesh=build.aid(tool)
  // Reverse the bed rotation, then flip about Y to seat the lips.
  const seated=meshInFrame(mesh,(a,b,v)=>[tool.rotate?-b:-a,tool.rotate?-a:b,t+tool.height-v])
  return {seated,file:binary(mesh),id:tool.id}
 }
 let marker=null,gauge=null
 if(gaugeSpec){
  const {run,rise}=ops.steps.find(s=>s.station).station
  const [[a,b],[u,v]]=gaugeSpec.guide
  if(Math.hypot(a-run,b,u,v-rise)>1e-5)throw Error('Check the corner gauge against the trimmed blank.')
  gauge=benchTool(gaugeSpec)
 }
 if(spec){
  if(!ops.marks.every(([x,y])=>spec.targets.some(([u,v])=>Math.hypot(u-x,v-y)<1e-4)))throw Error('Check the corner pattern against the cap.')
  marker={...benchTool(spec),dashes:spec.dashes,open:!!spec.window}
 }else{
  const register=ops.steps.find(s=>s.kind==='register')
  register.title='Use the paper pattern'
 }
 const boards=markedBoards(plan)
 const board=boards.find(b=>b.number===bin.number)
 const walls=ops.miter?group.walls.map(wall=>{
  const source=plan.bins.find(b=>b.items.some(p=>p.id===wall.id))
  const placement=source.items.find(p=>p.id===wall.id)
  const [a,b]=wall.points,dx=(b[0]-a[0])/wall.wall.length,dy=(b[1]-a[1])/wall.wall.length
  const mesh=plain.get(wall.localName)
  const fiber=new Float32Array(2*mesh.vertProperties.length/mesh.numProp)
  for(let i=0;i<mesh.vertProperties.length;i+=mesh.numProp){
   const v=mesh.vertProperties,along=(v[i]-a[0])*dx+(v[i+1]-a[1])*dy,height=v[i+2]-wall.z
   const u=wall.turn?wall.wall.h-height:along
   fiber.set([placement.x+u+source.number*319,placement.y+(wall.turn?along:height)+source.number*173],2*i/mesh.numProp)
  }
  return {id:wall.id,side:wall.side,mesh:{...meshInFrame(mesh,toBench),fiber}}
 }):[]
 return {...ops,board,boards,walls,id,code,states,mismatch,marker,gauge,final,kerf:plan.gap,
  blank:{x,y,w,h,t,strip:p.strip,netW:p.netW,netH:p.netH},tile:p.tile}
}
