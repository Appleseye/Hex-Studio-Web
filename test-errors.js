// Surface a short failure trace in the hosted check summary.
if(process.env.GITHUB_ACTIONS){
 process.on('uncaughtExceptionMonitor',error=>{
  const trace=String(error.stack||error).slice(0,1800)
  console.log('::error::'+trace.replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A'))
 })
}
