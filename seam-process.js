import {fork,forKey,lid,openBack,uKey} from './fabrication.js'
import {construction} from './process.js'
import {stockSize} from './units.js'
import {makeRingFit} from './ring-fit.js'

// A saw-cut rim joint is one physical key between two specific wall blanks.
// Match on the fitted slots, including off-centre Voronoi seats. Never infer
// the other wall from a regular polygon or the order of the assembly steps.
export function makeSeamReview(build,d,job,plan,inch,id,tools){
 if(!openBack(d)||!uKey(d)||!plan||plan.cnc)throw Error('Use open-back saw panels with rim slots.')
 const {list,sources,frames}=job.frames?job:construction(d,job,plan)
 const wall=list.byId.get(id)
 if(wall?.kind!=='wall')throw Error('Choose a wall from this kit.')
 const tile=wall.tile,group=list.tiles[tile-1],cap=group.panels[0].id
 const endName=i=>'T'+String(i).padStart(2,'0')
 const size=v=>stockSize(v,inch)
 const top=lid(d),steps=[]
 const add=(phase,kind,title,detail,compare,compared)=>steps.push({phase,kind,title,detail,compare,compared})
 add('Dry fit','spread','Lay out the ring for '+endName(tile),
  'Follow the side numbers around the ring. The highlighted wall is '+id+'. '+(wall.seat?'The slot opens at the back rim.':'This outside wall has no slot.'),'Close ring','Spread walls')
 add('Dry fit','ring','Check the corner joints',
  'Check all '+group.walls.length+' miters together on a flat surface. A gap at the last joint can come from small errors around the ring.','Spread walls','Close ring')
 const band=makeRingFit(build,d,group,inch,tools?.list)
 if(band)steps.push(band.step)
 add('Dry fit','cap','Match '+cap+' to the ring',
  top==='miter'?'The cap is face down. Pair the side marks on each bevel with the wall tops. Roll the cap over to check the long points.':
  top==='inset'?'Check the cap between the inside faces. The finished face sits flush with the wall tops.':
  'Align the cap with the outside faces. Check every corner for overhang before glue-up.','Seat cap',top==='miter'?'Match sides':'Lift cap')
 add('Dry fit','close','Check the cap seating',
  top==='miter'?'Look for a continuous joint around the cap and a tight fit at each three-way corner.':
  top==='inset'?'Check for a flush face and even clearance around the perimeter.':'Check for rocking on the wall tops and a flush edge all around.','Lift cap','Seat cap')
 let mate=null,keyId=null,neighbor=null,fit=null
 const p=wall.seat
 if(p){
  const x=group.t.x+p.x,y=group.t.y+p.y
  const sameSlot=(sx,sy)=>Math.hypot(sx-x,sy-y)<1e-4
  const key=list.keys.find(({seam:s})=>(s.i===tile-1||s.j===tile-1)&&sameSlot(s.x,s.y))
  if(!key)throw Error('Missing key for '+id)
  keyId=key.id
  neighbor=(key.seam.i===tile-1?key.seam.j:key.seam.i)+1
  const other=list.tiles[neighbor-1]
  const paired=other.walls.find(w=>w.seat&&sameSlot(other.t.x+w.seat.x,other.t.y+w.seat.y))
  if(!paired||Math.abs(Math.cos((paired.seat.angle-p.angle)*Math.PI/180)+1)>1e-6)throw Error('Check the opposing slot for '+id)
  mate=paired.id
  fit=fork(forKey(d,key.seam.flat))
  const flat=key.variant==='flat'
  const keyName=(flat?'flat key ':'U-key ')+key.id
  add('Join','align','Check '+id+' against '+mate,
   'Isolated walls, open rims up. Register the rims and check that both slots line up. Slot width '+size(fit.slot)+', depth '+size(fit.depth)+'.')
  add('Join','offer','Trial fit '+keyName,
   'Key stock '+size(fit.keyStock)+'. '+(fit.clearance<1e-5?'Nominal line-to-line fit. Test a slot in scrap first.':
   'Total slot clearance '+size(fit.clearance)+'.')+(flat?' Center the key across both walls.':' The legs straddle both walls.'),'See section','Show walls')
  add('Join','seat','Check '+key.id+' at the rim',
   (flat?'Both ends finish flush with the inside faces.':'Both legs run down the inside faces.')+' In section, the '+(flat?'key':'bridge')+' sits flush with the back rim.','Show walls','See section')
  add('Join','pair','Check the joined tiles',
   endName(tile)+' and '+endName(neighbor)+' shown from the back. Check the fit at '+key.id+' with the rims in one plane. Heights can differ at the front.')
 }
 // A small build can show all the finished pieces. Keep the per-wall
 // inspection bounded on large jobs, which have a separate assembly viewer.
 const whole=!!mate&&list.tiles.length>2&&list.tiles.length<=12
 if(whole){
  // Use the PDF's placement order, even when the selected wall belongs to
  // a later pair. The isolated joint above is only a trial fit.
  const visible=[]
  for(const f of frames){
   const place=f.kind==='tile',subject=endName(f.tile??f.forTile)
   const title=place?(f.anchor?'Place '+subject+' beside '+endName(f.anchor):'Start with '+subject):
    'Seat '+f.ids.join(' · ')
   const note=place?(f.anchor?'Bring the marked sides together with the open rims flush.':
    'Start the full assembly with the open backs up. Support each tile so the rims lie in one plane.'):
    'Check the slots around '+subject+'. '+(f.ids.length>1?'Match the key labels to each seam. ':'')+'Seat the keys flush with the rim.'
   visible.push(...f.ids)
   steps.push({phase:'Assemble',kind:f.kind,title,detail:note,guide:f.step+1,subject,
    compare:place?null:'Lift keys',compared:place?null:'Seat keys',active:f.ids,visible:[...visible]})
  }
  add('Assemble','whole','Finished sculpture',
   list.tiles.length+' tiles and '+list.keys.length+' keys. Choose Back to see '+keyId+' highlighted.')
 }
 const groups=whole?list.tiles:[group,...(mate?[list.tiles[neighbor-1]]:[])]
 const objects=[],tiles=[],keys=[],origins=new Map()
 for(const g of groups){
  const pieces=[]
  build(d,g.t,pieces,false,g)
  const parts=new Map(pieces.map(({name,mesh})=>[name,mesh]))
  tiles.push(g.t)
  for(const item of g.items){
   const mesh=parts.get(item.localName)
   if(!mesh||!sources.has(item.id))throw Error('Missing panel or stock location for '+item.id)
   const {triVerts,vertProperties}=mesh
   objects.push({id:item.id,tile:item.tile,side:item.side,profile:item.wall?.profile,triVerts,vertProperties})
   origins.set(item.id,sources.get(item.id))
  }
 }
 const variants=new Set()
 for(const k of list.keys){
  if(!whole&&k.id!==keyId)continue
  const {x,y,a,flat}=k.seam
  if(!variants.has(k.variant)){
   const {triVerts,vertProperties}=build(forKey(d,flat))
   objects.push({id:k.variant,triVerts,vertProperties})
   variants.add(k.variant)
  }
  keys.push({id:k.id,variant:k.variant,x,y,a})
 }
 return {wall:id,tile,cap,mate,keyId,neighbor,fit,steps,objects,tiles,keys,sources:origins,band}
}
