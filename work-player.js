import {WebGLRenderer} from 'three'
import {createWallStage} from './wall-stage.js'
import {createSeamStage} from './seam-stage.js'
import {stockSize,shopSize} from './units.js'

let serial=0
const tag=n=>String(n).padStart(2,'0')
const stockType=board=>board.lumber?'Board':'Sheet'
function planView(svg,{points},side){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const mid=v=>(Math.min(...v)+Math.max(...v))/2
 const cx=mid(xs),cy=mid(ys)
 const scale=46/Math.max(...xs.map(x=>Math.abs(x-cx)),...ys.map(y=>Math.abs(y-cy)))
 const pts=points.map(([x,y])=>[(x-cx)*scale,(cy-y)*scale].join(','))
 svg.innerHTML='<polygon fill="#ffead0" stroke="#8d7864" stroke-width="3" points="'+pts.join(' ')+'"/>'+
  '<path stroke="#b63e17" stroke-width="10" stroke-linecap="round" d="M'+pts[side]+' L'+pts[(side+1)%pts.length]+'"/>'
}
function benchData({wall:w,seam:s},step,inch){
 const {kind,phase}=step,{board,blank,slot}=w
 const size=v=>stockSize(v,inch)
 const pair=(a,b)=>[a,b].map(x=>shopSize(x,inch)).join(' × ')+(inch?' in':' mm')
 const stock=['Stock',size(blank.t)]
 const outside=['Outside L × H',pair(w.length,w.height)]
 if(phase==='Stock')return [[stockType(board)+' '+board.number,pair(board.w,board.h)],['Blank on '+stockType(board).toLowerCase(),pair(blank.stockW,blank.stockH)],['Kerf',size(w.kerf)]]
 if(phase==='Slot')return [['Slot W × D',size(slot.width)+' × '+size(slot.depth)],['Center from left',size(slot.center)],['Mating wall',slot.mate]]
 if(phase==='Assemble')return kind==='whole'?[['Tiles',s.tiles.length],['Keys',s.keys.length]]:
  [['Guide step',step.guide],['Tile',step.subject],[kind==='tile'?'Pieces':'Keys',step.active.length]]
 if(phase==='Join')return [['Mating wall',s.mate],[slot.flat?'Flat key':'U-key',s.keyId],['Key stock',size(s.fit.keyStock)]]
 if(phase==='Dry fit')return kind==='band'?[['Corner shoes',s.band.poses.length+' × '+s.band.id],['Bands',s.band.levels.length+' × '+size(s.band.width)]]:
  [['Cap',s.cap],['Wall tops',w.miter?'45° miter':'Square'],outside]
 const degrees=v=>+v.toFixed(2)+'°'
 return [outside,stock,...(phase==='Size'?[['Rough L × H',pair(blank.w,blank.h)]]:
  [['Ends off square · L / R',degrees(w.left)+' / '+degrees(w.right)]])]
}

