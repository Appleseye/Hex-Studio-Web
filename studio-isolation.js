// GitHub Pages serves the studio without isolation headers. Let the next
// ordinary navigation pick up this worker. Never reload an open design.
const scope=new URL(self.registration.scope)
self.addEventListener('fetch',event=>{
 const r=event.request
 if(r.method!=='GET'||r.headers.has('range')||r.cache==='only-if-cached')return
 const {origin,pathname}=new URL(r.url)
 if(origin!==scope.origin||!pathname.startsWith(scope.pathname))return
 const page=r.mode==='navigate'&&r.destination==='document'&&
  (pathname===scope.pathname||pathname===scope.pathname+'index.html')
 // Nested WASM workers also need COEP. Leave ordinary scripts, assets,
 // embedded pages, downloads and other project pages to the browser.
 if(!page&&r.destination!=='worker'&&r.destination!=='sharedworker')return
 event.respondWith(isolate(r,page))
})

async function isolate(request,page){
 const response=await fetch(request)
 if(response.status!==200||response.redirected||!response.body)return response
 const headers=new Headers(response.headers)
 if(/^attachment\b/i.test(headers.get('content-disposition')))return response
 if(page&&!/^text\/html(?:\s*;|$)/i.test(headers.get('content-type')))return response
 headers.set('Cross-Origin-Opener-Policy','same-origin')
 headers.set('Cross-Origin-Embedder-Policy','require-corp')
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
}
