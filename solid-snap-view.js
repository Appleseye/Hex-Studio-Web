import * as T from 'three'
import {studioOrbit,viewDirection} from './orbit.js'
import {badge,drawAxes} from './solid-view.js'
import {solidColor} from './solid-colors.js'
import {quillLimits} from './solid-project.js'
import {finishUniforms,timber} from './timber.js'
import {createStudioGrid} from './studio-grid.js'
import {snapMatrix,springDeflection} from './solid-snap.js'

// An open frame has ribs behind and in front of each other. For browsers
// without WebGL, compare depth at each pixel instead of sorting whole parts.
function canvasRenderer(ctx){
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),color=new T.Color()
 const sun=new T.Vector3(-.6,-.9,1.2).normalize()
 let image,depth,screen=new Float32Array()
 return (objects,camera,brightness)=>{
  const {width:w,height:h}=ctx.canvas
  if(image?.width!==w||image.height!==h){
   image=ctx.createImageData(w,h)
   depth=new Float32Array(w*h)
  }
  depth.fill(Infinity)
  const pixels=image.data
  pixels.fill(0)
  const projection=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  for(const body of objects){
   if(!body.visible)continue
   const matrix=projection.clone().multiply(body.matrixWorld)
   const {position}=body.geometry.attributes,ids=body.geometry.index.array
   if(screen.length<position.count*3)screen=new Float32Array(position.count*3)
   for(let i=0;i<position.count;i++){
    a.fromBufferAttribute(position,i).applyMatrix4(matrix)
    screen[3*i]=(1+a.x)*w/2-.5
    screen[3*i+1]=(1-a.y)*h/2-.5
    screen[3*i+2]=a.z
   }
   for(let i=0;i<ids.length;i+=3){
    const p=3*ids[i],q=3*ids[i+1],r=3*ids[i+2]
    const x=screen[p],y=screen[p+1],z=screen[p+2]
    const dx=screen[q]-x,dy=screen[q+1]-y,dz=screen[q+2]-z
    const ex=screen[r]-x,ey=screen[r+1]-y,ez=screen[r+2]-z
    const det=dx*ey-dy*ex
    if(det>=0)continue
    const left=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),right=Math.min(w-1,x+Math.max(0,dx,ex))
    const top=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),bottom=Math.min(h-1,y+Math.max(0,dy,ey))
    if(left>right||top>bottom)continue
    a.fromBufferAttribute(position,ids[i])
    b.fromBufferAttribute(position,ids[i+1])
    c.fromBufferAttribute(position,ids[i+2])
    T.Triangle.getNormal(a,b,c,n).applyQuaternion(body.quaternion)
    const light=.41+.18*n.z+.64*Math.max(0,n.dot(sun))
    color.copy(body.material.color).multiplyScalar(light*brightness).add(body.material.emissive).convertLinearToSRGB()
    for(let j=top;j<=bottom;j++)for(let k=left;k<=right;k++){
     const u=((k-x)*ey-(j-y)*ex)/det,v=((j-y)*dx-(k-x)*dy)/det
     if(u<0||v<0||u+v>1)continue
     const index=j*w+k,d=z+u*dz+v*ez
     if(d>=depth[index])continue
     depth[index]=d
     pixels[4*index]=255*color.r;pixels[4*index+1]=255*color.g
     pixels[4*index+2]=255*color.b;pixels[4*index+3]=255
    }
   }
  }
  ctx.putImageData(image,0,0)
 }
}

