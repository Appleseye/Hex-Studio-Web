import * as T from 'three'
import {studioOrbit} from './orbit.js'
import {drawAxes} from './solid-view.js'
import {snapMatrix,springDeflection} from './solid-snap.js'

// An open frame has ribs behind and in front of each other. For browsers
// without WebGL, compare depth at each pixel instead of sorting whole parts.
function canvasRenderer(ctx){
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),color=new T.Color()
 const sun=new T.Vector3(-.6,-.9,1.2).normalize()
 let image,depth,screen=new Float32Array()
 return (objects,camera)=>{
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
    color.copy(body.material.color).multiplyScalar(light).convertLinearToSRGB()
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

// The frame is already in assembly space. Each clip and integrated crown
// share one print frame, with Z pointing out of the seat. The cutaway
// shows the short fork entering the seat before the socket comes down.
export function snapViewer(host,{frame,clip,pieces,diameter,crownColor,bite,sleeve,groups,rise,tip,base:waist}){
 const joint=pieces.length===1
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
 const overlay=gl?document.createElement('canvas'):canvas
 const ctx=overlay.getContext('2d'),paint=gl?null:canvasRenderer(ctx)
 canvas.setAttribute('aria-label','Snap-fit assembly with X, Y and Z axes. Drag to orbit, scroll to zoom.')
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
 // look into the gap below the last crown.
 const eye=joint?new T.Vector3(.1,-1,.09):new T.Vector3(.89,-.45,pieces.length===5?.36:.68)
 eye.normalize().multiplyScalar(diameter*5)
 camera.position.copy(eye)
 const orbit=studioOrbit(camera,canvas)
 camera.updateMatrixWorld()
 const sky=new T.HemisphereLight(0xfff6eb,0xd2c2cb,1.65)
 const sun=new T.DirectionalLight(0xfff4e2,2.15),rim=new T.DirectionalLight(0xd6eaff,1.15)
 sky.position.set(0,0,1);sun.position.set(-.6,-.9,1.2);rim.position.set(1,.6,.4)
 scene.add(sky,sun,rim)
 const surface=color=>new T.MeshStandardMaterial({color,roughness:.62,flatShading:true})
 const blue=surface('#addaf5'),teal=surface('#23bbaa'),gold=surface(crownColor)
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
 const unit=geometry(pieces[0].mesh)
 const crowns=pieces.map(piece=>{
  const seat=new T.Matrix4().fromArray(snapMatrix(piece))
  const axis=new T.Vector3().fromArray(piece.normal),base=new T.Vector3().fromArray(piece.origin)
  const spring=add(clipGeometry,teal,seat,clipStroke)
  return {body:add(unit,gold,seat,stroke),spring,axis,base,id:piece.id}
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
 // A shared vertex buffer drives every copy. Only the four tip vertices
 // move during a drag. The waist, socket, pins and assembly axes stay put.
 const tips=[]
 let arrangement
 if(groups){
  const pos=unit.attributes.position
  for(let i=0;i<pos.count;i++)if(Math.abs(pos.getZ(i)-waist-rise)<.001){
   tips.push([i,pos.getX(i)/tip,pos.getY(i)/tip])
  }
 }
 function study(n,profile,explode){
  const pos=unit.attributes.position
  for(const [i,x,y] of tips)pos.setXYZ(i,x*profile.tip,y*profile.tip,waist+profile.rise)
  pos.needsUpdate=true
  unit.computeBoundingSphere()
  chassis.visible=false
  for(const {body} of tools)body.visible=false
  const selected=crowns.filter(({id})=>groups[n].includes(id))
  for(const item of crowns){
   item.spring.visible=false
   item.body.visible=selected.includes(item)
   item.body.position.copy(item.base).addScaledVector(item.axis,explode?spread:0)
   item.body.updateMatrixWorld()
  }
  if(n!==arrangement){
   arrangement=n
   const direction=new T.Vector3()
   for(const {axis} of selected)direction.add(axis)
   if(n===30)direction.set(.89,-.45,.68)
   else direction.normalize().add(new T.Vector3(.93,-.61,-.29))
   eye.copy(direction).normalize().multiplyScalar(diameter*5)
   camera.position.copy(eye)
   camera.lookAt(0,0,0);camera.updateMatrixWorld()
   const box=new T.Box3()
   for(const {body,base} of selected){
    const matrix=body.matrixWorld.clone().setPosition(base)
    const transform=camera.matrixWorldInverse.clone().multiply(matrix)
    for(let i=0;i<pos.count;i++){
     point.fromBufferAttribute(pos,i)
     if(point.z>waist+20)point.z=waist+50
     box.expandByPoint(point.applyMatrix4(transform))
    }
   }
   box.getCenter(center).applyMatrix4(camera.matrixWorld)
   box.getSize(extent)
   extent.multiplyScalar(n===1?1.1:1.18)
   resize();reset()
  }
  queue()
 }
 let width,height,request,disposed=false
 function draw(){
  request=0
  if(!width||!height||disposed)return
  if(renderer){
   renderer.render(scene,camera)
   ctx.clearRect(0,0,width,height)
  }else{
   camera.updateMatrixWorld();scene.updateMatrixWorld()
   paint(objects,camera)
  }
  drawAxes(ctx,camera,width,height,0)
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
  // The rectangular socket reaches into the top-left corner on phones.
  // Leave the axes clear without moving the model as the slider changes.
  const gutter=joint?Math.min(width*.28,Math.min(width,height)<420?82:114):0
  const s=.56*Math.max(extent.x/(width-gutter),extent.y/height)
  const shift=Math.max(0,gutter-(width-extent.x/(2*s))/2)
  Object.assign(camera,{left:-(width+2*shift)*s,right:(width-2*shift)*s,top:height*s,bottom:-height*s})
  camera.updateProjectionMatrix();queue()
 }
 function reset(){
  orbit.target.copy(center)
  camera.position.copy(center).add(eye)
  camera.zoom=1
  camera.updateProjectionMatrix();orbit.update();queue()
 }
 function update(value,showPress=false){
  const exploded=value<0,shortEnd=joint&&value>0&&value<1
  const clipGap=shortEnd?clipStroke*(1-value):0
  for(const {body,base,axis,moving} of tools){
   const remaining=(pieces.length-value)*stroke
   body.visible=showPress&&remaining<=13
   body.position.copy(base).addScaledVector(axis,moving?remaining:0)
  }
  for(const [i,{body,spring,axis,base}] of crowns.entries()){
   const progress=value-i-(joint?1:0)
   body.visible=exploded||progress>0
   const gap=exploded?spread:stroke*T.MathUtils.clamp(1-progress,0,1)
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
 orbit.addEventListener('change',queue)
 resize();reset();update(-1)
 function dispose(){
  if(disposed)return
  disposed=true;cancelAnimationFrame(request)
  observer.disconnect();orbit.dispose()
  canvas.removeEventListener('webglcontextrestored',queue)
  for(const g of new Set([clipGeometry,flexed,...objects.map(body=>body.geometry)]))g.dispose()
  for(const material of [blue,teal,gold,coral])material.dispose()
  renderer?.dispose();renderer?.forceContextLoss()
  canvas.remove();overlay.remove()
 }
 return {update,study,reset,dispose}
}
