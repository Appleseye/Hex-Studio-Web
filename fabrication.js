export const methods={print:'3D PRINT',cnc:'SOLID STOCK',panel:'PANEL CONSTRUCTION'}
export const base=9
export const backing=Object.freeze({width:12,height:10})
// Error codes identify the physical constraint independently of the displayed text.
function problem(code,message){
 return Object.assign(new Error(message),{code})
}
export const openBack=d=>d.method==="panel"&&d.plate===false
export const lid=d=>d.method==='panel'?d.lid||'overlay':'overlay'
// All three open-rim profiles share one slot setup.
export const rimJoin=join=>['u','flat','auto'].includes(join)
export const uKey=d=>d?.method==='panel'&&d.plate===false&&rimJoin(d.join)
// Pick the shop grid from the actual wall stock or the saved override.
// Display units are independent, including when reprinting a drawing.
const inchBits=[2,3,4,5,6,7,8,10,12,14,16].map(n=>n*25.4/16)
const metricBits=[3,4,5,6,8,9,10,12,14,15,16,18,20,22,24]
export const inchKeys=d=>d.slotFit==='inch'||d.slotFit!=='metric'&&Math.abs(d.thickness*64/25.4-Math.round(d.thickness*64/25.4))<1e-5
// Prefer simple stops. Finer ticks and finally the exact dimension preserve
// the minimum section on shallow parts without cutting into the cap.
function stop(target,lo,hi,step,down=false){
 for(const pitch of [step,step/2,step/4,step/8]){
  const first=Math.ceil((lo-1e-7)/pitch),last=Math.floor((hi+1e-7)/pitch)
  if(first<=last){
   const value=pitch*(down?last:Math.max(first,Math.min(last,Math.round(target/pitch))))
   // Avoid losing a large share of the engagement on small keys.
   if(!down||value>=.8*target||pitch===step/8)return value
  }
 }
 return Math.min(hi,Math.max(lo,target))
}
// Keep one slot setup per kit and leave 1 mm below the lowest connected cap.
export function fitFork(d,parts,edges){
 if(!uKey(d))return d
 const limit=parts.reduce((h,t)=>t.sides.length?Math.min(h,t.h):h,Infinity)-capSize(d)-1
 const fit={...d,forkLimit:limit,prongRoom:undefined,flatProfile:false}
 if(!edges)return fit
 const crowded=new Set()
 // A crowded ring gets flat keys all around. Each seam is assigned once,
 // including the matching slot on its neighbor. No dependency on tile IDs.
 if(d.join==='auto')for(const t of parts){
  try{checkSupports(t,d.thickness,{...fit,join:'u',flatSides:null})}
  catch{crowded.add(t.i)}
 }
 const flatSides=parts.map(()=>new Set()),links=parts.map(()=>[])
 const slots=parts.map(t=>seatLocations(t,d.thickness))
 const plan=edges.map(([i,j,s],k)=>{
  const t=parts[i],b=parts[j],a=slots[i][t.sides.indexOf(s)]
  const other=slots[j].find(p=>Math.hypot(t.x+a.x-b.x-p.x,t.y+a.y-b.y-p.y)<1e-4)
  if(!other)throw Error('Cannot pair the two wall slots.')
  const flat=d.join==='flat'||crowded.has(i)||crowded.has(j)
  if(flat){flatSides[i].add(a.side);flatSides[j].add(other.side)}
  links[i].push([j,k]);links[j].push([i,k])
  return {id:'K'+(k+1),i,j,a,b:other,flat,bridge:false}
 })
 // Removing a bridge disconnects the graph. This says nothing about strength.
 const seen=[],low=[]
 let clock=0
 function visit(i,parent){
  low[i]=seen[i]=++clock
  for(const [j,k] of links[i]){
   if(k===parent)continue
   if(!seen[j]){
    visit(j,k)
    plan[k].bridge=low[j]>seen[i]
    low[i]=Math.min(low[i],low[j])
   }else low[i]=Math.min(low[i],seen[j])
  }
 }
 for(const t of parts)if(!seen[t.i])visit(t.i,-1)
 // Give a lone link first claim on scarce interior space. It may fit
 // once the adjacent seams have been assigned flat keys.
 if(d.join==='auto')for(const p of plan){
  if(!p.flat||!p.bridge)continue
  flatSides[p.i].delete(p.a.side);flatSides[p.j].delete(p.b.side)
  try{
   const trial={...fit,flatSides}
   checkSupports(parts[p.i],d.thickness,trial)
   checkSupports(parts[p.j],d.thickness,trial)
   p.flat=false
  }catch{
   flatSides[p.i].add(p.a.side);flatSides[p.j].add(p.b.side)
  }
 }
 const u=plan.filter(p=>!p.flat)
 const prongRoom=u.reduce((h,p)=>Math.min(h,parts[p.i].h,parts[p.j].h),Infinity)-capSize(d)-1
 return {...fit,flatSides,plan,uCount:u.length,flatCount:plan.length-u.length,prongRoom}
}
export const forKey=(d,flat)=>flat?{...d,flatProfile:true}:d
export const keySummary=d=>[d.uCount&&d.uCount+' U-key'+(d.uCount===1?'':'s'),d.flatCount&&d.flatCount+' flat key'+(d.flatCount===1?'':'s')].filter(Boolean).join(' + ')
// T-bones relieve the closed end only. Keep the two walls and both U legs
// full width. Each semicircle has a little room for cutter compensation.
export function slotProfile(left,f){
 const {depth:y,slot:w,relief:r}=f,x=left+w
 return [[left,0],...(r?[[left,y,-1],[left+2*r,y],[x-2*r,y,-1]]:[[left,y]]),[x,y],[x,0]]
}
export function keyProfile(f){
 if(!f.relief||!f.gap)return f.outline
 const notch=slotProfile(-f.gap/2,{slot:f.gap,depth:f.prong,relief:f.relief})
 return [...f.outline.slice(0,3),...notch.map(([x,y,b])=>[-x,f.height-y,b||0]),f.outline.at(-1)]
}
export function fork(d){
 const w=d.thickness,round=x=>+x.toFixed(8)
 const keyStock=d.keyStock==='six'?6:typeof d.keyStock==='number'?d.keyStock:w
 const inch=inchKeys(d),loose=d.slotFit==='stock'
 const leg=Math.min(w,keyStock),gap=round(2*w+(loose ? .2 : 0)),width=round(gap+2*leg)
 // Alignment only. These proportions are shop defaults, not strength ratings.
 // In shallow boxes share the usable height between bridge and engagement.
 const minWeb=Math.max(Math.min(3,w),.4*w)
 const minLeg=Math.max(Math.min(3,leg),.4*leg)
 const room=Math.max(minWeb+minLeg,d.forkLimit??Infinity)
 const target=Math.min(1.5*w,room/2)
 const web=round(loose?Math.max(minWeb,Math.min(room-minLeg,room>=3*w?1.5*w:Math.floor(room+1e-7)/2)):
  stop(target,minWeb,Math.min(room-minLeg,1.5*w),inch?25.4/16:1))
 const available=Math.min((Number.isFinite(d.prongRoom)?Math.max(room,d.prongRoom):room)-web,3*leg)
 const prong=round(loose?available:stop(available,minLeg,available,inch?25.4/8:1,true))
 const height=round(web+prong)
 const minHeight=round(capSize(d)+1+minWeb+minLeg)
 // A cutter can match the stock exactly or leave a small allowance.
 // Never choose a narrower slot to force a measured board onto the grid.
 const bits=inch?inchBits:metricBits
 const match=bits.find(b=>b>=keyStock-1e-8&&b<=keyStock+.4+1e-8)
 const slot=Math.max(keyStock,round(loose?keyStock+.2:match??keyStock))
 const depth=round(web+(loose ? .1 : 0)),a=width/2,b=gap/2
 const matched=d.sheetMode==='cnc'?Math.abs((d.bit??6.35)-slot)<1e-6:bits.some(b=>Math.abs(b-slot)<1e-6)
 const common={w,leg,keyStock,web,slot,depth,clearance:round(slot-keyStock),matched}
 if(uKey(d)&&d.sheetMode==='cnc'){
  // Leave a land between both reliefs, at least 2/3 of the bridge, and
  // half a millimeter under the shortest cap. Same tool for the entire kit.
  const limit=Math.min(slot*.44,gap*.44,web*.63,((d.forkLimit??Infinity)+.5-depth)/.525)
  const tools=inch?[3.175,2.38125,1.5875]:[3,2,1.5]
  common.detailBit=[Math.min(d.bit??6.35,tools[0]),...tools].find(v=>v<=limit+1e-7&&v<=(d.bit??6.35))||0
  common.relief=common.detailBit*.525
 }
 if(d.flatProfile)return {...common,minHeight:round(capSize(d)+1+web),gap:0,width:round(2*w),height:web,prong:0,outline:[[-w,0],[w,0],[w,web],[-w,web]]}
 return {...common,minHeight,gap,width,height,prong,outline:[[-a,0],[a,0],[a,height],[b,height],[b,web],[-b,web],[-b,height],[-a,height]]}
}
export const straight=d=>d?.method==='panel'&&d.join==='straight'
// A 45° joint meets both inner faces only when cap and wall stock match.
export const capSize=d=>lid(d)!=='miter'&&typeof d.capStock==='number'?d.capStock:d.thickness??3
// The bevel is a scaled copy about the seed. Measure normal to each edge.
export function bevelWidths(d,t){
 return t.points.map(([x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return d.bevel_enabled?2*(t.face?.bevel?.width??d.bevel_width)*Math.abs(x*v-y*u)/(t.flat*Math.hypot(x-u,y-v)):0
 })
}
export const bevelConflict=d=>d.method==='panel'&&lid(d)==='overlay'&&d.bevel_enabled&&d.bevel_width>0&&d.bevel_height>=capSize(d)
export const blockDepth=w=>w>=11?0:Math.max(4,11-w)
// Shared by the mesh and the clearance checks, in tile-local XY.
export function markRects(t){
 if(t.printMark===null)return []
 const {x:dx=0,y:dy=0,size=t.resolvedKey===8?'compact':'standard'}=t.printMark??{}
 // Shrink the counters, not just the line weight. Even the smallest
 // stencil leaves a 0.46 mm line, counter, digit gap and underline gap.
 const condensed=size==='small'||size==='micro'
 const step=size==='small'?.69:.46
 const digits=String(t.i+1),out=[[0,5.2,4,.6]]
 if(condensed)out[0]=[0,2*step+.92,2*step+.46,.46]
 for(let i=0;i<digits.length;i++){
  const cx=(i-(digits.length-1)/2)*(condensed?2*step+.92:7)
  const segments=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg'][digits[i]]
  for(const ch of segments){
   const [x,y,w,h]={a:[0,-3.5,5,1],b:[2,-1.75,1,3.6],c:[2,1.75,1,3.6],d:[0,3.5,5,1],e:[-2,1.75,1,3.6],f:[-2,-1.75,1,3.6],g:[0,0,5,1]}[ch]
   if(condensed)out.push(w===1?[cx+Math.sign(x)*step,Math.sign(y)*step,.46,2*step+.08]:[cx,y/3.5*2*step,2*step+.46,.46])
   else out.push([cx+x,y,w,h])
  }
 }
 if(size==='compact'){
  const [cx,cy]=t.printMark?[dx,dy]:t.markCenter||[0,0]
  return out.map(([x,y,w,h])=>[x*.56+cx,y*.6+cy,w*.56,Math.max(.5,h*.6)])
 }
 return dx||dy?out.map(([x,y,w,h])=>[x+dx,y+dy,w,h]):out
}
export function marksInside(t,outline,inset=0){
 const rects=markRects(t)
 return outline.every(([x,y],i)=>{
  const [u,v]=outline[(i+1)%outline.length],dx=u-x,dy=v-y
  const edge=inset*Math.hypot(dx,dy)
  return rects.every(([a,b,w,h])=>dx*(b-y)-dy*(a-x)>edge+(Math.abs(dy)*w+Math.abs(dx)*h)/2+1e-6)
 })
}
export function wallSet(t,d){
 if(bevelConflict(d))throw problem('bevel','Bevel height must be less than cap thickness. Reduce the bevel or use thicker stock.')
 const top=capSize(d)
 const walls=panels(t,d.thickness,d.plate,lid(d)==='overlay'?top:0)
 if(openBack(d)&&d.numbers&&!marksInside(t,walls.map(s=>s.inner)))throw problem('marks','Tile '+(t.i+1)+' lacks room for its underside number. Enlarge tile or disable numbers.')
 const inside=t.h-(openBack(d)?0:base)-top
 // Reserve backing-block height only where an actual block is required.
 const block=openBack(d)&&!uKey(d)&&t.sides.length&&blockDepth(d.thickness)>0
 const pocket=openBack(d)&&!uKey(d)&&t.sides.length>0
 if(inside<=0||block&&inside<backing.height||pocket&&inside<=6.2)throw problem('low','Tile '+(t.i+1)+' needs more height for the cap or backing block.')
 return walls
}
export function stockVolume(t){
 return Math.abs(t.points.reduce((s,[x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return s+x*v-y*u
 },0))*t.h/2
}
export function panels(t,thickness,plate=true,top=thickness){
 if(!Number.isFinite(thickness)||thickness<1||thickness>24)throw problem('short','Use 1 to 24 mm side stock.')
 const p=t.points
 const corners=p.map(([x,y],i)=>{
  const [a,b]=p[(i+t.n-1)%t.n],[c,d]=p[(i+1)%t.n]
  const prev=Math.hypot(a-x,b-y),next=Math.hypot(c-x,d-y)
  const turn=Math.atan2(Math.abs((x-a)*(d-y)-(y-b)*(c-x)),(x-a)*(c-x)+(y-b)*(d-y))/2
  const trim=thickness*Math.tan(turn)
  return {length:next,angle:turn*180/Math.PI,trim,inner:[x+((c-x)*trim-(d-y)*thickness)/next,y+((d-y)*trim+(c-x)*thickness)/next]}
 })
 return corners.map(({length,angle,trim,inner},i)=>{
  const end=corners[(i+1)%t.n],short=length-trim-end.trim
  if(short<.1)throw problem('short','Tile '+(t.i+1)+' has a short edge. Reduce side thickness or change the layout.')
  return {length,short,inner,left:angle,right:end.angle,h:t.h-(plate?base:0)-top,profile:[[0,0],[length,0],[length-end.trim,thickness],[trim,thickness]]}
 })
}

// Leave at least 11 mm of seat stock and avoid slivers below 4 mm.
export function seatLocations(t,thickness,u=false,slot=thickness+.2,leg=thickness){
 const out=[]
 for(const [i,s] of t.sides.entries()){
  const j=t.joints?.[i]
  const angle=j?.angle??(t.start+360*s/t.n),r=angle*Math.PI/180
  const nx=Math.cos(r),ny=Math.sin(r)
  const x=j?.x??nx*t.flat/2,y=j?.y??ny*t.flat/2
  const at=(depth,w)=>[x-depth*nx-w*ny,y-depth*ny+w*nx]
  const half=u?slot/2:backing.width/2,end=u?thickness+leg+.2:thickness+blockDepth(thickness)
  const corners=[at(thickness,-half),at(thickness,half),at(end,half),at(end,-half)]
  const side=t.points.findIndex(([a,b],i)=>{
   const [u,v]=t.points[(i+1)%t.n]
   return Math.abs((a-x)*nx+(b-y)*ny)<1e-5&&Math.abs((u-x)*nx+(v-y)*ny)<1e-5
  })
  if(side<0)throw Error('Cannot locate support edge')
  const [a,b]=t.points[side]
  out.push({side,x,y,angle,corners,offset:Math.hypot(a-x,b-y)})
 }
 return out
}
export const supports=(t,w)=>blockDepth(w)?seatLocations(t,w):[]
export function checkSupports(t,thickness,d){
 const u=uKey(d)
 const f=u?fork(d):null
 const flat=d?.flatSides?.[t.i]
 const height=u&&(flat?.size===t.sides.length||d.join==='flat'?f.web:f.height)
 if(u&&t.sides.length&&t.h-capSize(d)+1e-5<height+1)throw problem('low','Tile '+(t.i+1)+' needs at least '+ +(height+capSize(d)+1).toFixed(5)+' mm height.')
 let walls
 const blocks=u?seatLocations(t,thickness,true,f.slot,f.leg).filter(p=>{
  if(d.join!=='flat'&&!flat?.has(p.side))return true
  // Even without a prong the full through-slot must stay within both miters.
  walls??=panels(t,thickness,false)
  const wall=walls[p.side]
  if(p.offset-f.slot/2<=wall.profile[3][0]||p.offset+f.slot/2>=wall.profile[2][0])throw problem('blocked','Tile '+(t.i+1)+' slot reaches a miter. Choose thinner key stock.')
  return false
 }):supports(t,thickness)
 const fail=()=>{throw problem('blocked','Tile '+(t.i+1)+' lacks space for a joint. Use a bottom plate or enlarge the tile.')}
 for(const [i,{corners,side}] of blocks.entries()){
  t.points.forEach(([a,b],j)=>{
   if(j===side)return
   const [u,v]=t.points[(j+1)%t.n]
   if(corners.some(([x,y])=>((u-a)*(y-b)-(v-b)*(x-a))/Math.hypot(u-a,v-b)<thickness-1e-5))fail()
  })
  for(const other of blocks.slice(0,i)){
   const separated=[corners,other.corners].some(poly=>poly.some(([a,b],j)=>{
    const [u,v]=poly[(j+1)%4]
    const project=([x,y])=>x*(v-b)-y*(u-a)
    return Math.max(...corners.map(project))<=Math.min(...other.corners.map(project))+1e-6
   }))
   if(!separated)fail()
  }
 }
 return u?[]:blocks
}
export const panelID=(tile,side)=>'T'+String(tile).padStart(2,'0')+'-S'+String(side).padStart(2,'0')
