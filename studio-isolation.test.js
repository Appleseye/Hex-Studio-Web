import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

// Run the published classic worker in isolation, with no Cache Storage,
// clients.claim or skipWaiting. A bypassed event must not call fetch.
const scope='https://appleseye.github.io/Hex-Studio-Web/'
const source=readFileSync(new URL('./studio-isolation.js',import.meta.url),'utf8')
let handler,network,received
runInNewContext(source,{
 self:{registration:{scope},addEventListener(type,fn){assert.equal(type,'fetch');handler=fn}},
 URL,Headers,Response,fetch:async request=>{assert.equal(received,undefined);received=request;return network}
})
function dispatch(path,options={},response){
 network=response;received=undefined
 const request={url:new URL(path,scope).href,method:'GET',mode:'navigate',destination:'document',headers:new Headers(),...options}
 let reply
 handler({request,respondWith(value){assert.equal(reply,undefined);reply=value}})
 assert.equal(received,response?request:undefined)
 return reply
}
const worker={destination:'worker',mode:'cors'}
for(const [path,options] of [
 ['?polyhedra=quills-snap',{}],['index.html?assembly=walnut',{}],
 ['worker.8727f.js',worker],['depth-worker.124c.js',worker],['engine/threads.mjs',worker],
 ['shared.js',{destination:'sharedworker',mode:'same-origin'}]
]){
 const type=options.destination?'text/javascript':'text/html; charset=utf-8'
 const response=new Response('studio',{headers:{'content-type':type,etag:'"asset"'}})
 const result=await dispatch(path,options,response)
 assert.equal(result.headers.get('cross-origin-opener-policy'),'same-origin')
 assert.equal(result.headers.get('cross-origin-embedder-policy'),'require-corp')
 assert.equal(result.headers.get('etag'),'"asset"')
 assert.equal(result.headers.get('content-type'),type)
 assert.equal(result.body,response.body)
 assert.equal(await result.text(),'studio')
}
for(const [path,options] of [
 ['cnc/'],['review/index.html'],['triptych/'],['drawing.pdf'],['./',{destination:'iframe'}],
 ['index.html',{mode:'cors',destination:''}],['./',{method:'POST'}],['./',{cache:'only-if-cached'}],
 ['worker.js',{...worker,headers:new Headers({Range:'bytes=0-10'})}],
 ['app.js',{destination:'script'}],['depth.wasm',{destination:''}],
 ['../Hex-Printer-Profiles/worker.js',worker],['https://example.org/Hex-Studio-Web/worker.js',worker]
])assert.equal(dispatch(path,options),undefined,path)

for(const response of [
 new Response('missing',{status:404}),new Response('partial',{status:206}),Response.error(),
 new Response('download',{headers:{'content-type':'text/html','content-disposition':'attachment; filename="studio.html"'}}),
 new Response('data',{headers:{'content-type':'application/octet-stream'}}),
 Object.defineProperty(new Response('redirect',{headers:{'content-type':'text/html'}}),'redirected',{value:true})
])assert.equal(await dispatch('./',{},response),response)
console.log('Studio isolation headers, nested workers and unrelated request bypasses passed.')
