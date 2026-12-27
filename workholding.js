import {navy,ink,accent,grey,pale,tones} from './partViews.js'
import {setupFor} from './machining.js'
import {keyPart} from './cam.js'
import {samplePath} from './joints.js'
import {uKey,wallSet,lid,capSize} from './fabrication.js'
import {benchStops} from './bench-stops.js'
import {cutFrame} from './groups.js'

// A fixture sketch is never machining geometry. Reuse the actual part paths,
// including the release face and local axes, but keep hardware schematic.
const paper='#faf8f3',oak=tones[0][0],timber=tones[1][0],steel='#45504d',scrap='#e7dfd1'
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const tile=i=>'T'+String(i+1).padStart(2,'0')
function page(a,add,stage,title,sub,cards,check){
 const {box,line,mono,label}=a
 let art=line([500,156],[500,576])
 for(const [i,{title,diagram,caption,steps}] of cards.entries()){
  const x=45+470*i
  art+=mono(x,174,'0'+(i+1)+'   /   '+title,14,accent)+box(x,190,440,184,paper)+
   diagram(x)+label(x,404,caption,17,navy,true,438)
  for(const [j,[one,two]] of steps.entries()){
   const y=434+53*j
   art+=label(x,y,one,16,navy,false,439)+label(x,y+20,two,16,navy,false,439)
  }
 }
 art+=line([45,584],[955,584])+mono(45,614,'CHECK',14,accent)+label(114,614,check,16,navy,true,836)
 add(stage,'Workholding   /   '+title,sub,art)
}
function note(a,x,y,text,tx,ty,right=false){
 const {mono,line}=a
 return mono(x,y,text,12,grey,right?'end':'start')+
  line([x+(right?-5:5),y+6],[tx,ty],grey,1)+circle(tx,ty,2.5,accent)
}
// A simple open-front bench fixture. Jaws sit outboard on packing
// just shy of the work thickness so a stiff caul bears on the blank.
function holder(a,x){
 const {poly,box,mono,line}=a
 const layer=(u,y,w,h,c)=>poly(rect(x+u,y,w,h),c)
 let pic=layer(28,327,384,19,scrap)+layer(137,285,166,42,timber)+
  layer(45,290,92,37,scrap)+layer(303,290,92,37,scrap)+layer(28,252,384,33,oak)+
  mono(x+220,273,'STIFF CAUL',13,ink,'middle')+mono(x+220,311,'BLANK',14,ink,'middle')+
  mono(x+220,341,'BACKER',12,ink,'middle')
 for(const u of [75,365]){
  pic+=box(x+u-18,242,36,10,steel)+box(x+u-5,218,10,26,steel)+
   line([x+u-18,218],[x+u+18,218],steel,6)+box(x+u-19,346,38,9,steel)
 }
 return pic+mono(x+220,221,'END VIEW   /   CLAMP BOTH SIDES',12,grey,'middle')+
  mono(x+91,313,'PACK',12,ink,'middle')+mono(x+349,313,'PACK',12,ink,'middle')
}
function profile(a,x,path,detail=[],color=timber){
 const {fit,poly,bounds}=a
 const [[l,r],[b,u]]=bounds(path)
 const f=fit(path,x+220,282,244,142),at=([s,t])=>f([s,u+b-t])
 return poly(rect(l,b,r-l,u-b).map(at),scrap,'#948978',.8)+poly(path.map(at),color)+
  detail.map(q=>poly(q.map(at),accent,ink,.7)).join('')
}
export function benchHolding(a,d,rows,jigs,add){
 const {precise,bench,bounds,mono}=a
 const wall=rows.find(g=>g.kind==='Slotted wall'),key=rows.find(g=>g.kind==='U-key')
 const g=key||wall||rows.find(g=>g.setup.length)
 const [[l,r],[b,u]]=bounds(g.outline),w=r-l,h=u-b
 // Template keys open upward. Turn the blank end for end for the
 // bench view. Wall slots are already at the open (bottom) edge.
 const outline=key?g.outline.map(([x,y])=>[l+r-x,b+u-y]):g.outline
 const gauge=jigs.find(j=>j.type===(key?'notch':'slot')&&j.refs.includes(g.code))
 const notch=key||wall
 const roundUp=mm=>d.inch?Math.ceil(mm/25.4-1e-8)*25.4:Math.ceil(mm/10-1e-8)*10
 const wings=d.inch?50.8:50,base=roundUp(w+2*wings),length=roundUp(h+wings)
 const id=g.code+'   /   '+g.kind+'   /   '+(key?precise:bench)(d,w,h)
 page(a,add,'Stock','Small parts at the bench',
  'Hand tools only. Make a stationary carrier from scrap. Size the two faces for the example at right.',[
  {title:'CLAMP THE SANDWICH',diagram:x=>holder(a,x),
   caption:'Backer and caul   /   '+precise(d,base,length)+' each',
   steps:[
    ['Use flat scrap for both faces. Match the front edges.','Leave extra width if your clamp pads need it.'],
    ['Center the blank between the faces. Fit side strips','just under '+precise(d,g.stock)+' thick so the caul bears on the work.'],
    ['Mark the blank edges on the caul. Clamp the wings.','Fix to the bench with the cut and saw stroke clear.']
   ]},
  {title:notch?'OPEN EDGE TOWARD YOU':'TRANSFER THE END LINES',
   diagram:x=>profile(a,x,outline)+mono(x+220,367,notch?'OPEN EDGE':'OPEN RIM',12,accent,'middle'),
   caption:id,
   steps:notch?[
    [key?'Crosscut the strip first. Turn the key opening toward you.':'Outside up, open rim toward you. Slot before mitering.',
     gauge?'Mark from '+gauge.id+'. Lift the printed gauge clear.':key?'Turn the full-size pattern to match this view.':'Mark from the full-size pattern. Check the scale bars.'],
    ['Flush the front edges. Transfer the opening to the','caul from the blank marks. Saw on the waste side.'],
    ['Remove the caul. Re-clamp the blank to the backer','clear of the opening. Pare to the line on the backer.']
   ]:[
    ['Register the cap edge against a square rear stop.','Mark the long points on the outside face.'],
    ['For each cut, shift the caul and both clamps inboard.','Support the cut on the backer. Clear the angled stroke.'],
    ['Use the wall profile for each end angle. Check the','first pair against the cap before repeating the cut.']
   ]}
 ],notch?'Check for slip on scrap first. Remove both faces and dry-fit the joint before cutting the batch.':
  'If the blank shifts or a clamp obstructs the cut, rebuild the carrier before proceeding.')
}

