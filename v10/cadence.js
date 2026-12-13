'use strict'
// Uniform samples cannot distinguish f, 1-f and 1+f cycles/day. Search a small harmonic family using
// only public, already observed values. The host releases two new high-disagreement samples AFTER each day.
function harmonics10(data){
 const vals=data.map(x=>x.y),times=data.map(x=>x.t),n=vals.length
 check(n>=56&&n<=160&&times.every((t,i)=>Number.isInteger(t)&&(!i||t-times[i-1]===1)))
 const waves=(f,t)=>[Math.sin(TAU*f*t),Math.cos(TAU*f*t)]
 const attempt=freq=>{
  const cols=freq.flatMap(f=>[times.map(t=>Math.sin(TAU*t*f)),times.map(t=>Math.cos(TAU*t*f))])
  const fit=fitOLS(cols,vals),err=rms8(vals.map((y,j)=>y-fit.c-sum(cols.map((c,k)=>c[j]*fit.beta[k]))))
  return {...fit,err,freq}
 }
 function tune(base,j){
  let top=null
  function consider(f){
   if(f<.65/n||f>=.5||base.some((x,k)=>k!==j&&Math.abs(f-x)<.75/n))return
   const a=base.slice();a[j]=f
   const q=attempt(a);if(!top||q.err<top.err)top=q
  }
  for(let z=1;z<3*n;z++)consider(z/(6*n))
  for(let step=1/(6*n);step>1e-7;step/=4){
   const mid=top.freq[j];for(let i=-4;i<=4;i++)consider(mid+i*step/4)
  }
  return top
 }
 const a=tune([],0)
 let best=a
 if(a.err>Math.max(1e-5,.03*moment(vals).sd)){
  let p=tune(a.freq,1)
  for(let z=0;z<2;z++)for(let j=0;j<2;j++)p=tune(p.freq,j)
  if(p.err<.72*a.err)best=p
 }
 const options=[]
 for(let id=0;id<3**best.freq.length;id++){
  const freq=best.freq.map((f,j)=>[f,1-f,1+f][Math.floor(id/3**j)%3])
  options.push(attempt(freq))
 }
 return {n,cutoff:times.at(-1),options,samples:[],predicted:[],span:6}
}
function tidePrediction10(model,t){
 return model.c+sum(model.freq.map((f,j)=>model.beta[2*j]*Math.sin(TAU*f*t)+model.beta[2*j+1]*Math.cos(TAU*f*t)))
}
function scheduleMeter10(s){
 const start=s.cutoff+s.samples.length/2
 const scores=Array.from({length:23},(_,i)=>{
  const t=start+(i+1)/24,values=s.options.map(q=>tidePrediction10(q,t))
  return {t,values,sd:moment(values).sd}
 })
 const previous=s.samples.map(v=>v.t%1)
 function pick(){
  const grade=q=>q.sd*(.16+Math.min(.4,...previous.map(x=>Math.abs(q.t%1-x))))
  const p=scores.sort((a,b)=>grade(b)-grade(a))[0]
  previous.push(p.t%1);scores.shift();return p
 }
 s.predicted=[pick(),pick()].sort((a,b)=>a.t-b.t)
}
function admitSamples10(s,day,values){
 check(s.predicted.length===2&&values.length===2&&values.every(Number.isFinite))
 check(s.predicted.every(x=>x.t<day&&x.t>day-1)&&!s.rank)
 s.samples.push(...s.predicted.map((q,i)=>({...q,y:values[i]})))
 if(s.samples.length===8){
  const error=j=>rms8(s.samples.map(p=>p.values[j]-p.y))
  s.choice=s.options.map((v,j)=>({j,rmse:error(j)})).sort((a,b)=>a.rmse-b.rmse)
  s.frozen=day
 }
 if(s.samples.length<2*s.span){scheduleMeter10(s);return}
 s.predicted=[]
 const test=s.samples.slice(8)
 s.rank=s.choice.map(row=>({...row,frequency:s.options[row.j].freq,check:rms8(test.map(p=>p.values[row.j]-p.y))}))
 const [a,b]=s.rank
 const bound=Math.max(1e-6,3*s.options[0].err)
 s.supported=b.rmse>a.rmse+bound&&s.rank.slice(1).every(x=>x.check>a.check+bound)
 s.day=day
}
function dayMeter10(w,book){
 const s=book.cadence
 if(!s||s.rank)return
 // Host-side tide gauge. The astronomical phases and true period are not transferred.
 const values=s.predicted.map(p=>{check(p.t<w.day&&p.t>w.day-1);return forcing(w,p.t).tide})
 admitSamples10(s,w.day,values)
}
