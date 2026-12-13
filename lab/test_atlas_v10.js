'use strict'
// Only the temporary profile is used. Corruption is intentionally confined to its newest automatic generation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const url=pathToFileURL(path.resolve('grid_scientist_v10.html')).href
const balanced=process.argv[2]==='balanced'
const report={balanced,seed:42,size:0,workers:0,tests:[],errors:[],started:new Date().toISOString()}
const filename='atlas_v10_'+Date.now()+'.json'
function record(name,value=true){report.tests.push({name,value});fs.writeFileSync(filename,JSON.stringify(report,null,2));console.log(name,JSON.stringify(value).slice(0,240))}
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-precise-memory-info','--disable-extensions','--disable-background-networking']})
 report.edge=browser.version()
 const page=await browser.newPage({viewport:balanced?{width:1100,height:760}:{width:1440,height:960},acceptDownloads:true})
 const long=balanced||process.argv[2]==='long'
 page.setDefaultTimeout(long?195000:65000)
 page.on('dialog',d=>d.accept())
 page.on('pageerror',e=>{report.errors.push(e.stack);console.error(e.message)})
 page.on('worker',()=>report.workers++)
 const click=id=>page.locator('#'+id).click(),tab=n=>page.locator('#tabs button').nth(n).click()
 const text=id=>page.locator('#'+id).textContent()
 const ready=()=>page.waitForFunction(()=>document.querySelector('#worldName').textContent.includes('64 × 48')&&!document.querySelector('#startup').open)
 const waitFor=async(id,s)=>page.waitForFunction(([k,q])=>document.getElementById(k).textContent.includes(q),[id,s])
 const day=async d=>page.waitForFunction(n=>document.getElementById('runState').textContent.includes('D'+n+'  ·  已暂停'),d)
 try{
  await page.goto(url);await ready()
  await day(36)

  if(!balanced){
  await tab(14);await page.waitForSelector('#patchMap10')
  await click('patchGo10')
  await page.locator('#atlas10 > summary').click()
  await click('a10_fir');await click('a10_g')
  const active=await page.evaluate(()=>Array.from(document.querySelectorAll('#atlas10 button[aria-pressed=true]'),q=>q.id.slice(4)).filter(k=>k==='g'||k==='fir').sort())
  assert.deepEqual(active,['fir','g']);record('选择图鉴',{n:await page.locator('#atlas10 button').count(),active,nest:await text('liveNest10')})
  await page.fill('#atlasFind',(await text('a10_fir')).trim().slice(0,1));assert(await page.locator('#a10_fir').isVisible())
  await page.fill('#atlasFind','');await click('atlasAll')
  await tab(9);await click('auto');await waitFor('runState','日期冻结')
  await page.waitForFunction(()=>/本批证据|可用科研资源不足/.test(document.getElementById('workState').textContent))
  const a={day:await text('runState'),spent:await text('wallet'),state:await text('workState'),log:await text('insights10')}
  assert(/已用 [1-9]/.test(a.spent)&&a.day.includes('D36')&&await page.locator('#insights10').isVisible());record('冻结研究',a)
  await click('halt10');await page.locator('#atlas10 > summary').click()
  }
  await click('configure')
  for(const [k,v] of Object.entries({size:3,preset:0,warm:0,diverse:0,nest:0,dx:20000}))await page.selectOption('#'+k,String(v))
  await page.fill('#seed','3081133996');await click('new')
  await waitFor('worldName','256 × 192');await day(0)
  await tab(11);await page.selectOption('#cpuMode10',balanced?'js':'simd');await page.selectOption('#threads',balanced?'2':'4');await click('apply')
  await waitFor('toast','经费与并行设置已更新')
  await page.selectOption('#speed',long?'98':'0');await page.fill('#until','14')
  await page.evaluate(()=>{document.getElementById('play').click();document.getElementById('auto').click()})
  await waitFor('runState','演化 + 科研')
  for(const i of [2,5,13,10,14,11])await tab(i)
  await day(14)
  await waitFor('performanceReadings','P50')
  const end={day:await text('runState'),spent:await text('wallet'),seed:await page.inputValue('#seed'),cores:await page.evaluate(()=>navigator.hardwareConcurrency),readings:await text('performanceReadings')}
  record('256 × 192',end);assert(+end.seed===3081133996&&/已用 [1-9]/.test(end.spent))
  assert((balanced?/js \/ 2/:/simd \/ [2468]/).test(end.readings))
  if(long){
   const point=async(d,mode)=>record(mode,{day:await text('runState'),preset:await page.locator('#preset option:checked').textContent(),speed:await page.inputValue('#speed'),spent:await text('wallet'),readings:await text('performanceReadings')})
   await page.fill('#until','93')
   await page.evaluate(()=>{document.getElementById('play').click();document.getElementById('auto').click()})
   await waitFor('runState','演化 + 科研');await day(93);await point(93,'D93 共同')
   await page.fill('#until','110');await click('play');await day(110);await point(110,'D110 自然')
  }
  assert.equal(report.errors.length,0);record('验收')
 }catch(e){record('失败',{error:e.message,status:await text('runState'),toast:await text('toast'),work:await text('workState')});throw e}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
