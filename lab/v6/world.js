'use strict'
// State belongs to the simulator. Only sensors cross the experiment boundary.
const sizes=[[64,48],[128,96],[192,128],[256,192]], climates=['河口森林','季风泽国','赤岩旱谷','冰川松岭']
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),round=Math.round,TAU=2*Math.PI
function hash(x){x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0}
function rng(k){return ()=>hash(k=(k+0x9e3779b9)>>>0)/4294967296}
const choice=(r,a)=>a[Math.floor(r()*a.length)],pct=v=>round(v*100)+'%';
function noise(x,y,k){
 const i=Math.floor(x),j=Math.floor(y),f=t=>t*t*(3-2*t),a=f(x-i),b=f(y-j);
 const v=(x,y)=>hash(k+Math.imul(x,73943)+Math.imul(y,19391))/4294967296;
 return (v(i,j)*(1-a)+v(i+1,j)*a)*(1-b)+(v(i,j+1)*(1-a)+v(i+1,j+1)*a)*b;
}

const fields='m s snow g f n fire ash flood temp humid aquifer dust hardy organic pressure vapor flow wetland'.split(' ')
const labels={lat:'纬度距',pressure:'气压距平',vapor:'大气水汽',flow:'降水',wetland:'蓄水',m:'水分',temp:'温度',humid:'湿度',aquifer:'地下水',s:'盐分',snow:'积雪',g:'牧草',f:'树冠',n:'肥力',hardy:'耐旱型频率',organic:'腐殖质',fire:'明火',flood:'淹没',ash:'灰烬',dust:'溶质',blue:'蓝星花',amber:'琥珀菌',orchid:'雾灯兰',z:'海拔',rain:'降水',wind:'东向风',tide:'潮位',deer:'鹿群',wolf:'狼群',risk:'火险',water:'水域',day:'时间'}
const species=['blue','amber','orchid']
const actions={m:'补水',s:'引盐',g:'播草',f:'造林',n:'堆肥',dust:'投放溶质',fire:'引火',clear:'防火带',deer:'放鹿',wolf:'放狼',rain:'降雨'}
const arr=(n,Type=Float32Array)=>new Type(n)
function climate(w,d){
 const r=rng(w.seed^Math.imul(1+Math.floor(d/3),43189)),q=r()-[0,.17,-.16,.04][w.preset]
 const kind=q<.066?'暴雨':q<.27?'细雨':q<.55?'多云':q<.86?'晴朗':q<.965?'干热风':'干雷暴'
 const temp=16+12*Math.sin((d-12)*TAU/96)+3.2*Math.sin(d*TAU/517)+[0,4,7,-7][w.preset]+4*(r()-.5)+(kind==='干热风'?6:0)
 const angle=TAU*d/43+1.3*r(),base=.117+[0,.04,-.03,-.015][w.preset]
 const tide=base+.061*Math.sin(TAU*d/w.law.period+w.law.phase)+(w.mode===0?0:.016*Math.cos(TAU*d/29))
 return {kind,temp,wind:Math.cos(angle),south:Math.sin(angle),rain:kind==='暴雨'?.23:kind==='细雨'?.088:0,tide}
}
class World{
 constructor({seed=42,size=1,preset=0,mode=1,instrument=0}={}){
  Object.assign(this,{seed:seed>>>0,size,preset,mode,instrument,day:0,animals:[],events:[],series:[],ledger:null})
  const [W,H]=sizes[size],N=W*H,r=rng(this.seed^734231)
  Object.assign(this,{W,H,N,law:{period:9+Math.floor(10*r()),phase:r()*TAU,decay:.007+.016*r(),diff:.09+.12*r(),wet:.26+.32*r(),low:.12+.24*r(),flip:r()<.5}})
  this.sky=climate(this,0)
  this.geo={};for(const k of ['z','porous','ridge','seaDist','water','bank','site','basin','heat','down','lat','wx'])this.geo[k]=arr(N,k==='down'?Int32Array:Float32Array)
  this.a={};for(const k of fields)this.a[k]=arr(N)
  this.sources=[];this.land=[];this.sites=[];this.generate()
  for(let j=0;j<N/59;j++)this.spawn(choice(r,this.land),j%7===0)
  this.record()
 }
 config(){return {size:this.size,preset:this.preset,mode:this.mode,instrument:this.instrument,seed:this.seed}}
 xy(i){return [i%this.W,Math.floor(i/this.W)]}
 near(i){const W=this.W,x=i%W;return [x?i-1:i,x<W-1?i+1:i,i<W?i:i-W,i+W>=this.N?i:i+W]}
 generate(){
  const {W,H,geo:b,a,seed}=this,r=rng(seed^71231),p=r()*6,q=r()*6
  const river=(x,j)=>.22+j*.47+.073*Math.sin(10*x+p+j)+.042*Math.sin(22*x+q)
  for(let i=0;i<this.N;i++){
   const x=(i%W)/W,y=Math.floor(i/W)/H,u=noise(x*8,y*8,seed),v=noise(x*24,y*23,seed+51)
   const dist=x-(.125+.08*Math.cos(y*11+p)+.035*Math.sin(31*y+q)),isle=dist<-.035&&u>.64
   let d=1,basin=0
   for(let j=0;j<2;j++){
    const main=river(x,j),dx=x-(.43+.16*j)
    const gap=Math.min(Math.abs(y-main),dx>0?Math.abs(y-main-(j?1:-1)*.26*dx-.04*Math.sin(19*dx)):2)
    if(gap<d){d=gap;basin=j}
   }
   const lake=Math.hypot((x-.61)*1.25,y-river(.61,1))<.049+.025*(v-.5)
   const type=dist<0&&!isle?2:lake?3:d<Math.max(.006,.65/H)+.005*(1-x)&&!isle?1:0
   const z=clamp(.08+.38*x+.24*Math.min(1,d*9)+.44*(u-.49)+.11*(v-.5)+.08*Math.cos(20*x+y*5))
   b.z[i]=type===2?0:type?.07+.31*x:isle?.14+u*.16:clamp(Math.min(z,.045+dist*2.1,.1+.35*x+4*d),.025,1)
   b.lat[i]=Math.abs(y-.48)*2;b.wx[i]=Math.sin(x*13+y*7+p);b.water[i]=type;b.seaDist[i]=dist
   b.basin[i]=isle?3:basin+1;b.porous[i]=v;b.ridge[i]=u
   if(!type)this.land.push(i)
  }
  for(let k=0;k<Math.max(6,W/10);k++){
   let i=choice(r,this.land)
   for(let t=0;t<90&&(b.site[i]||b.seaDist[i]<.15||this.sites.some(j=>this.distance(i,j)<5));t++)i=choice(r,this.land)
   b.site[i]=1+k%4;this.sites.push(i)
  }
  // Broad subsurface heat flux. The independently surveyed springs carry no source labels.
  const rr=rng(seed^7123362),count=1+Math.floor(rr()*3)
  const pool=this.land.filter(i=>i%W>.17*W&&i%W<.92*W&&Math.floor(i/W)>.1*H&&Math.floor(i/W)<H*.89)
  for(let l=0;l<count;l++){
   let i=choice(rr,pool)
   for(let p=0;p<100&&this.sources.some(c=>this.distance(c.i,i)<W*.21);p++)i=choice(rr,pool)
   const width=W*(.037+.02*rr()),strength=11+rr()*10,stretch=this.mode===2?1.62:1
   const [x,y]=this.xy(i)
   this.sources.push({i,x,y,width,strength,stretch})
   for(let j=0;j<this.N;j++){
    const r2=(((j%W-x)/stretch)**2+((Math.floor(j/W)-y)*stretch)**2)/(width*width)
    b.heat[j]+=strength*(this.mode===2?1/(1+r2*.7)**1.6:Math.exp(-r2*.5))
   }
  }
  for(let i=0;i<this.N;i++){
   let down=i
   for(const j of this.near(i)){if(b.water[j]&&b.water[j]!==2)b.bank[i]=1;if(b.z[j]<b.z[down])down=j}
   b.down[i]=down
   const m=clamp(.32+[0,.22,-.14,.025][this.preset]+.36*b.porous[i]-.19*b.z[i]+.29*b.bank[i])
   a.temp[i]=this.sky.temp-16*b.z[i]-6*b.lat[i]+b.heat[i]
   a.vapor[i]=.46+.15*m;a.wetland[i]=.27*m;a.humid[i]=m;a.aquifer[i]=.7*m;a.m[i]=b.water[i]?1:m;a.s[i]=b.water[i]===2?1:b.seaDist[i]<.045?.52:.01
   a.n[i]=.39+.38*r();a.organic[i]=.2+.43*r();a.hardy[i]=.18+.54*r()
   if(b.water[i])continue
   a.f[i]=clamp((b.ridge[i]*1.65-.44)*clamp(m*2.3)*clamp(2-1.75*b.z[i]))
   a.g[i]=(.27+.68*r())*(1-.72*a.f[i])*clamp(m*2)
   a.snow[i]=clamp(-a.temp[i]/20);a.dust[i]=b.site[i]===4?.6:0
  }
 }
 distance(i,j){return Math.hypot(i%this.W-j%this.W,Math.floor(i/this.W)-Math.floor(j/this.W))}
 disk(i,r){
  const [x,y]=this.xy(i),out=[]
  for(let v=Math.max(0,y-r);v<=Math.min(y+r,this.H-1);v++)for(let u=Math.max(0,x-r);u<=Math.min(x+r,this.W-1);u++)if((u-x)**2+(v-y)**2<=r*r)out.push(u+v*this.W)
  return out
 }
 spawn(i,wolf){if(!this.geo.water[i])this.animals.push({i,wolf,age:0,e:.79,id:hash(i+this.animals.length*1399+this.day*719)})}
 log(text,i=null){this.events.unshift({day:this.day,text,i});if(this.events.length>64)this.events.pop()}
 clone(){
  const w=Object.assign(Object.create(World.prototype),this)
  w.a={};for(const k of fields)w.a[k]=this.a[k].slice()
  w.animals=this.animals.map(v=>({...v}));w.events=this.events.slice();w.series=this.series.slice()
  return w
 }
 risk(i){const a=this.a;return a.flood[i]||a.snow[i]>.08?0:clamp((.6*a.g[i]+a.f[i])*(1.18-1.6*a.m[i]))}
 intervene(i,k,value,r=1){
  const a=this.a
  if(this.geo.water[i])throw Error('请选择陆地')
  if(k==='wolf'||k==='deer'){
   if(this.animals.length>this.N/8)throw Error('动物已达容量上限')
   this.spawn(i,k==='wolf')
  }else for(const j of this.disk(i,r)){
   if(this.geo.water[j])continue
   if(k==='clear')a.g[j]=a.f[j]=a.fire[j]=0
   else if(k==='rain'){a.m[j]=clamp(a.m[j]+value);a.s[j]*=1-value*.7;a.fire[j]=0}
   else if(k==='fire'){if(this.risk(j)>.06)a.fire[j]=3}
   else a[k][j]=value
  }
  this.log(actions[k]+' · '+this.xy(i),i)
 }
 flags(i){
  if(this.geo.water[i])return 0
  const {a,law:l,geo:b,mode}=this,m=a.m[i],t=a.temp[i],g=a.g[i],f=a.f[i]
  const blue=mode===0?m>l.wet&&t<16:m*(1-a.s[i])>l.wet&&Math.abs(t-12)<(l.flip?9:14)
  const amber=mode===0?a.n[i]>.4&&f>l.low:mode===1?a.organic[i]*m+.12*f>l.low:a.aquifer[i]>.27&&a.ash[i]+a.organic[i]>.42
  const orchid=mode===0?g>l.low&&f<.42:mode===1?(l.flip?g>l.low:f<.27)&&a.humid[i]>.42:a.dust[i]<.035&&m>l.low&&a.humid[i]>.39&&a.temp[i]>8
  return +blue+2*amber+4*orchid
 }
 step(){
  const {W,N,geo:b,a,law:l}=this,s=climate(this,this.day+1),t={},storm=s.kind==='暴雨'
  for(const k of fields)t[k]=arr(N)
  let before=0,source=0,removed=0,after=0,fire=0,floods=0,first=-1
  const move=arr(N,Float64Array),runoff=arr(N),inflow=arr(N),rainNow=arr(N)
  const dt=this.day+1,shock=hash(this.seed^Math.imul(dt,34117))
  const waveX=Float32Array.from({length:W},(_,x)=>Math.sin(TAU*(x/W*1.7-this.day/23)))
  const waveY=Float32Array.from({length:this.H},(_,y)=>Math.cos(TAU*(y/this.H+this.day/38)))
  // All tracer transfers debit exactly one source. Edges reflect.
  for(let i=0;i<N;i++){
   const x=i%W,L=x?i-1:i,R=x<W-1?i+1:i,U=i<W?i:i-W,D=i+W<N?i+W:i
   const c=a.dust[i],out=c*l.diff*.25*(.28+.72*a.m[i]),down=b.down[i]
   const drift=(b.water[i]?0:.19*Math.max(0,a.m[i]-.28)+.042*a.aquifer[i])*c
   const input=b.site[i]===4?.066*(.22+a.m[i]+.35*a.aquifer[i]):0
   const sink=c*l.decay;before+=c;removed+=sink;source+=input
   move[i]+=c-sink+input-out*4-drift;move[L]+=out;move[R]+=out;move[U]+=out;move[D]+=out;move[down]+=drift
   const P=t.pressure[i]=.66*a.pressure[i]+.15*(waveX[x]+waveY[Math.floor(i/W)])-.006*(a.temp[i]-s.temp)-.09*(a.vapor[i]-.5)
   const u=s.wind+.32*b.wx[i]+1.6*(a.pressure[L]-a.pressure[R]),up=u>0?L:R
   const v=s.south+1.5*(a.pressure[U]-a.pressure[D]),upY=v>0?U:D
   const humidAir=.54*a.vapor[i]+.29*a.vapor[up]+.17*a.vapor[upY]
   const lift=clamp((b.z[i]-b.z[up])*7,0,.8)
   const supply=(b.water[i]?.082:(.02+.022*a.g[i]+.04*a.f[i])*a.m[i])*clamp((a.temp[i]+4)/26)
   const net=humidAir+supply+.07*(.43-humidAir)
   const condensation=Math.max(0,net-.70-.13*P+.12*lift)*.32
   t.vapor[i]=clamp(net-condensation)
   rainNow[i]=s.rain*clamp(.72+.38*net+.27*lift-.14*P,.26,1.4)+condensation
   t.flow[i]=rainNow[i]
   if(!b.water[i]){
    const flux=Math.max(0,a.m[i]-.57)*(.36-.12*b.porous[i])
    runoff[b.down[i]]+=.66*flux;runoff[i]-=flux
    const sub=.055*a.wetland[i]
    inflow[down]+=sub;t.wetland[i]=a.wetland[i]*.91+.34*flux+.006*a.aquifer[i]
   }
  }
  for(let i=0;i<N;i++){
   const x=i%W,L=x?i-1:i,R=x<W-1?i+1:i,U=i<W?i:i-W,D=i+W<N?i+W:i
   const avg=k=>(k[L]+k[R]+k[U]+k[D])*.25
   const wind=s.wind+.3*b.wx[i],up=wind>0?L:R
   const temp=.32*a.temp[i]+.12*avg(a.temp)+.56*(s.temp-16*b.z[i]-6*b.lat[i]+b.heat[i]-2.8*a.f[i]+(b.water[i]?3:0)+.45*t.pressure[i]-.75*a.snow[i])
   t.temp[i]=temp;t.dust[i]=move[i];after+=t.dust[i]
   const humid=t.humid[i]=clamp(.49*a.humid[i]+.24*a.humid[up]+.11*avg(a.humid)+.16*a.m[i]+.25*rainNow[i]+.045*(t.vapor[i]-a.humid[i])-.011)
   if(b.water[i]){t.m[i]=1;t.s[i]=a.s[i];continue}
   const flags=this.flags(i),m=a.m[i],f=a.f[i],g=a.g[i],n=a.n[i]
   const sea=b.seaDist[i]<.12&&b.z[i]<s.tide+(storm?.056:0)
   const flood=t.flood[i]=+(sea||storm&&b.bank[i]&&b.z[i]<.38)
   if(flood&&!a.flood[i])floods++
   t.wetland[i]=clamp(t.wetland[i]+inflow[i]);const rain=rainNow[i],melt=Math.min(a.snow[i],Math.max(0,temp)*.015)
   const snow=t.snow[i]=clamp(a.snow[i]+(temp<0?rain:0)-melt)
   const recharge=m*.026*b.porous[i],spring=a.aquifer[i]*.022
   t.aquifer[i]=clamp(.94*a.aquifer[i]+.038*avg(a.aquifer)+.019*a.wetland[i]+recharge+(b.site[i]===1?.1:0))
   const evap=(.008+Math.max(0,temp)*.0019)*(1-.45*f)*(1-.45*humid)*(s.kind==='干热风'?1.7:1)
   const dew=flags&4&&temp>0&&s.kind==='多云'?.028:0
   const h=t.m[i]=flood?1:clamp(m+.014*t.wetland[i]+(temp>=0?rain:0)+melt+runoff[i]+.119*(avg(a.m)-m)+.05*b.bank[i]+(b.site[i]===1?.26:b.site[i]===3?.095:0)-evap*(.4+.6*m)-.009*g-.012*f+.009+spring-recharge+dew)
   const salt=t.s[i]=sea?clamp(a.s[i]+.23):clamp(a.s[i]*(.99-.83*rain-.26*melt)+.024*(avg(a.s)-a.s[i])+(b.site[i]===2?.068:0))
   const burn=a.fire[i]>0&&rain<.145&&!flood
   const ignition=(hash(i^shock)/4294967296)<this.risk(i)*(s.kind==='干雷暴'?.003:0)
   const exposure=avg(a.fire)*.97+a.fire[up]*.32+a.fire[s.south>0?U:D]*.15
   t.fire[i]=burn?a.fire[i]-1:!a.fire[i]&&!flood&&rain<.03&&(ignition||hash(i^shock^733)/4294967296<this.risk(i)*exposure)?2:0
   if(t.fire[i]){fire++;first=i}
   const warmth=clamp((temp+4)/17)*clamp((44-temp)/16),fit=warmth*(1-salt)*(1-snow)*(.45+.83*n)
   const p=a.hardy[i],dry=clamp((.39-h)*3.5),selection=.117*dry-.042*(1-dry)
   // Two inherited ecotypes. Drought tolerance trades off against growth in wet soils.
   t.hardy[i]=clamp(p+g*p*(1-p)*selection+.018*(avg(a.hardy)-p)+.0005*(1-2*p))
   const stress=Math.max(0,.25-h)+salt*.32+.44*flood
   const growth=(flags&1?1.29:1)*(.03+.16*g)*fit*(1-g)*(1-.8*f)*(clamp(h*2.4)*(1-p)+clamp(h*4)*p*.79)
   const cap=clamp(.09+1.18*b.ridge[i]-.32*b.z[i]-.4*Math.max(0,h-.76),.06,1)
   const sap=(.012*avg(a.f)+.002*a.f[up]+.00027+.061*f)*fit*clamp((h-.09)*3.4)*Math.max(0,cap-f)
   const loss=g*(.014+.23*stress*(1-.45*p)+.02*(1-warmth)+.026*f)
   const litter=f*(.005+.078*stress+.031*Math.max(0,h-.85))
   t.g[i]=burn?0:clamp(g+growth-loss);t.f[i]=burn?f*.25:clamp(f+sap-litter)
   t.ash[i]=burn?1:clamp(a.ash[i]-.031)
   const decomp=a.organic[i]*(.012+.018*warmth)*clamp(.52+1.15*h-.59*h*h)*(flags&2?1.6:1)
   t.organic[i]=clamp(a.organic[i]+.8*(loss+litter)-decomp)
   t.n[i]=clamp(n+.003*(1-n)+.72*decomp+.012*t.ash[i]-.29*growth-.36*sap-.041*rain*(1-g))
  }
  this.ledger={before,source,removed,after,residual:after-before-source+removed}
  this.day++;this.a=t;this.sky=s
  this.moveAnimals(shock)
  if(fire&&(!this.series.at(-1)?.fire||fire>this.series.at(-1).fire*1.4))this.log('火线覆盖 '+fire+' 格',first)
  if(floods>this.N*.006)this.log('新增淹没 '+floods+' 格')
  this.record()
 }
 moveAnimals(shock){
  const {a,geo:b,N}=this,byCell=new Map(),next=[],wolves=[],deer=[],taken=new Set()
  for(const v of this.animals){(v.wolf?wolves:deer).push(v);if(!v.wolf)byCell.set(v.i,v)}
  const threats=new Set()
  for(const v of wolves)for(const i of this.disk(v.i,3))threats.add(i)
  for(const v of [...wolves,...deer]){
   if(v.dead)continue
   const r=rng(v.id^shock),wolf=v.wolf
   let best=-Infinity,target=-1
   for(const i of this.disk(v.i,2)){
    if(b.water[i]||a.flood[i]||a.fire[i]||taken.has(i))continue
    const score=r()*.32-.09*a.snow[i]+(wolf?(byCell.has(i)?2:0):a.g[i]+.08*a.m[i]-(threats.has(i)?.5:0))
    if(score>best){best=score;target=i}
   }
   if(target<0)continue
   v.i=target;taken.add(target);v.age++
   if(wolf){
    v.e-=.032;const prey=byCell.get(target)
    if(prey&&v.e<.8){prey.dead=true;v.e+=.55;a.n[target]=clamp(a.n[target]+.11)}
   }else{
    const bite=Math.min(.15,a.g[target])*(1-.74*a.snow[target])
    a.g[target]-=bite;a.n[target]=clamp(a.n[target]+.2*bite);v.e+=bite*.86-.064
   }
   v.e=Math.min(1.15,v.e)
   if(v.e<=0||v.age>(wolf?182:142))continue
   next.push(v)
   if(v.age>12&&v.e>.94&&r()<(wolf?.034:.058)*(1-(wolf?wolves.length*156:deer.length*18)/N)){
    next.push({id:hash(v.id^shock),i:target,wolf,e:.55,age:0});v.e-=.38
   }
  }
  this.animals=next
  if(this.day%16===0)for(const wolf of [false,true])if((wolf?wolves:deer).length<N/(wolf?950:210)){
   const r=rng(shock+Number(wolf))
   for(let k=0;k<Math.ceil(N/(wolf?3600:860));k++)this.spawn(choice(r,this.land),wolf)
   this.log(wolf?'有狼迁入流域':'鹿群迁入流域')
  }
 }
 record(){
  const row={day:this.day,tide:this.sky.tide,deer:0,wolf:0,g:0,f:0,m:0,hardy:0,fire:0,humid:0,dust:0}
  for(const v of this.animals)row[v.wolf?'wolf':'deer']++
  const a=this.a
  for(const i of this.land){row.g+=a.g[i];row.f+=a.f[i];row.m+=a.m[i];row.hardy+=a.hardy[i];row.humid+=a.humid[i];row.dust+=a.dust[i];row.fire+=+(a.fire[i]>0)}
  for(const k of ['g','f','m','humid','dust','hardy'])row[k]/=this.land.length
  if(this.series.at(-1)?.day===row.day)this.series.pop()
  this.series.push(row);if(this.series.length>2000)this.series.shift()
 }
}
