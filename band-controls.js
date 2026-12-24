import {detailReference,gainKeys} from './heightmap.js'

export const bandInfo={
 formGain:['Form','Overall depth'],
 structureGain:['Structure','Ridges and recesses'],
 textureGain:['Texture','Fine surface detail']
}

export function showBandBase(caption,button,mix,settings){
 const reference=mix===detailReference
 caption.textContent=reference?'100% = original 1% blend':'Base blend '+mix+'%'
 button.textContent=reference?'Reset':'Use 1% look'
 button.disabled=reference&&gainKeys.every(k=>(settings[k]??100)===100)
 button.title='Restore the original 1% depth blend with all three controls at 100%'
}

export function importBands(parent,change){
 const controls=gainKeys.map(k=>{
  const [name,hint]=bandInfo[k],id='image'+name
  const label=document.createElement('label'),input=document.createElement('input')
  const output=document.createElement('output')
  label.htmlFor=input.id=id
  output.setAttribute('for',id)
  label.append(name,output)
  input.type='range';input.min=0;input.max=200;input.value=100
  input.title=hint
  input.setAttribute('aria-label',name+' · '+hint)
  input.oninput=()=>change(k,+input.value)
  parent.append(label,input)
  return {k,input,output}
 })
 return settings=>{
  for(const {k,input,output} of controls){
   const v=settings[k]??100
   input.value=v
   input.style.setProperty('--fill',v/2+'%')
   output.textContent=v+'%'
   input.setAttribute('aria-valuetext',v+'%')
  }
 }
}
