// Keep half the logical CPUs available to the editor, the OS and other
// tabs. A missing hardware hint is not evidence of a fast machine.
export function depthBudget({hardwareConcurrency:cores,deviceMemory:ram}={}){
 if(!Number.isFinite(cores)||cores<4||ram<=4)return 1
 return cores>=8&&ram>=8?4:2
}
export function depthThreads(device,{isolated,shared,offline,recovery}){
 return isolated&&shared&&!offline&&!recovery?depthBudget(device):1
}

// Static hosting doesn't supply the two document headers required by
// shared WASM memory. Opt in on the next visit, never interrupt a draft.
export async function prepareDepth(){
 if(!globalThis.isSecureContext||globalThis.hexDepth||globalThis.crossOriginIsolated||
    globalThis.top!==globalThis||location.protocol!=='https:'||!navigator.serviceWorker||
    depthBudget(navigator)===1)return
 await navigator.serviceWorker.register(new URL('./studio-isolation.js',import.meta.url),
  {scope:'./',updateViaCache:'none'})
}
