import {gallery} from './gallery.js'
import {validate,resolve} from './model.js'
import {applyJointChoice} from './editor.js'
import {inspectDesign} from './checks.js'
import {partsList} from './parts.js'
import {sheetPlan} from './sheets.js'
import {makeWallReview} from './wall-process.js'
import {kernel,binary} from './cad.js'
import assert from 'node:assert/strict'
import {families} from './periodic.js'
import {makeCapReview} from './cap-process.js'
import {patternsFor} from './templates.js'
import {shopPlan} from './aids.js'

const build=await kernel()
const panel={method:'panel',sheetMode:'saw',thickness:6.35,plate:false,lid:'miter',join:'auto',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35,minimum:64,maximum:120,bed_x:220,bed_y:220}
function job(layout,options={}){
 const doc=validate(applyJointChoice({...gallery(layout)[0],width:130,...panel,...options}))
 const data=resolve(doc),{fit:d,issues}=inspectDesign(doc,data)
 assert.deepEqual(issues,[])
 const list=partsList(d,data)
 const plan=sheetPlan(d,data,list)
 return {d,data:{...data,list},plan}
}

const close=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)
function vertices(mesh,check){
 const p=mesh.vertProperties
 for(let i=0;i<p.length;i+=3)check(p[i],p[i+1],p[i+2],i/3)
}

function checkWall({d,data,plan},id,inch){
 const r=makeWallReview(build,d,data,plan,inch,id)
 const {steps,states,slot,blank,rough,height:H,length:L,board}=r
 const {t,turn}=blank,p=data.list.byId.get(id)
 assert.equal(id,r.id)
 const place=board.map.find(b=>b.id===id)
 close(place.x,blank.x);close(place.y,blank.y)
 close(place.w,blank.stockW);close(place.h,blank.stockH)
 close(blank.w,turn?place.h:place.w);close(blank.h,turn?place.w:place.h)
 assert.equal(steps.at(-1).kind,'finished')
 assert.equal(steps.filter(s=>s.kind==='profile').length,r.miter?3:2)
 assert.equal(!!slot,p.face.length>4)
 assert.equal(steps.some(s=>s.kind==='register'),!!slot)
 assert.equal(steps.some(s=>s.kind==='slot'),!!slot)
 assert.doesNotMatch(steps.map(s=>s.detail).join(' '),inch?/\bmm\b/:/\d in\b/)
 assert.ok(r.mismatch<Math.max(.01,states.at(-1).part.volume*1e-5))
 close(states[0].part.volume,board.w*board.h*t)
 close(rough.volume,blank.w*blank.h*t)
 close(states[steps.filter(s=>s.kind==='trim').at(-1).state].part.volume,L*H*t)
 for(const s of steps.filter(s=>s.cut!=null)){
  const {part,offcut,kerf}=states[s.state]
  assert.ok(part.volume>0&&kerf.volume>0)
  close(states[s.state-1].part.volume,part.volume+kerf.volume+(offcut?.volume||0))
  if(s.kind==='slot'){
   assert.equal(offcut,null)
   close(kerf.volume,slot.width*slot.depth*t)
   close(slot.left,p.face[1][0]);close(slot.right,p.face[4][0]);close(slot.depth,p.face[2][1])
   for(const z of [0,t]){
    const v=[]
    vertices(part,(a,b,c)=>{if(Math.abs(c-z)<.001)v.push([a,b])})
    for(const [x,y] of slot.path)assert.ok(v.some(([u,w])=>Math.hypot(u-x,w-y)<.001))
   }
  }else{
   const {normal,distance,kerf:width}=r.cuts[s.cut]
   for(const [x,y,z] of [...s.line,...s.longLine||[]])close(normal[0]*x+normal[1]*y+normal[2]*z,distance)
   vertices(kerf,(x,y,z)=>{
    const delta=distance-(normal[0]*x+normal[1]*y+normal[2]*z)
    assert.ok(delta>=-.001&&delta<=width+.001)
   })
  }
 }
 // Match the grain on the packed rectangle, first bench view and final CAD.
 const first=states[steps.find(s=>s.kind==='blank').state].part
 assert.deepEqual(rough.fiber,first.fiber)
 for(const m of [r.final,states.at(-1).part])vertices(m,(x,y,z,i)=>{
  close(m.fiber[i*2],blank.x+board.number*319+(turn?H-y:x))
  close(m.fiber[i*2+1],blank.y+board.number*173+(turn?x:y))
 })
 if(r.marker)for(const [u,v] of r.marks){
  let hits=0
  vertices(r.marker.seated,(x,y,z)=>{
   if(Math.abs(z-t)<.001&&Math.abs(Math.hypot(x-u,y-v)-.488)<.001)hits++
   if(z<t-.001)assert.ok(x<.001||y<.001)
  })
  assert.ok(hits>=30,'The narrow side of each marker hole must touch its target.')
 }
 if(r.ends){
  for(const [a,b] of p.wall.profile){
   let distance=Infinity
   vertices(r.ends.seated,(x,y,z)=>{distance=Math.min(distance,Math.hypot(x-a,y-(r.ends.top?H:0),z-t+b))})
   close(distance,0)
  }
  vertices(r.ends.seated,(_,y,z)=>assert.ok(y<.001||y>H-.001||z>t-.001))
 }
 if(r.gauge){
  let face=0,slope=0
  vertices(r.gauge.seated,(_,y,z)=>{
   const drop=H-y,inward=t-z
   assert.ok(inward<.001||inward>drop-.001)
   if(Math.abs(inward)<.001&&drop>0)face++
   if(Math.abs(drop-inward)<.001&&drop>0)slope++
  })
  assert.ok(face>=2&&slope>=2)
 }
 return r
}

