import {patternViews,navy as ink,accent as rust,pale} from './partViews.js'
import {fitFork,forKey} from './fabrication.js'
import {sheetFrame} from './drawings.js'
import {bodyGroups,cutFrame} from './groups.js'
import {drawingPDF} from './pdf.js'
import {keyPart,partsForCAM} from './cam.js'
import {samplePath,keyDepth} from './joints.js'
import {openBack,lid,uKey,straight,blockDepth,backing} from './fabrication.js'
import {stockSize,paperInches,sawInches} from './units.js'
import {vertical} from './wood.js'

const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
const angle=v=>+v.toFixed(2)
const round=v=>+v.toFixed(6)
const teal='#007a77'
const label=(x,y,s,h=3.2,color=ink)=>'<text font-family="Helvetica" font-weight="'+(h>=4?'bold':'normal')+'" x="'+x+'" y="'+y+'" font-size="'+Math.min(h, (203-x)/(.61*Math.max(1,String(s).length)))+'" fill="'+color+'">'+s+'</text>'
const line=(x,y,a,b,c=ink)=>'<path d="M'+x+' '+y+'L'+a+' '+b+'" stroke="'+c+'" stroke-width=".18" fill="none"/>'
const cross=(x,y)=>line(x-3,y,x+3,y,rust)+line(x,y-3,x,y+3,rust)
const code=n=>'P'+String(n).padStart(3,'0')
const shape=(p,c=ink)=>'<polygon points="'+p.map(([x,y])=>[round(x),round(y)].join(',')).join(' ')+'" stroke="'+c+'" stroke-width=".2" fill="none"/>'

