import {validBed,validIdentity} from './printer-bed.js'
import {storagePrefix} from './settings.js'

const root='https://appleseye.github.io/Hex-Printer-Profiles/v1/'
const prefix=storagePrefix+'printers:v1:'
const day=24*60*60*1000,indexLimit=512*1024,profileLimit=16*1024

function read(key,limit){
 try{
  const raw=globalThis.localStorage.getItem(prefix+key)
  if(raw?.length<=limit)return JSON.parse(raw)
 }catch{} // Storage may be blocked, full or left over from a broken write.
}
function save(key,value){
 try{globalThis.localStorage.setItem(prefix+key,JSON.stringify(value))}catch{}
}

async function download(path,limit,signal){
 const controller=new AbortController()
 const cancel=()=>controller.abort(signal.reason)
 signal?.addEventListener('abort',cancel,{once:true})
 const timer=setTimeout(()=>controller.abort(new DOMException('Printer library timed out','TimeoutError')),10000)
 try{
  const response=await fetch(root+path,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-cache'})
  if(!response.ok||!response.body)throw Error('Printer library unavailable')
  // Bound the decoded response even when the host compresses it.
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let text=''
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   limit-=value.byteLength
   if(limit<0)throw Error('Printer data too large')
   text+=decoder.decode(value,{stream:true})
  }
  controller.signal.throwIfAborted()
  const data=JSON.parse(text+decoder.decode())
  if(data?.schema!==1)throw Error('Unsupported printer data')
  return data
 }finally{
  clearTimeout(timer)
  signal?.removeEventListener('abort',cancel)
  controller.abort()
 }
}

function unpack(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>4096)return
 const ids=new Set(),printers=[]
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==3)return
  const [id,name,version]=row
  if(!validIdentity({id,name,version})||ids.has(id))return
  ids.add(id)
  printers.push({id,name,version})
 }
 return printers
}

export async function listPrinters(signal){
 signal?.throwIfAborted()
 const cached=read('index',indexLimit+128)
 const prior=unpack(cached?.printers)
 if(prior&&Number.isSafeInteger(cached.at)&&cached.at<=Date.now()&&Date.now()-cached.at<day)
  return {printers:prior,offline:false}
 try{
  const data=await download('index.json',indexLimit,signal)
  signal?.throwIfAborted()
  const printers=unpack(data.printers)
  if(!printers)throw Error('Invalid printer list')
  save('index',{at:Date.now(),printers:data.printers})
  return {printers,offline:false}
 }catch(error){
  signal?.throwIfAborted()
  if(prior)return {printers:prior,offline:true}
  throw error
 }
}

function snapshot(data){
 if(!data)return
 const {id,name,version,x,y,z,area}=data
 const printer={id,name,version,x,y,z,area}
 if([x,y,z].every(n=>Number.isFinite(n)&&n>=100&&n<=1000)&&
  validBed({printer,bed_x:x,bed_y:y,bed_z:z}))return printer
}
function recent(){
 const entries=read('recent',profileLimit)
 return Array.isArray(entries)?entries.slice(0,8).map(snapshot).filter(Boolean):[]
}

// Profile filenames are versioned, so only the index needs a refresh.
export async function getPrinter(entry,signal){
 signal?.throwIfAborted()
 if(!validIdentity(entry))throw Error('Invalid printer selection')
 const {id,name,version}=entry
 const match=p=>p.id===id&&p.name===name&&p.version===version
 let profiles=recent(),printer=profiles.find(match)
 if(!printer){
  const data=await download('printers/'+id+'.'+version+'.json',profileLimit,signal)
  signal?.throwIfAborted()
  printer=snapshot(data)
  if(!printer||!match(printer))throw Error('Invalid printer profile')
  profiles=recent() // Another selection may have finished during the request.
 }
 if(printer!==profiles[0])save('recent',[printer,...profiles.filter(p=>!match(p)).slice(0,7)])
 return printer
}
