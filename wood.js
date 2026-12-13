export const woods={
 Maple:['#edcf9e',.28,3],Birch:['#e4be8e',.37,4],Oak:['#b38b64',.68,6],Cherry:['#b96c47',.45,5],Walnut:['#78513e',.67,7],Ash:['#d2b58b',.78,8]
}
export const stains={Natural:'#ffffff',Honey:'#d69134',Cognac:'#973b17',Espresso:'#3b1a13',Ebony:'#161923',Whitewash:'#fff8ed'}
export const vertical=(d,i)=>d.grain==='mixed'?i%2===0:d.grain!=='horizontal'
export const sheens={Matte:.75,Satin:.48,Gloss:.24}
export const lighting={Studio:[0xfff3e8,2.9,-.78,.52],Warm:[0xffd3a2,3.1,.85,.38],Raking:[0xe7f1ff,3.35,-1.8,-.13]}
const validChoice=(choices,v)=>typeof v==='string'&&Object.hasOwn(choices,v)
export const woodValid=d=>(d.sheen===undefined||validChoice(sheens,d.sheen))&&
 (d.lightRig===undefined||validChoice(lighting,d.lightRig))&&
 (d.strength===undefined||Number.isFinite(d.strength)&&d.strength>=0&&d.strength<=100)&&(d.wood===undefined||d.wood===''||validChoice(woods,d.wood))&&
 (d.stain===undefined||validChoice(stains,d.stain))&&
 (d.grain===undefined||['vertical','horizontal','mixed'].includes(d.grain))
export function tone(wood,stain='Natural'){
 const weight=stain==='Natural'?0:stain==='Whitewash'?.5:.465
 const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
 const base=rgb(woods[wood][0]),tint=rgb(stains[stain])
 return '#'+base.map((v,i)=>{
  const c=(v/255)**2.2,p=(tint[i]/255)**2.2
  const result=stain==='Whitewash'?c*(1-weight)+weight*p*.86:c*p**weight+p*weight*.11
  return Math.min(255,Math.round(255*result**(1/2.2))).toString(16).padStart(2,'0')
 }).join('')
}
