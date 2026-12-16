import {lid,openBack} from './fabrication.js'
import {markerInset} from './cap-marker.js'
import {shopPlan} from './aids.js'
import {patternsFor} from './templates.js'
import {binary} from './cad.js'
import {sawMarks} from './sheets.js'

// Machine-independent workpiece coordinates. The original lower-left corner
// of the rough blank stays (0,0), with the good face at Z = stock thickness.
export function capOperations(d,bin,p,kerf,inch){
 const {stock:t,x,y,w,h}=p
 const inset=markerInset(inch)
 const marks=p.shape.map(([a,b])=>[a+inset,b+inset])
 const outline=marks.map((a,i)=>[a,marks[(i+1)%marks.length]])
 const cuts=[],steps=[]
 const step=(phase,title,detail={})=>steps.push({phase,title,state:cuts.length,...detail})
 const cut=(phase,title,normal,distance,detail)=>{
  const len=Math.hypot(...normal)
  cuts.push({normal:normal.map(v=>v/len),distance:distance/len,kerf})
  step(phase,title,{cut:cuts.length-1,...detail})
 }
 const strip=sawMarks(bin).find(s=>s.id===p.strip)
 const ranges=[[-x,bin.boardW-x],[-y,bin.boardH-y]]
 step('Stock','Locate '+p.id+' on the '+(bin.lumber?'board':'sheet'),{kind:'stock'})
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
   const axis=k?'near':'left'
   const offset=(k?y:x)+v
   cut('Stock',operation+' · '+(side?'keep the '+(k?'near':'left')+' side':'keep the '+(k?'far':'right')+' side'),n,sign*v,
    {kind:'separate',axis,offset,line,start:side?(k?y:x):0,span:side?span:hi,strip:!!side&&k===a&&span===strip.width})
  }
  ranges[k]=endpoints
 }
 isolate(a,strip.width)
 isolate(b,b?h:w)
 if(strip.width-(a?h:w)>1e-5)isolate(a,a?h:w)
 step('Layout','Check the rough blank',{kind:'blank'})
 step('Layout','Register the marker',{kind:'register'})
 step('Layout','Transfer the six corners',{kind:'transfer'})
 step('Layout','Join the marks',{kind:'rule'})
 // Two parallel flats first, then the four corners in pairs. The remaining
 // square edge is never assumed to exist after its corner has been cut.
 const edges=outline.map(([[x,y],[u,v]],i)=>{
  const len=Math.hypot(u-x,v-y)
  const nx=(y-v)/len,ny=(u-x)/len
  return {nx,ny,c:nx*x+ny*y,i,len,line:[[x,y,t],[u,v,t]],mx:(x+u)/2,my:(y+v)/2}
 })
 const flats=edges.filter(e=>Math.abs(e.nx)<1e-6).sort((u,v)=>u.my-v.my)
 const corners=edges.filter(e=>!flats.includes(e)).sort((u,v)=>Math.abs(u.mx-v.mx)<1e-5?u.my-v.my:u.mx-v.mx)
 if(flats.length!==2||corners.length!==4)throw Error('This cap needs a different cutting sequence.')
 for(const [j,e] of [...flats,...corners].entries()){
  const where=(j<2?'':(e.mx<w/2?'left ':'right '))+(e.my<h/2?'near':'far')
  cut('Outline',j<2?'Trim the '+where+' flat':'Remove the '+where+' corner',[e.nx,e.ny,0],e.c,
   {kind:'outline',line:e.line,edge:e.i,sloped:j>=2,number:j+1})
 }
 const miter=lid(d)==='miter',bevel=lid(d)==='overlay'&&d.bevel_enabled&&d.bevel_width>0
 if(miter||bevel){
  const phase=miter?'Miter':'Bevel'
  step(phase,miter?'Inspect the underside':'Check the outside face',{kind:'inspect',miter})
  for(const e of edges){
   // miter: distance inwards >= t-z. Top bevel: distance inwards
   // >= width/height * (z-(t-height)). Preserve the long point.
   const slope=miter?1:-d.bevel_width/d.bevel_height
   const z=miter?t:t-d.bevel_height
   cut(phase,phase+' edge '+(e.i+1)+' of '+edges.length,[e.nx,e.ny,slope],e.c+slope*z,
    {kind:'profile',edge:e.i,miter,line:e.line.map(([x,y])=>[x,y,z])})
  }
 }
 const numbered=!!(openBack(d)&&d.numbers)
 if(numbered)step('Finish','Recess the tile number',{kind:'mark'})
 step('Finish','Finished cap · '+p.id,{kind:'finished'})
 return {cuts,steps,marks,inset,numbered,miter,bevel,edge:edges[0].len}
}

