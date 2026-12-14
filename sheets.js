import {fitFork,base,forKey} from './fabrication.js'
import {cutFrame} from './groups.js'
import {contours,polyline} from './cam.js'
import {stockSize,shopSize,paperInches} from './units.js'
import {vertical} from './wood.js'
import {checkSupports,blockDepth,wallSet,capSize,lid,openBack,seatLocations,panelID,straight,uKey,fork} from './fabrication.js'

export const sheetWidth=2438.4,sheetHeight=1219.2
const W=sheetWidth,H=sheetHeight
const round=x=>+x.toFixed(6)
const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
function blank(id,stock,kind,points,group){
 const x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1]))
 const shape=points.map(([a,b])=>[a-x,b-y])
 return {id,stock,kind,shape,group,w:Math.max(...shape.map(p=>p[0])),h:Math.max(...shape.map(p=>p[1]))}
}
function blanks(d,{parts,edges}){
 d=fitFork(d,parts,edges)
 const list=[],w=d.thickness??3,u=uKey(d)
 for(const t of parts){
  const id=t.i+1,sides=wallSet(t,d)
  const {rotate,degrees,c,s}=cutFrame(t)
  const plate=(name,stock,kind,points)=>{
   const path=points.map(rotate)
   list.push({...blank(name+id,stock,kind,path),degrees,c,s,
    origin:path[0].map((_,i)=>Math.min(...path.map(p=>p[i])))})
  }
  plate('C',capSize(d),'cap',lid(d)==='inset'?sides.map(s=>s.inner):t.points)
  if(!openBack(d))plate('B',base,'base',t.points)
  if(openBack(d)&&!u)for(const b of checkSupports(t,w,d)){
   list.push(blank('P'+id+'-'+(b.side+1),blockDepth(w),'pad',rect(12,10)))
  }
  const slots=u?seatLocations(t,w):[]
  sides.forEach((s,i)=>{
   const slot=slots.find(b=>b.side===i),p=rect(s.length,s.h)
   if(slot){
    const {depth,slot:width}=fork(d),a=slot.offset-width/2,b=a+width
    p.splice(1,0,[a,0],[a,depth],[b,depth],[b,0])
   }
   const turn=vertical(d,t.i)
   list.push({...blank(panelID(id,i+1),w,'wall',turn?p.map(([x,y])=>[s.h-y,x]):p,id),turn})
  })
 }
 for(let i=0;i<edges.length;i++){
  const p=u?fork(forKey(d,d.plan[i].flat)).outline:rect(16,straight(d)?8:8.13)
  list.push(blank('K'+(i+1),u?fork(d).keyStock:straight(d)?6:6.2,'key',p))
 }
 return list
}
// Rows are full rips, followed by crosscuts. CNC runs use the long grain axis.
function pack(items,across,wrap,gap,margin,groupPlates=false,byHeight=false){
 const width=(across?H:W)-2*margin,height=(across?W:H)-2*margin
 const bundles=[],bins=[],splits=new Set()
 let last
 for(const p of items){
  const w=across?p.h:p.w,h=across?p.w:p.h
  if(w>width+1e-7||h>height+1e-7)return null
  const same=groupPlates&&p.origin&&last?.parts[0].kind===p.kind&&Math.abs(last.h-h)<1e-6&&Math.abs(last.parts[0].w-p.w)<1e-6||
   wrap&&p.group&&last?.group===p.group
  if(!same||last.w+gap+w>width+1e-7){
   if(same&&p.group)splits.add(p.group)
   last={group:p.group,w:0,h,parts:[]};bundles.push(last)
  }
  last.parts.push(p)
  last.w+=w+(last.parts.length>1?gap:0)
 }
 // For saw work try full wall strips in ascending cut order. Keep the
 // compact packing as a fallback if the ordered option costs more sheets.
 const wall=b=>b.parts[0].kind==='wall'
 const heightOf=b=>round(b.parts[0].turn?b.parts[0].w:b.parts[0].h)
 const compact=(a,b)=>round(b.h)-round(a.h)||Number(!!b.parts[0].origin)-Number(!!a.parts[0].origin)||round(b.w)-round(a.w)
 let lastWall
 for(const b of bundles.sort((a,b)=>byHeight&&(wall(a)||wall(b))?
   Number(wall(b))-Number(wall(a))||heightOf(a)-heightOf(b)||a.parts[0].shape.length-b.parts[0].shape.length:compact(a,b))){
  let row
  if(byHeight&&wall(b)){
   if(lastWall&&Math.abs(lastWall.h-b.h)<1e-7&&lastWall.x+b.w<=width+1e-7)row=lastWall
  }else for(const bin of bins){
   row=bin.rows.find(r=>r.x+b.w<=width+1e-7&&r.h>=b.h-1e-7)
   if(row)break
  }
  if(!row){
   let bin=bins.find(v=>v.y+b.h<=height+1e-7)
   if(!bin){bin={rows:[],items:[],y:0};bins.push(bin)}
   row={x:0,y:bin.y,h:b.h};bin.rows.push(row);bin.y+=b.h+gap
   row.bin=bin
  }
  if(byHeight&&wall(b))lastWall=row
  for(const p of b.parts){
   const x=margin+(across?row.y:row.x),y=margin+(across?row.x:row.y)
   row.bin.items.push({...p,x,y,strip:row.bin.rows.indexOf(row)+1,stripSize:row.h})
   row.x+=(across?p.h:p.w)+gap
  }
 }
 return {bins:bins.map(b=>({items:b.items,across})),splits:[...splits]}
}
export function sheetPlan(d,data){
 const cnc=d.sheetMode==='cnc',gap=cnc?d.bit??6.35:d.kerf??3,margin=cnc?gap+5:0
 const wrap=cnc&&d.wrap!==false,groups=new Map(),bins=[],splits=[],oversize=[]
 const stockBlanks=blanks(d,data)
 for(const p of stockBlanks){
  if(!groups.has(p.stock))groups.set(p.stock,[])
  groups.get(p.stock).push(p)
 }
 for(const [stock,list] of groups){
  const options=[false,true].map(a=>{
   if(!wrap)return pack(list,a,false,gap,margin)
   // An ordered run is a rectangle. Pack it along the grain or across it.
   const runs=[]
   for(const p of list){
    const prior=runs.at(-1),limit=(p.turn?H:W)-2*margin
    if(p.group&&prior?.group===p.group&&(p.turn?prior.h+p.h:prior.w+p.w)+gap<=limit){
     prior.children.push(p)
     if(p.turn)prior.h+=gap+p.h
     else prior.w+=gap+p.w
    }else runs.push({...p,children:[p]})
   }
   const result=pack(runs,a,false,gap,margin)
   if(!result)return null
   result.splits=runs.filter((r,i)=>r.group&&runs[i-1]?.group===r.group).map(r=>r.group)
   for(const bin of result.bins)bin.items=bin.items.flatMap(run=>{
    let {x,y}=run
    return run.children.map(p=>{
     const item={...p,x,y,strip:run.strip,stripSize:run.stripSize}
     if(p.turn)y+=p.h+gap
     else x+=p.w+gap
     return item
    })
   })
   return result
  }).filter(Boolean)
  // Prefer contiguous runs of matching face blanks when they cost no extra sheets.
  if(!cnc&&list.some(p=>p.origin)){
   const ordered=[...list].sort((a,b)=>a.kind.localeCompare(b.kind)||round(b.w)-round(a.w)||round(b.h)-round(a.h))
   options.unshift(...[false,true].map(a=>pack(ordered,a,false,gap,margin,true)).filter(Boolean))
  }
  if(!cnc&&list.some(p=>p.kind==='wall')){
   const walls=list.filter(p=>p.kind==='wall')
   const across=walls.filter(p=>p.turn).length<walls.length/2
   const ordered=pack(list,across,false,gap,margin,true,true)
   if(ordered)options.unshift(ordered)
  }
  const best=options.sort((a,b)=>a.bins.length-b.bins.length)[0]
  if(!best){
   const failed=list.filter(p=>p.w>W-2*margin||p.h>H-2*margin)
   oversize.push(...(failed.length?failed:list).map(p=>p.id));continue
  }
  splits.push(...new Set(best.splits))
  for(const b of best.bins)bins.push({...b,stock,number:bins.length+1})
 }
 return {stockBlanks,grain:d.grain,cnc,gap,margin,wrap,bins,splits,oversize}
}

