// Saved on the design and carried over when switching to a new study.
export const buildFields=Object.freeze([
 'cncProfile','cncX','cncY','cncZ',
 'stockForm','boardWidth','boardLength','method','material','solidMode',
 'bed_x','bed_y','bed_z','printJoint','integrated','keySize',
 'plate','thickness','capStock','lid','join','wood','stain','strength','sheen','lightRig','grain',
 'sheetMode','slotFit','keyStock','kerf','bit','cncGap','wrap'
])

// Earlier V6 readers already disable bevels on incompatible top joints.
// Keep their file format. Only the editing session needs the pause flag.
export function savedDesign(d){
 if(!d.bevelPaused)return d
 const {bevelPaused,...doc}=d
 return {...doc,bevel_enabled:true}
}

export const storagePrefix=globalThis.document?.querySelector('.localReview')?'hexstudio:review65:':'hexstudio:'
