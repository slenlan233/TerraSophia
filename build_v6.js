'use strict'
const fs=require('node:fs'),path=require('node:path')
const file=f=>fs.readFileSync(path.join(__dirname,'v6',f),'utf8')
const core=['world','math','protocol','survey','research','evaluation','theory','studies'].map(k=>file(k+'.js')).join('\n')
if(require.main===module){
 const js=core+'\n'+file('lab.js')+'\n'+file('ui.js')
 new Function(js)
 fs.writeFileSync(path.join(__dirname,'grid_scientist_v6.html'),file('page.html').replace('<!-- V6 -->',()=>'<script>\n(()=>{\n'+js+'\n})();\n</script>'))
}else module.exports=new Function(core+';return {World,Observatory,Branches,SymbolicScientist,search,predict,metric,formula,benchmark,aggregate,pack,unpack,stationIds,fields,sense,detect,topics,forecastExam,jsonTool,ResearchSession,validateExpr,expr,inferFields,sweep,surveyDesign,invalidation,publicCell,internalRoll,prepareTwin,rollTest,stressTrial,doseSeries,transfer,suites,strategies,toolSchema}')()
