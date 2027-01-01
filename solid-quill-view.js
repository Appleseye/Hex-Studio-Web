import {snapViewer} from './solid-snap-view.js'

// The interactive study and the ZIP use the same socket, frame, clips
// and 30 transforms. Only size and thickness change the mount geometry.
// Taper changes move the four tips on one shared mesh. The export review
// computes its own sleeve and checks the exact current printer and fit.
export function quillView(host,worker,select,onOrbit,status){
 let view,state,current,request,timer,serial=0,camera,follow
 function paint(){
  if(!view||!state)return
  const {doc,options,copies}=state
  const {step,explode}=options
  view.style(options)
  if(copies!==30)view.study(copies,doc.quill,explode)
  else{
   view.setProfile(doc.quill)
   view.update(step??(explode?-1:30),false,explode,step>0)
  }
 }
 function build(){
  if(!state||request||state.key===current)return
  request={id:'solid:canvas:'+ ++serial,key:state.key}
  worker.postMessage({id:request.id,d:state.doc,mode:'polyhedron',stem:'snap',quick:{group:'frame',fit:0,download:false}})
 }
 function update(doc,options,copies){
  const key=[doc.size,doc.thickness].join('/')
  const different=state?.key!==key
  state={key,doc,options,copies}
  if(different){
   clearTimeout(timer)
   status(key===current?'':view?'Updating frame…':'Preparing Quills…')
   if(!view)build()
   else if(key!==current)timer=setTimeout(build,105)
  }
  paint()
 }
 function receive(result){
  if(result.id!==request?.id)return
  const {key}=request
  request=null
  if(!state)return
  if(state.key!==key)return build()
  const pose=view?.getPose()
  view?.dispose()
  view=null;current=null
  try{
   if(result.error)throw Error(result.error)
   view=snapViewer(host,result.meshes,select,onOrbit)
   current=key
   paint()
   if(camera!==undefined)view.fit(camera)
   else if(pose)view.restorePose(pose)
   if(follow)view.follow(...follow)
   camera=follow=undefined
   status('')
  }catch(e){
   status(e.message+' Reopen Quills to retry.')
  }
 }
 function clear(){
  clearTimeout(timer)
  state=current=camera=follow=undefined
  view?.dispose()
  view=null
  status('')
 }
 return {update,receive,clear,
  fail:()=>{if(request)receive({id:request.id,error:'Frame calculation interrupted.'})},
  fit:name=>{if(view)view.fit(name);else camera=name||null},
  reset:()=>{if(view)view.reset();else camera=undefined},
  follow:(...args)=>{if(view)view.follow(...args);else follow=args},
  focus:id=>view?.focus(id)}
}
