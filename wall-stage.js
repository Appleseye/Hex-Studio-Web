import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {studioMaterial} from './scene.js'
import {studioOrbit} from './orbit.js'
import {shopPencil} from './shop-marks.js'
import {stockSize} from './units.js'

// The board, its remaining pieces and the finished part all carry the
// original grain coordinates. The bench frame changes only at the blank.
export function createWallStage(stage,r,d,inch,onPose,onInteraction,existingRenderer){
 const {blank,board,states,steps,slot,length:L,height:H}=r
 const {t,w,h,x,y,y0}=blank
 const scale=Math.min(L,H),stroke=Math.max(.16,scale*.0045)
 const renderer=existingRenderer||new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
 if(!existingRenderer)renderer.setPixelRatio(Math.min(1.8,devicePixelRatio))
 const canvas=renderer.domElement
 if(canvas.parentElement!==stage)stage.append(canvas)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,50000)
 camera.up.set(0,0,1)
 const orbit=studioOrbit(camera,canvas),scene=new T.Scene(),root=new T.Group()
 const owned=[],use=value=>(owned.push(value),value),cache=new Map(),layouts=new Map()
 let frame=0,observer,index=-1,orientation,home,bounds
 const queue=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;renderer.render(scene,camera)})}
 const interrupt=()=>{orientation=null;onPose?.(null);onInteraction?.()}
 function dispose(){
  observer?.disconnect();cancelAnimationFrame(frame)
  canvas.removeEventListener('wheel',interrupt,true)
  orbit.dispose()
  for(const item of owned)item.dispose()
  if(!existingRenderer){renderer.dispose();renderer.forceContextLoss();canvas.remove()}
 }
 try{
  const key=new T.DirectionalLight(0xfff5e7,3.05),fill=new T.DirectionalLight(0xffedd9,2.55)
  key.position.set(-.53,-.5,1);fill.position.set(.22,.52,-1)
  scene.add(root,key,fill,new T.HemisphereLight(0xfff6ef,0xe1d5d7,1.42))
  const finish={...d,wood:'Walnut',sheen:'Matte',stain:'Espresso',strength:62,lightRig:'Studio'}
  const wood=use(studioMaterial(null,d.width,new Float32Array(6).fill(-1),true,finish))
  const pencil=shopPencil(use)
  const plain=(color,options)=>use(new T.MeshBasicMaterial({color,...options}))
  const chalk=plain(0xfff2da),gold=plain(0xffbe68),tint=plain(0xffbf7a,{transparent:true,opacity:.24,depthWrite:false})
  const removed=plain(0xff9b54,{transparent:true,opacity:.48,depthWrite:false})
  const edge=use(new T.LineBasicMaterial({color:0x26140f,transparent:true,opacity:.65}))
  const cutEdge=use(new T.LineBasicMaterial({color:0xffb169}))
  const blue=use(new T.MeshStandardMaterial({color:0x78cde6,roughness:.63,flatShading:true}))
  const box=use(new T.BoxGeometry(1,1,1)),pin=use(new T.CircleGeometry(1,24))
  const ring=use(new T.RingGeometry(.78,1,28)),plane=use(new T.PlaneGeometry())
  function add(parent,geometry,material){
   const mesh=new T.Mesh(geometry,material)
   parent.add(mesh)
   return mesh
  }
  function solid(obj,material=wood){
   if(!cache.has(obj)){
    const src=new T.BufferGeometry()
    src.setAttribute('position',new T.BufferAttribute(obj.vertProperties,3))
    if(obj.fiber)src.setAttribute('fiber',new T.BufferAttribute(obj.fiber,2))
    src.setIndex(new T.BufferAttribute(obj.triVerts,1))
    const g=use(src.toNonIndexed());src.dispose()
    const pos=g.attributes.position
    if(obj.fiber)g.setAttribute('color',new T.BufferAttribute(new Float32Array(pos.count*3).fill(1),3))
    g.computeVertexNormals();g.computeBoundingBox()
    cache.set(obj,{g,lines:use(new T.EdgesGeometry(g,23))})
   }
   const {g,lines}=cache.get(obj)
   const mesh=add(root,g,material)
   mesh.add(new T.LineSegments(lines,material===removed?cutEdge:edge))
   return mesh
  }
  function line(parent,[a,b],[c,e],z,mat=chalk,weight=stroke){
   const m=add(parent,box,mat)
   m.scale.set(Math.hypot(a-c,b-e),weight,.035)
   m.position.set((a+c)/2,(b+e)/2,z)
   m.rotation.z=Math.atan2(e-b,c-a)
  }
  const faceText=(parent,text,X,Y,W,A,turn=false)=>pencil(parent,text,[X,Y,t],
   turn?[0,1,0]:[1,0,0],turn?[-1,0,0]:[0,1,0],W,A)
  // Keep marks on the correct side of each kerf. Batch the static lettering
  // and lines by material so a crowded board takes only a few draws.
  function labelBoard(body){
   const {geometry:g}=body
   if(layouts.has(g)){body.add(layouts.get(g));return}
   const {min,max}=g.boundingBox,layer=new T.Group()
   const lw=Math.max(stroke,Math.min(Math.max(max.x-min.x,max.y-min.y)/840,scale/45))
   for(const p of board.map){
    const X=p.x-x,Y=p.y-y,W=p.w,A=p.h
    if(X<min.x-.002||Y<min.y-.002||X+W>max.x+.002||Y+A>max.y+.002)continue
    const active=p.id===r.id
    const corners=[[X,Y],[X+W,Y],[X+W,Y+A],[X,Y+A]]
    for(let i=0;i<4;i++)line(layer,corners[i],corners[(i+1)%4],t+.04,active?gold:chalk,(active?1.8:1)*lw)
    if(active){
     const m=add(layer,plane,tint)
     m.position.set(X+W/2,Y+A/2,t+.02);m.scale.set(W,A,1)
    }
    for(const k of p.keys||[{id:p.id,x:0,y:0,w:W,h:A}]){
     const u=X+k.x+k.w/2,v=Y+k.y+k.h/2
     if(p.kind!=='wall'){faceText(layer,k.id,u,v,k.w*.77,k.h*.5);continue}
     const across=p.turn?A:W,rise=p.turn?W:A
     const point=(a,b)=>p.turn?[u-b*rise,v+a*across]:[u+a*across,v+b*rise]
     const [tile,side]=k.id.split('-')
     faceText(layer,tile,...point(0,-.14),across*.8,rise*.34,p.turn)
     faceText(layer,side,...point(0,.21),across*.8,rise*.34,p.turn)
     line(layer,point(-.24,.43),point(.24,.43),t+.04,chalk,lw)
    }
   }
   const groups=new Map()
   for(const m of layer.children){
    if(!groups.has(m.material))groups.set(m.material,[])
    m.updateMatrix()
    groups.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrix))
   }
   layer.clear()
   for(const [mat,items] of groups){
    const combined=add(layer,use(mergeGeometries(items)),mat)
    if(mat.transparent&&mat!==tint)combined.renderOrder=3
    for(const item of items)item.dispose()
   }
   layouts.set(g,layer);body.add(layer)
  }
  // A full-length board can reduce a wall ID to a few pixels. Mark the
  // selected strip in the margin as well, anchored at the nearest edge.
  function flag(body){
   const {stockW:W,stockH:A}=blank,span=Math.max(board.w,board.h)
   if(span<6*Math.min(W,A))return
   const sign=y+A/2<board.h/2?-1:1
   const edge=sign<0?-y:board.h-y,near=sign<0?0:A
   const height=Math.min(span*.057,board.w*.145),U=W/2
   const X=Math.max(height*2.5-x,Math.min(U,board.w-x-height*2.5))
   const Y=edge+sign*span*.072,Z=t+.22
   line(body,[X,Y],[U,edge+sign*span*.018],Z,gold,span*.0028)
   if(Math.abs(near-edge)>.01)line(body,[U,edge+sign*span*.018],[U,near],Z,gold,span*.0028)
   faceText(body,r.id,X,Y+sign*height*.62,5*height,height)
  }
  const labels=new Map()
  function measure(value,cx,cy,size,maxWidth){
   const text=stockSize(value,inch)
   if(!labels.has(text)){
    const c=document.createElement('canvas'),ctx=c.getContext('2d')
    const font='600 72px system-ui,sans-serif'
    ctx.font=font;c.width=Math.ceil(ctx.measureText(text).width+14);c.height=104
    ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle='#ffdda3';ctx.fillText(text,c.width/2,c.height/2)
    const texture=use(new T.CanvasTexture(c));texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
    labels.set(text,{ink:plain(0xffffff,{map:texture,transparent:true,depthWrite:false}),ratio:c.width/c.height})
   }
   const {ink,ratio}=labels.get(text),m=add(root,plane,ink)
   const height=Math.min(size,maxWidth/ratio)
   m.position.set(cx,cy,t+.11);m.scale.set(height*ratio,height,1)
  }
  function layout(transfer){
   const {left:a,right:b,center:c,width:W,depth:D}=slot
   const path=slot.path
   for(let i=1;i<path.length;i++)line(root,path[i-1],path[i],t+.06,gold,1.4*stroke)
   if(!transfer){
    // Hatching is confined to actual waste, even on shallow rim slots.
    const spacing=Math.max(3.8*stroke,(W+D)/10)
    for(let u=-D+spacing;u<W;u+=spacing){
     line(root,[a+Math.max(0,u),Math.max(0,-u)],[a+Math.min(W,u+D),Math.min(D,W-u)],t+.04,gold,.7*stroke)
    }
    return
   }
   for(const [u,v] of r.marks){
    const dot=add(root,pin,chalk)
    dot.position.set(u,v,t+.1);dot.scale.setScalar(Math.min(stroke*2.9,W*.17))
   }
   const tag=scale*.105,z=t+.045
   const tick=(x,y)=>line(root,[x-1.8*stroke,y-1.8*stroke],[x+1.8*stroke,y+1.8*stroke],z,gold)
   // Project width to the open rim. The depth baseline starts at that
   // rim, not at the back of the stock or at the top of the gauge.
   const v=-scale*.065
   for(const u of [a,b]){line(root,[u,0],[u,v-3*stroke],z,gold,.65*stroke);tick(u,v)}
   line(root,[a,v],[b,v],z,gold)
   measure(W,c,v-tag*.7,tag,L*.8)
   const sign=a<L-b?1:-1,from=sign>0?b:a
   const space=Math.max(a,L-b),offset=Math.min(.18*space,.07*scale),u=from+sign*offset
   for(const height of [0,D]){
    line(root,[from,height],[u+sign*3*stroke,height],z,gold,.65*stroke);tick(u,height)
   }
   line(root,[u,0],[u,D],z,gold)
   measure(D,from+sign*(space+offset)/2,D/2,tag,(space-offset)*.88)
  }
  function wallMarks(part,step){
   const room=H-(slot?.depth||0)
   const tick={width:Math.min(L*.43,room*1.45),y:H-.075*room}
   line(part,[(L-tick.width)/2,tick.y],[(L+tick.width)/2,tick.y],t+.05)
   faceText(part,r.id,L/2,H-.35*room,L*.64,room*.29)
   if(step.kind==='finished'&&r.miter){
    // Same mating face and lettering orientation as the exploded tile.
    const a=t*Math.tan(r.left*Math.PI/180),b=t*Math.tan(r.right*Math.PI/180),dir=r.edgeDir
    pencil(part,r.id.split('-')[1],[L/2+.44*(a-b),H-t/2,t/2],
     [dir,0,0],[0,-dir,-dir],(L-.88*(a+b))*.86,t*1.06)
   }
  }
  // Turning around the vertical wall axis keeps the cap end uppermost
  // and reverses left and right when the inside face comes into view.
  const view={Face:[0,-.00001,1],Back:[0,.00001,-1]}
  function fit(){
   const W=stage.clientWidth,A=stage.clientHeight
   if(!W||!A||!bounds)return
   renderer.setSize(W,A,false)
   const center=bounds.getCenter(new T.Vector3()),radius=Math.max(1,bounds.getSize(new T.Vector3()).length()/2)
   const dir=orientation?new T.Vector3(...(view[orientation]||home)):camera.position.clone().sub(orbit.target)
   orbit.target.copy(center);camera.position.copy(center).addScaledVector(dir.normalize(),4*radius)
   camera.lookAt(center);camera.updateMatrixWorld()
   const extent=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
   const unit=1.06*Math.max(extent.x/Math.max(1,W-26),extent.y/Math.max(1,A-105))
   Object.assign(camera,{left:-W*unit/2,right:W*unit/2,top:(A/2+8)*unit,bottom:(-A/2+8)*unit,zoom:1,far:10*radius})
   camera.updateProjectionMatrix();orbit.update();queue()
  }
  function pose(name){orientation=name;fit();onPose?.(name)}
  function show(i,{ink=true,compare=false}={}){
   const step=steps[i],{kind,state,cut}=step,current=states[state],stock=kind==='stock'||kind==='separate'
   const prior=cut!=null&&(steps[i-1].kind==='blank'?r.rough:states[state-1].part)
   const obj=kind==='finished'?r.final:kind==='blank'?r.rough:compare&&prior?prior:current.part
   root.clear()
   const part=solid(obj)
   if(ink&&stock)labelBoard(part)
   if(ink&&!stock)wallMarks(part,step)
   if(kind==='stock'){
    const pointer=new T.Group()
    flag(pointer);pointer.visible=ink;root.add(pointer)
   }
   const tool=kind==='register'||kind==='transfer'?r.marker:kind==='ends'||kind==='gauge'?r[kind]:null
   const lift=Math.max(7,scale*.19)
   if(tool&&(kind!=='transfer'||compare)){
    const jig=solid(tool.seated,blue)
    if(compare&&kind!=='transfer')jig.position.set(...tool.lift).multiplyScalar(lift)
    if(tool===r.marker){
     const face=jig.geometry.boundingBox.max.z
     for(const [u,v] of r.marks){
      const rim=add(jig,ring,gold)
      rim.position.set(u,v,face+.05);rim.scale.setScalar(Math.min(slot.width*.37,1.75))
      if(compare&&kind==='register'){
       const dot=add(part,pin,gold)
       dot.position.set(u,v,t+.05);dot.scale.setScalar(.94)
       for(let i=0;i<5;i++){
        const guide=add(root,box,chalk)
        guide.position.set(u,v,t+lift*(i+.5)/5);guide.scale.set(.2,.2,lift*.1)
       }
      }
     }
    }
   }
   if(kind==='register'&&!tool||kind==='transfer'&&!(tool&&compare))layout(true)
   if(kind==='blank'){
    line(root,[0,y0],[0,y0+h],t+.05,gold,stroke*2)
    const reference=blank.turn?H:0
    line(root,[0,reference],[w,reference],t+.05,gold,stroke*2)
   }
   if(cut!=null){
    if(kind==='slot'){
     if(compare)layout(false)
     else{
      const waste=solid(current.kerf,removed)
      waste.position.y=-slot.depth-scale*.12
     }
    }else{
     const width=stock?Math.max(stroke,Math.max(...new T.Box3().setFromArray(prior.vertProperties).getSize(new T.Vector3()).toArray())/480):1.65*stroke
     line(root,...step.line,kind==='profile'?-.06:t+.095,gold,width)
     if(step.longLine)line(root,...step.longLine,t+.06,chalk,stroke)
     if(!compare){
      const n=r.cuts[cut].normal
      if(current.offcut){
       const rest=solid(current.offcut)
       if(stock&&ink)labelBoard(rest)
       rest.position.set(...n).multiplyScalar(-scale*(kind==='profile'?.14:.085))
      }
      if(current.kerf)solid(current.kerf,removed).position.set(...n).multiplyScalar(-.7*stroke)
     }
    }
   }
   if(index===i){queue();return}
   index=i
   // Include the lifted tool and separated waste in both views. Comparing
   // the before/after states must never cause a zoom or orbit change.
   bounds=new T.Box3().setFromObject(root)
   if(prior)bounds.union(new T.Box3().setFromArray(prior.vertProperties))
   if(tool){
    const b=new T.Box3().setFromArray(tool.seated.vertProperties)
    bounds.union(b)
    if(kind!=='transfer')bounds.union(b.translate(new T.Vector3(...tool.lift).multiplyScalar(lift)))
   }
   if(kind==='slot')bounds.min.y=Math.min(bounds.min.y,-slot.depth-scale*.12)
   home=stock?[0,-.34,1]:kind==='register'?[-.47,-.96,1.12]:
    kind==='profile'?[0,.29,-1]:kind==='ends'?[-.84,tool.top?1:-1,.24]:
    kind==='gauge'?[1,.5,-.38]:kind==='finished'?[.1,-.5,1.2]:[.29,-.81,1.2]
   pose(kind==='transfer'||kind==='blank'||kind==='trim'?'Face':'Angle')
  }
  orbit.addEventListener('change',queue)
  orbit.addEventListener('start',interrupt)
  canvas.addEventListener('wheel',interrupt,{capture:true,passive:true})
  observer=new ResizeObserver(fit);observer.observe(stage)
  return {show,pose,dispose}
 }catch(error){dispose();throw error}
}
