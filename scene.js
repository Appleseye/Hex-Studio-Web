import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {key} from './model.js'

// Match the CAD profile while the worker computes pockets and engravings.
export function previewGeometry(d,h){
 const width=d.bevel_enabled?d.bevel_width:0
 const shoulder=width?h-d.bevel_height:h
 const ring=(inset,z)=>Array.from({length:6},(_,i)=>{
  const angle=i*Math.PI/3,r=(d.width-2*inset)/Math.sqrt(3)
  return [r*Math.cos(angle),r*Math.sin(angle),z]
 })
 const base=ring(0,0),rim=ring(0,shoulder),top=ring(width,h),points=[]
 function band(a,b,i,j){points.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])}
 for(let i=0;i<6;i++){
  const j=(i+1)%6
  band(base,rim,i,j)
  if(width)band(rim,top,i,j)
  points.push(0,0,h,...top[i],...top[j],0,0,0,...base[j],...base[i])
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 return g
}

// Approximate the light blocked by adjacent columns without a screen-space
// postprocessing pass. Distances are measured in tile widths.
function studioMaterial(t,width,neighbors,detailed){
 const material=new T.MeshStandardMaterial({color:t.color,roughness:.68,flatShading:true,vertexColors:detailed})
 material.onBeforeCompile=shader=>{
  shader.uniforms.tileWidth={value:width}
  shader.uniforms.neighbors={value:neighbors}
  shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPoint=position;')
  shader.fragmentShader='varying vec3 localPoint; uniform float tileWidth; uniform float neighbors[6];\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 p=localPoint/tileWidth;
   vec2 axis=vec2(.8660254,-.5);
   float occlusion=0.;
   for(int i=0;i<6;i++){
    float gap=max(.5-dot(axis,p.xy),0.);
    float dz=neighbors[i]-p.z;
    float rise=smoothstep(0.,.24,dz);
    float side=abs(dot(vec2(-axis.y,axis.x),p.xy));
    float over=max(side-.289,0.);
    occlusion+=rise*exp(-6.*length(vec2(gap,over)));
    float foot=exp(-max(-dz,0.)*10.)*step(.001,-dz)*step(.001,neighbors[i]);
    occlusion+=foot*exp(-50.*gap)*.8;
    axis=mat2(.5,.8660254,-.8660254,.5)*axis;
   }
   float above=smoothstep(0.,.22,p.z);
   outgoingLight*=mix(1.,max(.45,exp(-.55*occlusion)),above);
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   outgoingLight*=.975+.05*grain;
   #include <opaque_fragment>
  `)
 }
 return material
}

export function createScene(host,select,hover,onOrbit){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 const canvas=renderer.domElement
 host.append(canvas)
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,10000)
 cam.up.set(0,0,1)
 cam.position.set(500,-700,600)
 const orbit=new OrbitControls(cam,canvas)
 orbit.zoomToCursor=true;orbit.rotateSpeed=.68;orbit.minZoom=.15;orbit.maxZoom=24
 const tiles=new T.Group()
 scene.add(tiles,new T.HemisphereLight(0xfff4f0,0xcabddd,1.22))
 const light=new T.DirectionalLight(0xffebd9,1.85)
 light.castShadow=true;light.shadow.mapSize.set(1024,1024)
 light.shadow.normalBias=.24;light.shadow.bias=-.00012;light.shadow.radius=18
 const rim=new T.DirectionalLight(0xffd1b5,.92)
 rim.position.set(1,2,1)
 const fill=new T.DirectionalLight(0xffedd7,1.6)
 fill.position.set(-.3,-.5,-1)
 scene.add(light,light.target,rim,fill)
 const contactCanvas=document.createElement('canvas')
 contactCanvas.width=contactCanvas.height=512
 const contactTexture=new T.CanvasTexture(contactCanvas)
 const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  map:contactTexture,color:0x09030b,transparent:true,depthWrite:false,opacity:.84
 }))
 scene.add(contact)
 const floor=new T.Mesh(new T.PlaneGeometry(8000,8000),new T.ShadowMaterial({opacity:.17,color:0x0b0209,transparent:true,depthWrite:false}))
 floor.receiveShadow=true;floor.position.z=-.4;scene.add(floor)
 let width=0,height=0,request=0,bounds=new T.Box3(),span=400,focus=null,selection=null,parts=[]
 const draw=()=>{
  request=0
  if(!host.clientWidth)return
  floor.visible=cam.position.z>orbit.target.z
  contact.visible=floor.visible
  if(focus)focus.visible=orbit.getPolarAngle()<Math.PI/2
  renderer.render(scene,cam)
 }
 const queue=()=>{if(!request)request=requestAnimationFrame(draw)}
 orbit.addEventListener('change',queue)
 orbit.addEventListener('start',()=>{hover();onOrbit()})
 function resize(){
  width=host.clientWidth;height=host.clientHeight
  if(!width||!height)return
  renderer.setSize(width,height,false)
  const s=span/Math.min(width,height)/2
  Object.assign(cam,{left:-s*width,right:s*width,top:s*height,bottom:-s*height})
  cam.updateProjectionMatrix();queue()
 }
 new ResizeObserver(resize).observe(host)
 function fit(view){
  const center=bounds.getCenter(new T.Vector3())
  const dir=cam.position.clone().sub(orbit.target).normalize()
  if(view)dir.set(...({Top:[0,-.00001,1],Base:[0,-.00001,-1],Front:[0,-1,0],Angle:[.57,-.81,.71]})[view]).normalize()
  orbit.target.copy(center)
  cam.position.copy(center).addScaledVector(dir,Math.max(1500,bounds.getSize(new T.Vector3()).length()*2))
  cam.far=cam.position.distanceTo(center)*3
  cam.zoom=1;orbit.update();cam.updateMatrixWorld()
  const box=new T.Box3(),pt=new T.Vector3()
  for(const mesh of tiles.children){
   for(let i=0;i<6;i++)for(const z of [0,mesh.userData.h]){
    const a=i*Math.PI/3,r=mesh.userData.radius
    box.expandByPoint(pt.set(mesh.position.x+r*Math.cos(a),mesh.position.y+r*Math.sin(a),z).applyMatrix4(cam.matrixWorldInverse))
   }
  }
  const size=box.getSize(pt),w=host.clientWidth||600,h=host.clientHeight||500
  const compact=getComputedStyle(host.closest('#stage').querySelector('[data-mode="Split"]')).display==='none'
  span=Math.max(1,Math.max(size.x/Math.max(80,w-(compact?26:100)),size.y/Math.max(80,h-(compact?96:160)))*Math.min(w,h))
  if(!parts.length)span=400
  const shift=box.getCenter(new T.Vector3());shift.z=0;shift.applyQuaternion(cam.quaternion)
  orbit.target.add(shift);cam.position.add(shift);orbit.update();resize()
 }
 function setSelected(k){
  selection=k
  if(focus){scene.remove(focus);focus.geometry.dispose();focus.material.dispose();focus=null}
  for(const mesh of tiles.children){
   const match=mesh.userData.key===k
   mesh.material.emissive.set(match?0x482218:0)
   if(match){
    const pts=Array.from({length:6},(_,i)=>new T.Vector3(Math.cos(i*Math.PI/3),Math.sin(i*Math.PI/3),0).multiplyScalar(mesh.userData.radius-1.5))
    focus=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xfff1ca}))
    focus.position.copy(mesh.position);focus.position.z=mesh.userData.h+.2;scene.add(focus)
   }
  }
  queue()
 }
 function update(d,data,reset,meshes){
  parts=data.parts
  for(const m of tiles.children){m.geometry.dispose();m.material.dispose()}
  tiles.clear()
  const radius=d.width/Math.sqrt(3)
  const neighbors=parts.map(()=>new Float32Array(6))
  for(const [i,j,s] of data.edges){
   neighbors[i][s]=parts[j].h/d.width
   neighbors[j][(s+3)%6]=parts[i].h/d.width
  }
  for(const t of parts){
   let g
   if(meshes){
    const {vertProperties,triVerts}=meshes[t.i]
    g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(vertProperties,3))
    g.setIndex(new T.BufferAttribute(triVerts,1))
    g=g.toNonIndexed()
   }else g=previewGeometry(d,t.h)
   g.computeVertexNormals()
   {
    // Bake cavity shading into the actual triangles. This keeps IDs and
    // socket floors legible even when the camera looks straight inside.
    const pos=g.attributes.position,norm=g.attributes.normal
    const color=new Float32Array(pos.count*3)
    for(let j=0;j<pos.count;j+=3){
     const z=(pos.getZ(j)+pos.getZ(j+1)+pos.getZ(j+2))/3
     const nx=norm.getX(j),ny=norm.getY(j),nz=norm.getZ(j)
     const interior=nx*pos.getX(j)+ny*pos.getY(j)<d.width/2-.7
     let light=1
     if(nz<-.99){
      light=z<.01?1.45:Math.abs(z-6.2)<.01?.075:Math.abs(z-t.h+1.8)<.01?.035:.72
     }else if(nz<.1&&interior)light=.33
     else if(nz>0&&nz<1)light=1+.18*Math.sin(Math.PI*nz)
     for(let v=j;v<j+3;v++){
      const shade=light*(Math.abs(nz)<.1?.64+.36*pos.getZ(v)/t.h:1)
      if(nz<-.99&&Math.abs(z-t.h+1.8)<.01&&parseInt(t.color.slice(3,5),16)<105){
       const c=new T.Color(t.color)
       color.set([.9/c.r,.74/c.g,.55/c.b],v*3)
      }else color.fill(shade,v*3,v*3+3)
     }
    }
    g.setAttribute('color',new T.BufferAttribute(color,3))
   }
   const material=studioMaterial(t,d.width,neighbors[t.i],true)
   const m=new T.Mesh(g,material)
   m.castShadow=m.receiveShadow=true
   m.userData={key:key(t),h:t.h,radius}
   m.position.set(t.x,t.y,0)
   tiles.add(m)
  }
  bounds.setFromObject(tiles)
  const center=bounds.getCenter(new T.Vector3()),r=Math.max(100,bounds.getSize(new T.Vector3()).length()*.55)
  light.target.position.copy(center)
  light.position.copy(center).addScaledVector(new T.Vector3(-1,-.65,1.6),r*2)
  Object.assign(light.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:r*7})
  light.shadow.camera.updateProjectionMatrix()
  floor.position.x=center.x;floor.position.y=center.y
  const ctx=contactCanvas.getContext('2d'),extent=r*2+d.width,scale=512/extent
  contact.scale.set(extent,extent,1);contact.position.set(center.x,center.y,-.15)
  ctx.clearRect(0,0,512,512)
  ctx.beginPath()
  for(const t of parts){
   for(let i=0;i<6;i++){
    const a=i*Math.PI/3
    const x=256+scale*(t.x-center.x+radius*Math.cos(a))
    const y=256-scale*(t.y-center.y+radius*Math.sin(a))
    if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)
   }
   ctx.closePath()
  }
  ctx.shadowColor='#000';ctx.shadowBlur=scale*d.width*.5;ctx.fill()
  ctx.shadowBlur=scale*d.width*.12;ctx.fill()
  contactTexture.needsUpdate=true
  renderer.shadowMap.needsUpdate=true
  if(reset)fit(reset===true?undefined:reset)
  setSelected(selection);queue()
 }
 const ray=new T.Raycaster()
 function hit(e){
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},cam)
  return ray.intersectObjects(tiles.children,false)[0]?.object.userData.key
 }
 let start
 canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?e:null})
 canvas.addEventListener('pointercancel',()=>{start=null})
 canvas.addEventListener('pointerup',e=>{if(start&&e.button===0&&Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)<4)select(hit(e));start=null})
 canvas.addEventListener('pointermove',e=>{if(!e.buttons)hover(hit(e),e)})
 canvas.addEventListener('pointerleave',()=>hover())
 return {fit,update,setSelected,zoom:f=>{cam.zoom=T.MathUtils.clamp(cam.zoom*f,.15,24);cam.updateProjectionMatrix();orbit.update();queue()}}
}
