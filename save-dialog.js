import {restoreDesign,resolve} from './model.js'
import {historyThumbnail,useTopView,topPreview,topThumbnail} from './history-thumbnail.js'
import {snapshot,versionArchive} from './versions.js'
import {designLimitMiB} from './settings.js'
import {solidCounts} from './solid-geometry.js'
import {buildSolid} from './solid-form.js'
import {displayDesign,isQuills} from './solid-design.js'
import {isSolid,restoreSolid,solidThumbnail,solidDimensions,solidPreset} from './solid-project.js'

const stamp=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
function node(tag,cls,text){
 const e=document.createElement(tag)
 e.className=cls
 if(text)e.textContent=text
 return e
}
function summary(doc,surface){
 if(isSolid(doc)&&isQuills(doc))return 'Quills · 30 pieces · 3D print'
 if(isSolid(doc))return [solidPreset(doc.kind).name,solidCounts(doc.kind,doc.sides).faces+' faces',doc.method==='print'?'3D print':'Wood panels'].join(' · ')
 const {tiles,wood,palette,pattern,method}=doc
 const kind=method==='panel'?'Panels':method==='cnc'?'Solid stock':'3D print'
 const grid=doc.relief?'Adaptive Voronoi':doc.layout==='voronoi'?'Voronoi':''
 return [tiles.length+(tiles.length===1?' tile':' tiles'),grid,pattern,wood||palette,wood?doc.stain:surface,kind].filter(Boolean).join(' · ')
}
const label=entry=>entry.version?'Version '+entry.version:'Recovery draft'

