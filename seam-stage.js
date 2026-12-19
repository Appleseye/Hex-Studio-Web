import * as T from 'three'
import {studioOrbit} from './orbit.js'
import {studioMaterial,woodCoordinates} from './scene.js'
import {shopPencil,miterMark} from './shop-marks.js'
import {lid,capSize} from './fabrication.js'
import {showRingFit} from './ring-stage.js'

// Keep all parts in the original job frame. The ring is stood on its rim
// for fitting. For the joint inspection, turn the pair over together about
// the normal to the wall so the open rims face up and the key enters down.
export function createSeamStage(stage,r,d,inch,onPose,onInteraction,existingRenderer){
 const renderer=existingRenderer||new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
 if(!existingRenderer)renderer.setPixelRatio(Math.min(1.8,devicePixelRatio))
 const canvas=renderer.domElement
 if(canvas.parentElement!==stage)stage.append(canvas)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,50000)
 camera.up.set(0,0,1)
 const orbit=studioOrbit(camera,canvas),scene=new T.Scene(),root=new T.Group(),rack=new T.Group()
 const owned=[],use=m=>(owned.push(m),m)
 const previousClip=renderer.localClippingEnabled
 let observer,frame=0,index=-1,orientation,home,bounds
 const queue=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;renderer.render(scene,camera)})}
 const pause=()=>{orientation=null;onPose?.(null);onInteraction?.()}
 function dispose(){
  observer?.disconnect();cancelAnimationFrame(frame)
  canvas.removeEventListener('wheel',pause,true)
  orbit.dispose();renderer.localClippingEnabled=previousClip
  for(const m of owned)m.dispose()
  if(!existingRenderer){renderer.dispose();renderer.forceContextLoss();canvas.remove()}
 }
 try{
  const lamp=new T.DirectionalLight(0xfff5e7,3.05),fill=new T.DirectionalLight(0xffedd9,2.55)
  lamp.position.set(-.53,-.5,1);fill.position.set(.22,.52,-1)
  scene.add(root,lamp,fill,new T.HemisphereLight(0xfff6ef,0xe1d5d7,1.42));root.add(rack)
  const finish={...d,wood:'Walnut',sheen:'Matte',stain:'Espresso',strength:62,lightRig:'Studio'}
  const wood=use(studioMaterial(null,d.width,new Float32Array(6).fill(-1),true,finish))
  const pencil=shopPencil(use),inkMarks=[],sideMarks=[]
  const line=color=>use(new T.LineBasicMaterial({color,transparent:true,opacity:.85}))
  const edge=line(0x281311),selected=line(0xffbf74)
  const flat=use(new T.MeshStandardMaterial({color:0x69cfc0,roughness:.69}))
  const fork=use(new T.MeshStandardMaterial({color:0xe9a960,roughness:.69}))
  const focus=use(new T.MeshStandardMaterial({color:0xffb54c,emissive:0x773607,roughness:.74}))
  const muted=use(new T.MeshStandardMaterial({color:0x9e6947,roughness:.79}))
  const tiles=new Map(r.tiles.map(t=>[t.i+1,t])),tile=tiles.get(r.tile)
  const objects=[],profiles=new Map()
  function part(id,g,m,start,tileId,side){
   const body=new T.Mesh(g,m)
   if(!g.userData.edges)g.userData.edges=use(new T.EdgesGeometry(g,23))
   const outline=new T.LineSegments(g.userData.edges,edge)
   body.add(outline);rack.add(body)
   const item={id,body,outline,start,tileId,side}
   objects.push(item)
   return item
  }
  const w=d.thickness,fit=r.fit
  for(const obj of r.objects){
   const {tile:tileId,side,id,vertProperties,triVerts}=obj
   const src=new T.BufferGeometry()
   src.setAttribute('position',new T.BufferAttribute(vertProperties,3))
   src.setIndex(new T.BufferAttribute(triVerts,1))
   const g=use(src.toNonIndexed());src.dispose();g.computeVertexNormals();g.computeBoundingBox()
   if(!tileId){
    g.translate(0,0,-(g.boundingBox.max.z+g.boundingBox.min.z)/2)
    g.rotateX(Math.PI/2);profiles.set(id,g)
    continue
   }
   const t=tiles.get(tileId),position=g.attributes.position
   const colors=new Float32Array(3*position.count).fill(1)
   if(d.numbers&&side==null)for(let i=0;i<position.count;i++){
    if(Math.abs(position.getZ(i)-t.h+capSize(d)-.6)<.002&&g.attributes.normal.getZ(i)<-.99)colors.fill(.055,i*3,i*3+3)
   }
   g.setAttribute('color',new T.BufferAttribute(colors,3))
   woodCoordinates(g,t,finish,r.sources,id)
   const m=part(id,g,wood,new T.Vector3(t.x,t.y,0),tileId,side)
   if(tileId!==r.tile||side==null)continue
   const a=t.points[side],b=t.points[(side+1)%t.n]
   const u=b[0]-a[0],v=b[1]-a[1],L=Math.hypot(u,v)
   m.normal=new T.Vector3(v/L,-u/L,0)
   const height=t.h-(lid(d)==='overlay'?capSize(d):0)
   const room=height-(fit?.depth||0)
   inkMarks.push(pencil(m.body,id,[(a[0]+b[0])/2,(a[1]+b[1])/2,height-room*.35],
    [u,v,0],[0,0,1],L*.64,room*.29))
   if(lid(d)==='miter')sideMarks.push({a,b,side,profile:obj.profile,wall:m.body})
  }
  const cap=objects.find(m=>m.id===r.cap).body
  for(const {a,b,side,profile,wall} of sideMarks){
   for(const back of [false,true])inkMarks.push(pencil(back?cap:wall,...miterMark(a,b,tile.h,w,side,back,profile)))
  }
  const key=r.keys.find(k=>k.id===r.keyId)
  const keyMarks=new Map()
  for(const {id,variant,x,y,a} of r.keys){
   const m=part(id,profiles.get(variant),variant==='flat'?flat:fork,new T.Vector3(x,y,0))
   m.body.rotation.z=a
   const {min,max}=m.body.geometry.boundingBox
   keyMarks.set(id,pencil(m.body,id,[0,0,0],[1,0,0],[0,-1,0],(max.x-min.x)*.78,(max.y-min.y)*.75))
  }
  // For a cutaway, clip each real part on the same world plane. Close
  // both wall sections from the slot shoulder to the actual cap edge.
  const section=new T.Group()
  scene.add(section)
  const bands=[]
  if(r.band)for(const released of [false,true]){
   const group=new T.Group()
   showRingFit(group,r.band,use,released)
   root.add(group);bands.push(group)
  }
  const cut=[new T.Plane(new T.Vector3(0,1,0),0)]
  if(key){
   for(const [i,n] of [r.tile,r.neighbor].entries()){
    const sign=i?1:-1,h=tiles.get(n).h
    const outer=h-(lid(d)==='overlay'?capSize(d):0),inner=outer-(lid(d)==='miter'?w:0)
    const shape=new T.Shape()
    shape.moveTo(0,-fit.depth);shape.lineTo(w*sign,-fit.depth)
    shape.lineTo(w*sign,-inner);shape.lineTo(0,-outer);shape.closePath()
    const g=use(new T.ShapeGeometry(shape).rotateX(Math.PI/2))
    const mat=use(new T.MeshBasicMaterial({color:i?0xc48b65:0xe8bb88,side:T.DoubleSide}))
    section.add(new T.Mesh(g,mat),new T.LineSegments(use(new T.EdgesGeometry(g)),line(0x351c15)))
   }
   const shape=new T.Shape(fit.outline.map(([x,z])=>new T.Vector2(x,-z)))
   const g=use(new T.ShapeGeometry(shape).rotateX(Math.PI/2))
   const mat=use(new T.MeshBasicMaterial({color:key.variant==='flat'?0x58ddc0:0xffb13d,side:T.DoubleSide}))
   const face=new T.Mesh(g,mat)
   face.add(new T.LineSegments(use(new T.EdgesGeometry(g)),line(0x351c15)))
   section.add(face)
  }
  const selectedWall=objects.find(o=>o.id===r.wall)
  const normal=selectedWall.normal,angle=Math.atan2(normal.y,normal.x)
  const along=new T.Vector3(-normal.y,normal.x,0)
  const span=tile.points.map(([x,y])=>x*along.x+y*along.y)
  const rollDistance=Math.max(...span)-Math.min(...span)+tile.flat*.12
  const spread=Math.min(tile.flat*.14,Math.max(w*1.45,tile.flat*.075))
  const lift=Math.max(w*2.5,tile.flat*.21)
  const approach=fit?fit.height+Math.max(w*.4,fit.keyStock*.65):0
  const vec=(...args)=>new T.Vector3(...args)
  const view={Face:[0,-.00001,1],Back:[0,-.00001,-1]}
  function fitView(){
   const W=stage.clientWidth,H=stage.clientHeight
   if(!W||!H||!bounds)return
   renderer.setSize(W,H,false)
   const center=bounds.getCenter(vec()),radius=Math.max(1,bounds.getSize(vec()).length()/2)
   const dir=orientation?vec(...(view[orientation]||home)):camera.position.clone().sub(orbit.target)
   orbit.target.copy(center);camera.position.copy(center).addScaledVector(dir.normalize(),4*radius)
   camera.lookAt(center);camera.updateMatrixWorld()
   const size=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(vec())
   const unit=1.04*Math.max(size.x/Math.max(1,W-26),size.y/Math.max(1,H-105))
   Object.assign(camera,{left:-W*unit/2,right:W*unit/2,top:(H/2+8)*unit,bottom:(-H/2+8)*unit,zoom:1,far:Math.max(radius*10,4*radius+maxSpan)})
   camera.updateProjectionMatrix();orbit.update();queue()
  }
  let maxSpan=0
  function pose(name){orientation=name;fitView();onPose?.(name)}
  function show(i,{ink=true,compare=false}={}){
   const {kind,phase,active,visible}=r.steps[i]
   const ring=phase==='Dry fit',pair=kind==='pair',whole=kind==='whole'
   const check=phase==='Join'&&!pair,detail=kind==='offer'||kind==='seat'
   const open=kind==='spread'?!compare:kind==='ring'&&compare
   const lifted=kind==='cap'?!compare:kind==='close'&&compare
   const match=kind==='cap'&&lid(d)==='miter'
   const offset=kind==='offer'?approach:0
   const sliced=kind==='seat'?!compare:kind==='offer'&&compare
   for(const [j,group] of bands.entries())group.visible=kind==='band'&&j===Number(compare)
   section.visible=sliced
   if(sliced)section.children.at(-1).position.z=offset
   renderer.localClippingEnabled=sliced
   for(const m of [wood,fork,flat,edge,selected])m.clippingPlanes=sliced?cut:null
   const turned=check||pair||!!active
   if(turned)rack.position.set(-key.x,-key.y,0)
   else rack.position.set(-tile.x,-tile.y,0)
   root.rotation.set(turned?Math.PI:0,0,active?0:turned?-angle:ring?-angle-Math.PI/2:0)
   for(const m of objects){
    const {id,body,tileId,side,outline}=m
    const target=id===r.wall||id===r.mate
    body.visible=visible?visible.includes(id):whole||(ring?tileId===r.tile&&(side!=null||kind==='cap'||kind==='close'):
     pair?tileId===r.tile||tileId===r.neighbor||id===r.keyId:target||detail&&id===r.keyId)
    if(!body.visible)continue
    body.position.copy(m.start)
    if(open&&m.normal)body.position.addScaledVector(m.normal,spread)
    if(id===r.cap){
     // Turn the actual cap face down beside the ring, as in the cap
     // walkthrough. Roll about the selected side to preserve handedness.
     body.quaternion.identity()
     if(lifted&&match){
      body.quaternion.setFromAxisAngle(along,Math.PI)
      body.position.addScaledVector(along,rollDistance)
      body.position.z=tile.h
     }else if(lifted)body.position.z=lift
    }
    const placed=active?.includes(id)
    if(!tileId){
     if(active||whole)body.material=(active?placed:id===r.keyId)?focus:muted
     else body.material=key.variant==='flat'?flat:fork
     const mark=keyMarks.get(id)
     mark.visible=ink&&!sliced&&(active?placed:id===r.keyId)
     if(placed&&compare)body.position.z=body.geometry.boundingBox.min.z-w*.6
     else if(id===r.keyId)body.position.z=-offset
    }
    outline.material=(active?placed:ring?id===r.wall:id===r.keyId)?selected:edge
   }
   for(const mark of inkMarks)mark.visible=ink&&!whole&&!active&&!sliced
   if(index===i&&!match){queue();return}
   index=i
   root.updateMatrixWorld(true)
   bounds=new T.Box3()
   if(kind==='band')for(const group of bands)bounds.expandByObject(group)
   for(const {body,normal,id,tileId,start} of objects)if(body.visible||active){
    const box=body.geometry.boundingBox.clone().applyMatrix4(body.matrixWorld)
    if(active){
     // Fix the camera for the entire placement sequence on the full
     // footprint, independent of scrub direction or earlier comparisons.
     const matrix=new T.Matrix4().makeRotationZ(tileId?0:body.rotation.z).setPosition(start)
     box.copy(body.geometry.boundingBox).applyMatrix4(matrix.premultiply(rack.matrixWorld))
     if(!tileId)box.max.z+=-body.geometry.boundingBox.min.z+w*.6
    }
    bounds.union(box)
    if(ring&&normal&&['spread','ring'].includes(kind)){
     const axis=normal.clone().applyQuaternion(root.quaternion)
     bounds.union(box.translate(axis.multiplyScalar(open?-spread:spread)))
    }
    if(ring&&id===r.cap&&!match)bounds.union(box.translate(vec(0,0,lifted?-lift:lift)))
   }
   maxSpan=bounds.getSize(vec()).length()
   if(detail){
    // Frame the working area at the open rim. Moving from offer to seat
    // retains the same scale and keeps the ends of tall walls out of frame.
    const span=Math.max(fit.width*.84,fit.height*.89)
    bounds=new T.Box3(vec(-span,-span*.41,-span*1.12),vec(span,span*.41,approach+.12*span))
   }
   home=whole?[.64,-1,.9]:active?[.06,-.31,1]:pair?[.14,-.43,1]:detail?[.33,-1,.4]:check?[.6,-.77,1.1]:kind==='band'?[.46,-.79,.55]:match&&lifted?[0,-.2,1]:
    kind==='cap'||kind==='close'?[.63,-1,.6]:[.46,-.79,1.15]
   pose('Angle')
  }
  orbit.addEventListener('change',queue)
  orbit.addEventListener('start',pause)
  canvas.addEventListener('wheel',pause,{capture:true,passive:true})
  observer=new ResizeObserver(fitView);observer.observe(stage)
  return {show,pose,dispose}
 }catch(error){dispose();throw error}
}
