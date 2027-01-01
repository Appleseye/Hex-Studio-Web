// One palette for the shell, inspector and assembly drawings. A paint
// override belongs to the stable panel ID even when its group is repeated.
export const solidColors={
 walnut:'#78513e',maple:'#edcf9e',porcelain:'#ede2cf',
 verdigris:'#549e95',terracotta:'#cb7652',
 studio:['#28585c','#62a99c','#ecd4ad','#e48c69','#a14e46']
}
export function solidColor(face,palette,colors={}){
 if(colors[face.id])return colors[face.id]
 if(palette!=='studio')return solidColors[palette]||solidColors.porcelain
 // A diagonal wash across the assembled shell, fixed in model space.
 const [x,y,z]=face.normal
 const t=.62*x+.41*y+.67*z
 return solidColors.studio[Math.max(0,Math.min(4,Math.floor(2.5+2.5*t)))]
}
