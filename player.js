import * as T from 'three'
import {frameAt} from './process.js'
import {studioMaterial,woodCoordinates,shadeTriangles} from './scene.js'
import {studioOrbit} from './orbit.js'
import {stockSize} from './units.js'
import {lighting} from './wood.js'
import {lid,panelID,wallSet} from './fabrication.js'
import {shopPencil,miterMark} from './shop-marks.js'

// Allocate geometry and a second context only while the assembly viewer is open.
// The worker supplies the same machined meshes as the kit, in tile coordinates.
export function assemblyPlayer(dialog,{objects,keys,frames,sources},d,{parts},inch,finish,follow){
 const $=id=>dialog.querySelector('#assembly'+id)
 const stage=$('Stage'),slider=$('Step'),panel=d.method==='panel'
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})
 renderer.setPixelRatio(Math.min(1.6,devicePixelRatio))
 const canvas=renderer.domElement,world=new T.Scene(),root=new T.Group()
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,1e5)
 camera.up.set(0,0,1)
 stage.append(canvas)
 const orbit=studioOrbit(camera,canvas)
 let request=0
 const queue=()=>{if(!request)request=requestAnimationFrame(()=>{request=0;render()})}
 const highlight=new T.LineBasicMaterial({color:0xffc28d,depthWrite:false})
 const pen=new T.LineBasicMaterial({color:0x24131a,opacity:.52,transparent:true,depthWrite:false})
 const resources=new Set([pen,highlight]),meshes=new Map(),variants=new Map()
 let pencil,matchInk=true
 const marked=[]
 function matchMarks(tile){
  for(const mesh of marked)mesh.removeFromParent()
  marked.length=0
  const available=exploded&&panel&&lid(d)==='miter'
  $('Marks').hidden=!available
  $('Marks').setAttribute('aria-pressed',String(matchInk))
  if(!available||!matchInk)return
  pencil??=shopPencil(r=>{resources.add(r);return r})
  const cap=meshes.get('C'+(tile.i+1)),sides=wallSet(tile,d)
  for(const [i,a] of tile.points.entries()){
   const b=tile.points[(i+1)%tile.n]
   const wall=meshes.get(panelID(tile.i+1,i+1))
   const mark=(parent,back)=>pencil(parent,...miterMark(a,b,tile.h,d.thickness,i,back,sides[i].profile))
   marked.push(mark(cap,true),mark(wall,false))
  }
 }
 const render=()=>renderer.render(world,camera)
 const observer=new ResizeObserver(()=>fit())
 function dispose(){
  observer.disconnect();cancelAnimationFrame(request)
  for(const el of dialog.querySelectorAll('button:not(#assemblyClose),input')){el.onclick=null;el.oninput=null}
  orbit.dispose()
  for(const res of resources)res.dispose()
  renderer.dispose();renderer.forceContextLoss();canvas.remove()
 }
 // The finished overview is separate from the final installation step.
 const last=frames.length
 let exploded=false,orientation='Angle',index=last,framing=null
 const assemblyPose=parts[0].tabs?'Top':'Base'
 const surface={value:finish,center:{value:new T.Vector3()},radius:{value:d.width}}
 const number=(n,kind)=>n+' '+kind+(n===1?'':'s')
 const view={Angle:[.63,-.93,.86],Top:[0,-.00001,1],Base:[0,-.00001,-1]}
 const viewport=new T.Vector2()
 function fit(pose){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h)return
  for(const b of dialog.querySelectorAll('[data-pose]'))b.setAttribute('aria-pressed',String(b.dataset.pose===orientation))
  renderer.getSize(viewport)
  if(viewport.x!==w||viewport.y!==h)renderer.setSize(w,h,false)
  const bounds=new T.Box3()
  // Hold a common frame throughout the build, including the unplaced tiles.
  for(const m of meshes.values())if(!exploded||m.visible)bounds.expandByObject(m)
  const center=bounds.getCenter(new T.Vector3()),radius=Math.max(1,bounds.getSize(new T.Vector3()).length()/2)
  surface.center.value.copy(center)
  surface.radius.value=radius
  const dir=pose?new T.Vector3(...view[pose]):camera.position.clone().sub(orbit.target)
  if(dir.lengthSq()<.1)dir.set(...view.Angle)
  orbit.target.copy(center)
  camera.position.copy(center).addScaledVector(dir.normalize(),radius*4)
  camera.far=radius*10;camera.zoom=1
  if(pose)camera.lookAt(center)
  camera.updateMatrixWorld()
  const ext=new T.Box3(),partBounds=new T.Box3(),mat=new T.Matrix4()
  for(const m of meshes.values())if(!exploded||m.visible){
   mat.multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld)
   ext.union(partBounds.copy(m.geometry.boundingBox).applyMatrix4(mat))
  }
  const shift=ext.getCenter(new T.Vector3())
  shift.z=0;shift.applyQuaternion(camera.quaternion)
  orbit.target.add(shift);camera.position.add(shift)
  const size=ext.getSize(new T.Vector3())
  const perPixel=1.09*Math.max(size.x/Math.max(1,w-28),size.y/Math.max(1,h-83))
  const y=24*perPixel
  Object.assign(camera,{left:-perPixel*w/2,right:perPixel*w/2,top:perPixel*h/2+y,bottom:-perPixel*h/2+y})
  camera.updateProjectionMatrix();orbit.update();queue()
 }
 const label=n=>'T'+String(n).padStart(2,'0')
 const sourceOf=ids=>{
  const sheets=[...new Set(ids.map(id=>sources.get(id)?.sheet).filter(Boolean))].sort((a,b)=>a-b)
  if(!sheets.length)return ''
  const kind=panel?(d.stockForm==='board'?'Board':'Sheet'):'Plate'
  return kind+(sheets.length===1?' ':'s ')+sheets.join(', ')
 }
 function show(){
  $('Follow').hidden=true
  const all=index===last,current=frameAt(frames,Math.min(index,last-1))
  const tile=parts[(current.tile||1)-1]
  slider.value=index+1
  slider.style.setProperty('--fill',(100*index/last)+'%')
  $('Prev').disabled=index===0;$('Next').disabled=all
  $('Explode').hidden=all||!panel||!current.tile
  $('Explode').setAttribute('aria-pressed',String(exploded))
  $('Explode').textContent=exploded?'Reassemble tile':'Explode tile'
  $('All').textContent=all?'Start assembly':'Show complete'
  $('Count').textContent=all?number(last,'stage'):(index+1)+' / '+last
  $('Status').textContent=all?'Complete · '+number(parts.length,'tile'):exploded?label(current.tile)+' · '+number(current.ids.length,'piece'):
   'Guide step '+(current.step+1)+' · '+(current.tile?(current.anchor?label(current.tile)+' beside '+label(current.anchor):'Start with '+label(current.tile)):number(current.ids.length,'key')+' for '+label(current.forTile))
  slider.setAttribute('aria-valuetext',$('Status').textContent)
  const origin=sourceOf(current.ids)
  const note=current.tile?stockSize(tile.h,inch)+' high':current.ids.join('  ')
  $('Source').textContent=all?number(meshes.size,'part'):[note,origin].filter(Boolean).join(' · ')
  const active=new Set(current.ids)
  matchMarks(tile)
  for(const [id,m] of meshes){
   const {initial,offset}=m.userData
   m.visible=exploded?active.has(id):current.visible.has(id)
   m.position.copy(initial)
   if(exploded)m.position.add(offset)
   const live=!all&&!exploded&&active.has(id)
   if(m.material.emissive)m.material.emissive.set(live?0x512915:0)
   if(m.userData.outline){
    m.userData.outline.material=live?highlight:pen
    m.userData.outline.visible=panel||live
   }
  }
  const next=exploded?'detail':all?'complete':'assembly'
  if(framing!==next)fit(orientation)
  else queue()
  framing=next
 }
 try{
  world.add(root,new T.HemisphereLight(0xfff4ea,0xd4c0bc,1.2))
  const lamp=lighting[d.lightRig||'Studio'],key=new T.DirectionalLight(lamp[0],lamp[1])
  key.position.set(lamp[2],lamp[3],1);world.add(key)
  function put(id,g,mat,position,offset){
   const obj=new T.Mesh(g,mat)
   obj.position.copy(position);obj.userData={id,initial:position,offset}
   if(panel){
    let lines=g.userData.lines
    if(!lines){lines=g.userData.lines=new T.EdgesGeometry(g,32);resources.add(lines)}
    const outline=new T.LineSegments(lines,pen)
    obj.add(outline);obj.userData.outline=outline
   }
   resources.add(mat);root.add(obj);meshes.set(id,obj)
   return obj
  }
  for(const {id,group,triVerts,vertProperties} of objects){
   const indexed=new T.BufferGeometry()
   indexed.setAttribute('position',new T.BufferAttribute(vertProperties,3))
   indexed.setIndex(new T.BufferAttribute(triVerts,1))
   const g=indexed.toNonIndexed();indexed.dispose();g.computeVertexNormals();g.computeBoundingBox()
   resources.add(g)
   if(group===null){
    if(id==='u'||id==='flat'){g.translate(0,0,-(g.boundingBox.max.z+g.boundingBox.min.z)/2);g.rotateX(Math.PI/2)}
    variants.set(id,g);continue
   }
   const t=parts[group]
   shadeTriangles(g,t,d)
   if(d.wood)woodCoordinates(g,t,d,sources,panel?id:undefined)
   const mat=studioMaterial(t,d.width,new Float32Array(6),true,d,surface)
   const delta=g.boundingBox.getCenter(new T.Vector3())
   if(id.startsWith('C'))delta.set(0,0,t.flat*.44)
   else if(id.startsWith('B'))delta.set(0,0,-t.flat*.32)
   else if(id.startsWith('P'))delta.set(0,0,-t.flat*.25)
   else delta.setZ(0).setLength(t.flat*.34)
   put(id,g,mat,new T.Vector3(t.x,t.y,0),delta)
  }
  for(const {id,variant,x,y,a} of keys){
   const mat=new T.MeshStandardMaterial({color:variant==='flat'?0x68c6ba:0xe2a360,roughness:.68})
   put(id,variants.get(variant),mat,new T.Vector3(x,y,0),new T.Vector3()).rotation.z=a
  }
  const expected=frameAt(frames,last-1).visible
  if(expected.size!==meshes.size||[...meshes.keys()].some(id=>!expected.has(id)))throw Error('Assembly and parts list do not agree.')
  $('Name').textContent=d.name
  slider.max=last+1
  function go(n){
   index=Math.max(0,Math.min(last,n))
   exploded=false
   if(index===last)orientation='Angle'
   else if(framing!=='assembly')orientation=assemblyPose
   show()
  }
  $('Prev').onclick=()=>go(index-1);$('Next').onclick=()=>go(index+1)
  slider.oninput=()=>go(Number(slider.value)-1)
  $('All').onclick=()=>go(index===last?0:last)
  orbit.addEventListener('pick',({pointer:e})=>{
   const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   const x=2*(e.clientX-r.left)/r.width-1,y=1-2*(e.clientY-r.top)/r.height
   ray.setFromCamera({x,y},camera)
   const hit=ray.intersectObjects(root.children.filter(o=>o.visible),false)[0]
   if(!hit)return
   const {id}=hit.object.userData,placement=sources.get(id)
   $('Follow').hidden=!follow||!/^T\d+-S\d+$/.test(id)
   if(!$('Follow').hidden){
    $('Follow').textContent='Follow '+id+' →'
    $('Follow').onclick=()=>follow(id)
   }
   const origin=sourceOf([id]),strip=placement?.strip
   $('Source').textContent=[id,origin,strip&&panel&&d.sheetMode!=='cnc'?'Strip '+strip:''].filter(Boolean).join(' · ')
  })
  $('Explode').onclick=()=>{exploded=!exploded;orientation=exploded?'Angle':assemblyPose;show()}
  $('Marks').onclick=()=>{matchInk=!matchInk;show()}
  for(const b of dialog.querySelectorAll('[data-pose]'))b.onclick=()=>{orientation=b.dataset.pose;fit(orientation)}
  orbit.addEventListener('change',queue)
  orbit.addEventListener('start',()=>{
   orientation=null
   for(const b of dialog.querySelectorAll('[data-pose]'))b.setAttribute('aria-pressed','false')
  })
  observer.observe(stage);show()
  return dispose
 }catch(e){dispose();throw e}
}
