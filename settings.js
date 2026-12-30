// Independent studio layouts share the Voronoi geometry and file format.
export const layoutId=d=>d.relief?'adaptive':d.layout||'hex'

// Saved on the design and carried over when switching to a new study.
export const buildFields=Object.freeze([
 'cncProfile','cncX','cncY','cncZ',
 'stockForm','boardWidth','boardLength','method','material','solidMode',
 'bed_x','bed_y','bed_z','printer','bedMargin','printJoint','integrated','keySize',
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

// Allow five 384² maps alongside the painted field, its undoable base
// and the tile overrides. The original photograph stays outside the file.
export const designLimitMiB=6
export const designJSON=d=>JSON.stringify(savedDesign(d),null,d.relief?.field||d.sections?0:2)

export const storagePrefix=globalThis.document?.querySelector('.localReview')?'hexstudio:review65:':'hexstudio:'