const colors={cap:'#ecd2b1',base:'#d7d4e8',pad:'#b6c999',key:'#e7a995',wall:'#c7dedf'}
const text=(x,y,s,size=13,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${s}</text>`
const start='<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648"><rect width="1000" height="707" fill="white"/>'
const box=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#324955" stroke-width=".55"/>`
export function sheetFiles(plan,inch,includeTables=true,cam=null){
 const {bins,cnc,wrap,gap,margin}=plan,unit=inch?'in':'mm',dim=n=>inch?+(n/25.4).toFixed(4):+n.toFixed(3)
 const csvSize=n=>+(inch?n/25.4:n).toFixed(6)
 const layout={method:'panel',sheetMode:cnc?'cnc':'saw',inch}
 const mark=(n,fit=false)=>inch?paperInches(layout,n,fit):shopSize(n,false)
 const pages=[],files={},table=['sheet,strip,id,kind,rotation_ccw_deg,'+['stock','x','y','width','height','strip_size'].map(k=>k+'_'+unit).join(',')]
 for(const {number,items,stock,across} of bins){
  const name='sheet-'+String(number).padStart(3,'0')

  const header=start+text(40,47,'SHEET '+number+' / '+bins.length+'     '+(cnc?'CNC':'SAW')+'   /   '+stockSize(stock,inch)+' stock',21)+text(960,46,dim(W)+' x '+dim(H)+' '+unit+'   /   '+(cnc?'BIT ':'KERF ')+(inch&&!cnc?mark(gap,true)+' in':stockSize(gap,inch)),15,'end')
  const scale=920/W,X=x=>40+x*scale,Y=y=>558-y*scale
  let map=header+text(40,79,'FACE UP    /    GRAIN  ---->    /    '+(wrap?'Ordered walls':'Strip order from lower left')+'    /    '+(plan.grain||'vertical')+' wall grain',14)+box(40,98,920,460,'#f0f2f3')
  const dx=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
  function outline(layer,pts){
   dx.push(0,'LWPOLYLINE',100,'AcDbEntity',8,layer,100,'AcDbPolyline',90,pts.length,70,1)
   for(const [x,y] of pts)dx.push(10,round(x),20,round(y))
  }
  outline('REF_SHEET_DO_NOT_CUT',rect(W,H))
  const rows=[]
  for(const p of items){
   const {id,kind,w,h,x,y,shape,strip,stripSize}=p,ww=w*scale,hh=h*scale
   const pts=shape.map(([u,v])=>[u+x,v+y])
   map+=box(X(x),Y(y+h),ww,hh,'#fbfcfc')+`<polygon points="${pts.map(([a,b])=>[X(a),Y(b)]).join(' ')}" fill="${colors[kind]}" stroke="#264755" stroke-width=".6"/>`
   const size=Math.min(13,ww/(id.length*.66),hh*.46)
   if(size>=3)map+=text(X(x+w/2),Y(y+h/2)+size*.33,id,size,'middle')
   const part=cam?.get(id)??(kind==='key'?cam?.get('key'):null)
   if(part){
    const rotate=p.origin?([u,v,b])=>[p.c*u-p.s*v,p.s*u+p.c*v,b]:q=>q
    const left=p.origin?p.origin[0]:part.wall?0:Math.min(...part.path.map(q=>q[0]))
    // Arc extrema can lie between DXF vertices. Center a butterfly in its reserved blank.
    const bottom=p.origin?p.origin[1]:part.wall?0:kind==='key'&&part.path.some(q=>q[2])?-h/2:Math.min(...part.path.map(q=>q[1]))
    contours(part,(layer,polygon)=>{
     const placed=polygon.map(rotate).map(([u,v,b])=>p.turn?[x+w-v,y+u,b]:[x+u-left,y+v-bottom,b])
     polyline(dx,layer,placed)
    })
    if(!part.wall)outline('REF_BLANK_DO_NOT_CUT',rect(w,h).map(([a,b])=>[x+a,y+b]))
   }else{
    outline('CUT_OUTSIDE_BLANK',rect(w,h).map(([a,b])=>[x+a,y+b]))
    if(kind==='cap'||kind==='base'||shape.length>4)outline('REF_DETAIL_DO_NOT_CUT',pts)
   }
   dx.push(0,'TEXT',100,'AcDbEntity',8,'REF_LABEL_DO_NOT_CUT',100,'AcDbText',10,x+w*.1,20,y+h*.4,40,Math.min(9,h/4,w/id.length),1,id,100,'AcDbText')
   const key=kind==='key'||kind==='pad'
   rows.push([strip,id+(p.turn?' L':''),...[x,y,w,h,stripSize].map((n,j)=>
    key&&j>=2?(inch?paperInches(layout,n,true):csvSize(n)):cnc?dim(n):mark(n,j<2))])
   table.push([number,strip,id,kind,p.turn?90:p.degrees||0,...[stock,x,y,w,h,stripSize].map(csvSize)].join(','))
  }
  files[name+'.dxf']=[...dx,0,'ENDSEC',0,'EOF',''].join('\r\n')
  pages.push([name,map+text(40,586,'(0,0)    C = cap    B = base    T = tile / S = side    K = key   P = pad    |    '+(includeTables?'Coordinates follow.':'See layout CSV.'),14)+
   text(40,614,cnc?'Edge reserve '+dim(margin)+' '+unit+'. One bit gap for shared straight passes. Verify workholding and compensation.':'Rip '+(across?'vertical strips from left, then crosscut from bottom.':'horizontal strips from bottom, then crosscut from left.')+' Trim shorter blanks last. Kerf is between blanks.',13)+
   text(40,641,cnc?'Top view. Underside operations need a flipped setup. Finish miters separately.':'Keep parts face up. Cut outside rectangles first. Shape caps, slots, keys and miters separately.',13)+
   text(40,668,cnc?'DXF uses native file units. CUT_OUTSIDE profiles and wall blanks. REF layers are guides only. Check setups before CAM.':'Check the strip widths and kerf on your stock before cutting.',13)+'</svg>'])
  if(!includeTables)continue
  for(let offset=0;offset<rows.length;offset+=32){
   let svg=header+text(40,84,'BLANK SCHEDULE   /   '+unit.toUpperCase()+'   /   X right, Y up from sheet lower left   /   '+(across?'Vertical strips':'Horizontal strips'),14)
   const cols=[40,133,357,497,647,797,949]
   ;[['Strip','Part','X','Y','Width','Height','Strip size'],...rows.slice(offset,offset+32)].forEach((row,i)=>{
    if(i%2===0)svg+=`<rect x="32" y="${101+17*i}" width="934" height="17" fill="#e5edee"/>`
    row.forEach((v,j)=>svg+=text(cols[j],114+17*i,v,13,j<2?'start':'end'))
   })
   pages.push([name+'-list-'+(offset/32+1),svg+text(40,684,inch&&!cnc?'~ nearest 1/16 in. Use layout CSV for exact positions. L = wall top left. S01 at bottom on regular caps and bases.':'L = wall top left. Regular caps and bases have S01 at bottom. Origins include spacing.',13)+'</svg>'])
  }
 }
 files['sheet-layout.csv']=table.join('\n')
 return {pages,files}
}
