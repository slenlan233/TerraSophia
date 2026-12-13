'use strict'
// Only the temporary profile is used. Corruption is intentionally confined to its newest automatic generation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const url=pathToFileURL(path.resolve('grid_scientist_v10.html')).href
const report={seed:42,size:0,workers:0,tests:[],errors:[],started:new Date().toISOString()}
const filename='browser_v10_'+Date.now()+'.json'
function record(name,value=true){report.tests.push({name,value});fs.writeFileSync(filename,JSON.stringify(report,null,2));console.log(name,JSON.stringify(value).slice(0,240))}
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-precise-memory-info']})
 report.edge=browser.version()
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
 page.setDefaultTimeout(22000)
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
  const colors=await page.locator('#map').evaluate(c=>{
   const data=new Uint32Array(c.getContext('2d').getImageData(0,0,640,480).data.buffer)
   return new Set(data.filter((_,i)=>i%100===0)).size
  })
  assert(colors>20);assert(report.workers>=1);record('boot',{colors,workers:report.workers})
  await tab(13);await page.fill('#persistDays','6');await click('safetyApply');await waitFor('toast','已应用')
  await click('save');await waitFor('toast','已保存 · D36')
  await tab(11);await page.fill('#until','56');await page.selectOption('#speed','98')
  await tab(9);await click('play');await click('auto')
  const tabs=[]
  for(const n of [9,1,2,3,4,5,6,7,8,0,10,11,12,13,14]){
   await tab(n)
   const state=await text('runState')
   tabs.push([n,state]);assert(state.includes('演化 + 科研'),state)
  }
  await click('patch10');await waitFor('patchFacts','残差')
  record('panels',tabs);record('nested',await text('patchFacts'))
  for(const k of ['upperT','rockWater','fish','earth'])await page.selectOption('#layer',k)
  await day(56);record('autonomous',{day:56,credit:await text('wallet')})
  await tab(13);await click('heads10');await waitFor('gens10','D54')
  const heads=await page.locator('#gens10 button').allTextContents();assert.equal(heads.length,4);record('slots',heads)
  const waitDownload=page.waitForEvent('download');await click('portable10')
  const file=await (await waitDownload).path()
  record('portableBytes',fs.statSync(file).size)
  await page.reload();await ready();await click('load');await day(54)
  record('restart',await text('wallet'))
  await tab(13);await click('heads10');await waitFor('gens10','D36')
  await page.locator('#gens10 button').filter({hasText:'手动'}).click()
  await day(36);record('manual',await text('wallet'))
  await page.setInputFiles('#read10',file);await day(56);record('file',await text('wallet'))
  const broken=await page.evaluate(async()=>new Promise((yes,no)=>{
   const r=indexedDB.open('grid-scientist-v10')
   r.onsuccess=()=>{
    const db=r.result,t=db.transaction(['heads','blocks'],'readwrite'),a=t.objectStore('heads').getAll()
    let day
    a.onsuccess=()=>{const g=a.result.sort((x,y)=>y.seq-x.seq)[0];day=g.day;t.objectStore('blocks').put(new Uint8Array([77]),g.index[0][1])}
    t.oncomplete=()=>{db.close();yes(day)};t.onabort=()=>no(t.error)
   }
  }))
  assert.equal(broken,54);await click('load');await day(48);await waitFor('guard10','跳过')
  record('fallback',await text('guard10'))
  await tab(5);await click('heatTest10');await waitFor('toast','量热完成')
  await waitFor('heatResult10','次独立曝光')
  record('thermal',(await text('heatResult10')).slice(0,135))
  await tab(11);await page.locator('#performance9 details').filter({has:page.locator('#kernel10')}).locator('summary').click()
  await click('kernel10');await waitFor('bench10','wasm2 · 128')
  assert.equal(await page.locator('#bench10 p').count(),10)
  record('bench',(await page.locator('#bench10 p').allTextContents()).slice(-3))
  assert.deepEqual(report.errors,[]);report.success=true
 }catch(e){
  report.failure=e.stack
  report.diagnostics=await page.evaluate(()=>['runState','stageName','workState','guard10','toast'].map(k=>[k,document.getElementById(k)?.textContent])).catch(()=>null)
  console.error(report.diagnostics);throw e
 }finally{
  report.end=new Date().toISOString()
  fs.writeFileSync(filename,JSON.stringify(report,null,2));console.log(filename)
  await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
