'use strict'
// Optional real Edge smoke test. Uses a temporary browser profile, file:// only.
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-precise-memory-info']})
 const r={engine:browser.version(),worker:0,errors:[],tests:[],memory:[]}
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
  page.setDefaultTimeout(180000)
  page.on('console',x=>{if(x.type()==='error')console.error(x.text())});page.on('pageerror',e=>console.error(e.stack));page.on('pageerror',e=>r.errors.push(e.message))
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
  await page.goto(pathToFileURL(require('node:path').resolve('grid_scientist_v9.html')).href)
  await page.waitForFunction(()=>document.getElementById('worldName').textContent.includes('64 × 48'))
  r.boot=Date.now()-t
  await check('boot')
  await page.screenshot({path:'v9-long-start.png'})
  assert(r.worker>0)

  await click('configure');await choose('warm','0')
  await page.locator('#settings details summary').click()
  await page.fill('#newFunds','13');await page.fill('#newAmount','13');await page.fill('#newCap','13')
  await click('new')
  await page.waitForFunction(()=>document.querySelector('#runState').innerText.startsWith('D0 '))
  await click('meterBtn');await page.fill('#until','730');await choose('speed','0')
  await page.evaluate(()=>{
    const intervals=[],long=[],events=[]
    let time=performance.now()
    const loop=t=>{intervals.push(t-time);time=t;requestAnimationFrame(loop)}
    requestAnimationFrame(loop)
    const watch=new PerformanceObserver(l=>long.push(...l.getEntries().map(e=>e.duration)))
    watch.observe({type:'longtask'})
    window.summary=()=>{
     const v=intervals.splice(0).sort((a,b)=>a-b)
     return {n:v.length,rafP95:v[Math.floor(v.length*.95)],rafP99:v[Math.floor(v.length*.99)],long:long.splice(0),wallet:document.querySelector('#wallet').innerText,mainHeap:performance.memory.usedJSHeapSize}
    }
  })
  await click('auto')
  r.samples=[]
  for(const [d,j] of [[50,9],[120,8],[240,10],[365,3],[450,7],[540,5],[630,1],[720,11]]){
   await page.waitForFunction(x=>Number(document.querySelector('#runState').innerText.match(/D(\d+)/)?.[1])>=x,d)
   await page.locator('#tabs button').nth(j).click()
   await choose('layer',['earth','sky','m','pool'][j%4])
   r.samples.push({d,j,...await page.evaluate(()=>window.summary())})
  }
  await page.waitForFunction(()=>document.querySelector('#runState').innerText.includes('D730')&&document.querySelector('#runState').innerText.includes('已暂停'))
  r.monitor=await page.locator('#performanceReadings').innerText()
  await click('save');await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('已保存 · D730'))
  await click('tick');await page.waitForFunction(()=>document.querySelector('#runState').innerText.includes('D731'))
  await click('load');await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('已恢复'))
  await check('restore730')
  r.duration=Date.now()-t
  assert.deepEqual(r.errors,[]);r.ok=true
 }finally{
  fs.writeFileSync('long_browser_v9.json',JSON.stringify(r,null,2))
  console.log(r)
  await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