// The frame is already in assembly space. Each clip and integrated quill
// share one print frame, with Z pointing out of the seat. The cutaway
// shows the short fork entering the seat before the socket comes down.
export function snapViewer(host,{frame,clip,pieces,diameter,crownColor,bite,sleeve,groups,rise,tip,base:waist},onSelect,onOrbit){
 const joint=pieces.length===1,full=pieces.length===30
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
 const overlay=gl?document.createElement('canvas'):canvas
 const ctx=overlay.getContext('2d'),paint=gl?null:canvasRenderer(ctx)
 canvas.setAttribute('aria-label','Quills with X, Y and Z axes. Drag to orbit, scroll to zoom.'+(onSelect?' Select a quill to inspect it.':''))
 host.append(canvas)
 if(gl){
  overlay.setAttribute('aria-hidden','true')
  overlay.style.cssText='position:absolute;inset:0;pointer-events:none'
  host.append(overlay)
 }
 const scene=new T.Scene(),objects=[]
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,diameter*12)
 camera.up.set(0,0,1)
 // Face the open -Y section of the cutaway. For the five-seat sample
 // look into the gap below the last quill.
 const eye=joint?new T.Vector3(.1,-1,.09):full?viewDirection('Angle'):new T.Vector3(.89,-.45,.36)
 eye.normalize().multiplyScalar(diameter*5)
 camera.position.copy(eye)
 const orbit=studioOrbit(camera,canvas)
 camera.updateMatrixWorld()
 const sky=new T.HemisphereLight(0xfff6eb,0xd2c2cb,1.65)
 const sun=new T.DirectionalLight(0xfff4e2,2.15),rim=new T.DirectionalLight(0xd6eaff,1.15)
 sky.position.set(0,0,1);sun.position.set(-.6,-.9,1.2);rim.position.set(1,.6,.4)
 scene.add(sky,sun,rim)
 const surface=color=>new T.MeshStandardMaterial({color,roughness:.62,flatShading:true})
 const blue=surface('#addaf5'),teal=surface('#23bbaa')
 const stroke=.16*diameter,spread=joint?stroke:.12*diameter,clipStroke=joint?11:0
 const bounds=new T.Box3(),point=new T.Vector3()
 function geometry({vertProperties,triVerts}){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(vertProperties,3))
  g.setIndex(new T.BufferAttribute(triVerts,1))
  return g
 }
 function add(g,material,matrix=new T.Matrix4(),travel=0){
  const body=new T.Mesh(g,material)
  body.applyMatrix4(matrix)
  objects.push(body);scene.add(body)
  if(full)return body
  // Measure both ends of the entire stroke once in the home view. A
  // linear path stays inside these bounds at all intermediate positions.
  const view=camera.matrixWorldInverse.clone().multiply(matrix)
  const {position}=g.attributes
  for(let i=0;i<position.count;i++){
   bounds.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(view))
   if(travel){
    point.fromBufferAttribute(position,i);point.z+=travel
    bounds.expandByPoint(point.applyMatrix4(view))
   }
  }
  return body
 }
 const chassis=add(geometry(frame),blue)
 // Keep the shared clip and the exported vertices untouched. At most
 // one seat is moving, so one writable copy serves every insertion.
 const clipGeometry=geometry(clip),flexed=clipGeometry.clone()
 flexed.attributes.position.setUsage(T.DynamicDrawUsage)
 function bend(lift,shortEnd){
  const src=clipGeometry.attributes.position,dst=flexed.attributes.position
  for(let i=0;i<src.count;i++){
   const x=src.getX(i),travel=springDeflection(src.getZ(i),lift,shortEnd,bite)
   dst.setX(i,x-Math.sign(x)*travel)
  }
  dst.needsUpdate=true
  return flexed
 }
 // One working copy for every seat. Never write a preview edit into
 // the original worker result, which may be reused for a later view.
 const mesh=pieces[0].mesh
 const unit=geometry({...mesh,vertProperties:mesh.vertProperties.slice()})
 const pos=unit.attributes.position.setUsage(T.DynamicDrawUsage)
 const fiber=new T.BufferAttribute(new Float32Array(2*pos.count),2).setUsage(T.DynamicDrawUsage)
 const shade=new T.BufferAttribute(new Float32Array(3*pos.count),3)
 function grain(i){fiber.setXY(i,pos.getX(i)+.3*pos.getZ(i),pos.getY(i)+.14*pos.getZ(i))}
 for(let i=0;i<pos.count;i++){
  grain(i)
  const light=joint?1:.8+.2*T.MathUtils.smoothstep(pos.getZ(i),0,20)
  shade.setXYZ(i,light,light,light)
 }
 unit.setAttribute('fiber',fiber)
 unit.setAttribute('color',shade)
 const quills=pieces.map(piece=>{
  const seat=new T.Matrix4().fromArray(snapMatrix(piece))
  const axis=new T.Vector3().fromArray(piece.normal),base=new T.Vector3().fromArray(piece.origin)
  const spring=add(clipGeometry,teal,seat,clipStroke)
  const material=surface(crownColor)
  material.vertexColors=true
  material.customProgramCacheKey=()=>'quill-'+material.userData.wood
  material.onBeforeCompile=shader=>{
   const {wood}=material.userData
   if(!wood)return
   timber(shader,{wood},finishUniforms({}))
   shader.uniforms.tileWidth={value:diameter}
   shader.fragmentShader='uniform float tileWidth;\n'+shader.fragmentShader
  }
  const body=add(unit,material,seat,stroke)
  body.userData.id=piece.id
  return {piece,body,spring,axis,base,id:piece.id,seat}
 })
 // Show the closing stroke from outside. A second sleeve can bear on
 // F01 on the full shell. Neither tool needs access inside the frame.
 const coral=surface('#ed8466'),tools=[]
 if(sleeve){
  const g=geometry(sleeve)
  for(const piece of pieces.filter(p=>p.id===30||p.id===1)){
   const matrix=new T.Matrix4().fromArray(snapMatrix(piece,piece.contact))
   const moving=piece.id===30
   const body=add(g,coral,matrix,moving?13:0)
   tools.push({body,base:body.position.clone(),axis:new T.Vector3().fromArray(piece.normal),moving})
  }
 }
 const center=bounds.getCenter(new T.Vector3()).applyMatrix4(camera.matrixWorld)
 const extent=bounds.getSize(new T.Vector3())
 if(full){
  // A worker rebuild can replace the preview after a drag. Use the
  // longest possible quill for framing so changing its rise never zooms.
  center.set(0,0,0)
  const outer=quills[0].base.length()+waist+quillLimits.rise[1]+stroke
  extent.setScalar(2*outer)
 }
 const home={eye:eye.clone(),center:center.clone(),extent:extent.clone()}
 // A shared vertex buffer drives every copy. Only the four tip vertices
 // move during a drag. The waist, socket, pins and assembly axes stay put.
 const tips=[]
 let arrangement=pieces.length,grid,gridDirty=true,light=1,axesTop=0,labels,selected
 let palette,colors={}
 if(!joint&&rise&&tip){
  for(let i=0;i<pos.count;i++)if(Math.abs(pos.getZ(i)-waist-rise)<.001){
   tips.push([i,pos.getX(i)/tip,pos.getY(i)/tip])
  }
 }
 function setProfile(profile){
  if(!tips.length||!profile||(rise===profile.rise&&tip===profile.tip))return
  ;({rise,tip}=profile)
  for(const [i,x,y] of tips){
   pos.setXYZ(i,x*tip,y*tip,waist+rise)
   grain(i)
  }
  fiber.needsUpdate=true
  pos.needsUpdate=true
  unit.computeBoundingSphere()
  gridDirty=true
  queue()
 }
 // Keep the build, exploded view and 30-piece study in one camera.
 // A partial study gets its own center at the junction of the pieces.
 function arrange(n){
  if(n===arrangement)return
  arrangement=n
  gridDirty=true
  if(n===pieces.length){
   eye.copy(home.eye)
   center.copy(home.center)
   extent.copy(home.extent)
  }else{
   const group=quills.filter(({id})=>groups[n].includes(id))
   eye.set(0,0,0)
   for(const {axis} of group)eye.add(axis)
   eye.normalize().add(new T.Vector3(.93,-.61,-.29)).normalize().multiplyScalar(diameter*5)
   camera.position.copy(eye)
   camera.lookAt(0,0,0);camera.updateMatrixWorld()
   const box=new T.Box3(),seated=new T.Vector3()
   for(const {seat} of group){
    const transform=camera.matrixWorldInverse.clone().multiply(seat)
    for(let i=0;i<pos.count;i++){
     point.fromBufferAttribute(pos,i)
     if(point.z>waist+20)point.z=waist+quillLimits.rise[1]
     box.expandByPoint(seated.copy(point).applyMatrix4(transform))
     if(n>1){
      point.z+=spread
      box.expandByPoint(point.applyMatrix4(transform))
     }
    }
   }
   box.getCenter(center).applyMatrix4(camera.matrixWorld)
   box.getSize(extent)
   extent.multiplyScalar(1.1)
  }
  frameWindow();reset()
 }
 function study(n,profile,explode=0){
  setProfile(profile)
  arrange(n)
  chassis.visible=false
  for(const {body} of tools)body.visible=false
  const distance=n===1?0:spread*T.MathUtils.clamp(explode,0,1)
  for(const item of quills){
   item.spring.visible=false
   item.body.visible=groups[n].includes(item.id)
   item.body.position.copy(item.base).addScaledVector(item.axis,distance)
  }
  queue()
 }
 function style(options){
  palette=options.palette??palette
  colors=options.colors??colors
  if(options.light!=null){
   light=.44+.93*options.light
   sky.intensity=light*1.65;sun.intensity=light*2.15;rim.intensity=light*1.15
  }
  if(options.grid){
   const {xy,xz,yz}=options.grid
   if(!grid&&(xy||xz||yz))grid=createStudioGrid(host,scene,queue)
   grid?.configure(options.grid)
  }
  if(options.axesTop!=null&&axesTop!==options.axesTop){
   axesTop=options.axesTop
   frameWindow()
  }
  if('selected' in options)selected=options.selected
  if('labels' in options)labels=options.labels
  for(const {piece,body:{material},id} of quills){
   material.emissive.set(0xff9755).multiplyScalar(id===selected?.17:0)
   material.color.set(palette?solidColor(piece,palette,colors):colors[id]||crownColor)
   const wood=colors[id]?'':palette==='walnut'?'Walnut':palette==='maple'?'Maple':''
   if(material.userData.wood!==wood){
    material.userData.wood=wood
    material.needsUpdate=true
   }
  }
  queue()
 }
 // Measure the seated shape once per design or study. Exploding or
 // stepping through assembly never shifts the physical reference planes.
 function alignGrid(){
  const box=new T.Box3()
  if(!full)box.expandByObject(chassis,true)
  for(const {seat,id} of quills){
   if(full&&!groups[arrangement].includes(id))continue
   for(let i=0;i<pos.count;i++)box.expandByPoint(point.fromBufferAttribute(pos,i).applyMatrix4(seat))
  }
  grid.bounds(box)
  gridDirty=false
 }
 const ray=new T.Raycaster()
 function hit(x,y){
  ray.setFromCamera({x:2*x/width-1,y:1-2*y/height},camera)
  return ray.intersectObjects(objects.filter(o=>o.visible),false)[0]?.object
 }
 function annotate(){
  if(!labels&&!selected)return
  const used=[]
  const order=labels&&selected?[...quills].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)):quills
  ctx.save()
  for(const {body,piece,id} of order){
   if(!body.visible||(!labels&&selected!==id))continue
   point.set(0,0,rise?waist+rise*.48:8).applyMatrix4(body.matrixWorld).project(camera)
   const x=(1+point.x)*width/2,y=(1-point.y)*height/2
   if(x<21||x>width-21||y<13||y>height-13)continue
   if(x<(Math.min(width,height)<420?100:132)&&Math.abs(y-axesTop-58)<67)continue
   if(used.some(p=>Math.abs(p.x-x)<43&&Math.abs(p.y-y)<26)||hit(x,y)!==body)continue
   badge(ctx,{x,y},piece,selected===id)
   used.push({x,y})
  }
  ctx.restore()
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let width,height,request,tween,disposed=false
 function draw(){
  request=0
  if(!width||!height||disposed)return
  if(tween)turnToSeat()
  if(gridDirty&&grid?.visible())alignGrid()
  if(renderer){
   renderer.render(scene,camera)
   ctx.clearRect(0,0,width,height)
  }else{
   camera.updateMatrixWorld();scene.updateMatrixWorld()
   paint(objects,camera,light)
  }
  grid?.draw(camera,width,height,renderer?null:ctx)
  annotate()
  drawAxes(ctx,camera,width,height,axesTop)
 }
 function queue(){
  if(!disposed&&!request)request=requestAnimationFrame(draw)
 }
 function resize(){
  width=host.clientWidth;height=host.clientHeight
  if(!width||!height)return
  const ratio=Math.min(devicePixelRatio,renderer?2:1,Math.sqrt(4e6/(width*height)))
  if(renderer){
   renderer.setPixelRatio(ratio)
   renderer.setSize(width,height,false)
  }
  overlay.width=Math.round(width*ratio);overlay.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0)
  frameWindow()
 }
 function frameWindow(){
  if(!width||!height)return
  // The rectangular socket reaches into the top-left corner on phones.
  // Leave the axes clear without moving the model as the slider changes.
  const gutter=joint?Math.min(width*.28,Math.min(width,height)<420?82:114):0
  const margin=axesTop?Math.min(118,height*.35,Math.max(84,height*(arrangement===30?.13:.19))):height*.1
  const s=.5*Math.max(extent.x/((width-gutter)*.89),extent.y/(height-margin))
  const shift=Math.max(0,gutter-(width-extent.x/(2*s))/2)
  Object.assign(camera,{left:-(width+2*shift)*s,right:(width-2*shift)*s,top:height*s,bottom:-height*s})
  camera.updateProjectionMatrix();queue()
 }
 function direct(target,direction,zoom){
  orbit.target.copy(target)
  camera.position.copy(target).addScaledVector(direction,diameter*5/direction.length())
  camera.zoom=T.MathUtils.clamp(zoom,orbit.minZoom,orbit.maxZoom)
  camera.updateProjectionMatrix();orbit.update();queue()
 }
 function reset(){
  tween=null
  direct(center,eye,1)
 }
 const direction=()=>camera.position.clone().sub(orbit.target).normalize()
 function zoom(factor){
  tween=null
  direct(orbit.target,direction(),camera.zoom*factor)
 }
 function getPose(){
  return {direction:direction(),pan:orbit.target.clone().sub(center).divideScalar(diameter),zoom:camera.zoom}
 }
 function restorePose(pose){
  tween=null
  if(pose)direct(center.clone().addScaledVector(pose.pan,diameter),pose.direction,pose.zoom)
 }
 // Fit to the current separation, without ever zooming automatically
 // when a piece slides out along its normal.
 function fit(view){
  if(!width||!height)return
  tween=null
  if(view&&view.toLowerCase()==='home')return reset()
  const name=view&&view[0].toUpperCase()+view.slice(1).toLowerCase()
  const dir=name?viewDirection(name==='Bottom'?'Base':name):direction()
  direct(center,dir,1)
  camera.updateMatrixWorld()
  const box=new T.Box3()
  for(const body of objects){
   if(!body.visible)continue
   body.updateMatrixWorld()
   const transform=camera.matrixWorldInverse.clone().multiply(body.matrixWorld)
   const {position}=body.geometry.attributes
   for(let i=0;i<position.count;i++)box.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(transform))
  }
  if(box.isEmpty())return
  const target=box.getCenter(new T.Vector3()).applyMatrix4(camera.matrixWorld)
  const size=box.getSize(new T.Vector3())
  const margin=axesTop?Math.min(160,height*.3):height*.1
  const scale=Math.min((camera.right-camera.left)*.89/size.x,(camera.top-camera.bottom)*(1-margin/height)/size.y)
  direct(target,dir,scale)
 }
 function focus(id){
  const part=quills.find(q=>q.id===id&&q.body.visible)
  if(!part)return
  tween=null
  const dir=part.axis.clone()
  if(!dir.x&&!dir.y)dir.y=-.00001
  direct(part.body.position,dir,Math.min(camera.right-camera.left,camera.top-camera.bottom)/(diameter*.68))
 }
 // Aim at the next mounting axis, even before the quill is visible.
 // Keep the seat slightly off-axis so the insertion travel reads clearly.
 function follow(id,force=false){
  const seat=quills.find(q=>q.id===id)
  if(!seat)return
  const from=direction(),axis=seat.axis
  if(!force&&axis.dot(from)>.4&&camera.zoom<=1.1&&orbit.target.distanceTo(center)<1)return
  const yaw=Math.atan2(from.x,-from.y),pitch=Math.asin(T.MathUtils.clamp(from.z,-1,1))
  const pole=Math.abs(axis.z)>.99
  const turn=pole?0:Math.atan2(axis.x,-axis.y)-yaw+.56
  const elevation=pole?Math.sign(axis.z)*.75:axis.z<-.2?-.48:.48
  tween={target:orbit.target.clone(),yaw,pitch,elevation,delta:Math.atan2(Math.sin(turn),Math.cos(turn)),
   zoom:camera.zoom,start:performance.now()}
  queue()
 }
 function turnToSeat(){
  const f=tween,t=reduced.matches?1:T.MathUtils.smoothstep(performance.now()-f.start,0,440)
  const a=f.yaw+t*f.delta,b=T.MathUtils.lerp(f.pitch,f.elevation,t)
  const dir=new T.Vector3(Math.cos(b)*Math.sin(a),-Math.cos(b)*Math.cos(a),Math.sin(b))
  if(t===1)tween=null
  direct(f.target.clone().lerp(center,t),dir,T.MathUtils.lerp(f.zoom,1,t))
 }
 function update(value,showPress=false,spreadFactor=1,previewNext=false){
  arrange(pieces.length)
  chassis.visible=true
  const exploded=value<0,shortEnd=joint&&value>0&&value<1
  const clipGap=shortEnd?clipStroke*(1-value):0
  for(const {body,base,axis,moving} of tools){
   const remaining=(pieces.length-value)*stroke
   body.visible=showPress&&remaining<=13
   body.position.copy(base).addScaledVector(axis,moving?remaining:0)
  }
  for(const [i,{body,spring,axis,base}] of quills.entries()){
   const progress=value-i-(joint?1:0)
   body.visible=exploded||progress>0||(previewNext&&progress===0)
   const gap=exploded?spread*T.MathUtils.clamp(spreadFactor,0,1):stroke*T.MathUtils.clamp(1-progress,0,1)
   body.position.copy(base).addScaledVector(axis,gap)
   spring.visible=!joint||exploded||value>0
   spring.position.copy(base).addScaledVector(axis,clipGap)
   spring.geometry=shortEnd?bend(clipGap,true):
    progress>0&&progress<1?bend(gap,false):clipGeometry
  }
  queue()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(host)
 canvas.addEventListener('webglcontextrestored',queue)
 orbit.addEventListener('change',()=>{grid?.motion();queue()})
 orbit.addEventListener('start',()=>{tween=null;onOrbit?.()})
 if(onSelect)orbit.addEventListener('pick',({pointer})=>{
  const rect=canvas.getBoundingClientRect()
  onSelect(hit((pointer.clientX-rect.left)*width/rect.width,(pointer.clientY-rect.top)*height/rect.height)?.userData.id??null)
 })
 resize();reset();update(-1)
 function dispose(){
  if(disposed)return
  disposed=true;cancelAnimationFrame(request)
  observer.disconnect();orbit.dispose();grid?.dispose()
  canvas.removeEventListener('webglcontextrestored',queue)
  for(const g of new Set([clipGeometry,flexed,...objects.map(body=>body.geometry)]))g.dispose()
  for(const material of new Set(objects.map(body=>body.material)))material.dispose()
  renderer?.dispose();renderer?.forceContextLoss()
  canvas.remove();overlay.remove()
 }
 return {update,study,setProfile,style,fit,orient:fit,focus,follow,zoom,reset,getPose,restorePose,dispose,fallback:!gl}
}