export function cncHolding(a,d,plan,add){
 const {precise,mono,box,fit,poly,line}=a
 // Prefer a two-sided sheet, then show the smallest blank on that sheet.
 const bin=plan.bins.find(b=>setupFor(b).flip)||plan.bins[0]
 const {face,flip}=setupFor(bin),{boardW:w,boardH:h,items}=bin
 const part=items.reduce((p,q)=>q.w*q.h<p.w*p.h?q:p)
 const sheet=String(bin.number).padStart(3,'0')
 const path=part.kind==='key'&&!uKey(d)?samplePath(keyPart(d).path).map(([x,y])=>[x+part.w/2,y+part.h/2]):part.shape
 const xy=([x,y])=>[part.x+x,face==='B'?h-part.y-y:part.y+y]
 const front=face==='A'
 function stops(x){
  const f=fit([[0,0],[w,h]],x+220,283,308,106)
  const at=([s,t])=>f([s,h-t])
  const [left,top]=at([0,h]),[right,bottom]=at([w,0])
  let art=poly(rect(left-20,top-16,right-left+40,bottom-top+36),scrap,pale)+
   poly(rect(left,top,right-left,bottom-top),oak)
  // Part extents on the selected face, not all the detailed tool contours.
  for(const p of items){
   const [u,v]=at([p.x,front?p.y+p.h:h-p.y])
   art+=box(u,v,p.w*f.k,p.h*f.k,p===part?accent:'#d9ae79')
  }
  const cy=bottom-(bottom-top)*.53
  for(const u of [.23,.77])art+=circle(left+(right-left)*u,bottom+5,5,steel)
  art+=circle(left-5,cy,5,steel)
  return art+note(a,x+19,209,'END STOP',left-5,cy)+
   mono(x+220,368,'TWO EDGE STOPS',12,grey,'middle')+
   mono(x+419,211,'RELEASE FACE '+face,13,accent,'end')
 }
 function detail(x){
  const pts=path.map(xy).map(([s,t])=>[s,-t]),f=fit(pts,x+112,281,130,104)
  const drawing=pts.map(f)
  // A detail in plan, separate from the actual contour. Hardware and
  // cutter data are unknown, so never imply a pre-planned tab location.
  return box(x+14,204,196,144,scrap)+poly(drawing,timber,ink,1.6)+
   mono(x+112,365,'FINISHED SHAPE',12,grey,'middle')+
   mono(x+326,223,'PLAN DETAIL',12,grey,'middle')+
   box(x+234,239,186,38,timber)+mono(x+327,263,'PART',12,ink,'middle')+
   box(x+307,277,40,20,accent)+mono(x+327,291,'TAB',11,'#ffffff','middle')+
   box(x+234,297,186,38,scrap)+mono(x+327,321,'WASTE',12,grey,'middle')+
   mono(x+269,291,'CUT',11,grey,'middle')+mono(x+385,291,'CUT',11,grey,'middle')+
   mono(x+327,365,'CAM EXAMPLE ONLY',12,grey,'middle')
 }
 page(a,add,'CAM setup','Register and retain',
  'Sheet '+sheet+'   /   '+precise(d,w,h,bin.stock)+'   /   Stops locate the sheet. Provide independent hold-downs and part retention.',[
  {title:'REGISTER THE STOCK',diagram:stops,caption:'Flat spoilboard   /   release face '+face,
   steps:[
    ['Seat the X edge on two stops and the end on a third.','Clamp to the spoilboard outside the tool path.'],
    ['Check the tool, holder and clamps through every pass.','Remove locating stops in the path once clamped.'],
    flip?['Bevel A first. Roll about X. Refit stops and re-clamp.','Check registration. The B files already include the flip.']:
         ['Use face '+face+' throughout this sheet. Confirm the origin','and stock thickness against setups.csv before cutting.']
   ]},
  {title:'PLAN THE LAST CUT',diagram:detail,caption:part.id+'   /   '+precise(d,part.w,part.h)+' envelope',
   steps:[
    ['Add tabs in CAM between the part and sound waste.','Use straight spans clear of slots, slopes and joints.'],
    ['Simulate through the final pass. Check that the waste','stays anchored and each part remains attached.'],
    ['If no tabs survive, fixture that part separately. Stop','the spindle before removal. Trim tabs at the bench.']
   ]}
 ],'Model the hold-downs in CAM. The supplied geometry has no tabs or reserved clamp zones.')
}