const layouts=[undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']
for(const [i,layout] of layouts.entries()){
 const args=job(layout,{grain:'mixed',...(layout==='voronoi'?{width:320,seed:1,irregularity:45}:{})})
 const walls=args.data.list.items.filter(p=>p.kind==='wall')
 const plain=checkWall(args,walls.find(p=>!p.seat).id,i%2===0)
 const a=checkWall(args,walls.find(p=>p.seat).id,i%2===1)
 const b=checkWall(args,a.slot.mate,i%2===0)
 assert.ok(!plain.slot&&a.slot&&b.slot)
 assert.equal(a.id,b.slot.mate)
 assert.equal(a.slot.id,b.slot.id)
 close(a.slot.width,b.slot.width);close(a.slot.depth,b.slot.depth)
 if(layout==='voronoi')assert.ok(Math.abs(a.left-a.right)>.01)
}

const trio={tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:210,bed_x:100,bed_y:160}
const args=job(undefined,trio)
const {d,data,plan}=args
const r=checkWall(args,data.list.tiles[1].walls.find(w=>w.seat).id,true)
const cap=makeCapReview(build,d,data,plan,true,r.tile)
assert.equal(cap.id,'C2')
assert.equal(cap.tile,r.tile)
assert.throws(()=>makeCapReview(build,d,data,plan,true,4),/hexagonal/)
assert.throws(()=>makeWallReview(build,d,data,plan,true,'C1'),/Select a wall/)
const patterns=patternsFor(d,data,true)
const specs=shopPlan({...d,inch:true},data,patterns,plan).list
const cached=makeWallReview(build,d,data,plan,true,r.id,{patterns,list:specs})
assert.equal(cached.code,r.code)
assert.deepEqual(cached.marker.file,r.marker.file)
assert.deepEqual(cached.steps,r.steps)
for(const tool of [r.marker,r.gauge,r.ends]){
 const spec=specs.find(j=>j.id===tool.id)
 assert.ok(spec.refs.includes(r.code))
 assert.deepEqual(binary(build.aid(spec)),tool.file)
 if(tool===r.ends)assert.ok(spec.rotate)
}
for(const opt of [
 {plate:true,lid:'overlay',join:'straight',grain:'horizontal',capStock:13.5,stockForm:'sheet'},
 {lid:'inset',join:'u',grain:'horizontal',thickness:10,kerf:1.4},
 {join:'flat',width:384,bed_x:100,bed_y:100,grain:'horizontal',stockForm:'sheet'}
]){
 const j=job(undefined,{...trio,...opt})
 const w=checkWall(j,j.data.list.items.find(p=>p.kind==='wall'&&p.seat).id,false)
 assert.equal(w.miter,opt.lid===undefined)
 assert.equal(w.blank.turn,false)
 if(opt.join==='flat'){
  assert.equal(w.slot.flat,true)
  assert.equal(w.marker,null)
  assert.match(w.steps.find(s=>s.kind==='register').title,/paper/)
 }
}
const blocks=job(undefined,{join:'butterfly',thickness:3})
assert.throws(()=>makeWallReview(build,blocks.d,blocks.data,blocks.plan,false,blocks.data.list.items.find(p=>p.kind==='wall'&&p.seat).id),/pocket/)
console.log('Saw walls passed for '+layouts.length+' layouts, both grain axes, slot pairs, jig contact, kerf and CAD shape.')