export function saveDialog({draft,replacedDraft,dimensions,persist,readDesign,download,restore,getData,inches=()=>true}){
 const $=id=>document.getElementById(id)
 const modal=$('saveDialog'),status=$('saveStatus'),list=$('saveList')
 const projects=$('saveProject'),save=$('saveVersion'),archive=versionArchive()
 const browse=$('browseFiles'),file=$('file')
 let current,active,opening,token=0
 function say(text,error=false){
  status.classList.toggle('saveError',error)
  status.textContent=text
 }
 function busy(value){
  modal.setAttribute('aria-busy',String(value))
  save.disabled=value||!!active?.version
  browse.disabled=value
  projects.disabled=value||projects.options.length<=1
  list.inert=value
 }
 function problem(message){
  busy(false)
  say(message,true)
 }
 function renderProjectOptions(rows,selected){
  const recent=rows.filter(p=>p.project!==current.project)
  const names=new Set([current.design.name]),duplicates=new Set()
  for(const {name} of recent){
   if(names.has(name))duplicates.add(name)
   names.add(name)
  }
  projects.replaceChildren()
  if(!opening||rows.some(p=>p.project===current.project))
   projects.add(new Option('Current · '+current.design.name,current.project))
  for(const p of recent){
   const suffix=duplicates.has(p.name)?' · '+stamp.format(p.time)+' · '+p.project.slice(-4):''
   projects.add(new Option(p.name+suffix,p.project))
  }
  projects.value=selected
 }
 async function recover(doc){
  // A file opened from one workspace can replace the OTHER draft.
  // Never store the foreground design in place of the one at risk.
  const state=current&&isSolid(current.design)===isSolid(doc)?current:
   (replacedDraft?replacedDraft(doc):draft())
  if(state)await archive.save(state===current?state:snapshot(state),true)
 }
 async function openDesign(doc,entry){
  const mine=++token
  let recovered=true
  busy(true)
  try{
   // Replacing the draft with a file deserves the same recovery as a saved version.
   await recover(doc)
  }catch{
   if(entry){
    if(token===mine)problem('Couldn’t keep the current draft. Your design is still open. Download a copy for safekeeping.')
    return
   }
   // File imports still work without browser storage. Undo keeps the draft in memory.
   recovered=false
  }
  if(token!==mine||!modal.open)return
  restore(doc,entry,recovered)
  modal.close()
 }
 function card(entry,selected){
  const item=node('div','versionCard')
  const thumb=node('div','saveThumb'),info=node('div','versionInfo')
  const title=node('div','versionTitle',label(entry))
  const date=node('div','versionDate',stamp.format(entry.time))
  let doc
  try{
   // Geometry was validated at save. Revalidate on open, without decoding
   // six full adaptive designs just to populate the previous versions list.
   const p=entry.preview
   const preview=p?.pixels instanceof Uint8ClampedArray&&p.w>0&&p.h>0&&p.pixels.length===4*p.w*p.h&&
    [p.bounds?.width,p.bounds?.height,p.bounds?.peak].every(Number.isFinite)?p:null
   const solid=isSolid(entry.design)
   doc=solid?restoreSolid(entry.design):preview?entry.design:restoreDesign(entry.design)
   const data=solid?buildSolid(displayDesign(doc)):preview?null:resolve(doc)
   // A device can run out of canvas contexts while browsing a long
   // history. The optional illustration must not prevent a restore.
   try{thumb.append(solid?solidThumbnail(data,doc):preview?topThumbnail(preview):historyThumbnail(doc,data))}catch{}
   if(entry.design.name!==current.design.name)title.append(node('span','versionName',entry.design.name))
   info.append(title,date,node('div','versionDetail',summary(doc,entry.surface)))
   if(solid)info.append(node('div','versionSize',solidDimensions(data,inches())))
   else if(doc.tiles.length)info.append(node('div','versionSize',dimensions(preview?.bounds??data.parts)))
  }catch{
   info.append(title,date,node('div','versionDetail','This version cannot be opened.'))
   doc=null
  }
  item.append(thumb,info)
  if(selected){
   item.classList.add('versionActive')
   item.append(node('span','versionBadge','Current'))
  }else if(doc){
   const open=node('button','openVersion','Open')
   open.type='button'
   open.setAttribute('aria-label','Open '+label(entry)+' · '+doc.name)
   open.onclick=()=>{
    try{openDesign(isSolid(entry.design)?restoreSolid(entry.design):restoreDesign(entry.design),entry)}
    catch{problem('This saved version cannot be opened.')}
   }
   item.append(open)
  }
  return item
 }
 function renderEntries(rows,selected,remaining){
  list.replaceChildren()
  list.scrollTop=0
  if(!rows.length){
   list.append(node('div','versionEmpty',opening?'No versions saved here yet. Use Save to keep a version, or browse files to open a design.':'Save your first version to keep a point you can return to.'))
   return
  }
  // Keep long histories cheap to open on a phone.
  function more(entries,rest){
   for(const entry of entries)list.append(card(entry,selected&&active?.id===entry.id))
   if(rest.length){
    const next=node('button','moreVersions','Show earlier versions')
    next.onclick=async()=>{
     const mine=token
     next.disabled=true
     try{
      const page=await archive.older(rest)
      if(mine!==token||!modal.open)return
      next.remove()
      more(page.entries,page.remaining)
     }catch{
      if(mine===token){next.disabled=false;say('Couldn’t load earlier versions. Try again.',true)}
     }
    }
    list.append(next)
   }
  }
  more(rows,remaining)
 }
 async function load(selected,notice){
  const initial=!selected
  selected??=current.project
  const mine=++token
  busy(true)
  try{
   const here=selected===current.project
   const {projects:rows,entries,remaining,match,numbered}=await archive.read(selected,here?current:null)
   if(token!==mine||!modal.open)return
   if(opening&&initial&&!numbered&&rows.length){
    const recent=rows.find(p=>p.count)||rows[0]
    if(recent.project!==selected&&(recent.count||!entries.length))return load(recent.project)
   }
   if(here)active=match
   const n=rows.find(p=>p.project===current.project)?.count||0
   save.textContent=active?.version?'Version '+active.version+' saved':'Save version '+(n+1)
   renderProjectOptions(rows,selected)
   renderEntries(entries,here,remaining)
   say(notice||(!active&&entries.length?'Opening a version keeps unsaved edits as a recovery draft.':''))
   busy(false)
  }catch{
   if(token!==mine)return
   problem(opening?'History is unavailable in this browser. You can still browse files.':'History is unavailable in this browser. You can still download your design.')
   save.disabled=true
  }
 }
 save.onclick=async()=>{
  const mine=++token
  busy(true)
  try{
   const {entry}=await archive.save(current)
   if(mine!==token||!modal.open)return
   persist(true)
   await load(current.project,label(entry)+' saved in this browser.')
  }catch{
   if(mine===token)problem('Version not saved. Browser storage may be full or blocked. Download a copy to keep your changes.')
  }
 }
 projects.onchange=()=>load(projects.value)
 browse.onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0]
  if(!f)return
  file.value=''
  const inDialog=modal.open,mine=token
  if(inDialog)busy(true)
  let doc
  try{doc=await readDesign(f)}
  catch{
   if(mine===token&&modal.open)problem('Choose a Hex Studio design file (.hex.json) no larger than '+designLimitMiB+' MiB.')
   return
  }
  if(mine!==token)return
  if(inDialog)await openDesign(doc)
  else{
   let recovered=true
   try{await recover(doc)}catch{recovered=false}
   if(mine===token)restore(doc,undefined,recovered)
  }
 }
 $('saveDownload').onclick=()=>{download();modal.close()}
 $('saveClose').onclick=()=>modal.close()
 modal.onclick=e=>{
  if(e.target!==modal)return
  const {left,right,top,bottom}=modal.getBoundingClientRect()
  if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)modal.close()
 }
 modal.onclose=()=>{
  if(modal.open)return
  token++;list.replaceChildren();current=active=null
 }
 return mode=>{
  if(modal.open)return
  const state=draft(),{doc,surface}=state
  opening=mode==='open'
  modal.classList.toggle('openDesign',opening)
  $('saveTitle').textContent=opening?'Open design':'Save design'
  $('saveClose').setAttribute('aria-label',opening?'Close design browser':'Close save dialog')
  browse.hidden=$('openFoot').hidden=!opening
  $('saveCurrent').hidden=$('saveFoot').hidden=opening
  active=current=null
  list.replaceChildren()
  projects.replaceChildren()
  if(!opening)projects.add(new Option('Current · '+doc.name,state.project))
  $('draftTitle').textContent=doc.name
  $('draftDetails').textContent=summary(doc,surface)
  $('draftThumb').replaceChildren()
  $('draftSize').textContent=''
  save.textContent='Save version'
  say('Loading versions…')
  busy(true)
  modal.showModal()
  modal.scrollTop=0
  try{
   current=snapshot(state)
  }catch{
   problem('This design can’t be added to history. Download a copy before editing.')
   save.disabled=true
   return
  }
  try{
   if(isSolid(doc)){
    if(!opening){
     const model=buildSolid(displayDesign(doc))
     $('draftSize').textContent=solidDimensions(model,inches())
     $('draftThumb').append(solidThumbnail(model,doc))
    }
   }else{
    const data=getData?.()??resolve(doc)
    if(useTopView(doc))current.preview=topPreview(data.parts)
    if(!opening){
     if(data.parts.length)$('draftSize').textContent=dimensions(data.parts)
     $('draftThumb').append(current.preview?topThumbnail(current.preview):historyThumbnail(doc,data))
    }
   }
  }catch{} // Keep saving and browsing available even without a preview.
  load()
 }
}
