import * as T from 'three'
import {studioOrbit,viewDirection} from './orbit.js'
import {createStudioGrid} from './studio-grid.js'
import {finishUniforms,timber} from './timber.js'
import {solidColor} from './solid-colors.js'
import {supportMesh} from './solid-support.js'
import {partID,solidLimits,solidMeasure} from './solid-project.js'

const {clamp,smoothstep,lerp}=T.MathUtils
const vec=a=>new T.Vector3().fromArray(a)
const home=new T.Vector3(.4,-.92,.51).normalize()

// Duplicate corners across each facet for sharp normals. Retain the
// buffers and shader through edits unless the triangle count changes.
function geometryFor(body,count,panel=false){
 if(body.geometry.attributes.position?.count!==count){
  body.geometry.dispose()
  body.geometry=new T.BufferGeometry()
  const names=['position','normal','color']
  if(panel)names.push('fiber','printPoint')
  for(const name of names){
   const n=name==='fiber'?2:3
   const data=new T.BufferAttribute(new Float32Array(count*n),n)
   body.geometry.setAttribute(name,data.setUsage(T.DynamicDrawUsage))
  }
 }
 return body.geometry
}
function panelSurface(){
 const body=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.62}))
 const rim={value:0},wood={value:''},foot={value:0},tileWidth={value:1},lines=[]
 const m=body.material
 m.customProgramCacheKey=()=>`panel-${lines.length}-${wood.value}`
 m.onBeforeCompile=shader=>{
  shader.uniforms.tileWidth=tileWidth
  if(wood.value)timber(shader,{wood:wood.value},finishUniforms({}))
  // Screen-space edge ink shows even a flush miter without adding an
  // artificial bevel to the part. No triangulation diagonals are drawn.
  shader.uniforms.polygon={value:lines}
  shader.uniforms.emphasis=rim
  shader.uniforms.footprint=foot
  shader.vertexShader='attribute vec3 printPoint; varying vec3 panelPoint; varying vec3 roomPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanelPoint=printPoint; roomPoint=(modelMatrix*vec4(position,1.)).xyz;')
  shader.fragmentShader=`
   varying vec3 panelPoint;
   varying vec3 roomPoint;
   uniform float tileWidth;
   uniform float emphasis;
   uniform float footprint;
   uniform vec3 polygon[${lines.length}];
   `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float px=1e6,dist=-1e6;
    for(int i=0;i<${lines.length};i++){
     float mm=dot(polygon[i],vec3(panelPoint.xy,1.));
     px=min(px,mm/max(fwidth(mm),.00001));
     dist=max(dist,(1.-footprint)*polygon[i].z-mm);
    }
    float line=1.-smoothstep(.17,1.12+emphasis*2.1,px);
    float edgeShine=1.-smoothstep(.10,1.09,abs(px-1.28-emphasis*1.9));
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 point=roomPoint/tileWidth;
    float nearBench=1.-smoothstep(-.5,-.08,point.z);
    outgoingLight*=1.-.26*nearBench+.064*(grain-.5);
    ${wood.value?'':`
      // Soft windows reflected across the satin finish. The highlight
      // changes with the eye, while the studio lights stay in world space.
      vec3 probe=inverseTransformDirection(reflect(vec3(0.,0.,-1.),normal),viewMatrix);
      float glancing=pow(1.-max(0.,normal.z),3.);
      float window=dot(normalize(probe-.42*point),normalize(vec3(.64,-.42,.66)));
      float reflection=smoothstep(.69,1.,window);
      outgoingLight+=vec3(1.,.98,.92)*(.027*reflection+.019*glancing);
    `}
    float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
    if(peak>.82)outgoingLight*=(.82+.17*(1.-exp(-5.88*(peak-.82))))/peak;
    if(panelPoint.z>.5){
     // Contact shade follows the base of the crown and fades as it lifts.
     if(footprint>0.)outgoingLight*=.53+.47*smoothstep(0.,tileWidth*.045,dist);
     outgoingLight+=edgeShine*vec3(.063,.057,.050);
     outgoingLight=mix(outgoingLight,mix(outgoingLight*.25,vec3(1.,.51,.29),emphasis),line);
    }
    #include <opaque_fragment>`)
 }
 return {body,rim,wood,foot,tileWidth,lines}
}
// The print-bed coordinates keep the wood grain attached to the blank
// while it moves away from the shell.
function panel(old,face,size){
 const p=old??panelSurface()
 const {body,lines}=p
 body.userData.id=face.id
 const {vertProperties:xyz,triVerts:idx}=face.mesh
 const flat=face.flat.vertProperties
 const geo=geometryFor(body,idx.length,true)
 const {position,color,fiber,printPoint}=geo.attributes
 for(let i=0;i<idx.length;i+=3){
  const z=flat[idx[i]*3+2]
  const horizontal=z===flat[idx[i+1]*3+2]&&z===flat[idx[i+2]*3+2]
  const outside=horizontal&&z===0
  const tint=outside?1:horizontal?.69:.83
  for(let k=i;k<i+3;k++){
   const j=idx[k]*3,x=flat[j],y=flat[j+1]
   position.setXYZ(k,xyz[j],xyz[j+1],xyz[j+2])
   fiber.setXY(k,x+137*face.id,y+61*face.id)
   printPoint.setXYZ(k,x,y,outside?1:0)
   color.setXYZ(k,tint,tint,tint)
  }
 }
 position.needsUpdate=color.needsUpdate=fiber.needsUpdate=printPoint.needsUpdate=true
 geo.computeVertexNormals()
 geo.computeBoundingSphere()
 p.tileWidth.value=size
 const outline=face.cutOutline??face.outline
 if(lines.length!==outline.length)body.material.needsUpdate=true
 lines.length=outline.length
 for(let i=0;i<outline.length;i++){
  const [x,y]=outline[i],[u,v]=outline[(i+1)%outline.length],s=Math.hypot(u-x,v-y)
  const plane=lines[i]??=new T.Vector3()
  plane.set((y-v)/s,(u-x)/s,(x*v-y*u)/s)
 }
 const normal=vec(face.normal),center=vec(face.center)
 // Lower panels approach horizontally so their bottom corners stay
 // above the bench. The first panel simply settles onto the bench.
 const approach=face.id===1?new T.Vector3(0,0,1):vec(face.approach??face.normal)
 return Object.assign(p,{face,center,normal,approach})
}