// Outside face up, cap edge up. A wall's flat template and saw setup
// must both match before two instances can share a pattern.
export function patternsFor(d,{parts,edges,list,joint},inch=false){
 // Standalone templates may receive the original design before the
 // worker has applied the selected size for an automatic solid-stock key.
 d=fitFork(d.method==='cnc'&&joint?.id?{...d,resolvedKey:joint.id}:d,parts,edges)
 const groups=new Map()
 function add(id,kind,stock,outline,note,detail=[],setup=[],view={}){
  const signature=JSON.stringify([kind,stock,outline,detail,setup],(_,v)=>typeof v==='number'?round(v):v)
  if(!groups.has(signature))groups.set(signature,{setup,kind,stock,outline,note,detail,...view,ids:[]})
  groups.get(signature).ids.push(id)
 }
 const open=openBack(d),u=uKey(d)
 let rim
 if(d.method==='cnc'){
  // Use the very same rotation as view 02. Work underside up, so Y flips.
  for(const {part:t,copies} of bodyGroups(parts)){
   const {rotate}=sheetFrame(t)
   const flip=p=>p.map(rotate).map(([x,y])=>[x,-y])
   const [body]=partsForCAM({...d,numbers:false},t,null,list?.tiles[t.i])
   const detail=body.pockets.map(p=>flip(samplePath(p.path,Math.PI/80)))
   const note='Underside up as in view 02 / '+(detail.length?'green pockets '+stockSize(keyDepth(d),inch)+' deep':'no pockets')+(d.numbers?' / see drawing for ID orientation':'')
   for(const {id} of copies)add('T'+id,'Solid blank',t.h,flip(body.path),note,detail)
  }
 }else for(const t of parts){
  const id=t.i+1,{rotate}=cutFrame(t)
  for(const p of partsForCAM({...d,numbers:false},t,null,list?.tiles[t.i])){
   if(p.wall){
    const {length:w,h,left,right}=p.wall
    const face=rect(w,h)
    if(p.slotFace)face.splice(1,0,...samplePath(p.slotFace))
    const grain=vertical(d,t.i)?'up':'across'
    const seat=p.pockets?.[0]
    const note='Outside up / cap at top / grain '+grain+' / ends L '+angle(left)+' R '+angle(right)+' deg from square'+(p.drop?' / top 45 deg':'')
    const detail=[]
    if(seat){
     const x=seat.seat.offset
     detail.push([[x-.08,0],[x+.08,0],[x+.08,5],[x-.08,5]])
     if(!rim){
      // Map the half pocket to local transverse and inward coordinates.
      const {angle,x:a,y:b}=seat.seat,r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
      rim=samplePath(seat.path).map(([x,y])=>[-s*(x-a)+c*(y-b),-c*(x-a)-s*(y-b)])
     }
    }
    add(p.name,p.slotFace?'Slotted wall':seat?'Wall with seat':'Plain wall',d.thickness,face,note,detail,[left,right,grain,seat?.seat.offset,p.drop])
   }else if(p.name==='cap'){
    add('C'+id,'Cap',p.h,p.path.map(rotate),lid(d)==='miter'?'Outside up / 45 deg all around / keep outside long':p.face?'Outside up / green shows bevel limit':'Outside up / '+lid(d)+' / square edges',p.face?[p.face.map(rotate)]:[],[],{back:p.bottom?.map(rotate),bevel:p.bevel})
   }else if(p.name==='base'){
    const flip=poly=>poly.map(rotate).map(([x,y])=>[x,-y])
    add('B'+id,'Base',p.h,flip(p.path),'Underside up / '+(p.pockets.length?'green pockets '+stockSize(keyDepth(d),inch)+' deep':'no pockets'),p.pockets.map(q=>flip(samplePath(q.path))))
   }else{
    add('P'+id+'-'+(p.pockets[0].seat.side+1),'Backing block',blockDepth(d.thickness),rect(backing.width,backing.height),stockSize(backing.width,inch)+' across rim / bond flush inside before cutting pocket')
   }
  }
 }
 if(rim&&open&&!u){
  for(let i=1;i<=2*edges.length;i++)add('Seat '+i,'Rim pocket guide',null,rim,'Underside up / align flat mouth with outer rim at green mark / depth '+stockSize(keyDepth(d),inch))
 }
 const key=keyPart(d)
 for(let i=1;i<=edges.length;i++){
  const flat=u&&d.plan[i-1].flat
  const part=flat?keyPart(forKey(d,true)):key
  add('K'+i,flat?'Flat key':u?'U-key':straight(d)?'Straight key':'Butterfly key',part.h,samplePath(part.path),flat?'Center across both walls. Glue flush at the rim.':'Test one joint on scrap before cutting the batch.')
 }
 // Group all wall operations together, using the finished outside height.
 const kind=g=>g.setup.length?'Wall':g.kind
 return [...groups.values()].sort((a,b)=>kind(a).localeCompare(kind(b))||
  (a.setup.length&&b.setup.length?round(a.outline.at(-1)[1])-round(b.outline.at(-1)[1])||
   round(a.outline.at(-2)[0])-round(b.outline.at(-2)[0])||a.setup[2].localeCompare(b.setup[2])||a.kind.localeCompare(b.kind)||
   angle(a.setup[0])-angle(b.setup[0])||angle(a.setup[1])-angle(b.setup[1]):0))
}

const heading=(title,tag)=>label(14,17,tag,3.1,rust)+label(14,26,title,5)+line(14,30,202,30)
const footer=inch=>label(14,253,'Print at 100% / Actual size. Turn off Fit. Check both axes before tracing.',3)+
 label(14,261,'Black = finished outline. Keep kerf on waste side. Green = guide only.',3)+
 line(171,264,196.4,264)+line(171,263,171,265)+line(196.4,263,196.4,265)+label(175,261,inch?'1 inch':'25.4 mm',3)+
 line(201,238.6,201,264)+line(200,238.6,202,238.6)+line(200,264,202,264)+label(176,237,inch?'1 inch':'25.4 mm',3)
