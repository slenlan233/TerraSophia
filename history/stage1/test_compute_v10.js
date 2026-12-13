'use strict'
// Isolated kernel only. No production save database is opened. No GPU feature overrides.
const {chromium}=require('./.v8-browser/node_modules/playwright-core')
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
const api=require('./build_v10'),{sha}=require('./runstore_v10')
const file='compute_v10_'+Date.now()+'.json'
const report={node:process.version,start:new Date().toISOString(),kernel:sha(fs.readFileSync('v10/acceleration.js'))}
function verify(data){
 for(const row of data.rows){
  if(row.error){assert(['wasm2','gpu32'].includes(row.mode),row.error);continue}
  assert(row.min>0)
  if(row.mode.endsWith('32'))assert(row.max<1e-4&&Math.abs(row.drift)<1e-5)
  else assert(row.max<1e-12&&Math.abs(row.drift)<1e-12)
 }
}
async function run(){
 report.cpu=await api.computeTest10()
 verify(report.cpu)
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  report.edge=browser.version()
  const page=await browser.newPage()
  await page.goto(pathToFileURL(path.resolve('v10/page.html')).href)
  const code=fs.readFileSync('grid_scientist_v10.html','utf8').split('<script>\n(()=>{\n').at(-1).split('// END SCIENCE ENGINE')[0]
  report.browser=await page.evaluate(source=>new Promise((yes,no)=>{
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),worker=new Worker(url)
   worker.onmessage=e=>{worker.terminate();URL.revokeObjectURL(url);if(e.data.error)no(Error(e.data.error));else yes(e.data.result)}
   worker.onerror=e=>no(Error(e.message));worker.postMessage({id:1,op:'kernel'})
  }),code)
  verify(report.browser)
  console.table(report.browser.rows.filter(r=>r.steps===128).map(({mode,ms,max,drift,adapter,error})=>({mode,ms,max,drift,adapter,error})))
  report.success=true
 }finally{await browser.close()}
}
run().catch(e=>{report.failure=e.stack;console.error(e);process.exitCode=1}).finally(()=>{report.end=new Date().toISOString();fs.writeFileSync(file,JSON.stringify(report,null,2));console.log(file)})
