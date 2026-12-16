import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync} from 'fflate'
import {gallery} from './gallery.js'
import {validate} from './model.js'

const types={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.svg':'image/svg+xml'}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 const file=path==='/'?'index.html':path.slice(1)
 if(!/^[\w.-]+$/.test(file)||!types[extname(file)])return res.writeHead(404).end()
 try{
  const bytes=await readFile(resolve('dist',file))
  res.writeHead(200,{'Content-Type':types[extname(file)]}).end(bytes)
 }catch{res.writeHead(404).end()}
})
const fixture=validate({...gallery()[0],name:'Workshop',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:112,minimum:62,maximum:110,
 method:'panel',plate:false,lid:'overlay',capStock:'wall',thickness:6.35,join:'auto',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35,bevel_enabled:true,wood:'Walnut'})
const offline=process.argv[2],out=process.env.REVIEW_SCREENSHOTS
let browser,page
const errors=[]
try{
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const url=offline?pathToFileURL(offline).href:'http://127.0.0.1:'+server.address().port+'/'
 browser=await chromium.launch({channel:process.platform==='win32'?'chrome':undefined,args:['--enable-unsafe-swiftshader','--renderer-process-limit=2']})
 const check=async mobile=>{
  const context=await browser.newContext(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:820}})
  page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text().slice(0,300));console.error(m.text().slice(0,300))}})
  const el=id=>page.locator('#'+id),click=id=>el(id).click()
  const shot=async name=>{if(out){await page.waitForTimeout(300);await page.screenshot({path:resolve(out,name+'.png')})}}
  const download=async id=>{
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:30000}),click(id)])
   return readFile(await file.path())
  }
  await page.goto(url)
  await page.waitForFunction(()=>document.querySelector('#counts').textContent.length>0)
  assert.equal(await el('fallback').isVisible(),false)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  const local=await page.locator('.localReview').count()
  if(offline)assert.equal(local,1)
  assert.equal(await page.locator('#studies button').count()>0,true)
  if(await page.locator('#reviewDefaults').count()){
   assert.equal(await el('name').inputValue(),await page.locator('#reviewDefaults').evaluate(el=>JSON.parse(el.textContent).example.name))
   if(!mobile){
    await shot('review-home')
    await click('export')
    await click('showAssembly')
    await page.locator('#assemblyStage canvas').waitFor()
    await shot('review-overview')
    await click('assemblyPrev')
    await shot('review-underside')
    await el('assemblyStep').press('Home')
    if(await el('assemblyExplode').isVisible()){
     await click('assemblyExplode')
     await shot('review-exploded')
    }
    await click('assemblyClose')
   }
   await click('metric')
  }
  if(local)assert.match(await page.title(),/V6.5/)
  await el('file').setInputFiles({name:'Workshop.hex.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
  await page.waitForFunction(()=>document.querySelector('#name').value==='Workshop')
  if(!mobile){
   await click('build')
   await el('lid').selectOption('miter')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   const saved=JSON.parse((await download('save')).toString())
   assert.equal(saved.bevel_enabled,true)
   assert.equal('bevelPaused' in saved,false)
   await click('undo')
   assert.equal(await el('bevel_enabled').isChecked(),true)
   await click('redo')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   await el('method').selectOption('cnc')
   assert.equal(await el('bevel_enabled').isChecked(),true)
   await el('method').selectOption('print')
   await el('method').selectOption('panel')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   await click('finish')
   await el('grain').selectOption('horizontal')
   await click('build')
   assert.equal(await el('panelGrain').inputValue(),'horizontal')
   await el('panelGrain').selectOption('vertical')
   await click('imperial')
   await click('finish')
   assert.equal(await el('grain').inputValue(),'vertical')
   await page.waitForTimeout(250)
   await page.reload()
   await page.waitForFunction(()=>document.querySelector('#name').value==='Workshop')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   if(local)assert.equal(await page.evaluate(()=>localStorage.getItem('hexstudio:design:v6')),null)
  }
  await click('export')
  const view=async()=>{
   if(await el('showAssembly').isDisabled())throw Error(await el('checks').textContent())
   await click('showAssembly')
   await page.locator('#assemblyStage canvas').waitFor({timeout:20000})
   assert.match(await el('assemblyStatus').textContent(),/Complete/)
   assert.equal(await el('assembly').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  }
  await view()
  const prefix=mobile?'mobile':'desktop'
  await shot(prefix+'-complete')
  assert.ok(await el('assemblyStep').evaluate(el=>el.clientWidth>125))
  await click('assemblyPrev')
  assert.match(await el('assemblyStatus').textContent(),/keys/)
  await shot(prefix+'-keys')
  await click('assemblyAll')
  await click('assemblyAll')
  assert.match(await el('assemblyStatus').textContent(),/Guide step 1/)
  await page.locator('#assemblyStage canvas').click()
  assert.match(await el('assemblySource').textContent(),/Board [0-9]+/)
  await el('assemblyStep').press('ArrowRight')
  await el('assemblyStep').press('Home')
  await click('assemblyExplode')
  assert.match(await el('assemblyStatus').textContent(),/pieces/)
  assert.match(await el('assemblySource').textContent(),mobile?/mm high/:/in high/)
  await shot(prefix+'-pieces')
  await click('assemblyNext')
  await page.locator('[data-pose="Base"]').click()
  await click('assemblyAll')
  await click('assemblyClose')
  await page.locator('#assemblyStage canvas').waitFor({state:'detached'})
  if(!mobile){
   assert.equal((await download('guide')).subarray(0,4).toString(),'%PDF')
   const files=unzipSync(await download('kit'))
   const paths=Object.keys(files)
   assert.ok(paths.some(name=>name.startsWith('00 - Start here')&&name.endsWith('.pdf')))
   const json=files[paths.find(name=>name.endsWith('.hex.json'))]
   const copy=JSON.parse(new TextDecoder().decode(json))
   assert.equal(copy.bevel_enabled,true)
   assert.ok(!('bevelPaused' in copy))
   await el('file').setInputFiles({name:'Saved.hex.json',mimeType:'application/json',buffer:Buffer.from(json)})
   await el('shapePanel').waitFor()
   await click('build')
   if(offline){
    await el('sheetMode').selectOption('cnc')
    await click('export')
    const machined=Object.keys(unzipSync(await download('kit')))
    for(const type of ['.step','.dxf'])assert.ok(machined.some(n=>n.startsWith('01 - CNC/Sheet')&&n.endsWith(type)))
    console.log('Standalone CNC STEP and DXF download passed')
   }
   for(const method of ['cnc','print']){
    await el('method').selectOption(method)
    assert.equal(await el('bevel_enabled').isChecked(),true)
    await click('export')
    await view()
    await click('assemblyPrev')
    assert.equal(await el('assemblyExplode').isVisible(),false)
    await page.keyboard.press('Escape')
    await page.locator('#assemblyStage canvas').waitFor({state:'detached'})
   }
   const plates=Object.keys(unzipSync(await download('kit')))
   assert.ok(plates.some(n=>n.startsWith('01 - Print plates/')&&n.endsWith('.stl')))
   assert.ok(plates.every(n=>!n.startsWith('99 - Reference')))
   const testFit=Object.keys(unzipSync(await download('testFit')))
   assert.ok(testFit.some(n=>n.endsWith('joint-test.stl')))
   await el('file').setInputFiles({name:'Separate.hex.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({...fixture,name:'Separate',tiles:[{q:0,r:0},{q:4,r:3}]}))})
   await page.waitForFunction(()=>document.querySelector('#name').value==='Separate')
   await click('export')
   assert.ok(await el('kit').isDisabled())
   assert.ok(await el('showAssembly').isDisabled())
   await click('fix')
   assert.ok(await el('grid').isVisible())
  }
  await click('new')
  const canvas=el('grid')
  const tap=async target=>mobile?target.tap():target.click()
  const tool=async name=>{
   if(mobile)await tap(el('toolMenu'))
   await tap(page.locator('[data-tool="'+name+'"]'))
  }
  await tap(canvas)
  assert.match(await el('counts').textContent(),/^1 tile/)
  await tool('Select')
  await tap(canvas)
  assert.ok(await el('individual').isVisible())
  await tool('Erase')
  await tap(canvas)
  assert.match(await el('counts').textContent(),/^0 tile/)
  if(!mobile){
   await click('undo')
   assert.match(await el('counts').textContent(),/^1 tile/)
  }
  await context.close()
  console.log(prefix+' browser checks passed')
 }
 await check(false)
 await check(true)
 assert.deepEqual(errors,[])
} catch(e){
 if(page&&!page.isClosed()){
  console.error(await page.locator('#checks').textContent({timeout:500}).catch(()=>''))
  if(out)await page.screenshot({path:resolve(out,'failure.png')})
 }
 throw e
}finally{
 await browser?.close()
 server.close()
}
