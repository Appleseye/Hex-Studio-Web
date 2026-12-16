import {forKey,seatLocations,keySummary} from './fabrication.js'
import {keyPart} from './cam.js'
import {surfaceShader} from './surfaces.js'
import {cutFrame} from './groups.js'
import {bondLines,keyDepth,samplePath} from './joints.js'
import {timber,finishUniforms} from './timber.js'
import {panelID,straight} from './fabrication.js'
import {woods,lighting,vertical} from './wood.js'
import {fork,uKey,lid,capSize,supports,openBack,base,panels,blockDepth,backing} from './fabrication.js'
import {navigation} from './navigation.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {key,profile,meshKey} from './model.js'

// Match the CAD profile while the worker computes pockets and engravings.
export function previewGeometry(d,h,t=profile(d.layout,{q:0},d.width)){
 const width=d.bevel_enabled&&d.bevel_width<t.flat/2&&d.bevel_height<h?d.bevel_width:0
 const shoulder=width?h-d.bevel_height:h
 const ring=(inset,z)=>t.points.map(([x,y])=>[x*(1-2*inset/t.flat),y*(1-2*inset/t.flat),z])
 const base=ring(0,0),rim=ring(0,shoulder),top=ring(width,h),points=[]
 const wall=openBack(d)?d.thickness:2.4,back=h-(openBack(d)?capSize(d):2.4)
 const lip=ring(wall,0),ceiling=ring(wall,back)
 function band(a,b,i,j){points.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])}
 for(let i=0;i<t.n;i++){
  const j=(i+1)%t.n
  band(base,rim,i,j)
  if(width)band(rim,top,i,j)
  if(d.method==='cnc'||(d.method==='panel'&&!openBack(d))||t.flat<=2*wall||back<=0){
   points.push(0,0,h,...top[i],...top[j],0,0,0,...base[j],...base[i]);continue
  }
  band(lip,base,i,j)
  band(lip,ceiling,j,i)
  points.push(0,0,h,...top[i],...top[j],0,0,back,...ceiling[j],...ceiling[i])
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 return g
}

