'use strict'
const fs=require('node:fs'),path=require('node:path')
const file=f=>fs.readFileSync(path.join(__dirname,'v9',f),'utf8')
const core=['world','transport','physics','ecology','math','dimensions','discovery','mechanism','chamber','tracers','hydrotwin','protocol','survey','research','evaluation','theory','studies','life','methods','resources','startup'].map(k=>file(k+'.js')).join('\n')
if(require.main===module){
 const js=core+'\n// END SCIENCE ENGINE\n'+file('exchange.js')+'\n'+file('archive.js')+'\n'+file('lab.js')+'\n'+file('dashboard.js')+'\n'+file('ui.js')
 new Function(js)
 fs.writeFileSync(path.join(__dirname,'grid_scientist_v9.html'),file('page.html').replace('<!-- V9 -->',()=>'<script>\n(()=>{\n'+js+'\n})();\n</script>'))
}else module.exports=new Function(core+';return {synthesize,assayProgram,hiddenFit,blindBench,compileProgram,setCredits,agenda,ecoAssay,inferFood,guilds,initializeWorld,sampleLabels,inferPassage,selectColumns,hydroPacket,fieldProjection,hydroScore,convertUnit,checkEquation,experimentBatch,inferBalance,deriveMechanism,fitNetwork,networkStep,chamberRoll,chamberScore,realLinks,projectBalance,columnReadings,invariantSearch,solar,manning,darcy,faceFlux,rotateWind,airStep,waterStep,memoryStudy,states,beamLaw,dimension,inventories,World,Observatory,Branches,SymbolicScientist,search,predict,metric,formula,benchmark,aggregate,pack,unpack,stationIds,fields,sense,detect,topics,forecastExam,jsonTool,ResearchSession,validateExpr,expr,inferFields,sweep,surveyDesign,invalidation,publicCell,internalRoll,prepareTwin,rollTest,stressTrial,doseSeries,transfer,suites,strategies,toolSchema}')()
