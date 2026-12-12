import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {rad,key} from './model.js'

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
 scene.add(tiles,new T.HemisphereLight(0xffeee2,0xccabc9,1.13))
 const light=new T.DirectionalLight(0xffeee0,2.15)
 light.castShadow=true;light.shadow.mapSize.set(2048,2048)
 light.shadow.normalBias=.22;light.shadow.bias=-.00009;light.shadow.radius=10
 const rim=new T.DirectionalLight(0xffc9ab,1.2)
 rim.position.set(1,2,1)
 const fill=new T.DirectionalLight(0xffedd7,1.6)
 fill.position.set(-.3,-.5,-1)
 scene.add(light,light.target,rim,fill)
 const floor=new T.Mesh(new T.PlaneGeometry(8000,8000),new T.ShadowMaterial({opacity:.17,color:0x0b0209,transparent:true,depthWrite:false}))
 floor.receiveShadow=true;floor.position.z=-.4;scene.add(floor)
 let width=0,height=0,request=0,bounds=new T.Box3(),span=400,focus=null,selection=null,parts=[]
 const draw=()=>{
  request=0
  if(!host.clientWidth)return
  floor.visible=cam.position.z>orbit.target.z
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
  span=Math.max(1,Math.max(size.x/Math.max(80,w-100),size.y/Math.max(80,h-160))*Math.min(w,h))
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
  for(const t of parts){
   let g
   if(meshes){
    const {vertProperties,triVerts}=meshes[t.i]
    g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(vertProperties,3))
    g.setIndex(new T.BufferAttribute(triVerts,1))
    g=g.toNonIndexed();g.computeVertexNormals()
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
     else if(nz>.1&&nz<.99)light=1.18
     for(let v=j;v<j+3;v++){
      const shade=light*(Math.abs(nz)<.1?.64+.36*pos.getZ(v)/t.h:1)
      if(nz<-.99&&Math.abs(z-t.h+1.8)<.01&&parseInt(t.color.slice(3,5),16)<105){
       const c=new T.Color(t.color)
       color.set([.9/c.r,.74/c.g,.55/c.b],v*3)
      }else color.fill(shade,v*3,v*3+3)
     }
    }
    g.setAttribute('color',new T.BufferAttribute(color,3))
   }else{
    g=new T.CylinderGeometry(radius,radius,t.h,6).rotateX(Math.PI/2).rotateZ(Math.PI/6).translate(0,0,t.h/2)
   }
   const material=new T.MeshStandardMaterial({color:t.color,roughness:.78,flatShading:true,vertexColors:!!meshes})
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
 canvas.addEventListener('pointerdown',e=>{start=e})
 canvas.addEventListener('pointerup',e=>{if(start&&e.button===0&&Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)<4)select(hit(e));start=null})
 canvas.addEventListener('pointermove',e=>{if(!e.buttons)hover(hit(e),e)})
 canvas.addEventListener('pointerleave',()=>hover())
 return {fit,update,setSelected,zoom:f=>{cam.zoom=T.MathUtils.clamp(cam.zoom*f,.15,24);cam.updateProjectionMatrix();orbit.update();queue()}}
}