// A single context is shared between bench and assembly. Changing walls
// discards the previous model, including its cut sequence and printed aids.
export function workPlayer(dialog,d,inch,{wallId,stem,sample,aids,save,post,openCap}){
 const el=name=>dialog.querySelector('#work'+name)
 const buttons=dialog.querySelectorAll('[data-work-view]')
 const stage=el('Stage'),slider=el('Step'),tile=el('Tile'),side=el('Side')
 const controls=[tile,side,el('Cap'),el('Paper'),el('Guide'),el('Mate')]
 const abort=new AbortController(),options={signal:abort.signal}
 let renderer,view,joining,current,steps,index,compare,tool,ink=true,timer,request
 const stop=()=>{clearInterval(timer);timer=null;el('Play').textContent='Play'}
 function busy(value){
  for(const node of controls)node.disabled=value
  el('Ready').inert=value
  dialog.setAttribute('aria-busy',String(value))
 }
 function ask(mode,extra={}){
  if(request)return
  stop()
  request='walk:'+(++serial)
  busy(true)
  el('Wait').textContent=mode==='workshop'?'Preparing the stock and checking the joints…':mode==='cap'?'Preparing the cap…':'Preparing PDF…'
  el('Wait').hidden=false
  post({d,inch,aids,mode,stem,id:request,...extra})
 }
 function fail(message){
  if(abort.signal.aborted)return
  request=null
  stop();busy(false)
  if(!view)el('Ready').hidden=true
  el('Wait').textContent=message
  el('Wait').hidden=false
  if(current)selectWall()
 }
 function selectWall(){
  const {choices,wall}=current
  tile.replaceChildren(...choices.map(c=>new Option('Tile '+tag(c.tile),c.tile)))
  tile.value=wall.tile
  const choice=choices.find(c=>c.tile===wall.tile)
  side.replaceChildren(...choice.walls.map(w=>new Option('S'+tag(w.side+1)+(w.slot?' · Slotted':' · Plain'),w.id)))
  side.value=wall.id
  planView(el('Map'),choice,wall.side)
  el('Cap').hidden=!choice.hex
  el('Cap').textContent='Make cap '+current.seam.cap
 }
 function receive(result){
  if(!request||result.id!==request||!dialog.open)return
  request=null;busy(false);el('Wait').hidden=true
  if(result.error)return fail(result.error)
  try{
   if(result.mode==='cap')return openCap(result.review)
   if(result.file)return save(result.file,stem+(result.mode==='paper'?'-Letter templates.pdf':'-Build guide.pdf'))
   view?.dispose();view=null
   current=result
   const {wall,seam,pages}=result
   selectWall()
   el('Mate').hidden=!seam.mate
   el('Mate').textContent='Follow '+seam.mate
   el('Code').textContent=wall.id+'  /  '+wall.code
   const stock=stockType(wall.board)
   el('Origin').textContent=stock+' '+wall.board.number+' · Strip R'+tag(wall.blank.strip)
   el('RefsText').textContent='Guide · '+stock+' p. '+pages.stock+' · '+wall.code+' p. '+pages.profile+
    (pages.marker?' · Marker p. '+pages.marker:'')+' · Assembly p. '+pages.assembly+
    '\nLetter templates · p. '+pages.template+' · '+pages.quantity+' of this pattern'
   steps=[...wall.steps,...seam.steps].map(s=>({...s,chapter:s.phase==='Finish'?'Miters':s.phase}))
   el('Phases').replaceChildren()
   for(const [i,s] of steps.entries())if(s.chapter!==steps[i-1]?.chapter){
    const b=document.createElement('button')
    b.type='button';b.dataset.workPhase=s.chapter;b.textContent=s.chapter
    b.onclick=()=>move(i)
    el('Phases').append(b)
   }
   el('Ready').hidden=false
   slider.max=steps.length
   if(!renderer){
    renderer=new WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
    stage.append(renderer.domElement)
   }
   move(0)
  }catch(error){fail(error.message)}
 }
 function pose(name){
  for(const b of buttons)b.setAttribute('aria-pressed',String(name===b.dataset.workView))
 }
 function show(){
  const {wall,seam}=current
  const step=steps[index],{kind}=step
  const joint=index>=wall.steps.length
  if(!view||joining!==joint){
   view?.dispose();view=null;joining=joint
   view=(joint?createSeamStage:createWallStage)(stage,joint?seam:wall,d,inch,pose,stop,renderer)
  }
  view.show(joint?index-wall.steps.length:index,{compare,ink})
  tool=kind==='band'?seam.band:['register','transfer'].includes(kind)?wall.marker:
   kind==='ends'?wall.ends:kind==='gauge'?wall.gauge:null
  const toggle=step.compare?[step.compare,step.compared]:step.cut!=null?['Before cut','After cut']:
   tool?(kind==='transfer'?['Show marker','Show marks']:['Lift '+tool.id,'Seat '+tool.id]):null
  el('Compare').hidden=!toggle
  if(toggle)el('Compare').textContent=toggle[Number(compare)]
  el('Jig').hidden=!tool
  if(tool)el('Jig').textContent=tool.id+' STL ↓'
  const section=kind==='offer'&&compare||kind==='seat'&&!compare
  el('Ink').hidden=kind==='tile'||section
  el('Compare').setAttribute('aria-pressed',String(compare))
  el('Ink').setAttribute('aria-pressed',String(ink))
  const tip='Drag to orbit · Scroll or pinch to zoom'
  el('Legend').textContent=step.active?'Gold · '+(kind==='tile'?step.subject:step.active.join(' · ')):section?'Section · Through the slot center':
   kind==='transfer'&&!compare?'Gold · Slot layout':tool?'Blue · Printed jig':joint?tip:
   kind==='profile'?'Ends named from the outside face':
   step.cut!=null&&!compare?(kind==='slot'?'Orange · Slot waste':'Orange · Kerf'):step.phase==='Stock'?'Selected blank · '+wall.id:tip
 }
 function move(i,playing=false){
  if(!playing||i>=steps.length-1)stop()
  index=Math.max(0,Math.min(i,steps.length-1));compare=false
  const step=steps[index]
  slider.value=index+1
  slider.style.setProperty('--fill',100*index/(steps.length-1)+'%')
  slider.setAttribute('aria-valuetext',(index+1)+' of '+steps.length+' · '+step.title)
  el('Count').textContent=(index+1)+' / '+steps.length
  el('Prev').disabled=!index;el('Next').disabled=index===steps.length-1
  el('Op').textContent=step.title
  el('Detail').textContent=step.detail
  for(const b of el('Phases').children)b.setAttribute('aria-current',b.dataset.workPhase===step.chapter?'step':'false')
  el('Dims').replaceChildren(...benchData(current,step,inch).flatMap(([label,value])=>{
   const a=document.createElement('dt'),b=document.createElement('dd')
   a.textContent=label;b.textContent=value
   return [a,b]
  }))
  dialog.querySelector('.workNotes').scrollTop=0
  show()
 }
 el('Ready').hidden=true
 el('Refs').open=false
 el('Name').textContent=(sample?'Example · ':'')+d.name
 el('Caution').textContent='Check the fit on scrap. Clamping force and machine setups are outside this preview.'
 el('Close').onclick=()=>dialog.close()
 el('Play').onclick=()=>{
  if(timer)return stop()
  if(index===steps.length-1)move(0)
  el('Play').textContent='Pause'
  timer=setInterval(()=>move(index+1,true),4200)
 }
 el('Prev').onclick=()=>move(index-1)
 el('Next').onclick=()=>move(index+1)
 slider.oninput=()=>move(Number(slider.value)-1)
 el('Ink').onclick=()=>{stop();ink=!ink;show()}
 el('Compare').onclick=()=>{stop();compare=!compare;show()}
 el('Mate').onclick=()=>ask('workshop',{wallId:current.seam.mate})
 el('Cap').onclick=()=>ask('cap',{capTile:current.wall.tile})
 el('Jig').onclick=()=>{stop();save(tool.file,stem+'-'+tool.id+'.stl')}
 el('Guide').onclick=()=>ask('guide')
 el('Paper').onclick=()=>ask('paper')
 el('Refs').ontoggle=()=>{stop();if(el('Refs').open)el('Refs').scrollIntoView({block:'nearest'})}
 el('Design').hidden=!sample
 el('Design').onclick=()=>save(JSON.stringify(sample,null,2),stem+'.hex.json')
 for(const b of buttons)b.onclick=()=>{stop();view.pose(b.dataset.workView)}
 tile.onchange=()=>{
  const {walls}=current.choices.find(c=>c.tile===Number(tile.value))
  ask('workshop',{wallId:(walls.find(w=>w.slot)||walls[0]).id})
 }
 side.onchange=()=>ask('workshop',{wallId:side.value})
 dialog.addEventListener('keydown',e=>{
  if(request||!view||/INPUT|SELECT/.test(e.target.tagName)||e.altKey||e.metaKey||e.ctrlKey)return
  if(['ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();move(index+(e.key==='ArrowRight'?1:-1))
  }
 },options)
 document.addEventListener('visibilitychange',stop,options)
 tile.replaceChildren();side.replaceChildren()
 ask('workshop',{wallId})
 return {receive,fail,dispose(){
  request=null;stop();abort.abort()
  view?.dispose();renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove()
  // Drop handler closures that would otherwise retain the last set of CAD buffers.
  for(const node of dialog.querySelectorAll('button,input,select,details'))node.onclick=node.oninput=node.onchange=node.ontoggle=null
  view=renderer=current=steps=tool=null
 }}
}