// Map face-up sheet coordinates in millimeters to each finished wall.
export function woodCoordinates(g,t,d,placements,piece){
 const capBlank=placements.get('C'+(t.i+1)),baseBlank=placements.get('B'+(t.i+1))
 const {rotate}=cutFrame(t)
 const pos=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(pos.count*2)
 const up=vertical(d,t.i),gap=d.sheetMode==='cnc'?d.bit??6.35:d.kerf??3
 let offset=0
 const walls=t.points.map(([x,y],i)=>{
  const [a,b]=t.points[(i+1)%t.n],len=Math.hypot(a-x,b-y)
  const side={blank:placements.get(panelID(t.i+1,i+1)),x,y,u:(a-x)/len,v:(b-y)/len,offset}
  offset+=len+gap
  return side
 })
 for(let j=0;j<pos.count;j+=3){
  let side,best=.82
  for(const wall of walls){
   if(piece&&wall.blank?.id!==piece)continue
   const dot=n.getX(j)*wall.v-n.getY(j)*wall.u
   // Opposite faces of a regular polygon have parallel grain axes.
   // Break ties by distance to the actual side, including inner walls.
   const dist=Math.abs((pos.getX(j)-wall.x)*wall.v-(pos.getY(j)-wall.y)*wall.u)
   const score=Math.abs(dot)-.03*dist/t.flat
   if(piece||score>best){side=wall;best=score}
  }
  for(let k=j;k<j+3;k++){
   const x=pos.getX(k),y=pos.getY(k),z=pos.getZ(k)
   const a=side?side.offset+(x-side.x)*side.u+(y-side.y)*side.v:x
   const blank=piece?placements.get(piece):side?side.blank:z<base&&baseBlank?baseBlank:capBlank
   if(blank){
    const face=blank.origin?rotate([x,y]).map((v,i)=>v-blank.origin[i]):[x,y]
    const [along,height]=side?[a-side.offset,z-(openBack(d)?0:base)]:face
    uv[k*2]=blank.x+(blank.turn?(blank.netW??blank.w)-height:along)+blank.sheet*319
    uv[k*2+1]=blank.y+(blank.turn?along:height)+blank.sheet*173
    continue
   }
   uv[k*2]=(side?(up?-z:a):x)+t.i*89
   uv[k*2+1]=(side?(up?a:z):y)+t.i*37
  }
 }
 g.setAttribute('fiber',new T.BufferAttribute(uv,2))
}
export function studioMaterial(t,width,neighbors,detailed,d,surface){
 const material=new T.MeshStandardMaterial({color:d.wood?woods[d.wood][0]:t.color,roughness:.68,flatShading:true,vertexColors:detailed})
 if(d.wood)material.userData.finish=finishUniforms(d)
 material.customProgramCacheKey=()=>d.wood?'timber':'plain'
 material.onBeforeCompile=shader=>{
  if(d.wood)timber(shader,d,material.userData.finish)
  else surfaceShader(shader,surface,t.h)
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
   outgoingLight+=diffuseColor.rgb*${d.wood?"vec3(.34,.355,.38)":"0.36"};
   outgoingLight*=mix(1.,max(.45,exp(-.55*occlusion)),above);
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   outgoingLight*=.975+.05*grain;
   #include <opaque_fragment>
  `)
 }
 return material
}

export function gridBounds(parts){
 if(!parts.length)return {left:0,back:0,sx:50,sy:50}
 const xs=parts.flatMap(t=>t.points.map(([x])=>t.x+x))
 const ys=parts.flatMap(t=>t.points.map(([,y])=>t.y+y))
 const left=Math.min(...xs),back=Math.max(...ys)
 return {left,back,sx:Math.max(...xs)-left,sy:back-Math.min(...ys)}
}

// One installation per shared edge. Through-slot keys stand in the XZ plane.
// Pocket keys lie in XY with the underside of the key flush at z = 0.
export function panelKeys(d,{parts,edges}){
 const rim=uKey(d)
 const seats=rim?null:parts.map(t=>seatLocations(t,d.thickness))
 const plan=rim?d.plan:edges.map(([i,,s])=>({i,a:seats[i][parts[i].sides.indexOf(s)],flat:false}))
 const groups=[]
 for(const flat of [false,true]){
  const group=plan.filter(p=>p.flat===flat)
  if(!group.length)continue
  const {path,h}=keyPart(forKey(d,flat))
  const shape=new T.Shape(samplePath(path,Math.PI/80).map(p=>new T.Vector2(...p)))
  const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false})
  if(rim){g.translate(0,0,-h/2);g.rotateX(Math.PI/2)}
  const keys=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:flat?0x71dacc:0xe1ad68,roughness:.7}),group.length)
  group.forEach(({i,a:p},k)=>{
   const t=parts[i]
   keys.setMatrixAt(k,new T.Matrix4().makeRotationZ(p.angle*Math.PI/180).setPosition(t.x+p.x,t.y+p.y,0))
  })
  groups.push(keys)
 }
 return groups
}

export function shadeTriangles(g,t,d){
 // Bake cavity shading into the actual triangles. This keeps IDs and
 // socket floors legible even when the camera looks straight inside.
 const pos=g.attributes.position,norm=g.attributes.normal
 const depth=uKey(d)?fork(d).depth:keyDepth({...d,resolvedKey:t.resolvedKey})
 const socketShade=d.method==='panel'?.35:.075
 const color=new Float32Array(pos.count*3)
 for(let j=0;j<pos.count;j+=3){
  const z=(pos.getZ(j)+pos.getZ(j+1)+pos.getZ(j+2))/3
  const nx=norm.getX(j),ny=norm.getY(j),nz=norm.getZ(j)
  const interior=nx*pos.getX(j)+ny*pos.getY(j)<t.flat/2-.7
  let light=1
  if(nz<-.99){
   light=z<.01?1.45:Math.abs(z-depth)<.01?socketShade:Math.abs(z-(openBack(d)?t.h-capSize(d)+.6:d.method==='cnc'||d.method==='panel'?.6:t.h-1.8))<.01?.035:.72
  }else if(nz<.1&&interior)light=.33
  else if(nz>0&&nz<1)light=1+.18*Math.sin(Math.PI*nz)
  for(let v=j;v<j+3;v++){
   const shade=light*(Math.abs(nz)<.1?.64+.36*pos.getZ(v)/t.h:1)
   if(!d.wood&&light===.035&&parseInt(t.color.slice(3,5),16)<120){
    const c=new T.Color(t.color)
    color.set([.9/c.r,.74/c.g,.55/c.b],v*3)
   }else color.fill(shade,v*3,v*3+3)
  }
 }
 g.setAttribute('color',new T.BufferAttribute(color,3))
}

export function studioOrbit(cam,canvas,queue){
 const orbit=new OrbitControls(cam,canvas)
 orbit.zoomToCursor=true;orbit.rotateSpeed=.68;orbit.minZoom=.15;orbit.maxZoom=24
 navigation(canvas,(dx,dy)=>orbit.pan(dx,dy),(dx,dy)=>{
  const speed=2*Math.PI*orbit.rotateSpeed/canvas.clientHeight
  orbit.rotateLeft(-dx*speed);orbit.rotateUp(-dy*speed)
 },(factor,e)=>{
  const rect=canvas.getBoundingClientRect()
  const anchor=new T.Vector3((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2,0)
  const delta=anchor.clone().unproject(cam)
  cam.zoom=T.MathUtils.clamp(cam.zoom*factor,orbit.minZoom,orbit.maxZoom)
  cam.updateProjectionMatrix()
  delta.sub(anchor.unproject(cam))
  cam.position.add(delta);orbit.target.add(delta);orbit.update();queue()
 })
 return orbit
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
 const orbit=studioOrbit(cam,canvas,()=>queue())
 const tiles=new T.Group(),surface={value:0,center:{value:new T.Vector3()},radius:{value:1}}
 // Fixed studio key. A soft bounce under the bench keeps connectors visible.
 const light=new T.DirectionalLight(0xffeee0,3.05)
 light.castShadow=true
 const resolution=matchMedia('(pointer:coarse)').matches?1024:2048
 light.shadow.mapSize.set(resolution,resolution)
 light.shadow.normalBias=.22;light.shadow.bias=-.00012;light.shadow.radius=resolution/170;light.shadow.intensity=.53
 const connectors=new T.Group()
 const keyPreview=host.querySelector('#keyPreview'),keyView=host.querySelector('#keyView'),keyContext=host.querySelector('#keyContext')
 connectors.visible=false
 let keyLabel='',blockLabel='',empty=''
 function showKeys(on){
  connectors.visible=on
  keyView.dataset.installed=String(on)
  keyView.textContent=(on?'Hide ':'Show ')+keyLabel
  keyContext.textContent=blockLabel||(on?'':empty)
  queue()
 }
 const bounce=new T.HemisphereLight(0x000000,0xffead8,.62)
 bounce.position.set(0,0,1)
 scene.add(connectors,tiles,light,light.target,bounce)
 const contactCanvas=document.createElement('canvas')
 contactCanvas.width=contactCanvas.height=512
 const contactTexture=new T.CanvasTexture(contactCanvas)
 const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  map:contactTexture,color:0x09030b,transparent:true,depthWrite:false,opacity:.64
 }))
 scene.add(contact)
 const floor=new T.Mesh(new T.PlaneGeometry(8000,8000),new T.ShadowMaterial({opacity:.24,color:0x0b0209,transparent:true,depthWrite:false}))
 floor.receiveShadow=true;floor.position.z=-.4;scene.add(floor)
 let width=0,height=0,request=0,bounds=new T.Box3(),span=400,focus=null,selection=null,parts=[]
 // Fixed studio corner. Draw the guides behind solids even from the reverse side.
 const guides={},extentMM=new T.Vector3(),fadeMM=new T.Vector3()
 // Shared zero at the rear left of the footprint, on the bed.
 const origin=new T.Vector3()
 for(const id of ['xy','xz','yz']){
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,
   uniforms:{extentMM:{value:extentMM},fadeMM:{value:fadeMM},origin:{value:origin},axes:{value:id==='xy'?0:id==='xz'?1:2},ink:{value:new T.Color(0xffe9df)},vertical:{value:id!=='xy'}},
   vertexShader:' varying vec3 mm; void main(){mm=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=.99999*gl_Position.w;}',
   fragmentShader:`uniform vec3 extentMM,fadeMM,ink;uniform bool vertical; varying vec3 mm; uniform vec3 origin; uniform int axes;
    float line(float count){
     vec3 local=mm-origin;
     vec2 p=(axes==0?local.xy:axes==1?local.xz:local.yz)/count;
     vec2 d=abs(fract(p+.5)-.5)/max(fwidth(p),vec2(.00001));
     vec2 lines=(1.-smoothstep(vec2(.15),vec2(.95),d))*(1.-smoothstep(vec2(.18),vec2(.55),fwidth(p)));
     return max(lines.x,lines.y);
    }
    void main(){
     float alpha=(.11*line(10.)+.14*line(50.))*(vertical?.75:1.);
     vec3 p=mm-origin;
     vec3 over=max(vec3(p.x,-p.y,p.z)-extentMM,vec3(0.))/fadeMM;
     float fade=1.-smoothstep(0.,1.,length(over));
     gl_FragColor=vec4(ink,alpha*fade);
    }`
  })
  const guide=new T.Mesh(new T.PlaneGeometry(1,1),material)
  if(id==='xz')guide.rotation.x=Math.PI/2
  if(id==='yz')guide.rotation.set(Math.PI/2,0,Math.PI/2,'ZXY')
  guide.visible=false;guides[id]=guide;scene.add(guide)
 }
 function plane(id,on){guides[id].visible=on;queue()}
 function gridTint(light){for(const g of Object.values(guides))g.material.uniforms.ink.value.set(light?0x352936:0xffe9df);queue()}
 // Keep the orbit pivot in model space. Offset the orthographic window
 // independently so an asymmetric silhouette stays centered when rotated.
 let framing=null,framedRotation=new T.Quaternion()
 function projectionBox(){
  const box=new T.Box3(),p=new T.Vector3()
  for(const mesh of tiles.children){
   for(const [x,y] of mesh.userData.points)for(const z of [0,mesh.userData.h]){
    box.expandByPoint(p.set(mesh.position.x+x,mesh.position.y+y,z).applyMatrix4(cam.matrixWorldInverse))
   }
  }
  return box
 }
 function centerWindow(){
  if(!framing||!width||!height)return
  cam.updateMatrixWorld()
  const offset=projectionBox().getCenter(new T.Vector3())
  // Retain the translation produced by pan and cursor-centered zoom.
  offset.sub(framing.clone().applyMatrix4(cam.matrixWorldInverse))
  const s=span/Math.min(width,height)/2
  Object.assign(cam,{left:offset.x-s*width,right:offset.x+s*width,top:offset.y+s*height,bottom:offset.y-s*height})
  cam.updateProjectionMatrix()
 }
 // Keep these markers in screen pixels and out of the exported geometry.
 const notice=document.createElement('div'),pins=document.createElement('div')
 notice.className='fitNotice';pins.className='fitPins'
 notice.setAttribute('role','status')
 host.append(pins,notice)
 let issues=[]
 function fitIssues(d,check){
  issues=[];pins.replaceChildren();notice.textContent=''
  if(!uKey(d))return
  const ids=new Set(Object.values(check.panel).flat())
  for(const t of parts)if(ids.has(t.i+1))issues.push({t})
  if(!issues.length)return
  notice.classList.add('blocked')
  notice.textContent='Keys hidden · Check '+issues.length+' marked tile'+(issues.length===1?'':'s')
  for(const issue of issues){
   const pin=document.createElement('span')
   pin.textContent='! T'+String(issue.t.i+1).padStart(2,'0')
   pin.className='blocked'
   pins.append(pin);issue.pin=pin
  }
 }
 const point=new T.Vector3()
 function placePins(){
  const show=issues.length>0
  notice.hidden=pins.hidden=!show
  if(!show)return
  const base=cam.position.z<orbit.target.z
  for(const {t,pin} of issues){
   point.set(t.x,t.y,base?0:t.h).project(cam)
   pin.style.transform='translate('+Math.round((point.x+1)*width/2)+'px,'+Math.round((1-point.y)*height/2)+'px) translate(-50%,-50%)'
  }
 }
 const draw=()=>{
  request=0
  if(!host.clientWidth)return
  if(framing&&!framedRotation.equals(cam.quaternion)){centerWindow();framedRotation.copy(cam.quaternion)}
  floor.visible=cam.position.z>orbit.target.z
  const hideKeys=!connectors.children.length||cam.position.z>=orbit.target.z-.001
  if(keyPreview.hidden!==hideKeys)keyPreview.hidden=hideKeys
  contact.visible=floor.visible
  if(focus)focus.visible=orbit.getPolarAngle()<Math.PI/2
  renderer.render(scene,cam)
  placePins()
 }
 const queue=()=>{if(!request)request=requestAnimationFrame(draw)}
 orbit.addEventListener('change',queue)
 orbit.addEventListener('start',()=>{hover();onOrbit()})
 function resize(){
  width=host.clientWidth;height=host.clientHeight
  if(!width||!height)return
  renderer.setSize(width,height,false)
  centerWindow();queue()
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
  const size=projectionBox().getSize(new T.Vector3()),w=host.clientWidth||600,h=host.clientHeight||500
  const compact=getComputedStyle(host.closest('#stage').querySelector('[data-mode="Split"]')).display==='none'
  span=Math.max(1,Math.max(size.x/Math.max(80,w-(compact?26:100)),size.y/Math.max(80,h-(compact?96:160)))*Math.min(w,h))
  if(!parts.length)span=400
  framing=center.clone();framedRotation.copy(cam.quaternion);resize()
 }
 function setSelected(k){
  selection=k
  if(focus){scene.remove(focus);for(const line of focus.children){line.geometry.dispose();line.material.dispose()}focus=null}
  for(const mesh of tiles.children){
   const match=k?.has(mesh.userData.key)
   mesh.material.emissive.set(match?0x482218:0)
   if(match){
    const pts=mesh.userData.points.map(([x,y])=>new T.Vector3(x,y,0).multiplyScalar(1-4/mesh.userData.flat))
    if(!focus){focus=new T.Group();scene.add(focus)}
    const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xfff1ca}))
    line.position.copy(mesh.position);line.position.z=mesh.userData.h+.2;focus.add(line)
   }
  }
  queue()
 }
 function update(d,data,reset,meshes,check,board){
  const rig=d.wood?lighting[d.lightRig||'Studio']:null
  light.color.set(rig?.[0]??0xffeee0);light.intensity=rig?.[1]??3.05
  parts=data.parts
  d=check.fit
  fitIssues(d,check)
  const previous=new Map(tiles.children.map(m=>[m.userData.signature,m]))
  tiles.clear()

  const placements=new Map()
  if(board){
   for(const bin of board.bins)for(const p of bin.items)placements.set(p.id,{...p,sheet:bin.number})
  }
  const neighbors=parts.map(()=>new Float32Array(6))
  for(const [i,j,s] of data.edges){
   if(d.layout)continue
   neighbors[i][s]=parts[j].h/d.width
   neighbors[j][(s+3)%6]=parts[i].h/d.width
  }
  for(const t of parts){
   const signature=meshKey(d,t),old=previous.get(signature)
   const placement=d.wood?[placements.get('C'+(t.i+1)),...t.points.map((_,i)=>placements.get(panelID(t.i+1,i+1)))].map(p=>p?[p.x,p.y,p.sheet].join(','):'').join(';'):''
   const stamp=[placement,d.wood,d.grain,d.sheetMode,d.bit,d.kerf,t.i].join('/')+t.color+'/'+neighbors[t.i].join(',')
   const detail=meshes?.[t.i]??old?.userData.detail
   if(old&&old.userData.stamp===stamp&&(!detail||old.userData.detail)){
    if(d.wood){
      const current=old.material.userData.finish
      for(const [name,u] of Object.entries(finishUniforms(d)))current[name].value.copy(u.value)
     }
     previous.delete(signature);tiles.add(old);continue
   }
   let g
   if(detail){
    const {vertProperties,triVerts}=detail
    g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(vertProperties,3))
    g.setIndex(new T.BufferAttribute(triVerts,1))
    g=g.toNonIndexed()
   }else g=previewGeometry(d,t.h,t)
   g.computeVertexNormals()
   shadeTriangles(g,t,d)
   if(d.wood)woodCoordinates(g,t,d,placements)
   const material=studioMaterial(t,d.width,neighbors[t.i],true,{...d},surface)
   const m=new T.Mesh(g,material)
     if(d.method==='panel'&&t.h>capSize(d)+(openBack(d)?0:base)){
      const z0=openBack(d)?0:base,z1=t.h-capSize(d)
      const segments=[],style=lid(d)
      if(style==='inset')try{
       const walls=panels(t,d.thickness,d.plate)
       walls.forEach(({inner},i)=>segments.push(...inner,t.h,...walls[(i+1)%t.n].inner,t.h,...inner,t.h,...t.points[i],t.h))
      }catch{}
      if(openBack(d)&&detail){
       if(!uKey(d))for(const b of supports(t,d.thickness)){
        const [a,c,u,v]=b.corners
        segments.push(...a,backing.height,...c,backing.height,...a,0,...a,backing.height)
        for(const [p,q] of bondLines(b.corners,d.thickness,straight(d)))segments.push(...p,0,...q,0)
        for(const [p,q] of [[c,u],[u,v],[v,a]])segments.push(...p,0,...q,0,...p,0,...p,backing.height)
       }
       panels(t,d.thickness,false).forEach(({inner},i)=>{
        segments.push(...t.points[i],0,...inner,0,...inner,0,...inner,z1)
       })
      }
      const plateSeats=z0&&detail?seatLocations(t,d.thickness):[]
      t.points.forEach((p,i)=>{
       const q=t.points[(i+1)%t.n]
       segments.push(...p,z0,...p,style==='overlay'?z1:t.h)
       if(style==='overlay')segments.push(...p,z1,...q,z1)
       if(z0){
        segments.push(...p,z0,...q,z0)
        const seat=plateSeats.find(s=>s.side===i)
        const lines=seat?bondLines([p,q],0,straight(d),seat.offset):[[p,q]]
        for(const [a,b] of lines)segments.push(...a,0,...b,0)
       }
      })
      const joints=new T.BufferGeometry()
      joints.setAttribute('position',new T.Float32BufferAttribute(segments,3))
      const pen=new T.LineBasicMaterial({color:0x1c1014,transparent:true,opacity:.78,depthWrite:false})
      pen.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z -= 0.000003 * gl_Position.w;')}
      m.add(new T.LineSegments(joints,pen))
     }
   m.castShadow=m.receiveShadow=true
   m.userData={signature,stamp,detail,key:key(t),h:t.h,points:t.points,flat:t.flat}
   m.position.set(t.x,t.y,0)
   tiles.add(m)
  }
  for(const m of previous.values())m.traverse(o=>{o.geometry.dispose();o.material.dispose()})
  for(const child of connectors.children){child.dispose();child.geometry.dispose();child.material.dispose()}
  connectors.clear()
  if(d.method==='panel'&&data.edges.length&&!issues.length&&tiles.children.every(m=>m.userData.detail)){
   connectors.add(...panelKeys(d,data))
   const n=data.edges.length
   blockLabel=openBack(d)&&!uKey(d)&&blockDepth(d.thickness)?2*n+' backing blocks':''
   empty=uKey(d)?'Empty slots':'Empty pockets'
   keyLabel=uKey(d)?keySummary(d):n+(straight(d)?' straight':' butterfly')+' key'+(n===1?'':'s')
   keyView.style.setProperty('--key-color',d.flatCount?d.uCount?'linear-gradient(90deg,#e1ad68 50%,#71dacc 50%)':'#71dacc':'#e1ad68')
   keyView.title=(uKey(d)?'Teal flat keys sit flush in the slots. Gold U-keys wrap around the walls.':'Gold keys fit the recessed pockets.')+' Preview only. The cut list stays the same.'
   showKeys(connectors.visible)
  }
  bounds.setFromObject(tiles)
  const center=bounds.getCenter(new T.Vector3()),r=Math.max(100,bounds.getSize(new T.Vector3()).length()*.55)
  surface.center.value.copy(center)
  surface.radius.value=Math.max(1,bounds.getSize(new T.Vector3()).length()*.57)
  const {left,back,sx,sy}=gridBounds(parts)
  origin.set(left,back,0)
  const sz=Math.max(24,...parts.map(t=>t.h))
  extentMM.set(sx,sy,sz)
  fadeMM.set(Math.max(70,sx*.52),Math.max(70,sy*.52),Math.max(55,sz*.8,Math.min(sx,sy)*.24))
  const w=sx+fadeMM.x,h=sy+fadeMM.y,z=sz+fadeMM.z
  const mx=origin.x+w/2,my=origin.y-h/2
  guides.xy.scale.set(w,h,1)
  guides.xy.position.set(mx,my,0)
  guides.xz.scale.set(w,z,1)
  guides.xz.position.set(mx,origin.y,z/2)
  guides.yz.scale.set(h,z,1)
  guides.yz.position.set(origin.x,my,z/2)
  light.target.position.copy(center)
  // Z is up. Camera changes never invalidate the shadow map.
  light.position.set(rig?.[2]??-.78,rig?.[3]??.52,1).setLength(r*3).add(center)
  Object.assign(light.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:r*7})
  light.shadow.camera.updateProjectionMatrix()
  floor.position.x=center.x;floor.position.y=center.y
  const ctx=contactCanvas.getContext('2d'),extent=r*2+d.width,scale=512/extent
  contact.scale.set(extent,extent,1);contact.position.set(center.x,center.y,-.15)
  ctx.clearRect(0,0,512,512)
  ctx.beginPath()
  for(const t of parts){
   for(let i=0;i<t.n;i++){
    const x=256+scale*(t.x-center.x+t.points[i][0])
    const y=256-scale*(t.y-center.y+t.points[i][1])
    if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)
   }
   ctx.closePath()
  }
  ctx.shadowColor='#000';ctx.shadowBlur=scale*d.width*.5;ctx.fill()
  ctx.shadowBlur=scale*d.width*.12;ctx.fill()
  contactTexture.needsUpdate=true
  renderer.shadowMap.needsUpdate=true
  if(reset)fit(reset===true?undefined:reset)
  else if(framing&&parts.length&&!meshes&&!framing.equals(center)){
   const delta=center.clone().sub(framing)
   orbit.target.add(delta);cam.position.add(delta);framing.copy(center)
   orbit.update();centerWindow()
  }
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
 return {surface:value=>{surface.value=value;queue()},showKeys,known:()=>tiles.children.map(m=>m.userData.detail?m.userData.signature:null),plane,gridTint,fit,update,setSelected,zoom:f=>{cam.zoom=T.MathUtils.clamp(cam.zoom*f,.15,24);cam.updateProjectionMatrix();orbit.update();queue()}}
}
