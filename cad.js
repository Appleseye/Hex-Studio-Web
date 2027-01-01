import {panelTile} from './parts.js'
import {reliefBody,vault,backing as sectionBacking} from './curved-shell.js'
import {ledgeThickness} from './rim-id.js'
import {printSocketOffset,socketRise} from './joints.js'
import {shoePath,beltRidges,reliefRadius,reliefSlot} from './belt.js'
import {jigMarks,grooveMarks} from './jigMarks.js'
import init from 'manifold-3d'
import {engraving} from './engraving.js'
import {filamentModel} from './filament.js'
import {tabSpec,tabRoot,tabSlope} from './assembly.js'
import {markRects,fork,uKey,lid,capSize,straight,wallSet,blockDepth,openBack,panels,base as bottom,backing} from './fabrication.js'
import {printPad,deepPrint,keyDepth,keyScale,samplePath,butterfly,stripKey} from './joints.js'
import {slotProfile,keyProfile} from './fabrication.js'
export const radius=1.8
export const outline=samplePath(butterfly())
export const keyShape=d=>uKey(d)?samplePath(keyProfile(fork(d)),Math.PI/80):straight(d)?samplePath(stripKey(d),Math.PI/80):(d?.method==='cnc'||d?.method==='panel')?samplePath(butterfly(keyScale(d)),Math.PI/80):deepPrint(d)&&keyScale(d)!==1?samplePath(butterfly(keyScale(d))):outline
// Copy triples directly into the kernel's buffers. A flattened JS array
// would hold a second copy of every coordinate and index during export.
function triples(rows,Type){
 const data=new Type(3*rows.length)
 for(let i=0;i<rows.length;i++){
  const p=rows[i]
  data[3*i]=p[0];data[3*i+1]=p[1];data[3*i+2]=p[2]
 }
 return data
}
export async function kernel(){
 const m=await init(globalThis.embeddedWasm?{wasmBinary:globalThis.embeddedWasm,locateFile:name=>name}:{});m.setup()
 const {Manifold:M,CrossSection:C}=m
 const snugPaths=new Map()
 function snugPath(d){
  const scale=keyScale(d)
  if(!snugPaths.has(scale)){
   const baseWing=new C([keyShape(d)]),snug=baseWing.offset(.05,'Miter')
   snugPaths.set(scale,snug.toPolygons()[0])
   baseWing.delete();snug.delete()
  }
  return snugPaths.get(scale)
 }
 function build(d,t,pieces,clip=false,record){
  if(t?.resolvedKey)d={...d,resolvedKey:t.resolvedKey,jointDepth:t.jointDepth??d.jointDepth}
  const owned=[],keep=o=>(owned.push(o),o)
  const section=p=>keep(new C([p]))
  const cube=(size,at)=>keep(keep(M.cube(size)).translate(at))
  const move=(solid,z)=>keep(solid.translate([0,0,z]))
  const rot=(solid,angle)=>keep(solid.rotate([0,0,angle]))
  const add=a=>keep(M.union(a))
  const hull=a=>keep(M.hull(a))
  try{
   if(!t){
    const key=section(deepPrint(d)?snugPath(d):keyShape(d))
    return keep(key.extrude(uKey(d)?fork(d).keyStock:straight(d)?6:keyDepth(d))).getMesh()
   }
   const cap=capSize(d),style=lid(d)
   const {h,sides}=t,a=t.flat/2,bw=t.face?.bevel?.width??(style==='overlay'&&d.bevel_enabled?d.bevel_width:0)
   const bh=t.face?.bevel?.height??(bw?d.bevel_height:0)
   const hex=b=>section(t.points.map(([x,y])=>[x*(1-b/a),y*(1-b/a)]))
   const shell=hex(0),body=[]
   if(t.section){
    // A coarse backing can carry a dense relief without sending all its
    // top triangles through every Boolean. Clipped bodies supply a closed
    // mesh when their footprint cannot be represented by the box.
    const {body:mesh,base}=t.section
    body.push(mesh?keep(new M(new m.Mesh64(mesh))):keep(shell.extrude(base)))
   }else if(t.face){
    const {vertices,indices}=reliefBody(t,d)
    body.push(keep(new M(new m.Mesh64({numProp:3,vertProperties:triples(vertices,Float64Array),triVerts:triples(indices,Uint32Array)}))))
   }else{
    body.push(keep(shell.extrude(h-bh)))
    if(bh)body.push(move(keep(shell.extrude(bh,0,0,(a-bw)/a)),h-bh))
   }
   const stock=d.method==='cnc'||d.method==='panel'
   const wing=!stock&&sides.length?section(keyShape(d)):null
   const union=[],cuts=[]
   if(stock){
    union.push(add(body))
    if(d.method==='panel'){
     const inside=section((record?.sides??wallSet(t,d)).map(s=>s.inner))
     if(openBack(d)){
      const hollow=move(keep(inside.extrude(h-cap+.02)),-.02)
      union[0]=keep(union[0].subtract(hollow))
     }else cuts.push(move(keep(inside.extrude(h-bottom-cap)),bottom))
    }
   }else{
    const footprint=t.section?.body?keep(body[0].slice(.1)):shell
    const {wall,roof}=sectionBacking(t.face?.low,t.section&&!d.heavyBacking)
    const cavity=t.joints?keep(footprint.offset(-wall,'Miter')):hex(2.4)
    // An open test wall needs no cap over the clipped cavity.
    const hollow=clip&&t.rimDown?h+.04:(t.face?.low??h)-roof+.02
    let inner=move(keep(cavity.extrude(hollow)),-.02)
    if(t.face){
     // Repeated open bays support the common floor under the relief.
     // The cavity clips these transverse profiles to the actual polygon.
     const {left,bay,web,count,H,axis,front,run,slope}=vault(t,d)
     if(slope>0||count>1){
      const paths=Array.from({length:count},(_,i)=>{
       const x=left+i*(bay+web),y=x+bay
       return [[x,-.1],[y,-.1],[y,H-slope],[y-slope,H],[x+slope,H],[x,H-slope]]
      })
      const tool=keep(keep(keep(new C(paths)).extrude(run)).rotate([90,0,0]))
      const bays=axis?keep(rot(tool,90).translate([front,0,0])):keep(tool.translate([0,front+run,0]))
      inner=keep(inner.intersect(bays))
     }
     if(d.numbers&&t.printMark?.ledge){
      const [x,y,w,l]=t.printMark.ledge
      inner=keep(inner.subtract(cube([w,l,ledgeThickness+.1],[x,y,-.1])))
     }
     if(t.section&&t.joints.length){
      // Reserve the complete socket in the cavity before subtracting it.
      // An irregular seam can turn through both halves of the butterfly.
      // Clipping the reserve to the section prevents overlapping neighbors.
      const {reach,half}=printPad(keyScale(d),t)
      const block=cube([reach*2,half*2,H+.2],[-reach,-half,-.1])
      const pads=t.joints.map(({angle,x,y})=>keep(rot(block,angle).translate([x,y,0])))
      inner=keep(inner.subtract(add(pads)))
     }
    }
    if(t.section){union.push(body[0]);cuts.push(inner)}
    else union.push(keep((t.face?body[0]:add(body)).subtract(inner)))
   }
   // Keep the roof and the 45 degree transition. On short tiles the
   // ramp terminates in the face instead of extending beyond it.
   function flange(depth){
    if(openBack(d))return cube([blockDepth(d.thickness)+.2,backing.width,backing.height],[a-d.thickness-blockDepth(d.thickness),-backing.width/2,0])
    const {reach,half,radius:r,roof}=printPad(keyScale(d),t,depth)
    const footprint=[[a,-half],[a,half]]
    for(const sign of [1,-1])for(let j=0;j<=8;j++){
     const theta=(sign===1?0:Math.PI/2)+j*Math.PI/16
     footprint.push([a-reach+r-r*Math.sin(theta),sign*(half-r)+r*Math.cos(theta)])
    }
    const pad=hull([keep(section(footprint).extrude(roof)),cube([2.4,2*half,roof+reach-2.4],[a-2.4,-half,0])])
    const stop=(t.face?.low??h)-bh
    return roof+reach-2.4>stop?keep(pad.intersect(cube([reach+1,2*half+2,stop],[a-reach-.5,-half-1,0]))):pad
   }
   const u=uKey(d),f=u?fork(d):null
   function rimSlot(){
    if(!f.relief)return cube([d.thickness+.2,f.slot,f.depth+.02],[a-d.thickness-.1,-f.slot/2,-.02])
    const face=slotProfile(-f.slot/2,f)
    face[0][1]=face.at(-1)[1]=-.02
    const tool=keep(section(samplePath(face,Math.PI/80).reverse()).extrude(d.thickness+.2))
    return keep(rot(keep(tool.rotate([90,0,0])),90).translate([a-d.thickness-.1,0,0]))
   }
   function socket(depth){
    if(u)return rimSlot()
    const profile=stock?section(samplePath(straight(d)?stripKey(d,.1):butterfly(keyScale(d),.1),Math.PI/80)):
     keep(wing.offset(t.tabs?tabSpec.clearance:printSocketOffset,'Miter'))
    if(t.face||t.rimDown){
     // Keep the full pocket through the last engaged layer. Above it,
     // close both edges inward at 45 degrees to leave only a short bridge.
     const rise=socketRise(keyScale(d)),half=4.1*keyScale(d)+.2,end=depth+rise
     const roof=[[-half,-.1],[half,-.1],[half,depth],[half-rise,end],[-half+rise,end],[-half,depth]]
     const length=8*keyScale(d)+1
     const wedge=keep(rot(keep(keep(section(roof).extrude(2*length)).rotate([90,0,0])),90).translate([-length,0,0]))
     const voidBody=move(keep(profile.extrude(end+.2)),-.02)
     return keep(keep(voidBody.intersect(wedge)).translate([a,0,0]))
    }
    return keep(keep(profile.extrude(depth+.02)).translate([a,0,-.02]))
   }
   // The projecting half ramps only on face-down prints. A pair uses
   // the same working depth on both sides, plus the tab's axial play.
   function tongue(depth){
    const {reach,half,overlap}=tabSpec,root=tabRoot(depth),slope=tabSlope(t)
    const xz=[[-overlap,0],[reach+.1,0],[reach+.1,root-slope*(reach+.1)],[0,root],[-overlap,root]]
    const wedge=keep(keep(keep(section(xz).extrude(2*half)).rotate([90,0,0])).translate([0,half,0]))
    return keep(keep(keep(wing.extrude(root)).intersect(wedge)).translate([a,0,0]))
   }
   const fittings=new Map()
   for(const [i,s] of sides.entries()){
    const joint=t.joints?.[i],depth=t.seamDepths?.[i]??keyDepth(d)
    const place=solid=>joint?keep(rot(keep(solid.translate([-a,0,0])),joint.angle).translate([joint.x,joint.y,0])):
     rot(solid,t.start+360*s/t.n)
    if(!fittings.has(depth))fittings.set(depth,{})
    const fit=fittings.get(depth)
    if(t.tabs?.includes(s)){
     union.push(place(fit.tab??=tongue(depth)))
     continue
    }
    if(!t.section&&(!stock||openBack(d)&&!u&&blockDepth(d.thickness)))union.push(place(fit.pad??=flange(depth)))
    cuts.push(place(fit.slot??=socket(depth)))
   }
   // Seven-segment recesses face the underside. The short bar defines orientation.
   if(d.numbers&&(stock||t.printMark!==null)){
    const z=openBack(d)?h-cap:stock?0:h-2.4
    const id=engraving(d,t)
    if(id){
     // A translated cone swept between the two tip positions. Extend
     // below the face so the Boolean has no coincident cap.
     const cone=keep(M.cylinder(id.depth+.02,id.radius*(1+.02/id.depth),0,24))
     const tip=([x,y])=>keep(cone.translate([x,y,z-.02]))
     for(const line of id.strokes)cuts.push(hull(line.map(tip)))
    }else{
     const start=openBack(d)?h-cap-.02:stock||t.face?-.02:h-2.42
     cuts.push(add(markRects(t).map(([x,y,w,l])=>cube([w,l,.62],[x-w/2,y-l/2,start]))))
    }
   }
   const base=add(union),tools=cuts.length?add(cuts):null,result=tools?keep(base.subtract(tools)):base
   if(pieces&&d.method==='panel'){
    // Build each blank in assembled coordinates. Apply the same recesses as
    // the bonded model, including seats crossing a wall and backing block.
    const group=record??panelTile(d,t),walls=group.sides
    const prism=(points,z,height)=>move(keep(section(points).extrude(height)),z)
    const save=(name,blank)=>{
     const part=tools?keep(blank.subtract(tools)):blank
     if(!part.volume())throw Error('Empty panel '+name)
     pieces.push({name,mesh:part.getMesh()})
    }
    const lid=move(keep(shell.extrude(cap-bh)),h-cap)
    const at=(p,z)=>[...p,z]
    const inner=walls.map(s=>s.inner)
    save('cap',style==='miter'?hull([...inner.map(p=>at(p,h-cap)),...t.points.map(p=>at(p,h))]):
     style==='inset'?prism(inner,h-cap,cap):bh?add([lid,body[1]]):lid)
    if(group.panels[1])save('base',keep(shell.extrude(group.panels[1].stock)))
    for(const {localName,points,z,wall} of group.walls){
     save(localName,style==='miter'?hull([...points.map(p=>at(p,z)),...points.map((p,k)=>at(p,k<2?h:h-cap))]):prism(points,z,wall.h))
    }
    for(const pad of group.pads)save(pad.localName,prism(pad.points,pad.z,pad.h))
   }
   if(!result.volume())throw Error('Empty mesh')
   if(clip){
    const width=printPad(keyScale(d),t).reach+1.5
    const extra=t.tabs?.length?tabSpec.reach+.1:0
    const strip=cube([a*3,width+extra,h+2],[-1.5*a,t.start===90?a-width:-a-extra,-1])
    return keep(result.intersect(strip)).getMesh()
   }
   return result.getMesh()
  }finally{for(const o of owned.reverse())o.delete()}
 }
 build.keyPath=d=>deepPrint(d)?snugPath(d):keyShape(d)
 // Cut a single retained workpiece in bench coordinates. The kerf is
 // measured normal to the plane, including on inclined cuts.
 build.sawSequence=(size,origin,cuts,reference,placement)=>{
  const owned=[],keep=o=>(owned.push(o),o)
  function snapshot(s){
   if(s.isEmpty())return null
   const {triVerts,vertProperties}=s.getMesh()
   return {triVerts,vertProperties,volume:s.volume()}
  }
  try{
   let stock=keep(keep(M.cube(size)).translate(origin))
   const states=[{part:snapshot(stock)}]
   for(const {normal,distance,kerf,slot,turnBefore} of cuts){
    // Vertical grain packs the wall top toward the left of the board.
    // Turn the separated blank to rim-down before sizing it.
    if(turnBefore)stock=keep(keep(stock.rotate([0,0,-90])).translate([0,turnBefore,0]))
    if(slot){
     // A stopped, square-ended opening through the full thickness. Keep
     // the wood on both sides. Only the material inside the slot is waste.
     const tool=keep(keep(M.cube([slot.width,slot.depth+.1,size[2]+.2])).translate([slot.left,-.1,-.1]))
     const [waste,piece]=stock.split(tool).map(keep)
     if(piece.isEmpty()||Math.abs(waste.volume()-slot.width*slot.depth*size[2])>1e-4)
      throw Error('The rim slot exceeds the trimmed wall.')
     states.push({part:snapshot(piece),kerf:snapshot(waste),offcut:null})
     stock=piece
     continue
    }
    const [piece,removed]=stock.splitByPlane(normal,distance).map(keep)
    const [dust,rest]=removed.splitByPlane(normal,distance-kerf).map(keep)
    if(piece.isEmpty()||removed.isEmpty())throw Error('Check cut position against the remaining stock.')
    states.push({part:snapshot(piece),kerf:snapshot(dust),offcut:snapshot(rest)})
    stock=piece
   }
   // Compare actual occupied space, since two different shapes can have
   // the same volume. The reference has no engraving at this step.
   const target=keep(new M(new m.Mesh(reference)))
   const aligned=placement.matrix?keep(target.transform(placement.matrix)):
    keep(keep(target.rotate([0,0,placement.angle])).translate(placement.delta))
   const mismatch=keep(stock.subtract(aligned)).volume()+keep(aligned.subtract(stock)).volume()
   if(!Number.isFinite(mismatch)||mismatch>Math.max(.01,stock.volume()*1e-5))
    throw Error(placement.matrix?'The cut wall does not match the finished part. Check the slot and miters.':
     'Cut sequence and finished cap disagree. Check the cap profile.')
   return {states,mismatch}
  }finally{for(const obj of owned.reverse())obj.delete()}
 }
 // Retain the real seam and print axes for section tests. Cropping before
 // extrusion avoids building either section's full relief. A winding seam
 // can enter the crop more than once, so keep the island holding the lobe.
 build.sectionFitPlate=(d,pair,{x,y,angle})=>{
  const owned=[],keep=o=>(owned.push(o),o)
  try{
   const r=9,h=10,window=keep(C.square(2*r,true)),theta=angle*Math.PI/180
   const points=[[-r,-r],[r,-r],[r,r],[-r,r]]
   const settings={...d,method:'print',numbers:false,bevel_enabled:false}
   const parts=pair.map(({loops},i)=>{
    const outline=keep(new C(loops.map(loop=>loop.map(([a,b])=>[a-x,b-y]))))
    const islands=keep(outline.intersect(window)).decompose().map(keep)
    const side=i?1:-1,probe=[side*3*Math.cos(theta),side*3*Math.sin(theta)]
    const region=islands.find(piece=>piece.windingNumber([probe])[0])
    if(!region)throw Error('The test cut missed a socket. Check the section map.')
    const body=keep(region.extrude(h)).getMesh64()
    const mesh=build(settings,{h,flat:2*r,points,sides:[0],widePad:true,
     joints:[{x:0,y:0,angle}],section:{body},face:{low:h}})
    const part=keep(new M(new m.Mesh(mesh)))
    if(part.status()!=='NoError'||part.decompose().map(keep).length!==1)
     throw Error('The test cut would leave loose pieces. Check the section map.')
    return keep(part.translate([side*(r+2.5),0,0]))
   })
   const key=keep(new M(new m.Mesh(build(settings))))
   parts.push(keep(key.translate([0,r+7,0])))
   return keep(M.union(parts)).getMesh()
  }finally{for(const s of owned.reverse())s.delete()}
 }
 // A scaled hex gives the test wall short stiffening returns. Keep the
 // production flange, shoulder, pocket and print orientation unchanged.
 build.fitPlate=(d,pair,samples)=>{
  d={...d,rimDown:!!(pair[0].face||d.rimDown),resolvedKey:pair[0].resolvedKey??d.resolvedKey,jointDepth:pair[0].jointDepth??d.jointDepth}
  const owned=[],keep=s=>(owned.push(s),s)
  try{
   const integrated=!!pair[0].tabs
   const pieces=pair.map((tile,i)=>{
    const h=Math.min(tile.h,i?32:26)
    const a=24*keyScale(d)
    const points=Array.from({length:6},(_,j)=>[a/Math.cos(Math.PI/6)*Math.cos(j*Math.PI/3),a/Math.cos(Math.PI/6)*Math.sin(j*Math.PI/3)])
    const tabs=integrated?(i?[]:[0]):undefined
    const mesh=build({...d,numbers:false},{points,n:6,flat:2*a,h,sides:[0],tabs,start:i?90:270,widePad:tile.widePad,rimDown:d.rimDown},null,true)
    samples?.push(mesh)
    const part=keep(new M(new m.Mesh(mesh)))
    const shift=a+(integrated?5:3)
    if(d.rimDown)return keep(part.translate([0,i?-shift:shift,0]))
    return keep(keep(part.rotate([180,0,0])).translate([0,i?shift:-shift,h]))
   })
   if(!integrated){
    const key=build(d)
    samples?.push(key)
    pieces.push(keep(keep(new M(new m.Mesh(key))).translate([0,25+13*(keyScale(d)-1),0])))
   }
   return keep(M.union(pieces)).getMesh()
  }finally{for(const s of owned.reverse())s.delete()}
 }
 build.aid=spec=>{
  const {type,path,targets,height,lip,rotate,feet,lift=0}=spec
  const refs=[],keep=o=>(refs.push(o),o)
  const box=(x,y,w,h)=>keep(keep(M.cube([w,h,lip])).translate([x,y,height]))
  try{
   const shoe=type==='corner'||type==='raised'
   const slab=(p,h)=>{
    const area=p.reduce((sum,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return sum+x*v-y*u},0)
    return keep(keep(new C([area<0?[...p].reverse():p])).extrude(h))
   }
   let body=slab(path,height+lift)
   if(spec.belt){
    // A flat bottom land and 1:1 ramps print without a projecting shelf.
    // Only the central bearing arc gets lips, leaving buckle room on flats.
    const {lip}=spec.belt,H=height+lift
    const slice=(r,z,h)=>keep(slab(shoePath(spec.count,5,r),h).translate([0,0,z]))
    const ribs=beltRidges(spec.centers||[H/2],H).map(([lo,hi])=>{
     const pieces=[slice(lip,lo,hi-lo)]
     if(lo>0)pieces.push(slice(0,lo-lip,.01))
     if(hi<H)pieces.push(slice(0,hi+lip-.01,.01))
     return keep(M.hull(pieces))
    })
    body=keep(M.union([body,...ribs]))
   }
   // Conical entrances are on the bed face. The smaller bore meets the wood.
   const holes=targets.map(([x,y])=>keep(keep(M.cylinder(height+lift+.2,shoe?reliefRadius:1.08,shoe?reliefRadius:.46,32)).translate([x,y,-.1])))
   if(spec.window)holes.push(keep(slab(spec.window,height+.2).translate([0,0,-.1])))
   // Taper towards the stock like the corner holes. Print broad entrances down.
   for(const [[x,y],[u,v]] of spec.dashes||[]){
    const angle=Math.atan2(v-y,u-x)*180/Math.PI
    const tool=keep(keep(new C([[[0,0],[1,0],[1,1],[0,1]]])).translate([-.5,-.5]))
    const slot=keep(keep(tool.scale([Math.hypot(u-x,v-y),2.16])).extrude(height+.2,0,0,[1,.92/2.16]))
    holes.push(keep(keep(slot.rotate([0,0,angle])).translate([(x+u)/2,(y+v)/2,-.1])))
   }
   const half=shoe?reliefSlot(spec.count):0
   if(half)holes.push(keep(keep(M.cube([spec.arm+1,2*half,height+lift+.2])).translate([0,-half,-.1])))
   if(holes.length)body=keep(body.subtract(keep(M.union(holes))))
   if(feet)body=keep(M.union([body,...feet.map(p=>slab(p,lift))]))
   if(shoe){
    const strokes=keep(new C(jigMarks(spec),'NonZero'))
    const die=keep(keep(strokes.extrude(.7)).translate([0,0,height+lift-.6]))
    body=keep(body.subtract(die))
    if(spec.centers?.length>1){
     for(const side of [-1,1]){
      const theta=side*spec.angle/2,a=theta*Math.PI/180
      const numbers=keep(new C(grooveMarks(spec.centers,side,spec.belt.radius),'NonZero'))
      const end=keep(keep(keep(numbers.extrude(.7)).rotate([90,0,0])).rotate([0,0,90+theta]))
      const u=spec.arm-.55
      body=keep(body.subtract(keep(end.translate([u*Math.cos(a),u*Math.sin(a),0]))))
     }
    }
   }else if(!spec.rock&&!spec.bevelGauge&&type!=='bench-stop'){
    const [w,h]=spec.guide?[spec.guide[0][0]-1,spec.guide.at(-1)[1]-1]:path[2]
    const fences=spec.fences||[[-3,2,3,h-2],[2,-3,w-2,3]]
    body=keep(M.union([body,...fences.map(f=>box(...f))]))
    body=keep(body.mirror([1,0,0]))
   }
   if(rotate)body=keep(body.rotate([0,0,90]))
   const pieces=body.decompose()
   pieces.forEach(keep)
   if(pieces.length!==1||body.volume()<=0)throw Error('Check printed aid geometry.')
   return body.getMesh()
  }finally{for(const ref of refs.reverse())ref.delete()}
 }
 build.filament=filamentModel(m)
 // The snap-fit builder shares the worker's initialized geometry kernel.
 build.manifold=m
 return build
}
export function binary(mesh,h){
 const {triVerts:idx,vertProperties:p,numProp}=mesh
 // The top of a Manifold mesh is already rounded to Float32. Reflect
 // around that same height so decimal dimensions land exactly on Z=0.
 if(h&&p instanceof Float32Array)h=Math.fround(h)
 const buf=new Uint8Array(84+50*idx.length/3),view=new DataView(buf.buffer)
 view.setUint32(80,idx.length/3,true)
 let pos=84
 // Dense photo plates have hundreds of thousands of triangles. Write
 // their STL records directly, without per-face arrays or callbacks.
 function vector(x,y,z){
  view.setFloat32(pos,x,true)
  view.setFloat32(pos+4,y,true)
  view.setFloat32(pos+8,z,true)
  pos+=12
 }
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i]*numProp,b=idx[i+1]*numProp,c=idx[i+2]*numProp
  const ax=p[a],ay=h?-p[a+1]:p[a+1],az=h?h-p[a+2]:p[a+2]
  const bx=p[b],by=h?-p[b+1]:p[b+1],bz=h?h-p[b+2]:p[b+2]
  const cx=p[c],cy=h?-p[c+1]:p[c+1],cz=h?h-p[c+2]:p[c+2]
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
  const len=Math.hypot(x,y,z)||1
  vector(x/len,y/len,z/len)
  vector(ax,ay,az)
  vector(bx,by,bz)
  vector(cx,cy,cz)
  pos+=2
 }
 return buf
}