function meshInFrame(mesh,transform){
 const {triVerts,vertProperties:v,numProp}=mesh,positions=new Float32Array(v.length/numProp*3)
 for(let i=0;i<v.length;i+=numProp)positions.set(transform(v[i],v[i+1],v[i+2]),i/numProp*3)
 return {triVerts,vertProperties:positions}
}

export function makeCapReview(build,d,job,plan,inch){
 if(!plan||plan.cnc)throw Error('Choose saw-cut panels for the cap preview.')
 const group=job.list.tiles.find(({t})=>t.n===6&&!t.joints)
 if(!group)throw Error('Add a regular hexagon for the cap preview.')
 const id=group.panels[0].id
 const bin=plan.bins.find(b=>b.items.some(p=>p.id===id))
 const p=bin.items.find(p=>p.id===id)
 const ops=capOperations(d,bin,p,plan.gap,inch)
 const {x,y,w,h,stock:t,origin,c,s,z}=p
 const delta=[ops.inset-origin[0],ops.inset-origin[1],-z]
 function capMesh(numbers){
  const pieces=[]
  build({...d,numbers},group.t,pieces,false,group)
  return pieces.find(piece=>piece.name==='cap').mesh
 }
 const reference=capMesh(false)
 const {states,mismatch}=build.sawSequence([bin.boardW,bin.boardH,t],[-x,-y,0],ops.cuts,reference,{angle:p.degrees,delta})
 const final=meshInFrame(ops.numbered?capMesh(true):reference,(a,b,v)=>[a*c-b*s+delta[0],a*s+b*c+delta[1],v-z])
 const patterns=patternsFor(d,job,inch)
 const pattern=patterns.findIndex(g=>g.ids.includes(id))
 if(pattern<0)throw Error('No matching cap pattern for '+id+'.')
 const code='P'+String(pattern+1).padStart(3,'0')
 const {list}=shopPlan({...d,inch},job,patterns,plan)
 const spec=list.find(j=>j.type==='cap'&&j.refs.includes(code))
 let marker=null
 if(spec){
  if(!ops.marks.every(([x,y])=>spec.targets.some(([u,v])=>Math.hypot(u-x,v-y)<1e-4)))throw Error('Check the corner pattern against the cap.')
  const mesh=build.aid(spec)
  // Reverse the bed rotation, then flip about Y to seat the lips on the stock.
  const seated=meshInFrame(mesh,(a,b,v)=>[spec.rotate?-b:-a,spec.rotate?-a:b,t+spec.height-v])
  marker={seated,file:binary(mesh),id:spec.id,dashes:spec.dashes,open:!!spec.window}
 }else{
  const register=ops.steps.find(s=>s.kind==='register')
  register.title='Use the paper pattern'
 }
 const board={w:bin.boardW,h:bin.boardH,number:bin.number,lumber:bin.lumber,
  map:bin.items.map(({x,y,w,h,id})=>({x,y,w,h,id}))}
 return {...ops,board,id,code,states,mismatch,marker,final,kerf:plan.gap,
  blank:{x,y,w,h,t,strip:p.strip,netW:p.netW,netH:p.netH},tile:p.tile}
}
