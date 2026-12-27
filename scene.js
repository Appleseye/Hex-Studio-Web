import {forKey,seatLocations,keySummary} from './fabrication.js'
import {keyPart} from './cam.js'
import {surfaceShader} from './surfaces.js'
import {cutFrame} from './groups.js'
import {bondLines,deepPrint,keyDepth,samplePath} from './joints.js'
import {tabSlope,tabRoot} from './assembly.js'
import {timber,finishUniforms} from './timber.js'
import {panelID,straight} from './fabrication.js'
import {woods,lighting,vertical} from './wood.js'
import {fork,uKey,lid,capSize,supports,openBack,base,panels,blockDepth,backing} from './fabrication.js'
import {gridRuler,gridScale} from './ruler.js'
import {studioOrbit} from './orbit.js'
import * as T from 'three'
import {key,profile,meshKey} from './model.js'
import {previewIssue,previewPart} from './checks.js'
import {reliefBody} from './curved-shell.js'
import {mosaicPreview,continuous,faceColors,photoRims} from './mosaic-preview.js'
import {mosaicBounds} from './grid.js'
import {sectionOverlay} from './section-map.js'

// Match the CAD profile while the worker computes pockets and engravings.
export function previewGeometry(d,h,t=profile(d.layout,{q:0},d.width)){
 const width=d.bevel_enabled&&d.bevel_width<t.flat/2&&d.bevel_height<h?d.bevel_width:0
 const shoulder=width?h-d.bevel_height:h
 const ring=(inset,z)=>t.points.map(([x,y])=>[x*(1-2*inset/t.flat),y*(1-2*inset/t.flat),z])
 const base=ring(0,0),rim=ring(0,shoulder),top=ring(width,h),points=[]
 const wall=openBack(d)?d.thickness:2.4,back=h-(openBack(d)?capSize(d):2.4)
 const lip=ring(wall,0),ceiling=ring(wall,t.face?t.face.low-2.4:back)
 function band(a,b,i,j){points.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])}
 if(t.face){
  const {vertices,indices}=reliefBody(t,d,false)
  for(const [a,b,c] of indices)points.push(...vertices[a],...vertices[b],...vertices[c])
 }
 for(let i=0;i<t.n;i++){
  const j=(i+1)%t.n
  if(t.face){
   if(t.flat<=2*wall||t.face.low<=2.4){points.push(0,0,0,...base[j],...base[i]);continue}
   band(lip,base,i,j)
   band(lip,ceiling,j,i)
   points.push(0,0,t.face.low-2.4,...ceiling[j],...ceiling[i])
   continue
  }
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
export function studioMaterial(t,width,neighbors,detailed,d,surface,batched=false){
 // Shader callbacks outlive many edits. Capture scalars instead of
 // retaining an old photo, tile array or face mesh for each material.
 const {wood}=d,height=batched||wood||t?.face?0:t.h
 const material=new T.MeshStandardMaterial({color:wood?woods[wood][0]:batched?0xffffff:t.color,roughness:.68,flatShading:!batched&&!t?.face,vertexColors:detailed})
 if(wood)material.userData.finish=finishUniforms(d)
 // A batch may be resized before its first render or between shader builds.
 const tileWidth={value:width}
 if(batched)material.userData.tileWidth=tileWidth
 material.customProgramCacheKey=()=>(wood?'timber':'plain')+(batched?'-mosaic':'')
 material.onBeforeCompile=shader=>{
  if(wood)timber(shader,{wood},material.userData.finish)
  else surfaceShader(shader,surface,height,batched)
  shader.uniforms.tileWidth=tileWidth
  shader.uniforms.neighbors={value:neighbors}
  shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPoint=position;')
  if(batched){
   shader.fragmentShader='varying vec3 localPoint; uniform float tileWidth;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*${wood?"vec3(.34,.355,.38)":"0.36"};
    #include <opaque_fragment>
   `)
   return
  }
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
   outgoingLight+=diffuseColor.rgb*${wood?"vec3(.34,.355,.38)":"0.36"};
   outgoingLight*=mix(1.,max(.45,exp(-.55*occlusion)),above);
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   outgoingLight*=.975+.05*grain;
   #include <opaque_fragment>
  `)
 }
 return material
}

export {mosaicBounds as gridBounds}

// Only the projecting half of a tab belongs to the opposite tile's socket.
// Clip at the seam, interpolating both intersections with the narrow waist.
function tabOutline(points){
 const out=[]
 points.forEach(([x,y],i)=>{
  const [a,b]=points[(i+1)%points.length]
  if(x>=0)out.push([x,y])
  if(x*a<0)out.push([0,y-x*(b-y)/(a-x)])
 })
 return out
}

// One instance per shared edge. A printed tab is already part of a tile.
// Highlight its actual ramp instead of installing a second, loose key.
export function connectorMeshes(d,{parts,edges,joint},keyPath){
 const rim=uKey(d)
 const tabs=!!joint?.integrated
 const seats=rim?null:parts.map(t=>seatLocations(t,d.thickness??1))
 const plan=rim?d.plan:edges.map(([i,,s])=>{
  const k=parts[i].sides.indexOf(s),a=seats[i][k],depth=parts[i].seamDepths?.[k]
  // The smaller tile ID need not be the male end. The other side of
  // this seam shares its midpoint and faces the opposite direction.
  if(tabs&&!parts[i].tabs.includes(s))return {i,a:{...a,angle:a.angle+180},flat:false,depth}
  return {i,a,flat:false,depth}
 })
 const groups=[],byProfile=new Map()
 for(const p of plan){
  const id=tabs?p.depth:p.flat
  if(!byProfile.has(id))byProfile.set(id,[])
  byProfile.get(id).push(p)
 }
 for(const group of byProfile.values()){
  const {flat,depth}=group[0]
  const {path,h}=keyPart(forKey(d,flat))
  const outline=tabs?tabOutline(samplePath(path)):deepPrint(d)?keyPath:samplePath(path,Math.PI/80)
  const shape=new T.Shape(outline.map(p=>new T.Vector2(...p)))
  const root=tabs?tabRoot(depth):h
  const g=new T.ExtrudeGeometry(shape,{depth:root,bevelEnabled:false})
  if(rim){g.translate(0,0,-h/2);g.rotateX(Math.PI/2)}
  if(tabs){
   const v=g.attributes.position
   const slope=tabSlope(parts[0])
   for(let k=0;k<v.count;k++)if(v.getZ(k)>0)v.setZ(k,root-v.getX(k)*slope)
   g.computeVertexNormals()
  }
  const material=new T.MeshStandardMaterial({color:flat?0x71dacc:0xe1ad68,roughness:.7})
  if(d.method!=='panel')material.emissive.set(0x975716)
  // Resolve coplanar highlights in screen depth without moving a face
  // or drawing through solid walls when the sculpture turns.
  if(tabs)Object.assign(material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  const keys=new T.InstancedMesh(g,material,group.length)
  group.forEach(({i,a:p},k)=>{
   const t=parts[i]
   keys.setMatrixAt(k,new T.Matrix4().makeRotationZ(p.angle*Math.PI/180).setPosition(t.x+p.x,t.y+p.y,0))
  })
  groups.push(keys)
 }
 return groups
}
export {connectorMeshes as panelKeys}

// Only average triangles belonging to the sampled face. Preserve the sharp
// shoulder, pocket, ID and wall normals on the same non-indexed mesh.
function smoothPhoto(g,t,d,rims){
 const {face}=t
 const pos=g.attributes.position,norm=g.attributes.normal,color=g.attributes.color
 const at=(x,y,z)=>Math.fround(x)+','+Math.fround(y)+','+Math.fround(z)
 const map=new Map(face.points.map(p=>[at(...p),new T.Vector3()]))
 const list=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(let i=0;i<pos.count;i+=3){
  if(norm.getZ(i)<=0||pos.getZ(i)<face.low-.0001)continue
  const u=map.get(at(...a.fromBufferAttribute(pos,i))),v=map.get(at(...b.fromBufferAttribute(pos,i+1))),w=map.get(at(...c.fromBufferAttribute(pos,i+2)))
  if(!u||!v||!w)continue
  b.sub(a).cross(c.sub(a))
  u.add(b);v.add(b);w.add(b)
  list.push(i,u,v,w)
 }
 for(const normal of map.values())normal.normalize()
 if(continuous(d,t)){
  if(rims)for(let j=0;j<face.rim.length;j++)rims(t,j,map.get(at(...face.points[face.rim[j]])))
  const colorAt=faceColors(d)
  if(colorAt){
   // The individual material already supplies the tile colour. Replace
   // only the sampled face tint and leave ID and socket shading intact.
   const base=new T.Color(t.color)
   for(let i=0;i<list.length;i+=4)for(let k=list[i];k<list[i]+3;k++){
    const c=colorAt(pos.getZ(k))
    color.setXYZ(k,c.r/base.r,c.g/base.g,c.b/base.b)
   }
  }
 }
 for(let i=0;i<list.length;i+=4)for(let k=0;k<3;k++){
  const v=list[i+k+1]
  if(v.lengthSq())norm.setXYZ(list[i]+k,v.x,v.y,v.z)
 }
}
export function shadeTriangles(g,t,d,rims){
 // Bake cavity shading into the actual triangles. This keeps IDs and
 // socket floors legible even when the camera looks straight inside.
 const pos=g.attributes.position,norm=g.attributes.normal
 const depths=t.seamDepths??[uKey(d)?fork(d).depth:keyDepth({...d,resolvedKey:t.resolvedKey,jointDepth:t.jointDepth??d.jointDepth})]
 const socketShade=d.method==='panel'?.35:.075
 const faceZ=openBack(d)?t.h-capSize(d):0
 const idWidth=t.engraving?String(t.i+1).length*3.5:0
 const color=new Float32Array(pos.count*3)
 for(let j=0;j<pos.count;j+=3){
  const z=(pos.getZ(j)+pos.getZ(j+1)+pos.getZ(j+2))/3
  const nx=norm.getX(j),ny=norm.getY(j),nz=norm.getZ(j)
  const interior=nx*pos.getX(j)+ny*pos.getY(j)<t.flat/2-.7
  let light=1
  if(t.engraving&&nz<-.15&&nz>-.95&&z>faceZ&&z<faceZ+t.engraving.depth&&
     Math.abs(pos.getY(j))<5.6&&Math.abs(pos.getX(j))<idWidth)light=.035
  else if(nz<-.99){
   const markZ=openBack(d)?t.h-capSize(d)+.6:(t.face||d.method==='cnc'||d.method==='panel') ? .6 : t.h-1.8
   light=z<.01?1.45:depths.some(depth=>Math.abs(z-depth)<.01)?socketShade:Math.abs(z-markZ)<.01?.035:.72
  }else if(nz<.1&&interior)light=.33
  else if(!t.face&&nz>0&&nz<1)light=1+.18*Math.sin(Math.PI*nz)
  for(let v=j;v<j+3;v++){
   const shade=light*(Math.abs(nz)<.1?.64+.36*pos.getZ(v)/t.h:1)
   if(!d.wood&&light===.035&&parseInt(t.color.slice(3,5),16)<120){
    const c=new T.Color(t.color)
    color.set([.9/c.r,.74/c.g,.55/c.b],v*3)
   }else color.fill(shade,v*3,v*3+3)
  }
 }
 g.setAttribute('color',new T.BufferAttribute(color,3))
 if(t.face)smoothPhoto(g,t,d,rims)
}

export function createScene(host,select,hover,onOrbit){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 const canvas=renderer.domElement
 host.append(canvas)
 const joins=document.createElementNS('http://www.w3.org/2000/svg','svg')
 joins.setAttribute('aria-hidden','true')
 joins.id='sectionJoins'
 joins.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;filter:drop-shadow(0 1px 1px #321708)'
 host.append(joins)
 let plan,under=false
 function setSectionPlan(summary){
  if(plan===summary)return
  plan=summary
  joins.innerHTML=plan?sectionOverlay(plan):''
  queue()
 }
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,10000)
 cam.up.set(0,0,1)
 cam.position.set(500,-700,600)
 const orbit=studioOrbit(cam,canvas)
 const tiles=new T.Group(),surface={value:0,center:{value:new T.Vector3()},radius:{value:1}}
 // Fixed studio key. A soft bounce under the bench keeps connectors visible.
 const light=new T.DirectionalLight(0xffeee0,3.05)
 light.castShadow=true
 const resolution=matchMedia('(pointer:coarse)').matches?1024:2048
 light.shadow.mapSize.set(resolution,resolution)
 light.shadow.normalBias=.22;light.shadow.bias=-.00012;light.shadow.radius=resolution/170;light.shadow.intensity=.53
 const connectors=new T.Group()
 const keyPreview=host.closest('#stage').querySelector('#keyPreview'),keyView=keyPreview.querySelector('#keyView'),keyContext=keyPreview.querySelector('#keyContext')
 connectors.visible=false
 keyContext.setAttribute('role','status')
 const keyPaths=new Map(),preparing='Preparing joints…'
 let keyLabel='',blockLabel='',empty='',tabs=false,status=''
 function showKeys(on){
  connectors.visible=on
  keyView.hidden=!connectors.children.length
  keyView.dataset.installed=String(on)
  keyView.setAttribute('aria-pressed',String(on))
  keyView.textContent=tabs?(on?'Hide highlights':'Highlight tabs'):(on?'Hide ':'Show ')+keyLabel
  keyContext.textContent=status||blockLabel||(on?'':empty)
  queue()
 }
 function keyFailure(){
  if(status===preparing){
   status='Joint preview unavailable · Try reloading'
   showKeys(connectors.visible)
  }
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
 let width=0,height=0,request=0,bounds=new T.Box3(),span=400,focus=null,selection=null,parts=[],batch
 // Fixed studio corner. Draw the guides behind solids even from the reverse side.
 const guides={},extentMM=new T.Vector3(),fadeMM=new T.Vector3()
 // Shared zero at the rear left of the footprint, on the bed.
 const origin=new T.Vector3(),ruler=gridRuler(host),metric=gridScale(false)
 const pitch=new T.Vector2(metric.minor,metric.major)
 let inInches=false
 function gridUnits(inch){
  if(inInches===inch)return
  inInches=inch
  const scale=gridScale(inch)
  ruler.units(scale);pitch.set(scale.minor,scale.major);queue()
 }
 for(const id of ['xy','xz','yz']){
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,
   uniforms:{pitch:{value:pitch},extentMM:{value:extentMM},fadeMM:{value:fadeMM},origin:{value:origin},axes:{value:id==='xy'?0:id==='xz'?1:2},ink:{value:new T.Color(0xffe9df)},vertical:{value:id!=='xy'}},
   vertexShader:' varying vec3 mm; void main(){mm=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=.99999*gl_Position.w;}',
   fragmentShader:`uniform vec2 pitch; uniform vec3 extentMM,fadeMM,ink;uniform bool vertical; varying vec3 mm; uniform vec3 origin; uniform int axes;
    float line(float count){
     vec3 local=mm-origin;
     vec2 p=(axes==0?local.xy:axes==1?local.xz:local.yz)/count;
     vec2 d=abs(fract(p+.5)-.5)/max(fwidth(p),vec2(.00001));
     vec2 lines=(1.-smoothstep(vec2(.15),vec2(.95),d))*(1.-smoothstep(vec2(.18),vec2(.55),fwidth(p)));
     return max(lines.x,lines.y);
    }
    void main(){
     float alpha=(.10*line(pitch.x)+.17*line(pitch.y))*(vertical?.75:1.);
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
 function plane(id,on){if(id==='labels')ruler.show(on);else guides[id].visible=on;queue()}
 function gridTint(light){ruler.tint(light);for(const g of Object.values(guides))g.material.uniforms.ink.value.set(light?0x352936:0xffe9df);queue()}
 // Measure the silhouette once on Fit. A changing silhouette must never
 // move the pivot or change the orthographic window during a drag.
 let framing=null
 function projectionBox(){
  const box=new T.Box3(),p=new T.Vector3()
  for(const t of parts){
   for(const [x,y] of t.points){
    box.expandByPoint(p.set(t.x+x,t.y+y,0).applyMatrix4(cam.matrixWorldInverse))
    box.expandByPoint(p.set(t.x+x,t.y+y,t.h).applyMatrix4(cam.matrixWorldInverse))
   }
  }
  return box
 }
 function centerWindow(){
  if(!framing||!width||!height)return
  const s=span/Math.min(width,height)/2
  Object.assign(cam,{left:-s*width,right:s*width,top:s*height,bottom:-s*height})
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
  if(!uKey(d)||d.relief?.field||check.lightPreview)return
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
  cam.updateMatrixWorld()
  const elevation=cam.matrixWorld.elements[10]
  if(under!==(elevation<-.04)){
   under=!under
   if(under)host.dispatchEvent(new Event('inspectsections'))
  }
  const show=under&&!!plan
  joins.style.display=show?'block':'none'
  if(show){
   const project=(x,y)=>point.set(x,y,0).project(cam)
   const {x,y}=project(0,0),a=(project(1,0).x-x)*width/2,b=(y-point.y)*height/2
   const c=(project(0,1).x-x)*width/2,f=(y-point.y)*height/2
   joins.firstChild.setAttribute('transform','matrix('+[a,b,c,f,(1+x)*width/2,(1-y)*height/2].join(' ')+')')
   const label=plan.sections.length===1?'One section · No keys needed':plan.sections.length+' sections · '+plan.keys.length+' key positions · Simplified underside'
   if(keyContext.textContent!==label)keyContext.textContent=label
  }else if(status&&keyContext.textContent!==status)keyContext.textContent=status
  const fade=T.MathUtils.smoothstep(elevation,0,.1)
  floor.visible=fade>0
  floor.material.opacity=.24*fade
  contact.material.opacity=.64*fade
  const hideKeys=(!connectors.children.length&&!status)||cam.position.z>=orbit.target.z-.001
  if(keyPreview.hidden!==hideKeys)keyPreview.hidden=hideKeys
  contact.visible=floor.visible
  if(focus)focus.visible=elevation>0
  renderer.render(scene,cam)
  ruler.draw(cam,width,height,origin,extentMM,guides)
  placePins()
 }
 const queue=()=>{if(!request)request=requestAnimationFrame(draw)}
 orbit.addEventListener('change',()=>{ruler.motion();queue()})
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
  if(view||!framing)cam.lookAt(center)
  cam.zoom=1;cam.updateMatrixWorld()
  const box=projectionBox()
  const shift=box.getCenter(new T.Vector3())
  shift.z=0;shift.applyQuaternion(cam.quaternion)
  cam.position.add(shift);orbit.target.add(shift);orbit.update()
  const size=box.getSize(new T.Vector3()),w=host.clientWidth||600,h=host.clientHeight||500
  const compact=getComputedStyle(host.closest('#stage').querySelector('[data-mode="Split"]')).display==='none'
  const margin=compact&&Object.values(guides).some(g=>g.visible)?84:26
  span=Math.max(1,Math.max(size.x/Math.max(80,w-(compact?margin:100)),size.y/Math.max(80,h-(compact?96:160)))*Math.min(w,h))
  if(!parts.length)span=400
  framing=center.clone();resize()
 }
 function setSelected(k){
  if(!focus&&!selection?.size&&!k?.size){selection=k;return}
  selection=k
  if(focus){scene.remove(focus);for(const line of focus.children){line.geometry.dispose();line.material.dispose()}focus=null}
  if(batch){
   const line=batch.selected(k)
   if(line){focus=new T.Group();scene.add(focus);focus.add(line)}
   queue();return
  }
  for(const mesh of tiles.children){
   const match=k?.has(mesh.userData.key)
   mesh.material.emissive.set(match?0x482218:0)
   if(match){
    const face=mesh.userData.face
    const pts=face?face.rim.map(i=>new T.Vector3(...face.points[i])):mesh.userData.points.map(([x,y])=>new T.Vector3(x,y,0).multiplyScalar(1-4/mesh.userData.flat))
    if(!focus){focus=new T.Group();scene.add(focus)}
    const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xfff1ca}))
    line.position.copy(mesh.position);line.position.z=face ? .2 : mesh.userData.h+.2;focus.add(line)
   }
  }
  queue()
 }
 let lastParts,lastRims,lastRig
 function individualTiles(d,data,meshes,check,board){
  const rims=lastParts===parts?lastRims:photoRims(d,parts)
  lastParts=parts;lastRims=rims
  const previous=new Map(tiles.children.map(m=>[m.userData.signature,m]))
  tiles.clear()

  const placements=new Map()
  if(board){
   for(const bin of board.bins)for(const p of bin.items)placements.set(p.id,{...p,sheet:bin.number})
  }
  const neighbors=parts.map(()=>new Float32Array(6))
  for(const [i,j,s] of data.edges){
   if(d.layout||rims&&continuous(d,parts[i])&&continuous(d,parts[j]))continue
   neighbors[i][s]=parts[j].h/d.width
   neighbors[j][(s+3)%6]=parts[i].h/d.width
  }
  for(const t of parts){
   const signature=meshKey(previewPart(check,t),t),old=previous.get(signature)
   const placement=d.wood?[placements.get('C'+(t.i+1)),...t.points.map((_,i)=>placements.get(panelID(t.i+1,i+1)))].map(p=>p?[p.x,p.y,p.sheet].join(','):'').join(';'):''
   const stamp=[placement,d.wood,d.grain,d.sheetMode,d.bit,d.kerf,t.i].join('/')+t.color+'/'+neighbors[t.i].join(',')
   const detail=meshes?.[t.i]??old?.userData.detail
   if(old&&old.userData.stamp===stamp&&old.userData.rims===rims&&(!detail||old.userData.detail)){
    old.position.set(t.x,t.y,0)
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
   shadeTriangles(g,t,d,rims)
   if(d.wood)woodCoordinates(g,t,d,placements)
   const material=studioMaterial(t,d.width,neighbors[t.i],true,d,surface)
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
   m.userData={signature,stamp,detail,key:key(t),h:t.h,points:t.points,flat:t.flat,face:t.face,rims}
   m.position.set(t.x,t.y,0)
   tiles.add(m)
  }
  for(const m of previous.values())m.traverse(o=>{o.geometry.dispose();o.material.dispose()})
 }
 function update(d,data,reset,meshes,check,board,keyPath,newSelection=selection){
  const rig=lighting[d.lightRig||'Studio']
  const sameModel=parts===data.parts,unchangedLight=lastRig===rig
  lastRig=rig
  light.color.set(rig[0]);light.intensity=rig[1]
  parts=data.parts
  d=check.fit
  fitIssues(d,check)
  const large=parts.length&&(data.sections||check.lightPreview&&deepPrint(d))
  if(large){
   lastParts=lastRims=undefined
   const mesh=batch&&tiles.children[0]
   if(!batch){
    for(const m of tiles.children)m.traverse(o=>{o.geometry.dispose();o.material.dispose()})
    tiles.clear()
    batch=mosaicPreview()
   }
   const geometry=batch.update(d,data)
   if(mesh&&mesh.userData.wood===d.wood){
    const params=mesh.material.userData
    params.tileWidth.value=d.width
    if(d.wood)for(const [name,u] of Object.entries(finishUniforms(d)))params.finish[name].value.copy(u.value)
    mesh.geometry=geometry
   }else{
    const material=studioMaterial(parts[0],d.width,null,true,d,surface,true)
    if(mesh){mesh.material.dispose();tiles.clear()}
    const m=new T.Mesh(geometry,material)
    m.userData.wood=d.wood
    m.castShadow=m.receiveShadow=true
    tiles.add(m)
   }
   // Finish-only edits reuse the resolved model. Keep the contact print,
   // connector instances and shadow map until the light or parts move.
   if(mesh&&sameModel&&unchangedLight&&!reset){
    setSelected(newSelection);queue()
    return
   }
  }else{
   batch=null
   individualTiles(d,data,meshes,check,board)
  }
  for(const child of connectors.children){child.dispose();child.geometry.dispose();child.material.dispose()}
  connectors.clear()
  keyLabel=blockLabel=empty=status=''
  tabs=!!data.joint?.integrated
  const n=data.edges.length
  const loose=deepPrint(d)&&!tabs
  if(loose&&keyPath)keyPaths.set(d.resolvedKey,keyPath)
  const problem=previewIssue(check)
  if(data.sections){
   status=parts.length?'Print sections · Simplified underside':''
  }else if(tabs&&n&&check.lightPreview){
   // These instances use the same seam positions and direction as export.
   connectors.add(...connectorMeshes(d,data))
   status=n+' built-in tab'+(n===1?'':'s')+' · Simplified underside'
   keyView.title='Gold shows fitted tab positions. Sockets and tile IDs are hidden in this preview.'
   keyView.style.setProperty('--key-color','#e1ad68')
  }else if(check.printWarning&&(!n||problem)){
   // The actionable fit warning already explains why the preview is missing.
   status=''
  }else if(check.lightPreview){
   status='Large design · Simplified underside. Check joints in Export.'
  }else if(problem){
   // A U-key warning with pins already identifies the affected panels.
   if(!issues.length)status=problem.code==='numbers'?'No room for tile IDs · Check Build':'Joints unavailable · Check Build'
  }else if(!n){
   if(parts.length>1)status='No shared joints · Check spacing'
  }else if(!tiles.children.every(m=>m.userData.detail)||loose&&!keyPaths.has(d.resolvedKey)){
   status=preparing
  }else{
   connectors.add(...connectorMeshes(d,data,keyPaths.get(d.resolvedKey)))
   blockLabel=tabs?n+' built-in tab'+(n===1?'':'s'):openBack(d)&&!uKey(d)&&blockDepth(d.thickness)?2*n+' backing blocks':''
   empty=uKey(d)?'Empty slots':'Empty pockets'
   keyLabel=uKey(d)?keySummary(d):n+(straight(d)?' straight':' butterfly')+' key'+(n===1?'':'s')
   keyView.style.setProperty('--key-color',d.flatCount?d.uCount?'linear-gradient(90deg,#e1ad68 50%,#71dacc 50%)':'#71dacc':'#e1ad68')
   keyView.title=tabs?'Gold marks the half of each butterfly tab that fits inside the next tile. The tabs print with the tiles.':
    (uKey(d)?'Teal flat keys sit flush in the slots. Gold U-keys wrap around the walls.':'Gold keys fit the recessed pockets.')+' Preview only. Exported parts stay the same.'
  }
  showKeys(connectors.visible)
  bounds.setFromObject(tiles)
  const center=bounds.getCenter(new T.Vector3()),r=Math.max(100,bounds.getSize(new T.Vector3()).length()*.55)
  surface.center.value.copy(center)
  surface.radius.value=Math.max(1,bounds.getSize(new T.Vector3()).length()*.57)
  const {left,back,sx,sy}=batch?.bounds??mosaicBounds(parts)
  origin.set(left,back,0)
  const sz=Math.max(24,bounds.max.z)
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
  light.position.set(rig[2],rig[3],1).setLength(r*3).add(center)
  Object.assign(light.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:r*7})
  light.shadow.camera.updateProjectionMatrix()
  floor.position.x=center.x;floor.position.y=center.y
  const ctx=contactCanvas.getContext('2d'),extent=r*2+d.width,scale=512/extent
  contact.scale.set(extent,extent,1);contact.position.set(center.x,center.y,-.15)
  ctx.clearRect(0,0,512,512)
  ctx.beginPath()
  for(const t of parts){
   if(data.sections&&t.sides.length===t.n)continue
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
  setSelected(newSelection);queue()
 }
 const ray=new T.Raycaster()
 function hit(e){
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},cam)
  if(batch)return batch.hit(ray.ray)
  return ray.intersectObjects(tiles.children,false)[0]?.object.userData.key
 }
 orbit.addEventListener('pick',e=>select(hit(e.pointer)))
 let hoverFrame,move
 // A high-polling mouse can produce many samples in one frame. Keep
 // instantaneous clicks but only raycast the last hover position.
 canvas.addEventListener('pointermove',e=>{
  if(e.buttons)return
  move=e
  hoverFrame??=requestAnimationFrame(()=>{
   hoverFrame=null
   if(move)hover(hit(move),move)
   move=null
  })
 })
 canvas.addEventListener('pointerdown',()=>{move=null})
 canvas.addEventListener('pointerleave',()=>{move=null;hover()})
 return {setSectionPlan,under:()=>under,surface:value=>{surface.value=value;queue()},showKeys,keyFailure,known:()=>tiles.children.map(m=>m.userData.detail?m.userData.signature:null),plane,gridTint,gridUnits,fit,update,setSelected,zoom:f=>{cam.zoom=T.MathUtils.clamp(cam.zoom*f,.15,24);cam.updateProjectionMatrix();orbit.update();queue()}}
}