// A crown has a different print frame from its host.
function crownMesh(old,cap,host){
 const {vertProperties:xyz,triVerts:idx}=cap.mesh
 const flat=cap.flat.vertProperties
 const body=old?.body??new T.Mesh(new T.BufferGeometry(),
  new T.MeshStandardMaterial({roughness:.48,metalness:.07,vertexColors:true}))
 body.userData.id=cap.id
 const geo=geometryFor(body,idx.length),{position,color}=geo.attributes
 for(let i=0;i<idx.length;i++){
  const j=idx[i]*3
  position.setXYZ(i,xyz[j],xyz[j+1],xyz[j+2])
  const t=flat[j+2]/cap.height
  const shade=.7+.23*smoothstep(t,0,.35)+.07*t
  color.setXYZ(i,shade,shade,shade)
 }
 position.needsUpdate=color.needsUpdate=true
 geo.computeVertexNormals()
 geo.computeBoundingSphere()
 const normal=host.normal
 const center=host.center.clone().addScaledVector(normal,cap.height)
 return {body,face:cap,crown:true,center,normal,approach:normal,host}
}

// A feathered spot on the bench under the lowest face. It never draws
// across the model when viewing the base from below.
function contactShadow(){
 const geometry=new T.PlaneGeometry(1,1)
 const material=new T.ShaderMaterial({
  uniforms:{weight:{value:1}},transparent:true,depthWrite:false,
  vertexShader:'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float weight;void main(){
   float r=dot(p,p);
   vec2 shadeOffset=p-vec2(.117,.055);
   float shade=.58*exp(-50.*r)+.42*exp(-29.*dot(shadeOffset,shadeOffset));
   gl_FragColor=vec4(.012,.006,.018,weight*shade*(1.-smoothstep(.18,.25,r)));
  }`
 })
 return new T.Mesh(geometry,material)
}

// Orthographic fallback for browsers that cannot allocate a WebGL context.
// It shares the camera, assembly offsets, face picking and labels. Paint the
// two broad sides as polygons to avoid hairlines across the miter triangles.
function drawFlat(ctx,parts,project,eye,brightness,bench){
 const path=points=>{
  ctx.beginPath()
  for(const p of points)ctx.lineTo(p.x,p.y)
  ctx.closePath()
 }
 if(bench.visible){
  const p=project(bench.position),q=project(bench.position.clone().addScaledVector(new T.Vector3().setFromMatrixColumn(eye.matrix,0),bench.scale.x*.45))
  const r=Math.abs(p.x-q.x)
  ctx.save()
  ctx.translate(p.x,p.y)
  ctx.scale(1,Math.max(.1,eye.matrix.elements[10]))
  const shade=ctx.createRadialGradient(0,0,0,0,0,r)
  shade.addColorStop(0,'#100911bf');shade.addColorStop(1,'#10091100')
  ctx.fillStyle=shade;ctx.globalAlpha=bench.material.uniforms.weight.value
  ctx.fillRect(-r,-r,r*2,r*2)
  ctx.restore()
 }
 const axis=new T.Vector3().setFromMatrixColumn(eye.matrix,2)
 const sun=new T.Vector3(-.8,-.55,1).normalize()
 // Each part lives on its own side of the pairwise bevel planes. At
 // matching screen coordinates, the face whose normal points more toward
 // the eye is always closer. Sorting by center depth would bury tilted
 // crowns in their own panels, especially on long triangular faces.
 const layers=[]
 for(const p of parts){
  const {mesh,flat}=p.face
  const facing=axis.dot(p.normal)
  const vertices=[]
  for(let i=0;i<mesh.vertProperties.length;i+=3)vertices.push(new T.Vector3().fromArray(mesh.vertProperties,i).add(p.body.position))
  const polys=[[],[]]
  const add=(vs,n,border=false,z=0)=>{
   const shade=p.crown?.72+.28*smoothstep(z/p.face.height,0,.38):1
   const diffuse=(.36+.68*Math.max(0,sun.dot(n))+.18*n.z)*brightness*shade
   const color=p.body.material.color.clone().multiplyScalar(diffuse).add(p.body.material.emissive)
   const layer=p.crown?Math.sign(facing)*(z+1):0
   layers.push({p,points:vs.map(project),facing,layer,color:color.getStyle(),border})
  }
  for(let i=0;i<mesh.triVerts.length;i+=3){
   const ids=mesh.triVerts.subarray(i,i+3)
   const vs=Array.from(ids,j=>vertices[j])
   const n=T.Triangle.getNormal(...vs,new T.Vector3())
   if(axis.dot(n)<=0)continue
   if(p.brace){add(vs,n);continue}
   const z=flat.vertProperties[ids[0]*3+2]
   if(!p.crown&&ids.every(j=>flat.vertProperties[j*3+2]===z))polys[Number(z===0)].push(...ids)
   else add(vs,n,false,p.crown?(z+flat.vertProperties[ids[1]*3+2]+flat.vertProperties[ids[2]*3+2])/3:0)
  }
  for(const [outside,ids] of polys.entries())if(ids.length){
   const angle=i=>Math.atan2(flat.vertProperties[i*3+1],flat.vertProperties[i*3])
   const loop=[...new Set(ids)].sort((a,b)=>angle(a)-angle(b)).map(i=>vertices[i])
   add(loop,p.normal.clone().multiplyScalar(outside?1:-1),true)
  }
 }
 for(const {p,points,color,border} of layers.sort((a,b)=>a.facing-b.facing||a.layer-b.layer)){
  path(points)
  ctx.fillStyle=color;ctx.globalAlpha=p.body.material.opacity;ctx.fill()
  ctx.strokeStyle=border?(p.rim.value?'#ffb18d':'#190e2066'):color
  ctx.lineWidth=border&&p.rim.value?2.5:.8;ctx.stroke()
 }
 ctx.globalAlpha=1
}

export function badge(ctx,{x,y},face,hot){
 const w=hot?40:36,h=hot?23:20
 ctx.beginPath()
 ctx.roundRect(Math.round(x)-w/2,Math.round(y)-h/2,w,h,h/2)
 ctx.fillStyle=hot?'#ffad85':'#16151dde'
 ctx.fill()
 ctx.lineWidth=1
 ctx.strokeStyle=hot?'#ffdcc2':'#ffffff4d'
 ctx.stroke()
 ctx.fillStyle=hot?'#2f1821':'#fff6ee'
 ctx.font='600 '+(hot?13:12)+'px Space, system-ui, sans-serif'
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.fillText(partID(face),Math.round(x),Math.round(y)+.5)
}

// The view matrix columns are the world axes in camera space. Ignore
// translation and zoom so the indicator stays fixed while the model moves.
export function drawAxes(ctx,camera,width,height,top=58){
 const compact=Math.min(width,height)<420
 const arm=compact?27:37,r=compact?8:10,inset=compact?46:63
 const axes=['#ff9183','#99dfad','#8ecbff'].map((color,i)=>{
  const {x,y,z}=new T.Vector3().setFromMatrixColumn(camera.matrixWorldInverse,i)
  return {color,label:'XYZ'[i],z,tip:new T.Vector2(x,-y).multiplyScalar(arm)}
 }).sort((a,b)=>a.z-b.z)
 // At a diagonal view two tips can coincide. Stagger the letters along
 // the same rays so neither direction changes or disappears.
 for(const [i,a] of axes.entries())for(const b of axes.slice(i+1)){
  const gap=2*r+1,d=a.tip.distanceTo(b.tip)
  if(d>=gap)continue
  const [inner,outer]=a.tip.lengthSq()<b.tip.lengthSq()?[a.tip,b.tip]:[b.tip,a.tip]
  const shift=.5*Math.sqrt(gap*gap-d*d)
  inner.setLength(Math.max(0,inner.length()-shift))
  outer.setLength(outer.length()+shift)
 }
 ctx.save()
 ctx.translate(inset,Math.min(height/2,inset+top))
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='bold '+(compact?11:12)+'px Space,system-ui,sans-serif'
 ctx.lineCap='round'
 const dot=(x,y,size,color)=>{
  ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI)
  ctx.fillStyle=color;ctx.fill()
  ctx.strokeStyle='#21181bd9';ctx.lineWidth=1.5;ctx.stroke()
 }
 for(const {tip:{x,y},color} of axes){
  ctx.beginPath();ctx.moveTo(-x*.6,-y*.6);ctx.lineTo(x,y)
  ctx.strokeStyle='#21181bb3';ctx.lineWidth=4;ctx.stroke()
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
  dot(-x*.6,-y*.6,3,color)
 }
 dot(0,0,3.5,'#fff0dc')
 for(const {tip:{x,y},label,color} of axes){
  dot(x,y,r,color)
  ctx.fillStyle='#20191c';ctx.fillText(label,x,y+.5)
 }
 ctx.restore()
}

export function createSolidView(host,onSelect,onOrbit){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
 const overlay=gl?document.createElement('canvas'):canvas
 const ctx=overlay.getContext('2d')
 if(gl){
  overlay.setAttribute('aria-hidden','true')
  overlay.style.cssText='position:absolute;inset:0;pointer-events:none'
 }
 host.append(canvas)
 if(gl)host.append(overlay)
 canvas.setAttribute('aria-label','3D model with X, Y and Z axes. Drag to orbit, scroll to zoom or select a face to inspect it.')
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,8000)
 const grid=createStudioGrid(host,scene,queue)
 camera.up.set(0,0,1)
 camera.position.copy(home).multiplyScalar(4000)
 const orbit=studioOrbit(camera,canvas)
 orbit.maxZoom=12
 const sun=new T.PointLight(0xfff2e3),rim=new T.PointLight(0xe4f0ff)
 const bounce=new T.HemisphereLight(0xfff6eb,0xd2c2cb,1.4)
 bounce.position.set(0,0,1)
 const bench=contactShadow()
 scene.add(sun,rim,bounce,bench)
 const ray=new T.Raycaster(),reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const ab=new AbortController()
 let parts=[],meshes=[],model,selected,hover,next,labels,step,explode,light,base
 let pulling,handleAxis,pull,drag,inch,support
 let width=0,height=0,span=300,fullSpan=300,fitZoom=1,request=0,tween,reframe,disposed=false
 const frame=()=>{
  if(!width||!height)return
  const s=span/Math.min(width,height)/2
  Object.assign(camera,{left:-width*s,right:width*s,top:height*s,bottom:-height*s})
  camera.updateProjectionMatrix()
 }
 function resize(){
  width=host.clientWidth;height=host.clientHeight
  if(!width||!height)return
  const ratio=Math.min(devicePixelRatio,2,Math.sqrt(4e6/(width*height)))
  if(renderer){
   renderer.setPixelRatio(ratio)
   renderer.setSize(width,height,false)
  }
  overlay.width=Math.round(width*ratio);overlay.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0)
  frame();queue()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(host)
 const project=v=>{
  const p=v.clone().project(camera)
  return {x:(1+p.x)*width/2,y:(1-p.y)*height/2}
 }
 function hit(x,y){
  ray.setFromCamera({x:2*x/width-1,y:1-2*y/height},camera)
  return ray.intersectObjects(meshes,false)[0]?.object
 }
 function pick(e){
  const r=canvas.getBoundingClientRect()
  return hit((e.clientX-r.left)*width/r.width,(e.clientY-r.top)*height/r.height)?.userData.id??null
 }
 function annotate(visible){
  if(drag)return
  const occupied=[]
  const active=next?.face.id||selected
  const neighbors=parts[active-1]?.face.neighbors??[]
  const rank=p=>p===next?4:p.face.id===active?3:p.face.id===selected?2:neighbors.includes(p.face.id)?1:0
  for(const p of visible.sort((a,b)=>rank(b)-rank(a))){
   const {id}=p.face
   if(!labels&&pull&&id!==selected)continue
   if(!labels&&!rank(p))continue
   if(!explode&&!p.crown&&p.cap?.body.visible&&p.cap!==next)continue
   const pos=project(p.center.clone().add(p.body.position))
   if(pos.x<21||pos.y<13||pos.x>width-21||pos.y>height-13)continue
   if(!handle.hidden&&Math.abs(pos.x-parseFloat(handle.style.left))<36&&Math.abs(pos.y-parseFloat(handle.style.top))<26)continue
   if(occupied.some(a=>Math.abs(pos.x-a.x)<43&&Math.abs(pos.y-a.y)<26))continue
   if(hit(pos.x,pos.y)!==p.body&&p!==next)continue
   badge(ctx,pos,!explode&&step===null&&p.crown?p.host.face:p.face,id===active)
   occupied.push(pos)
  }
 }

 // The handle is separate from the orbit canvas so a pull can never spin
 // the camera. Keep the drag axis in screen space for the whole gesture.
 const handle=document.createElement('button')
 const [lo,hi]=solidLimits.rise
 handle.hidden=true
 handle.type='button'
 handle.setAttribute('role','slider')
 handle.setAttribute('aria-valuemin',String(lo))
 handle.setAttribute('aria-valuemax',String(hi))
 handle.title='Drag to lift this face. Arrow keys move 1 mm.'
 handle.style.cssText='position:absolute;display:grid;place-items:center;padding:0;width:42px;height:42px;transform:translate(-50%,-50%);background:none;border:0;border-radius:50%;cursor:grab;touch-action:none;user-select:none'
 handle.innerHTML='<svg width="27" height="27" style="width:27px;height:27px;filter:drop-shadow(0 1px 3px #100b11aa)" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="#f7c38e" stroke="#5b3026"/><path d="M6 14H22M10 10L6 14L10 18M18 10L22 14L18 18" fill="none" stroke="#542b22" stroke-linejoin="round" stroke-linecap="round"/></svg>'
 host.append(handle)
 function displayPull(){
  const hostPart=pull&&parts[selected-1]
  if(!hostPart){handle.hidden=true;return}
  const target=hostPart.cap??hostPart
  const tip=project(target.center),end=project(target.center.clone().add(target.normal))
  const dx=end.x-tip.x,dy=end.y-tip.y,scale=Math.hypot(dx,dy)
  const mm=Math.min(width,height)*camera.zoom/span
  // Face-on, a pull along the normal would have no visible direction.
  const side=scale>mm*.32
  const axis=drag?.axis??{x:side?dx/scale:0,y:side?dy/scale:-1,scale:side?scale:mm}
  const top=height<180?22:height<400?60:77
  const x=clamp(tip.x+axis.x*46,22,width-22),y=clamp(tip.y+axis.y*46,top,height-28)
  if(!drag&&(tip.x<0||tip.x>width||tip.y<0||tip.y>height||hit(tip.x,tip.y)?.userData.id!==selected)){
   handle.hidden=true;return
  }
  const value=hostPart.cap?.face.height??0
  const measure=solidMeasure(value,inch)
  handleAxis=axis
  handle.hidden=false
  handle.style.left=x+'px';handle.style.top=y+'px'
  handle.firstChild.style.transform='rotate('+Math.atan2(axis.y,axis.x)+'rad)'
  handle.setAttribute('aria-label','Crown height on face '+selected)
  handle.setAttribute('aria-valuenow',String(+value.toFixed(2)))
  handle.setAttribute('aria-valuetext',measure)
  ctx.save()
  ctx.strokeStyle='#f7c38e';ctx.lineWidth=2;ctx.shadowColor='#281c1a';ctx.shadowBlur=2
  const inset=drag?0:12
  ctx.beginPath();ctx.moveTo(tip.x+axis.x*inset,tip.y+axis.y*inset);ctx.lineTo(x,y);ctx.stroke()
  if(drag){
   const base=project(hostPart.center)
   ctx.setLineDash([3,4]);ctx.lineWidth=1.5
   ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.lineTo(tip.x,tip.y);ctx.stroke()
   ctx.font='600 13px Space,system-ui,sans-serif'
   ctx.textAlign='center';ctx.textBaseline='middle'
   const w=ctx.measureText(measure).width+20
   const a=clamp(x,w/2+2,width-w/2-2),b=y<top+27||axis.y>.65&&y<height-56?y+35:y-35
   ctx.fillStyle='#20191c'
   ctx.beginPath();ctx.roundRect(a-w/2,b-13,w,26,5);ctx.fill()
   ctx.fillStyle='#ffe6c6';ctx.fillText(measure,a,b)
  }
  ctx.restore()
 }
 function startPull(e){
  if(drag||!pull||!handleAxis||!e.isPrimary||e.button!==0)return
  e.preventDefault()
  tween=null;reframe=null
  const value=parts[selected-1].cap?.face.height??0
  drag={axis:handleAxis,id:selected,x:e.clientX,y:e.clientY,initial:value,value,pointer:e.pointerId,callback:pulling}
  handle.setPointerCapture(e.pointerId)
  handle.style.cursor='grabbing'
  drag.callback(selected,value,'start')
 }
 function movePull(e){
  if(!drag||drag.pointer!==e.pointerId)return
  const {axis,x,y,initial}=drag
  const diff=((e.clientX-x)*axis.x+(e.clientY-y)*axis.y)/axis.scale
  const h=clamp(Math.round((initial+diff)*10)/10,lo,hi)
  if(drag.value===h)return
  drag.value=h
  drag.callback(drag.id,h,'move')
 }
 function stopPull(e){
  if(!drag||e.pointerId!==drag.pointer)return
  const {callback,id,value}=drag
  drag=null
  handle.style.cursor='grab'
  callback(id,value,'end')
  // Freeze scale throughout the pull. Ease back to a safe orbit radius
  // after release, so long spikes stay in frame when the model turns.
  if(Math.abs(span-fullSpan)>.01&&!reduced.matches)reframe={from:span,start:performance.now()}
  else {span=fullSpan;frame()}
  queue()
 }
 function nudgePull(e){
  if(!pull||drag)return
  const shift={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,Home:lo-hi,End:hi-lo}[e.key]
  if(!shift)return
  e.preventDefault()
  const value=parts[selected-1].cap?.face.height??0
  const height=clamp(value+shift*(e.shiftKey?10:1),lo,hi)
  const id=selected,callback=pulling
  callback(id,value,'start')
  callback(id,height,'move')
  callback(id,height,'end')
 }
 function draw(){
  request=0
  if(disposed||!width||!height||!model)return
  if(reframe){
   const t=smoothstep(performance.now()-reframe.start,0,260)
   span=lerp(reframe.from,fullSpan,t);frame()
   if(t===1)reframe=null
   else queue()
  }
  if(tween)animateFocus()
  camera.updateMatrixWorld()
  scene.updateMatrixWorld()
  const fade=smoothstep(camera.matrix.elements[10],0,.25)
  const lift=step!==null&&parts.length>model.faces.length?smoothstep(step,model.faces.length-.6,model.faces.length):0
  bench.material.uniforms.weight.value=fade*(1-lift)*(1-.5*explode)*(step==null?1:clamp(.4+.6*step,0,1))
  bench.visible=bench.material.uniforms.weight.value>0
  const visible=parts.filter(p=>p.body.visible)
  meshes=visible.map(p=>p.body)
  ctx.clearRect(0,0,width,height)
  if(renderer)renderer.render(scene,camera)
  else drawFlat(ctx,support?[...visible,support]:visible,project,camera,light,bench)
  grid.draw(camera,width,height,renderer?null:ctx)
  if(next)insertion(next)
  displayPull()
  if(labels||selected||next)annotate(visible)
  if(support)labelSupport()
  drawAxes(ctx,camera,width,height)
 }
 function labelSupport(){
  const {body,heel,brace}=support
  const a=project(heel.clone().add(body.position))
  const x=clamp(a.x+32,24,width-24),y=clamp(a.y+22,14,height-14)
  ctx.save()
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(x,y)
  ctx.strokeStyle='#95e4fa';ctx.lineWidth=1.5;ctx.stroke()
  ctx.fillStyle='#95e4fa';ctx.beginPath();ctx.roundRect(x-19,y-10,38,20,10);ctx.fill()
  ctx.fillStyle='#102337';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 12px Space, system-ui, sans-serif';ctx.fillText(brace.id,x,y)
  ctx.restore()
 }
 function queue(){
  if(!disposed&&!request)request=requestAnimationFrame(draw)
 }
 function insertion(p){
  if(p.body.position.length()<model.size*.01)return
  const anchor=p.host?.center??p.center
  const from=project(anchor.clone().add(p.body.position)),to=project(anchor)
  const span=Math.hypot(from.x-to.x,from.y-to.y)
  ctx.save()
  ctx.strokeStyle='#ffbb92';ctx.lineWidth=1.5
  ctx.shadowColor='#1c1126';ctx.shadowBlur=2
  ctx.setLineDash([3,4]);ctx.beginPath()
  for(const point of p.face.outer){
   const a=project(vec(point)),b=project(vec(point).add(p.body.position))
   ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
  }
  ctx.stroke()
  if(span>32){
   ctx.translate(to.x,to.y);ctx.rotate(Math.atan2(from.y-to.y,from.x-to.x))
   ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(span-18,0);ctx.lineTo(0,0)
   ctx.moveTo(7,-4);ctx.lineTo(0,0);ctx.lineTo(7,4);ctx.stroke()
  }
  ctx.restore()
 }

 // A fixed orbit pivot avoids centering jumps at each assembly step and
 // when the silhouette of an irregular form changes during a drag.
 function direct(direction,target,zoom){
  orbit.target.copy(target)
  camera.position.copy(target).addScaledVector(direction,4000)
  camera.zoom=zoom
  orbit.update();frame();queue()
 }
 function fit(name){
  tween=null
  const dir=name?viewDirection(name):camera.position.clone().sub(orbit.target).normalize()
  direct(dir,new T.Vector3(),fitZoom)
 }
 function reset(){
  tween=null
  const direction=model?.kind==='tetrahedron'?new T.Vector3(.76,-.48,.47).normalize():home
  direct(direction,new T.Vector3(),fitZoom)
 }
 function zoom(factor){
  tween=null
  camera.zoom=clamp(camera.zoom*factor,orbit.minZoom,orbit.maxZoom)
  frame();queue()
 }
 function focus(id,follow=false,force=false,benchtop=false){
  const p=parts[id-1]
  if(!p)return
  const from=camera.position.clone().sub(orbit.target).normalize()
  const yaw=Math.atan2(from.x,-from.y),elev=Math.asin(clamp(from.z,-1,1))
  const n=p.normal
  // Let adjacent parts arrive without a camera cut. Reframe a hidden
  // or edge-on seam, or come back from a close-up when playback starts.
  if(follow&&!force&&!benchtop&&n.dot(from)>.32&&camera.zoom<=1.1&&orbit.target.lengthSq()<1)return
  const heading=Math.hypot(n.x,n.y)<.001?yaw:Math.atan2(n.x,-n.y)
  const delta=Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))
  const pitch=benchtop?.16:follow?(n.z>.87?.79:n.z<-.87?-.79:n.z<-.25?-.38:.38):clamp(Math.asin(clamp(n.z,-1,1)),.0001-Math.PI/2,Math.PI/2-.0001)
  const radius=Math.max(...p.face.outline.map(([x,y])=>Math.hypot(x,y)))
  const target=follow?new T.Vector3():p.center.clone().add(p.body.position)
  let newZoom=follow?1:clamp(span/(3.7*radius),1,4)
  if(benchtop){
   // Keep both the first panel and the heel of the support in the shot,
   // even with long crowns that won't be fitted until much later.
   const heel=vec(benchtop.footprint[1]).lerp(vec(benchtop.footprint[2]),.5)
   heel.z=parts[0].center.z
   target.copy(parts[0].center).lerp(p.center,.7)
   const extent=Math.max(...[...p.face.outer,...parts[0].face.outer].map(v=>target.distanceTo(vec(v))),
    target.distanceTo(heel)+Math.min(32,model.size*.24))
   newZoom=clamp(span/(2.45*extent),1,4)
  }
  const move=delta+(benchtop?1.1:follow&&Math.abs(n.z)<.87?.56:0)
  tween={from:orbit.target.clone(),target,yaw,delta:Math.atan2(Math.sin(move),Math.cos(move)),elev,pitch,oldZoom:camera.zoom,
   newZoom,start:performance.now()}
  queue()
 }
 function animateFocus(){
  const f=tween
  const t=reduced.matches?1:smoothstep(performance.now()-f.start,0,440)
  const theta=f.yaw+t*f.delta,phi=lerp(f.elev,f.pitch,t),r=Math.cos(phi)
  const dir=new T.Vector3(r*Math.sin(theta),-r*Math.cos(theta),Math.sin(phi))
  if(t===1)tween=null
  direct(dir,f.from.clone().lerp(f.target,t),lerp(f.oldZoom,f.newZoom,t))
 }
 function highlight(){
  for(const p of parts){
   const {id}=p.face,active=id===next?.face.id||id===selected
   const soft=!active&&id===hover
   if(!p.crown)p.rim.value=active?1:soft?.55:0
   p.body.material.emissive.set(0xff9755).multiplyScalar(active?(p.crown?.22:.085):soft?.04:0)
  }
  queue()
 }
 function recycle({body}){
  scene.remove(body)
  body.material.dispose();body.geometry.dispose()
 }
 function clear(){
  updateSupport()
  for(const p of parts)recycle(p)
  meshes=[];parts=[];hover=null;canvas.style.cursor=''
 }
 function refreshModel(m,changeShape){
  if((m.core??m)!==(model?.core??model)){
   const scale=m.size/(model?.size||m.size)
   if(changeShape||m.faces.length!==model.faces.length)clear()
   tween=null
   parts=m.faces.map((face,i)=>panel(parts[i],face,m.size))
   for(const p of parts)if(!p.body.parent)scene.add(p.body)
   if(!changeShape&&scale!==1)direct(camera.position.clone().sub(orbit.target).normalize(),orbit.target.clone().multiplyScalar(scale),camera.zoom)
  }
  model=m
  grid.bounds(new T.Box3().setFromPoints(m.vertices.map(vec)))
  base=Math.min(...m.vertices.map(v=>v[2]))
  parts.length=m.faces.length
  for(let i=0;i<m.faces.length;i++){
   const p=parts[i],cap=m.caps?.[i]
   p.index=m.order.indexOf(i+1)
   if(!cap){
    if(p.cap){recycle(p.cap);p.cap=null}
    continue
   }
   const was=p.cap
   p.cap=crownMesh(was,cap,p)
   if(!was)scene.add(p.cap.body)
   const points=cap.mesh.vertProperties
   for(let j=2;j<points.length;j+=3)base=Math.min(base,points[j])
   p.cap.index=parts.length
   parts.push(p.cap)
  }
 }
 function updateSupport(motion){
  const brace=motion?.slide>0?motion.brace:null
  if(support&&brace!==support.brace){recycle(support);support=null}
  if(!brace)return
  if(!support){
   const {mesh,outward}=supportMesh(brace)
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(mesh.vertProperties,3))
   g.setIndex(new T.BufferAttribute(mesh.triVerts,1))
   const body=new T.Mesh(g.toNonIndexed(),new T.MeshStandardMaterial({color:0x69ceef,roughness:.73}))
   g.dispose()
   body.geometry.computeVertexNormals()
   const heel=vec(brace.footprint[1]).lerp(vec(brace.footprint[2]),.5)
   heel.z=brace.contact[0][2]-brace.profile[5][1]+2
   support={brace,body,heel,face:{mesh},normal:vec(outward)}
   scene.add(body)
  }
  support.body.position.copy(support.normal).multiplyScalar((1-smoothstep(motion.slide,0,1))*Math.min(32,model.size*.24))
 }
 function update(m,options={}){
  grid.configure(options.grid)
  const {palette='studio',colors={},light:amount=.6,crownColor='#ce8853'}=options
  const changeShape=model?.kind!==m.kind
  if(m!==model)refreshModel(m,changeShape)
  step=options.step==null?null:clamp(options.step,0,parts.length)
  explode=step===null?clamp(options.explode??0,0,1):0
  next=step===null?null:parts.find(p=>p.index===Math.floor(step))
  updateSupport(options.support)
  selected=options.selected??null
  labels=options.labels
  pulling=options.onPull
  inch=options.inch
  pull=options.pull&&pulling&&step==null&&!explode&&selected
  const diameter=m.radius?m.radius*2:m.size
  light=.45+.93*amount
  sun.position.set(-.62,-1.17,1.28).multiplyScalar(diameter)
  rim.position.set(1.26,.3,.88).multiplyScalar(diameter)
  bounce.intensity=light*1.3
  sun.intensity=light*4.6*diameter**2;rim.intensity=light*1.47*diameter**2
  for(const p of parts){
   const {face,body,index,crown}=p
   const id=face.id,incoming=next===p
   const progress=incoming?(options.support?.arrival??step-index):1
   body.visible=step===null||index<=step
   body.position.copy(incoming?p.approach:p.normal).multiplyScalar(m.size*(incoming?.24*(1-progress):(crown?.61:.35)*explode))
   const wood=!crown&&(palette==='maple'||palette==='walnut')&&!colors[id]?palette==='maple'?'Maple':'Walnut':''
   const material=body.material
   if((!crown&&wood!==p.wood.value)||incoming!==material.transparent){
    if(!crown)p.wood.value=wood
    material.transparent=incoming;material.depthWrite=!incoming
    material.needsUpdate=true
   }
   material.opacity=.57+.43*smoothstep(progress,0,.55)
   material.color.set(crown?crownColor:solidColor(face,palette,colors))
   if(!crown){
    const distance=step==null?explode:p.cap?Math.max(0,p.cap.index+1-step):1
    p.foot.value=p.cap?p.cap.face.effectiveScale*(1-smoothstep(distance,0,.2)):0
   }
  }
  const raised=parts.length>m.faces.length
  const overhang=raised?1.22:.7
  const shellOnly=step!==null&&step<m.faces.length
  bench.position.z=(shellOnly?Math.min(...m.vertices.map(v=>v[2])):base)-m.size*(explode*overhang*.5+.001)
  bench.scale.setScalar(diameter*2.18)
  // Explode translates parts in the same orthographic window. Account for
  // separation only on an explicit Fit or Reset, preserving the user's zoom.
  fullSpan=step===null?diameter*1.34:diameter*1.2+m.size*.44
  fitZoom=fullSpan/(fullSpan+m.size*overhang*1.18*explode)
  if(!drag){reframe=null;span=fullSpan}
  if(changeShape)reset()
  frame();highlight()
 }
 function point(id){
  if(hover===id)return
  hover=id
  canvas.style.cursor=id?'pointer':''
  highlight()
 }
 const {signal}=ab
 handle.addEventListener('pointerdown',startPull,{signal})
 handle.addEventListener('pointermove',movePull,{signal})
 for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,stopPull,{signal})
 handle.addEventListener('keydown',nudgePull,{signal})
 canvas.addEventListener('webglcontextrestored',queue,{signal})
 canvas.addEventListener('pointermove',e=>{
  if(!e.buttons&&e.pointerType==='mouse')point(pick(e))
 },{signal})
 canvas.addEventListener('pointerleave',()=>point(null),{signal})
 orbit.addEventListener('pick',e=>onSelect?.(pick(e.pointer)))
 orbit.addEventListener('change',()=>{grid.motion();queue()})
 orbit.addEventListener('start',()=>{tween=null;point(null);onOrbit?.()})
 function dispose(){
  if(disposed)return
  disposed=true
  cancelAnimationFrame(request)
  observer.disconnect();ab.abort();orbit.dispose()
  grid.dispose()
  clear()
  bench.geometry.dispose();bench.material.dispose()
  renderer?.dispose();renderer?.forceContextLoss()
  canvas.remove();overlay.remove();handle.remove()
 }
 resize()
 return {update,fit,focus,follow:(id,force,benchtop)=>focus(id,true,force,benchtop),reset,zoom,dispose,fallback:!gl}
}
