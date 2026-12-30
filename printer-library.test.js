import assert from 'node:assert/strict'

const entry={id:'bbl-p1s',name:'Bambu Lab P1S',version:'abcdef0123456789'}
const printer={...entry,x:256,y:256,z:250,area:[220,256]}
const profile={schema:1,...printer,source:'not saved in designs'}
const row=[entry.id,entry.name,entry.version],index={schema:1,printers:[row]}
const root='https://appleseye.github.io/Hex-Printer-Profiles/v1/'
const cache=new Map(),urls=[]
const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
const {fetch,setTimeout}=globalThis,now=Date.now
let reply=()=>Response.json(index),time=now()
try{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)
 }})
 Date.now=()=>time
 globalThis.fetch=async(url,options)=>{
  urls.push(url)
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.redirect,'error')
  return reply(options.signal)
 }
 const {listPrinters,getPrinter}=await import('./printer-library.js')
 assert.deepEqual(urls,[])
 const list={printers:[entry],offline:false}
 assert.deepEqual(await listPrinters(),list)
 assert.deepEqual(urls,[root+'index.json'])
 reply=()=>Response.json(profile)
 assert.deepEqual(await getPrinter(entry),printer)
 assert.equal(urls[1],root+'printers/bbl-p1s.abcdef0123456789.json')
 assert.ok(![...cache.values()].join('').includes(profile.source))

 // A cached list is fresh for one day. Only the failing refresh reports offline.
 reply=()=>{throw Error('offline')}
 time+=86400000-1
 assert.deepEqual(await listPrinters(),list)
 assert.deepEqual(await getPrinter(entry),printer)
 assert.equal(urls.length,2)
 time++
 assert.deepEqual(await listPrinters(),{...list,offline:true})
 assert.equal(urls.length,3)
 const update={...entry,version:'0000000000000002'}
 await assert.rejects(getPrinter(update),/offline/)
 reply=()=>Response.json({...index,printers:[[update.id,update.name,update.version]]})
 assert.deepEqual((await listPrinters()).printers,[update])
 reply=()=>Response.json({...profile,...update,z:256})
 assert.equal((await getPrinter(update)).z,256)
 assert.deepEqual(await getPrinter(entry),printer)

 // A caller cancellation must win even if an old index could be returned.
 const controller=new AbortController()
 time+=86400000
 reply=signal=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
 const pending=listPrinters(controller.signal)
 controller.abort()
 await assert.rejects(pending,{name:'AbortError'})
 await assert.rejects(getPrinter(entry,controller.signal),{name:'AbortError'})
 cache.clear()
 let timeout
 globalThis.setTimeout=fn=>{timeout=fn}
 const timed=listPrinters()
 timeout()
 await assert.rejects(timed,{name:'TimeoutError'})
 globalThis.setTimeout=setTimeout

 // Neither malformed data nor an untrusted selection should reach a design.
 const count=urls.length
 await assert.rejects(getPrinter({...entry,id:'../x'}))
 assert.equal(urls.length,count)
 for(const data of [{...index,schema:2},{...index,printers:[]},{...index,printers:[row,row]},
  {...index,printers:[[entry.id,'<tag>',entry.version]]},{...index,printers:[[entry.id,entry.name,'not-version']]}]){
  reply=()=>Response.json(data)
  await assert.rejects(listPrinters())
 }
 for(const patch of [{schema:2},update,{id:'other'},{name:'Other'},{x:99},{y:1001},{z:'250'},
  {z:99},{area:[257,256]},{area:[50,256]},{area:[256]},{area:null}]){
  reply=()=>Response.json({...profile,...patch})
  await assert.rejects(getPrinter(entry))
 }
 reply=()=>new Response(null,{status:404})
 await assert.rejects(listPrinters(),/unavailable/)
 reply=()=>Response.json({...profile,note:'x'.repeat(16384)})
 await assert.rejects(getPrinter(entry),/too large/)
 assert.equal(cache.size,0)

 // Retain eight recent selections, promoting a cache hit before eviction.
 const select=i=>({...entry,id:'model-'+i})
 for(let i=0;i<=8;i++){
  if(i===8)await getPrinter(select(0))
  reply=()=>Response.json({...profile,...select(i)})
  await getPrinter(select(i))
 }
 reply=()=>{throw Error('offline')}
 assert.equal((await getPrinter(select(0))).id,'model-0')
 await assert.rejects(getPrinter(select(1)),/offline/)
 for(const key of cache.keys())cache.set(key,JSON.stringify([{...printer,z:2000}]))
 await assert.rejects(getPrinter(entry),/offline/)
 for(const key of cache.keys())cache.set(key,'not JSON')
 reply=()=>Response.json(profile)
 assert.deepEqual(await getPrinter(entry),printer)
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('storage disabled')}})
 assert.deepEqual(await getPrinter(entry),printer)
 reply=()=>Response.json(index)
 assert.deepEqual(await listPrinters(),list)
}finally{
 globalThis.fetch=fetch
 globalThis.setTimeout=setTimeout
 Date.now=now
 if(storage)Object.defineProperty(globalThis,'localStorage',storage)
 else delete globalThis.localStorage
}
console.log('On-demand printer profiles, validation, cancellation and offline caching passed.')
