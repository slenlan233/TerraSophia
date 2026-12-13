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

const fields='m s snow g f n fire ash flood temp humid aquifer dust hardy organic pressure vapor flow wetland soil deep ground pool ice q cloud air u v light evap drain leaf degree saltMass litter'.split(' ')
const labels={soil:'上层水 mm',deep:'根层水 mm',ground:'含水层 mm',pool:'水深 mm',ice:'雪水当量 mm',q:'柱水汽 mm',cloud:'云水 mm',air:'气温 °C',u:'东风分量 m/s',v:'北向反分量 m/s',light:'短波 MJ/m²',evap:'蒸散 mm/d',drain:'出流 mm/d',leaf:'展叶比例',degree:'有效积温',lat:'纬度距',pressure:'气压距平',vapor:'大气水汽',flow:'降水',wetland:'蓄水',m:'水分',temp:'温度',humid:'湿度',aquifer:'地下水',s:'盐分',snow:'积雪',g:'牧草',f:'树冠',n:'肥力',hardy:'耐旱型频率',organic:'腐殖质',fire:'明火',flood:'淹没',ash:'灰烬',dust:'溶质',blue:'蓝星花',amber:'琥珀菌',orchid:'雾灯兰',z:'海拔',rain:'降水',wind:'东向风',tide:'潮位',deer:'鹿群',wolf:'狼群',risk:'火险',water:'水域',day:'时间'}
const species=['blue','amber','orchid']
const actions={m:'补水',s:'引盐',g:'播草',f:'造林',n:'堆肥',dust:'投放溶质',fire:'引火',clear:'防火带',deer:'放鹿',wolf:'放狼',rain:'降雨'}
const arr=(n,Type=Float32Array)=>new Type(n)
class World{
 constructor({seed=42,size=1,preset=0,mode=1,instrument=0,sub=2,flatHeat=false,feedback=true,diagnostics=true,limited=false}={}){
  Object.assign(this,{seed:seed>>>0,size,preset,mode,instrument,sub,flatHeat,feedback,diagnostics,limited,history:[],day:0,animals:[],events:[],series:[],ledger:null})
  const [W,H]=sizes[size],N=W*H,r=rng(this.seed^734231)
  Object.assign(this,{W,H,N,law:{period:9+Math.floor(10*r()),phase:r()*TAU,decay:.007+.016*r(),diff:.09+.12*r(),wet:.26+.32*r(),low:.12+.24*r(),flip:r()<.5}})
  this.dx=20000;this.sky={};this.sub=[1,2,4,8].includes(sub)?sub:2
  this.geo={};for(const k of ['z','porous','ridge','seaDist','water','bank','site','basin','heat','down','lat','wx','channel','cap','thermal'])this.geo[k]=arr(N,k==='down'?Int32Array:Float32Array)
  this.a={};for(const k of fields)this.a[k]=arr(N,Float64Array)
  this.sources=[];this.land=[];this.sites=[];this.generate()
  for(let j=0;j<N/59;j++)this.spawn(choice(r,this.land),j%7===0)
  this.sky=diagnose(this);this.record()
 }
 config(){return {sub:this.sub,flatHeat:this.flatHeat,feedback:this.feedback,limited:this.limited,diagnostics:this.diagnostics,size:this.size,preset:this.preset,mode:this.mode,instrument:this.instrument,seed:this.seed}}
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
   if(type!==2&&!isle&&dist>=0&&dist<.024)b.z[i]=(.32+dist*7+.065*v)/1800
   b.lat[i]=Math.abs(y-.48)*2;b.wx[i]=Math.sin(x*13+y*7+p);b.channel[i]=type;b.water[i]=type===2?2:0;b.seaDist[i]=dist
   b.basin[i]=isle?3:basin+1;b.porous[i]=v;b.ridge[i]=u
   if(type!==2)this.land.push(i)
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
   for(const j of this.near(i)){if(b.channel[j]&&b.channel[j]!==2)b.bank[i]=1;if(b.z[j]<b.z[down])down=j}
   b.down[i]=down
   const m=clamp(.32+[0,.22,-.14,.025][this.preset]+.36*b.porous[i]-.19*b.z[i]+.29*b.bank[i])
   initialColumn(this,i,m,r)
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
  w.history=this.history.slice();w.a={};for(const k of fields)w.a[k]=this.a[k].slice()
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
   else if(k==='rain')a.pool[j]+=value*30
   else if(k==='fire'){if(this.risk(j)>.06)a.fire[j]=3}
   else if(k==='m'){a.soil[j]=value*this.geo.cap[j];a.m[j]=value}
   else if(k==='s'){a.s[j]=value;a.saltMass[j]=value*(5+a.soil[j]+a.pool[j])}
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
  integrate(this)
  this.day++
  this.moveAnimals(hash(this.seed^Math.imul(this.day,34117)))
  this.sky=diagnose(this)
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
   v.e-=.005*this.distance(v.i,target)+.008*clamp(-a.temp[target]/12);v.i=target;taken.add(target);v.age++
   if(wolf){
    v.e-=.018;const prey=byCell.get(target)
    if(prey&&v.e<.8){prey.dead=true;v.e+=.68;a.n[target]=clamp(a.n[target]+.11)}
   }else{
    const bite=Math.min(.082,.38*a.g[target])*(1-.74*a.snow[target])
    a.g[target]-=bite;a.n[target]=clamp(a.n[target]+.2*bite);v.e+=bite*1.22-.043
   }
   v.e=Math.min(1.15,v.e)
   if(v.e<=0||v.age>(wolf?182:142))continue
   next.push(v)
   if(v.age>12&&v.e>.94&&r()<(wolf?.062:.057)*(1-(wolf?wolves.length*156:deer.length*18)/N)){
    next.push({id:hash(v.id^shock),i:target,wolf,e:.55,age:0});v.e-=.55
   }
  }
  this.animals=next
 }
 record(){
  const row={day:this.day,tide:this.sky.tide,deer:0,wolf:0,g:0,f:0,m:0,hardy:0,fire:0,humid:0,dust:0}
  for(const v of this.animals)row[v.wolf?'wolf':'deer']++
  const a=this.a
  for(const i of this.land){row.g+=a.g[i];row.f+=a.f[i];row.m+=a.m[i];row.hardy+=a.hardy[i];row.humid+=a.humid[i];row.dust+=a.dust[i];row.fire+=+(a.fire[i]>0)}
  for(const k of ['g','f','m','humid','dust','hardy'])row[k]/=this.land.length
  if(this.series.at(-1)?.day===row.day)this.series.pop()
  if(this.diagnostics)archive(this,row)
  this.series.push(row);if(this.series.length>2000)this.series.shift()
 }
}