const dx=170,dy=178
function layout(g){
 const xs=g.outline.map(p=>p[0]),ys=g.outline.map(p=>p[1])
 const l=Math.min(...xs),b=Math.min(...ys),w=Math.max(...xs)-l,h=Math.max(...ys)-b
 const nx=Math.max(1,Math.ceil((w-1e-6)/dx)),ny=Math.max(1,Math.ceil((h-1e-6)/dy))
 return {l,b,w,h,nx,ny}
}
// Keep each target clear of its neighbors and the registration margin.
export function paperCopies(g,w,h){
 if(!g.stock||w>dx||h>dy)return [[0,0]]
 const cols=Math.max(1,Math.floor((dx+10)/(w+10))),rows=Math.max(1,Math.floor((dy+10)/(h+10)))
 const n=Math.min(g.ids.length,cols*rows),used=Math.ceil(n/cols)
 return Array.from({length:n},(_,i)=>{
  const r=Math.floor(i/cols),count=Math.min(cols,n-r*cols)
  return [(i%cols-(count-1)/2)*(w+10),(r-(used-1)/2)*(h+10)]
 })
}
function registration(g){
 const p=g.outline
 if(!g.stock||g.kind==='Butterfly key')return ''
 let art=''
 p.forEach(([x,y],i)=>{
  const dist=Math.min(...[-1,1].map(k=>{const [u,v]=p[(i+k+p.length)%p.length];return Math.hypot(u-x,v-y)}))
  const a=Math.min(1.55,dist*.27)
  if(a<.5)return
  for(const sign of [-1,1])art+=line(x+sign*.32,y,x+sign*a,y,rust)+line(x,y+sign*.32,x,y+sign*a,rust)
 })
 if(g.kind==='Slotted wall'){
  const x=(p[1][0]+p.at(-4)[0])/2
  for(let y=-3;y<p[2][1]+2;y+=2)art+=line(x,y,x,y+1,teal)
 }
 return art
}
function transferPage(inch){
 let page=heading('From paper to stock','Hex Studio   /   LETTER   /   Transfer methods')
 const steps=[
  ['Punch the corners','Tape the pattern flat. Prick the black vertices with an awl.','Lift the sheet and connect the marks. Green lines are references.'],
  ['Trace the outline','For curves, cut out the paper and trace its perimeter.','Alternatively, fix the paper to the blank with removable adhesive.'],
  ['Repeat a pattern','Use a fresh outline when the corners wear. Make is the total quantity.','Keep the stock orientation consistent across the batch.'],
  ['Check the first part','Compare the outside face with the full-size outline.','Check slots and bevels against the profile drawing.']
 ]
 steps.forEach(([title,a,b],i)=>{
  const y=60+i*46
  page+=label(14,y,'0'+(i+1),4,rust)+label(28,y,title,5)+label(28,y+9,a,3.6)+label(28,y+16,b,3.6)+line(14,y+28,202,y+28,pale)
 })
 return page+label(14,238,'Print only the pages you need. Use the page ranges in the index.',3.3,rust)+footer(inch)
}
// Resolve the page numbers without generating a PDF for every part lookup.
export function templateIndex(groups){
 // Wrap the placement list inside the printed index, including large repeat runs.
 const indexRows=[]
 for(const [i,g] of groups.entries()){
  const ids=g.ids.length>1&&g.ids.every((id,j)=>id==='K'+(j+1))?['K1 through K'+g.ids.length]:g.ids
  let line=''
  for(const id of ids){
   if(line.length+id.length>46){indexRows.push({i,ids:line});line=''}
   line+=line?' '+id:id
  }
  indexRows.push({i,ids:line})
 }
 const per=23,indexCount=Math.ceil(indexRows.length/per),count=indexCount+1
 let first=count+1
 const ranges=groups.map(g=>{
  const {nx,ny}=layout(g)
  const start=first
  first+=nx*ny
  return [start,first-1]
 })
 return {indexRows,per,indexCount,count,ranges}
}
export function templates(d,data,inch,stem){
 const groups=patternsFor(d,data,inch)
 const pages=[],rows=['pattern,kind,quantity,first_page,last_page,part_ids']
 const {indexRows,per,indexCount,count,ranges}=templateIndex(groups)
 const name=(stem||'Hex Studio').replace(/[^a-zA-Z0-9 _-]/g,'-').slice(0,48)
 for(const [i,g] of groups.entries()){
  const {l,b,w,h,nx,ny}=layout(g),multi=nx*ny>1
  const [first,last]=ranges[i]
  g.range=first===last?String(first):first+'-'+last
  rows.push([code(i+1),g.kind,g.ids.length,first,last,g.ids.join(' ')].join(','))
  const stock=g.stock?'Stock '+stockSize(g.stock,inch):'Transfer only'
  const opts={...d,inch}
  const fit=g.kind.includes('key')||!g.stock||g.kind==='Backing block'
  const size=[w,h].map(n=>inch?paperInches(opts,n,fit):+n.toFixed(4)).join(' x ')+(inch?' in':' mm')
  const views=patternViews(g)
  const copies=paperCopies(g,w,h)
  const punch=g.stock&&g.kind!=='Butterfly key'
  const art=shape(g.outline)+g.detail.map(p=>shape(p,teal)).join('')+registration(g)
  const grain=d.method==='panel'&&g.stock?(g.setup[2]==='up'?'vertical':'horizontal'):null
  const direction=grain?label(14,249.5,'Grain runs '+grain+'ly on this page.',2.8,rust)+(grain==='vertical'?
   line(71,251,71,246,rust)+line(71,246,70,247.5,rust)+line(71,246,72,247.5,rust):
   line(68,248,76,248,rust)+line(76,248,74,247,rust)+line(76,248,74,249,rust)):''
  for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
   const x=23+(nx*dx-w)/2-l-col*dx,y=53+(ny*dy+h)/2+b-row*dy
   const title=code(i+1)+'   '+g.kind+'   /   '+(g.stock?'Make ':'Use ')+g.ids.length
   const info=stock+'   /   '+size+'   /   '+(g.ids.length<=4?g.ids.join('  '):'See pattern index for IDs')
   const tag=name+'   /   LETTER 1:1   /   Page '+(count+pages.length+1)
   const block=(y,s,max,color=ink)=>label(14,y,s,Math.min(max,128/(.61*s.length)),color)
   const hint=!g.stock?'Transfer the pocket outline only. See the drawing for depth.':punch?'Prick the black corners with an awl. Connect the marks.':'Trace the black outline.'
   pages.push(block(14,tag,3.1,rust)+block(21.5,title,5.2)+
    block(28,info,3.4)+block(34,multi?'Row '+(row+1)+' of '+ny+'   /   Column '+(col+1)+' of '+nx+'   /   Match crosses':g.stock?'1:1   /   '+copies.length+' on sheet   /   Small views for reference only':'1:1 guide   /   Reduced view at right',3,rust)+
    line(14,37,142,37,pale)+(g.stock?line(175.5,11,175.5,45,pale)+line(149,28,202,28,pale):'')+
    views+block(42.5,g.note,3.1)+
    '<g data-clip="17 47 182 190">'+copies.map(([a,b])=>'<g transform="translate('+(x+a)+' '+(y+b)+') scale(1 -1)">'+art+'</g>').join('')+'</g>'+
    (multi?[23,193].map(X=>[53,142,231].map(Y=>cross(X,Y)).join('')).join('')+cross(108,53)+cross(108,231):'')+
    label(14,245,multi?'Overlap matching crosses. '+hint:hint,3,rust)+direction+footer(inch))
  }
 }
 const index=[]
 for(let i=0;i<indexCount;i++){
  let page=heading('Pattern index   /   '+groups.length+' patterns',name+'   /   US LETTER   /   Index '+(i+1)+' of '+indexCount)+
   label(14,38,'Print only the page ranges you need. Reuse each pattern for the quantity shown.')+
   label(14,45,sawInches({...d,inch})?'~ marks the nearest 1/16 inch. Use the full-size outlines for fit.':'Use the outlines for fit. Check angles in the build guide.')+
   ['ID','PATTERN','QTY','PAGES','PART IDS'].map((v,j)=>label([14,28,74,88,108][j],53,v,3.2,rust)).join('')
  const start=i*per
  for(const [j,{i:k,ids}] of indexRows.slice(start,start+per).entries()){
   const g=groups[k],y=63+j*8,more=indexRows[start+j-1]?.i===k
   page+=line(14,y-5,202,y-5,pale)+label(14,y,code(k+1))+label(28,y,more?'(continued)':g.kind)+
    (more?'':label(74,y,g.ids.length)+label(88,y,g.range))+label(108,y,ids)
  }
  index.push(page+footer(inch))
 }
 return {groups,walls:groups.map((g,i)=>({...g,code:code(i+1)})).filter(g=>g.setup.length),pdf:drawingPDF(index.concat(transferPage(inch),pages),true),csv:rows.join('\n'),count:groups.length}
}
