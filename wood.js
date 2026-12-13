export const woods={
 Maple:['#edcf9e',.28,3],Birch:['#e4be8e',.37,4],Oak:['#b38b64',.68,6],Cherry:['#b96c47',.45,5],Walnut:['#78513e',.67,7],Ash:['#d2b58b',.78,8]
}
export const stains={Natural:'#ffffff',Honey:'#ffb648',Cognac:'#aa461d',Espresso:'#3b1a13',Ebony:'#161923',Whitewash:'#fff8ed'}
export const vertical=(d,i)=>d.grain==='mixed'?i%2===0:d.grain!=='horizontal'
export const woodValid=d=>(d.wood===undefined||d.wood===''||Object.hasOwn(woods,d.wood))&&
 (d.stain===undefined||Object.hasOwn(stains,d.stain))&&
 (d.grain===undefined||['vertical','horizontal','mixed'].includes(d.grain))
export function tone(wood,stain='Natural'){
 const weight=stain==='Natural'?0:stain==='Ebony'?.83:.55
 const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
 const base=rgb(woods[wood][0]),tint=rgb(stains[stain])
 return '#'+base.map((v,i)=>Math.round(v*(1-weight)+weight*tint[i]).toString(16).padStart(2,'0')).join('')
}
