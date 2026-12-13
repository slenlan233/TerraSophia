'use strict'
function initializeWorld(config,warm,methods,notify){
 const w=new World(config)
 for(let i=0;i<(config.spin||0);i++){w.step();if(i%4===0)notify('自然演化',i+1,config.spin)}
 const obs=new Observatory(w);obs.book.methods=methods
 if(Object.keys(methods).length)obs.book.notes.push({day:w.day,text:'沿用 '+Object.keys(methods).length+' 个课题的搜索阶数'})
 for(let j=0;j<warm;j++){obs.step();if(j%4===0)notify('测站采样',j+1,warm)}
 if(warm>=10){notify('拟合候选方程与推演',warm,warm);obs.plan()}
 return pack(w,obs,obs.ids[Math.floor(obs.ids.length/2)])
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
 self.onmessage=({data})=>{
  const notify=(stage,j,n)=>self.postMessage({stage,j,n})
  try{self.postMessage({data:initializeWorld(data.config,data.warm,data.methods,notify)})}
  catch(e){self.postMessage({error:e.message})}
 }
}
