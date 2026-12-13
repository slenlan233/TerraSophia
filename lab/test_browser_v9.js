'use strict'
// Optional real Edge smoke test. Uses a temporary browser profile, file:// only.
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-precise-memory-info']})
 const r={engine:browser.version(),worker:0,errors:[],tests:[],memory:[]}
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
  page.setDefaultTimeout(40000)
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
  await page.screenshot({path:'v9-preview.png'})
  assert(r.worker>0)
  const tab=j=>page.locator('#tabs button').nth(j).click()
  const until=async d=>page.waitForFunction(n=>document.querySelector('#runState').innerText.startsWith('D'+n+' ')&&document.querySelector('#runState').innerText.includes('已暂停'),d)
  const state=()=>page.locator('#runState').innerText()
  const save=async d=>{
   await click('save')
   await page.waitForFunction(x=>document.querySelector('#toast').innerText.includes('已保存 · D'+x),d)
   return await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('grid-scientist-v9')
    req.onsuccess=()=>{
     const get=req.result.transaction('saves').objectStore('saves').get('world')
     get.onsuccess=async()=>{
      const {a,day,science,animals}=get.result
      const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x))).map(q=>q.toString(16).padStart(2,'0')).join('')
      const hash=async x=>digest(new TextEncoder().encode(JSON.stringify(x)))
      const fields=await Promise.all(Object.values(a).map(arr=>digest(arr.buffer)))
      const {book,pending,twin}=science;delete book.funding
      resolve({day,world:await hash({fields,animals}),knowledge:await hash({book,pending,twin}),papers:book.papers.length,plans:book.paths.length,spent:book.spent,methods:book.decisions.map(e=>e.selected),credit:science.credit,forecast:twin?.history.length})
     }
    }
   }))
  }
  const limit=d=>page.locator('#until').fill(String(d))
  await choose('speed','0')
  await tab(11);await limit(80);await tab(8)
  await click('auto')
  r.tabs=[]
  for(let j=0;j<12;j++){
   await tab(j)
   const status=await state()
   assert(status.includes('自主科研'),status)
   r.tabs.push(status)
   if(j===1){await click('plus');await page.locator('#map').click({position:{x:328,y:179}})}
   if(j===7){await page.locator('#era').press('Home');await click('present')}
   if(j===8){await choose('duration8','0');await page.locator('[data-flow="1"]').click()}
   if(j===9)await page.screenshot({path:'v9-methods.png'})
   await page.waitForTimeout(140)
  }
  await until(80)
  r.monitor=await page.locator('#performanceReadings').innerText()
  r.browse=await save(80)
  assert(r.browse.forecast>0&&r.browse.plans>0)
  await tab(8);await choose('netVersion','1');assert.match(await page.locator('#cycleSummary').innerText(),/实验 1/);await choose('netVersion','');await tab(10);await page.screenshot({path:'v9-web.png'})
  await click('tick');await until(81);await click('undo');await until(80)
  await click('load')
  await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('已恢复'))
  await check('load')
  await tab(11);await limit(85)
  await click('auto');await until(85)
  r.resumed=await save(85)
  await page.reload();await until(36)
  await tab(11);await choose('threads','0');await click('apply')
  await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('经费与并行'))
  await limit(80);await choose('speed','0')
  await tab(8);await click('auto');await until(80)
  r.still=await save(80)
  assert.deepEqual(r.browse,r.still)
  // Resource edit generates a funding event. Compare exact books in an equal-control replay below.
  await page.reload();await until(36)
  await tab(11);await limit(80);await choose('speed','0')
  await tab(8);await click('auto');await until(80)
  r.control=await save(80)
  assert.deepEqual(r.browse,r.control)
  await tab(11);await limit(85);await click('auto');await until(85)
  r.replay=await save(85);assert.deepEqual(r.replay,r.resumed)
  await tab(2);await click('fork')
  await page.waitForFunction(()=>!document.querySelector('#oneDay').disabled)
  await click('fiveDays')
  await page.waitForFunction(()=>document.querySelector('#experiment').innerText.includes('第 5 天'))
  for(const k of ['sky','pool','m','waterN','bedChange','classes','sediment','earth']){
   await choose('layer',k);await page.waitForTimeout(220);await check(k)
  }
  await tab(9);await page.screenshot({path:'v9-methods.png'})
  await page.locator('#methods details summary').first().click()
  await click('blindTest');await page.waitForFunction(()=>document.querySelector('#blindResult').innerText.includes('RMSE'))
  await tab(10);await click('groupTest');await page.waitForFunction(()=>document.querySelector('#events').innerText.includes('群落移除'))
  await click('configure');await choose('size','1');await choose('warm','0')
  await page.locator('#settings details summary').click();await choose('newMode','fixed');await page.fill('#newFunds','0')
  await click('new');await until(0)
  await tab(11);await limit(14)
  await choose('speed','98');await tab(8);await click('auto')
  await click('plus')
  const box=await page.locator('#map').boundingBox()
  await page.mouse.move(box.x+170,box.y+155);await page.mouse.down()
  const delta=[]
  for(let i=0;i<32;i++){
   let t=performance.now()
   await page.mouse.move(box.x+170+i*4,box.y+155+i)
   delta.push(performance.now()-t)
  }
  await page.mouse.up();r.dragMs=delta
  await until(14)
  await tab(11)
  r.zero=await save(14);assert.equal(r.zero.spent,0)
  await page.fill('#liveFunds','1000');await choose('threads','4');await click('apply')
  await limit(22);await tab(10);await click('auto');await until(22);r.funded=await save(22)
  assert(r.funded.spent>0)
  await check('standard')
  await click('configure');await choose('size','3');await choose('warm','0');await click('new')
  await page.waitForFunction(()=>document.getElementById('worldName').textContent.includes('256 × 192'))
  t=Date.now();await click('tick');await until(1);r.large=Date.now()-t;await check('large')
  await page.setViewportSize({width:390,height:844})
  r.mobileWidth=await page.evaluate(()=>document.documentElement.scrollWidth)
  assert.deepEqual(r.errors,[]);r.ok=true
 }finally{
  fs.writeFileSync('browser_v9.json',JSON.stringify(r,null,2))
  console.log(r)
  await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