export function solidHolding(a,d,rows,manual,add){
 const {poly,mono,box,bounds,precise}=a
 const parts=rows.filter(g=>manual?g.kind==='Solid blank':g.id!=='Key')
 const g=parts.reduce((p,q)=>(q.stock??q.h)<(p.stock??p.h)?q:p)
 const path=manual?g.outline:g.path
 const pockets=manual?g.detail:(g.pockets||[]).map(p=>samplePath(p.path))
 const [[l,r],[b,u]]=bounds(path),height=manual?g.stock:g.h
 const id=manual?g.code+'   /   '+g.ids[0]:g.id
 function jaws(x){
  const block=(s,y,w,h,c)=>poly(rect(x+s,y,w,h),c)
  const edge=manual?'PADDED JAW':'SOFT JAW'
  return block(22,337,396,13,steel)+block(135,306,170,31,scrap)+
   block(106,229,228,77,timber)+
   block(42,268,64,69,steel)+block(334,268,64,69,steel)+
   box(x+99,268,7,38,oak)+box(x+334,268,7,38,oak)+
   mono(x+220,256,'SQUARE STOCK',13,ink,'middle')+
   mono(x+220,325,'SUPPORT',12,ink,'middle')+
   note(a,x+20,212,edge,x+69,281)+note(a,x+420,212,'GRIP',x+337,284,true)
 }
 page(a,add,'Stock',manual?'Lay out and clamp':'Hold a solid blank',
  id+'   /   Finished envelope   '+precise(d,r-l,u-b,height)+'   /   Allow extra stock for grip and cleanup.',[
  {title:'SECTION   /   VISE SETUP',diagram:jaws,caption:'Seat the stock between parallel jaws',
   steps:[
    ['Seat the blank square on a firm support between','parallel jaws. Center the work and mark a datum end.'],
    ['Allow enough jaw contact below the cut. Check for','lift at both ends. Keep all tool travel clear of the vise.'],
    manual?['Keep the stock rectangular for layout. Mark the','reference end on both faces before turning the blank.']:
     ['Model the stock, stop, vise and holder in CAM. Leave','a grip allowance below the first profile if required.']
   ]},
  {title:manual?'VIEW 02   /   UNDERSIDE':'MODEL   /   FINISHED FACE UP',
   diagram:x=>profile(a,x,path,pockets),
   caption:pockets.length?(manual?'Brown marks the pocket locations':'Brown shows the pockets underneath'):'Check the face and datum end',
   steps:manual?[
    ['Transfer the full-size outline with the underside up.','Align both datum marks before tracing.'],
    pockets.length?['Lay out the pockets while the blank still has flats.','Check the depths on the drawing. Test one pair first.']:
     ['Keep square reference faces as long as possible.','Check the outline against the full-size pattern.'],
    ['For a second grip, fit padded jaws to the profile.','Hold broad flats. Keep corners and bevels clear.']
   ]:[
    ['For the second setup, cut matching soft jaws with','a support ledge. Relieve the corners and any bevel.'],
    ['Register off the same datum end. Verify the flip','with a known feature before cutting the second face.'],
    ['Check for rocking or distortion. Confirm jaw contact','and clearance before removing the grip allowance.']
   ]}
 ],rows.some(p=>p.kind==='Butterfly key'||p.id==='Key')?
  (manual?'Keep the key on a longer blank for shaping. Secure it for separation and check the first fit.':
   'Retain small keys in a larger blank with CAM tabs. Check the release cut, then finish the tabs off-machine.'):
  'If the part can shift or lift, change the setup. Prove the grip and clearances on a test piece first.')
}


