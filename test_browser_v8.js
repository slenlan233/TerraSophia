'use strict'
// Optional real Edge smoke test. Uses a temporary browser profile, file:// only.
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-precise-memory-info']})
 const r={engine:browser.version(),worker:0,errors:[],tests:[],memory:[]}
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
  page.setDefaultTimeout(80000)
  page.on('pageerror',e=>r.errors.push(e.message))
  page.on('worker',()=>r.worker++)
  page.on('dialog',d=>d.accept())
  const click=s=>page.locator('#'+s).click(),choose=(s,k)=>page.selectOption('#'+s,k)
  const day=()=>page.locator('#date').innerText()
  const check=async name=>{
   const date=await day()
   const colors=await page.locator('#map').evaluate(c=>{
    const g=c.getContext('2d'),v=g.getImageData(0,0,c.width,c.height).data
    const a=new Set()
    for(let j=0;j<v.length;j+=400)a.add(v[j]*65536+v[j+1]*256+v[j+2])
    return a.size
   })
   assert(colors>3);r.tests.push({name,date,colors})
   r.memory.push(await page.evaluate(()=>performance.memory?.usedJSHeapSize))
  }
  let t=Date.now()
  await page.goto(pathToFileURL(require('node:path').resolve('grid_scientist_v8.html')).href)
  await page.waitForFunction(()=>document.getElementById('worldName').textContent.includes('64 × 48'))
  r.boot=Date.now()-t
  await check('boot')
  await page.screenshot({path:'v8-preview.png'})
  assert(r.worker>0)
  await click('focusBalance')
  for(const j of [0,1,2,3,4]){
   await page.locator('[data-flow="'+j+'"]').click()
   assert(await page.locator('#cycleDiagram svg path').count()>1)
  }
  await choose('duration8','0');await click('chaseBtn');await choose('duration8','2')
  await click('investigate')
  await page.waitForFunction(()=>document.getElementById('cycleSummary').innerText.includes('实验 2'))
  for(const k of ['sky','pool','m','bedChange','classes','sediment','earth']){
   await choose('layer',k)
   if(['sky','pool','m','earth'].includes(k))await check(k)
  }
  await click('plus');await click('zoom')
  await page.locator('#map').click({position:{x:345,y:183}})
  await click('save')
  await page.waitForFunction(()=>document.getElementById('toast').innerText.includes('已保存'))
  const old=await day()
  await click('tick');assert.notEqual(old,await day());await click('undo');assert.equal(old,await day())
  await click('auto');await page.waitForTimeout(5500);await click('auto')
  await check('research');assert.notEqual(old,await day())
  await click('load')
  await page.waitForFunction(()=>document.getElementById('toast').innerText.includes('已恢复'))
  assert.equal(old,await day());await check('restore')
  await click('openTwin');await click('tick');assert.match(await page.locator('#validation').innerText(),/RMSE/)
  await page.locator('#tabs button').last().click()
  await page.screenshot({path:'v8-flows.png'})
  await page.locator('#tabs button').first().click()
  await choose('speed','98')
  await click('play')
  await page.waitForFunction(()=>Number(document.getElementById('date').innerText.match(/天文日 ([0-9]+)/)?.[1])>=105,null,{timeout:120000})
  await click('play');await check('playback')
  const download=page.waitForEvent('download')
  await click('csv');r.csv=(await download).suggestedFilename()
  await page.setViewportSize({width:390,height:844})
  r.mobileWidth=await page.evaluate(()=>document.documentElement.scrollWidth)
  await page.setViewportSize({width:1440,height:960})
  await click('configure');await choose('size','3');await choose('warm','0');await click('new')
  await page.waitForFunction(()=>document.getElementById('worldName').textContent.includes('256 × 192'))
  t=Date.now();await click('tick');r.large=Date.now()-t;await check('256')
  assert.deepEqual(r.errors,[]);r.ok=true
 }finally{
  fs.writeFileSync('browser_v8.json',JSON.stringify(r,null,2))
  console.log(r)
  await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
