'use strict'
const fs=require('node:fs'),path=require('node:path')
const file=f=>fs.readFileSync(path.join(__dirname,'v7',f),'utf8')
const core=['world','physics','ecology','math','discovery','protocol','survey','research','evaluation','theory','studies','startup'].map(k=>file(k+'.js')).join('\n')
if(require.main===module){
 const js=core+'\n// END SCIENCE ENGINE\n'+file('archive.js')+'\n'+file('lab.js')+'\n'+file('ui.js')
 new Function(js)
 fs.writeFileSync(path.join(__dirname,'grid_scientist_v7.html'),file('page.html').replace('<!-- V7 -->',()=>'<script>\n(()=>{\n'+js+'\n})();\n</script>'))
}else module.exports=new Function(core+';return {columnReadings,invariantSearch,heatFlux,memoryStudy,states,beamLaw,dimension,inventories,World,Observatory,Branches,SymbolicScientist,search,predict,metric,formula,benchmark,aggregate,pack,unpack,stationIds,fields,sense,detect,topics,forecastExam,jsonTool,ResearchSession,validateExpr,expr,inferFields,sweep,surveyDesign,invalidation,publicCell,internalRoll,prepareTwin,rollTest,stressTrial,doseSeries,transfer,suites,strategies,toolSchema}')()
