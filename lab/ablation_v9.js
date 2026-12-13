'use strict'
// Identical V8 source and integration, swapping only the field object constructor.
const original=require('./build_v8'),fs=require('fs'),assert=require('assert/strict')
const data={node:process.version,seed:11908,versions:[],traces:[]}
const files=['world','transport','physics','ecology','math','dimensions','discovery','mechanism','chamber','tracers','hydrotwin','protocol','survey','research','evaluation','theory','studies']
const core=files.map(f=>fs.readFileSync('v8/'+f+'.js','utf8')).join('\n')
const stable='this.a={'+original.fields.map(k=>k+':new Float64Array(N)').join(',')+'}'
const tuned=core.replace('this.a={};for(const k of fields)this.a[k]=arr(N,Float64Array)',stable)
assert.notEqual(core,tuned)
const alt=new Function(tuned+';return {World}')()
for(const size of [0,1,3]){
 const args={seed:data.seed,size},a=new original.World(args),b=new alt.World(args)
 const row={size,base:[],layout:[]}
 for(let t=0;t<14;t++){
  for(const w of (t%2?[b,a]:[a,b])){
   const start=performance.now();w.step()
   if(t>=4)row[w===a?'base':'layout'].push(performance.now()-start)
  }
 }
 assert.deepEqual(a.a,b.a);assert.deepEqual(a.animals,b.animals);assert.deepEqual(a.ledger,b.ledger)
 row.identical=true
 data.versions.push(row);console.log(row)
}
fs.writeFileSync('ablation_v9.json',JSON.stringify(data,null,2))
