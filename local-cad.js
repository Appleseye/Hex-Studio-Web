// Chrome can open a classic script beside a file:// page. Its blob worker
// cannot fetch that file. Transfer the local CNC engine only on first use.
export function requestCAD(){
 return new Promise((resolve,reject)=>{
  const {port1,port2}=new MessageChannel()
  port1.onmessage=({data})=>{
   port1.close()
   if(data)resolve(data)
   else reject(Error('The local CNC engine is missing. Rebuild the local studio.'))
  }
  postMessage({mode:'localCAD',port:port2},[port2])
 })
}

export function supplyCAD(port){
 const source=globalThis.localStepFile
 if(!source||location.protocol!=='file:'){port.postMessage(null);return}
 const script=document.createElement('script')
 const finish=()=>{
  port.postMessage(globalThis.localStepData??null)
  delete globalThis.localStepData
  port.close()
  script.remove()
 }
 script.onload=script.onerror=finish
 script.src=source
 document.head.append(script)
}
