import {detailReference,gainKeys,gainLimit,gainLevel} from './heightmap.js'

export const bandInfo={
 photoGain:['Photo detail','Amplify detail over the depth map'],
 formGain:['Form','Overall depth'],
 structureGain:['Structure','Ridges and recesses'],
 textureGain:['Texture','Fine surface detail']
}

export function showBandBase(caption,button,mix,settings){
 caption.textContent='100% = old 1% Blend'
 button.textContent='Reset to 100%'
 button.disabled=(mix===detailReference||settings.photoGain===100)&&gainKeys.every(k=>(settings[k]??100)===100)
 button.title='Restore the original 1% Blend with all controls at 100%'
}

export function importBands(parent,change){
 const controls=gainKeys.map(k=>{
  const [name,hint]=bandInfo[k],id=k==='photoGain'?'imagePhotoDetail':'image'+name
  const label=document.createElement('label'),input=document.createElement('input')
  const output=document.createElement('output')
  label.htmlFor=input.id=id
  output.setAttribute('for',id)
  label.append(name,output)
  input.type='range';input.min=0;input.max=gainLimit(k);input.value=100
  input.title=hint
  input.setAttribute('aria-label',name+' · '+hint)
  input.oninput=()=>change(k,+input.value)
  parent.append(label,input)
  return {k,input,output}
 })
 return (settings,mix)=>{
  for(const {k,input,output} of controls){
   const v=gainLevel(k,settings,mix)
   input.value=v
   input.style.setProperty('--fill',100*v/input.max+'%')
   output.textContent=v+'%'
   input.setAttribute('aria-valuetext',v+'%')
  }
 }
}
