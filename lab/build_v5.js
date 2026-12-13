'use strict'
const fs=require('node:fs'),path=require('node:path')
const file=f=>fs.readFileSync(path.join(__dirname,'v5',f),'utf8')
const core=['world','math','research','evaluation'].map(k=>file(k+'.js')).join('\n')
if(require.main===module){
 const js=core+'\n'+file('ui.js')
 new Function(js)
 fs.writeFileSync(path.join(__dirname,'grid_scientist_v5.html'),file('page.html').replace('<!-- V5 -->',()=>'<script>\n(()=>{\n'+js+'\n})();\n</script>'))
}else module.exports=new Function(core+';return {World,Observatory,Branches,SymbolicScientist,search,predict,metric,formula,benchmark,aggregate,pack,unpack,stationIds,fields,sense,detect,topics,suites,strategies,toolSchema}')()