export function capHolding(a,d,parts,jigs,add){
 const {fit,mono,poly,line,box,precise,pad}=a
 const stop=jigs.find(j=>j.type==='bench-stop')
 const t=stop?parts.find(o=>stop.refs[0].startsWith(tile(o.i)+' / ')):parts[0]
 const walls=wallSet(t,d),pair=benchStops(t,walls[0].h,d)
 const side=s=>'S'+pad(s.i+1)
 const style=lid(d)
 function base(x){
  // Looking down at the underside after turning the ring about X.
  const {rotate}=cutFrame(t),center=x+220
  const f=fit([...t.points,...(pair||[]).flatMap(s=>s.shape)].map(rotate),center,280,292,139)
  const view=p=>f(rotate(p))
  let art=poly(t.points.map(view),timber)+poly(walls.map(w=>view(w.inner)),paper)
  for(const [i,w] of walls.entries())art+=line(view(w.inner),view(t.points[i]),ink)
  const positions=[]
  for(const s of pair||[]){
   const p=s.shape.map(view)
   art+=poly(p,stop?'#93cbd3':scrap,steel)
   const [u,v]=p[3],right=u>=center
   let y=Math.max(206,Math.min(336,v-12))
   if(Math.abs(y-positions[+right])<22)y+=y>268?-24:24
   positions[+right]=y
   art+=note(a,x+(right?415:25),y,side(s),u,v,right)
  }
  return art+mono(center,368,'TOP EDGES ON THE BOARD',12,accent,'middle')
 }
 function section(x){
  const block=(s,y,w,h,c)=>poly(rect(x+s,y,w,h),c)
  const cap=style==='inset'?[119,202]:[96,248],miter=style==='miter'
  let pic=block(34,340,372,13,scrap)+block(64,217,312,19,steel)
  const polygon=p=>poly(p.map(([u,v])=>[x+u,v]),timber)
  pic+=miter?polygon([[96,236],[344,236],[321,259],[119,259]]):block(cap[0],236,cap[1],23,timber)
  for(const i of [0,1]){
   const outer=i?344:96,inner=i?321:119
   pic+=poly([[outer,style==='overlay'?259:236],[inner,style==='inset'?236:259],[inner,340],[outer,340]].map(([u,v])=>[x+u,v]),oak)
   pic+=box(x+(i?319:99),201,22,16,steel)
  }
  return pic+mono(x+220,231,'FLAT CAUL',12,'#ffffff','middle')+
   mono(x+220,251,'CAP',12,ink,'middle')+note(a,x+16,282,'WALL',x+105,310)+
   mono(x+220,368,'SECTION   /   RIM ON BASE',12,grey,'middle')
 }
 const stock=precise(d,d.thickness)
 page(a,add,'Tile assembly','Dry fit and seat the cap',
  tile(t.i)+'   /   '+stock+' walls   /   '+precise(d,capSize(d))+' cap   /   Rehearse the fit before spreading glue.',[
  {title:'INDEX THE RING   /   DRY ONLY',diagram:base,
   caption:pair?(stop?stop.id+'   /   Print two stops':'Two square scrap stops')+'   /   '+pair.map(side).join(' + '):'Trace the ring on a flat board',
   steps:[
    ['Tape the walls in order and dry-fit the cap at S01.','Remove the cap. Set the ring top down and trace it.'],
    pair?['Tape the stops to the board against the two wall','centers shown. Leave a gap for tape at the corners.']:
     ['Mark the side IDs along the outline. Use the pencil','lines where a stop would foul a corner or slot.'],
    [pair?'Lift and reseat the ring against both stops.':'Lift the ring and return it to the outline.',
     pair?'Check the trace. Remove the stops before glue-up.':'Compare each corner with its mark. Check for twist.']
   ]},
  {title:'SEAT THE CAP   /   TURN RIM DOWN',diagram:section,
   caption:style==='miter'?'45° miters   /   close all edges':style==='inset'?'Inset   /   flush with wall tops':'Full cap   /   check every edge',
   steps:[
    ['Stand the ring on a flat base. Glue the wall joints','first. Dry-fit the cap again before gluing the cap.'],
    style==='miter'?['Tape across opposing joints. Keep the long points','aligned. Close the sides before applying light pressure.']:
    style==='inset'?['Fit the inset dry. Use the wall tops as stops for the','caul. Check that the cap sits flush all around.']:
     ['Match the outline to the walls and tape against drift.','Keep the caul off any decorative bevel.'],
    ['Use a stiff caul. Apply light pressure directly over the','walls. Leave the center clear. Check gaps and twist.']
   ]}
 ],'If the ring rocks, the cap binds or the sides bow, release the pressure and correct the fit.')
}

