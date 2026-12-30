import {listPrinters,getPrinter} from './printer-library.js'

// Keep async selection isolated. Only a fully loaded profile can change a design.
export function printerPicker(apply){
 const el=id=>document.getElementById(id)
 const dialog=el('printerDialog'),input=el('printerSearch')
 const status=el('printerStatus'),results=el('printerResults')
 const normalize=s=>s.toLowerCase().replace(/[^a-z0-9+]/g,'')
 let request,catalog,offline
 function cancel(){
  request?.abort()
  request=null
 }
 dialog.onclose=()=>{if(!dialog.open)cancel()}
 el('closePrinter').onclick=()=>dialog.close()
 async function select(entry){
  cancel()
  const {signal}=request=new AbortController()
  status.textContent='Loading '+entry.name+'…'
  try{
   const profile=await getPrinter(entry,signal)
   if(signal.aborted||!dialog.open)return
   dialog.close()
   apply(profile)
  }catch{
   if(!signal.aborted&&dialog.open)status.textContent='Profile unavailable. Try again or close to enter a custom bed.'
  }
 }
 function filter(){
  if(!catalog)return
  const terms=input.value.trim().split(/\s+/).map(normalize)
  const hits=catalog.filter(p=>{
   const name=normalize(p.name)
   return terms.every(term=>name.includes(term))
  })
  status.textContent=(offline?'Saved list · ':'')+(hits.length?
   hits.length+' profile'+(hits.length===1?'':'s'):
   'No match. Try a shorter name or use Custom bed.')
  results.replaceChildren(...hits.map(entry=>{
   const button=document.createElement('button')
   button.type='button'
   button.textContent=entry.name
   button.onclick=()=>select(entry)
   return button
  }))
  results.scrollTop=0
 }
 input.oninput=()=>{if(catalog){cancel();filter()}}
 input.onkeydown=e=>{
  if(e.key==='Enter'&&results.childElementCount===1)results.firstChild.click()
  else if(e.key==='ArrowDown')results.firstChild?.focus()
 }
 el('findPrinter').onclick=async()=>{
  cancel()
  catalog=null
  results.replaceChildren()
  input.value=''
  status.textContent='Loading printer list…'
  dialog.showModal()
  const {signal}=request=new AbortController()
  try{
   const list=await listPrinters(signal)
   if(signal.aborted||!dialog.open)return
   ;({printers:catalog,offline}=list)
   filter()
  }catch{
   if(!signal.aborted&&dialog.open)status.textContent='Printer list unavailable. Close to use a preset or enter a custom bed.'
  }
 }
}
