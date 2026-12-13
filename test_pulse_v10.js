'use strict'
// Temporary profile, real Worker and real IndexedDB. The hidden flag is injected;
// the OS is not suspended and this test does not model browser throttling.
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const r={start:new Date().toISOString(),workers:0,errors:[],condition:'injected hidden flag, no timer throttling',seed:42}
const name='pulse_v10_'+Date.now()+'.json'
async function run(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-extensions','--disable-background-networking']})
 try{
  r.browser=browser.version()
  const p=await browser.newPage()
  p.on('dialog',d=>d.accept());p.on('pageerror',e=>r.errors.push(e.message));p.on('worker',()=>r.workers++)
  p.setDefaultTimeout(21500)
  await p.goto(require('node:url').pathToFileURL(path.resolve('grid_scientist_v10.html')).href)
  await p.waitForFunction(()=>document.querySelector('#runState').textContent.includes('D36  ·  已暂停'))
  assert(r.workers>=2&&r.workers<=5,'world, monitor, optional fit and two column workers')
  await p.locator('#tabs button').nth(13).click()
  await p.fill('#persistSecs','10');await p.click('#safetyApply')
  await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('已应用'))
  await p.evaluate(()=>Object.defineProperty(document,'hidden',{get:()=>true,configurable:true}))
  await p.waitForFunction(()=>document.querySelector('#health10').textContent.includes('存档 D36'))
  r.saved=await p.textContent('#health10')
  await p.click('#play');await p.click('#auto')
  await p.waitForFunction(()=>/D(39|4\d) /.test(document.querySelector('#runState').textContent))
  r.resumed=await p.textContent('#runState')
  assert(r.resumed.includes('演化 + 科研'))
  await p.click('#halt10')
  await p.waitForFunction(()=>document.querySelector('#runState').textContent.includes('已暂停'))
  await p.click('#load')
  await p.waitForFunction(()=>document.querySelector('#runState').textContent.includes('D36  ·  已暂停'))
  r.restored=await p.textContent('#runState')
  assert.deepEqual(r.errors,[]);r.success=true
 }finally{await browser.close()}
}
run().catch(e=>{r.failure=e.stack;process.exitCode=1}).finally(()=>{r.end=new Date().toISOString();fs.writeFileSync(name,JSON.stringify(r,null,2));console.log(name,r)})