// The tallest finished tile sets one back plane for the entire assembly,
// including tiles not yet placed. Never sum differences between neighbors.
export function supportPlan(a,d,parts,seams,add){
 const {precise,box,poly,mono,line}=a
 const tallest=parts.reduce((p,q)=>q.h>p.h?q:p)
 const label=i=>{
  const v=tallest.h-parts[i].h
  return v<.00001?'Base':precise(d,v)
 }
 const seam=seams.find(s=>s.i===tallest.i||s.j===tallest.i)||seams[0]
 const low=parts.reduce((p,q)=>q.h<p.h?q:p)
 const even=tallest.h-low.h<.00001
 const pair=[tallest,even?parts[tallest.i===0?1:0]:low]
 const panel=d.method==='panel'
 function section(x){
  let out=box(x+26,337,388,14,steel)+line([x+25,223],[x+415,223],accent,1.5,true)
  for(const [j,t] of pair.entries()){
   const l=x+55+179*j,h=t.h/tallest.h*114
   out+=poly(rect(l,223,151,h),j?timber:oak)+mono(l+75,215,tile(t.i),13,ink,'middle')
   if(h<113.99999)out+=poly(rect(l+4,223+h,143,114-h),scrap,grey)
  }
  return out+mono(x+220,367,'FLAT BASE',12,grey,'middle')
 }
 function nest(x){
  const [t,q]=[parts[seam.i],parts[seam.j]]
  const points=p=>p.points.map(([u,v])=>[p.x+u,p.y+v])
  const f=a.fit([...points(t),...points(q)],x+220,278,316,121)
  const at=p=>f([p.x,p.y])
  let out=''
  for(const [p,c] of [[t,oak],[q,timber]]){
   const [u,v]=at(p)
   out+=poly(points(p).map(f),c)+mono(u,v+4,tile(p.i),Math.min(14,p.flat*f.k*.23),ink,'middle')
  }
  const [u,v]=at(seam)
  return out+circle(u,v,5,accent)+mono(x+220,361,'JOINT   /   '+seam.id,13,accent,'middle')
 }
 page(a,add,'Assembly','Level the backs',
  'Assemble face down. The Pack column on each layout gives the support thickness under the finished face.',[
  {title:'SIDE VIEW   /   HEIGHT RANGE',diagram:section,
   caption:even?'All tiles rest on the base':tile(tallest.i)+' on base   /   '+tile(pair[1].i)+' on '+label(pair[1].i)+' packing',
   steps:[
    ['Start with a flat, rigid base. Protect every finished','face with the same thin, firm liner.'],
    even?['The finished heights match. Dry-fit the whole group','on the base and check for rocking.']:
     ['Subtract each finished height from '+precise(d,tallest.h)+'.','Base means no packing. Check actual heights first.'],
    ['Use broad, stable supports inside each outline.','Keep edges clear. Recheck with a straightedge.']
   ]},
  {title:'UNDERSIDE   /   DRY FIT',diagram:nest,
   caption:tile(seam.i)+' + '+tile(seam.j)+'   /   '+seam.id+'   /   sample joint',
   steps:[
    ['Follow the layout order. Block the first group against','removable stops on the base. Leave room to add tiles.'],
    panel?['Use padded cauls over supported walls. Close the','joint lightly. Watch for bowing or a lifted edge.']:
     ['Use padded cauls across opposing flats. Close the','joint lightly. Check that both tiles stay seated.'],
    ['Check the backs across the seam before fitting the','key. Remove temporary stops as the layout grows.']
   ]}
 ],'If a key lifts either tile, check the packing and the joint fit before applying pressure.')
 return label
}
