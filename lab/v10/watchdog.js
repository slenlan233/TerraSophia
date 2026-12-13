'use strict'
// Independent clock. No simulation data cross this channel.
function pulseMonitor10(){
 let port,last=performance.now(),elapsed=0,pending=false,silent=0
 const tasks=new Map()
 self.onmessage=({data:m})=>{
  if(m.port){
   port=m.port
   port.onmessage=()=>{pending=false;silent=0}
  }else if(m.done)tasks.delete(m.id)
  else if(!tasks.has(m.id)&&tasks.size<4)tasks.set(m.id,{start:elapsed,warned:false,killed:false})
 }
 setInterval(()=>{
  const now=performance.now(),dt=Math.min(3000,Math.max(0,now-last))
  // Count one tick at most across laptop suspend, tab freezing and timer throttling.
  last=now;elapsed+=dt
  if(!port||!tasks.size){silent=0;return}
  if(pending)silent+=dt
  else{pending=true;port.postMessage(1)}
  for(const [id,t] of tasks){
   if(t.killed)continue
   if(silent>=90000||elapsed-t.start>=300000){
    t.killed=true
    self.postMessage({id,stop:true,reason:silent>=90000?'世界线程心跳超时':'任务超过五分钟'})
   }else if(silent>=18000&&!t.warned){
    t.warned=true;self.postMessage({id,reason:'等待世界响应，仍可浏览已发布的记录。'})
   }
  }
 },2000)
}
if(typeof module!=='undefined'&&module.exports)module.exports=pulseMonitor10
