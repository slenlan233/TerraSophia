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

const additions10='alpine broad riparian annual seedBank pollinator pike basinDepth basinHeat basinN basinSalt basinO'.split(' ')
const extKeys10='fir birch willow understory steppe saltHerb heath succulent'.split(' ').flatMap(k=>[k,k+'Root']).concat('rootCanopy')
const fields='m s snow g f n fire ash flood temp humid aquifer dust hardy organic pressure vapor flow wetland soil deep ground pool ice q cloud air u v light evap drain leaf degree saltMass litter mass subT meanT bed sediment soilC mineralN fungus herb sedge dayLength speed soilSalt legume algae grazer oxygen waterN anaerobe upperT upperQ cirrus upperMass upperU upperV upperP rockWater rockT pine shrub reed fish'.split(' ').concat(additions10,extKeys10)
const labels={upperT:'上层气温 °C',upperQ:'上层水汽 mm',upperMass:'上层相对柱质量',upperU:'上层东向风 m/s',upperV:'上层南向风 m/s',upperP:'上层压差',cirrus:'上层云水 mm',rockWater:'深含水层 mm',rockT:'岩层温度 °C',pine:'针叶碳',shrub:'灌木碳',reed:'芦苇碳',fish:'小鱼碳',legume:'豆科碳',algae:'藻碳',grazer:'浮游动物碳',oxygen:'溶氧量',waterN:'水体无机氮',anaerobe:'厌氧分解者',hare:'兔群',fox:'狐群',soilC:'土壤碳 g/m²',mineralN:'无机氮 g/m²',fungus:'腐生菌碳',herb:'草花碳',sedge:'莎草碳',subT:'深层温度 °C',sediment:'悬沙 kg/m²',speed:'地表流速 m/s',bed:'高程 m',dayLength:'昼长 h',soil:'上层水 mm',deep:'根层水 mm',ground:'含水层 mm',pool:'水深 mm',ice:'雪水当量 mm',q:'柱水汽 mm',cloud:'云水 mm',air:'气温 °C',u:'东风分量 m/s',v:'北向反分量 m/s',light:'短波 MJ/m²',evap:'蒸散 mm/d',drain:'出流 mm/d',leaf:'展叶比例',degree:'有效积温',lat:'纬度距',pressure:'气压距平',vapor:'大气水汽',flow:'降水',wetland:'蓄水',m:'水分',temp:'温度',humid:'湿度',aquifer:'地下水',s:'盐分',snow:'积雪',g:'牧草',f:'树冠',n:'肥力',hardy:'耐旱型频率',organic:'腐殖质',fire:'明火',flood:'淹没',ash:'灰烬',dust:'溶质',blue:'草花',amber:'腐生菌',orchid:'莎草',z:'海拔',rain:'降水',wind:'东向风',tide:'潮位',deer:'鹿群',wolf:'狼群',risk:'火险',water:'水域',day:'时间'}
Object.assign(labels,{alpine:'高寒多年草',broad:'常绿阔叶',riparian:'河岸木本',annual:'一年生花草',seedBank:'休眠种子碳',pollinator:'传粉者碳',pike:'捕食鱼碳',basinDepth:'底层水厚 mm',basinHeat:'底层焓 MJ/m²',basinN:'底层溶解氮',basinSalt:'底层盐质量',basinO:'底层溶氧',vole:'田鼠群',boar:'野猪群'})
const species=['blue','amber','orchid']
const actions={m:'补水',s:'引盐',g:'播草',f:'造林',n:'堆肥',dust:'投放溶质',fire:'引火',clear:'防火带',deer:'放鹿',wolf:'放狼',rain:'降雨'}
const arr=(n,Type=Float32Array)=>new Type(n)
class World{
 constructor({diverse=false,nest=0,seed=42,size=1,preset=0,mode=1,instrument=0,dx=20000,sub=8,flatHeat=false,feedback=true,diagnostics=true,limited=false,adaptiveFlow=false,pollination=true,stratify=true,deepFlow=true,links=true,fixation=true,channels=true}={}){
  Object.assign(this,{diverse:!!diverse,nest:[2,4,8,16].includes(nest)?nest:0,pollination,stratify,deepFlow,adaptiveFlow:!!adaptiveFlow,links,fixation,channels,seed:seed>>>0,size,preset,mode,instrument,sub,flatHeat,feedback,diagnostics,limited,history:[],day:0,animals:[],events:[],series:[],ledger:null})
  const [W,H]=sizes[size],N=W*H,r=rng(this.seed^734231)
  Object.assign(this,{W,H,N,law:{period:14.765,phase:r()*TAU,decay:.007+.016*r(),diff:.09+.12*r(),wet:.26+.32*r(),low:.12+.24*r(),flip:r()<.5}})
  check([5000,10000,20000,40000].includes(dx),'无效格距')
  this.dx=dx;this.area=dx*dx;this.sky={};this.sub=[8,12,24,48].includes(sub)?sub:8
  this.geo={};for(const k of ['z','porous','ridge','seaDist','water','bank','site','basin','heat','down','lat','wx','channel','cap','thermal'])this.geo[k]=arr(N,k==='down'?Int32Array:Float32Array)
  this.a=allocate(N)
  this.sources=[];this.land=[];this.sites=[];this.generate()
  for(let j=0;j<N/59;j++)this.spawn(choice(r,this.land),['wolf','deer','hare','deer','hare','fox','hare','deer','hare','deer'][j%10])
  // Additional founders use their own stream. No subsequent immigration.
  const founders=rng(this.seed^0xf41a32)
  for(let k=0;k<N/100;k++)this.spawn(choice(founders,this.land),k%4?'vole':'boar')
  if(this.diverse)found10(this)
  this.sky=diagnose(this);this.record()
 }
 config(){return {diverse:this.diverse,nest:this.nest,pollination:this.pollination,stratify:this.stratify,deepFlow:this.deepFlow,adaptiveFlow:this.adaptiveFlow,links:this.links,fixation:this.fixation,channels:this.channels,dx:this.dx,sub:this.sub,flatHeat:this.flatHeat,feedback:this.feedback,limited:this.limited,diagnostics:this.diagnostics,size:this.size,preset:this.preset,mode:this.mode,instrument:this.instrument,seed:this.seed}}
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
   b.lat[i]=[41,34,31,52][this.preset]+(.5-y)*H*this.dx/111200;b.wx[i]=Math.sin(x*13+y*7+p);b.channel[i]=type;b.water[i]=type===2?2:0;b.seaDist[i]=dist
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
   const width=W*(.037+.02*rr()),strength=.16+rr()*.36,stretch=this.mode===2?1.62:1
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
 spawn(i,kind){if(!this.geo.water[i])this.animals.push({i,kind:typeof kind==='string'?kind:kind?'wolf':'deer',cold:.18+.64*hash(i^this.seed^this.animals.length^401)/4294967296,trait:.25+.5*hash(i+this.seed+141)/4294967296,...(this.diverse?{acuity:hash(i^this.seed^73)/4294967296,thrift:hash(i^this.seed^411)/4294967296}:{}),age:0,e:1,id:hash(i+this.animals.length*1399+this.day*719)})}
 log(text,i=null){this.events.unshift({day:this.day,text,i});if(this.events.length>64)this.events.pop()}
 clone(){
  const w=Object.assign(Object.create(World.prototype),this)
  w.patch=structuredClone(this.patch);w.history=this.history.slice();w.scratch=null;w.a=allocate(0);for(const k of fields)w.a[k]=this.a[k].slice()
  w.animals=this.animals.map(v=>({...v}));w.events=this.events.slice();w.series=this.series.slice()
  return w
 }
 risk(i){const a=this.a;return a.pool[i]>45||a.snow[i]>.08?0:clamp((.6*a.g[i]+a.f[i])*(1.18-1.6*a.m[i]))}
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
   else if(k==='s'){a.s[j]=value;a.saltMass[j]=value*.035*a.pool[j];a.soilSalt[j]=value*.035*a.soil[j]}
   else if(k==='n'){a.mineralN[j]=value*12;a.n[j]=value}
   else a[k][j]=value
   derived(this,j)
  }
  this.log(actions[k]+' · '+this.xy(i),i)
 }
 flags(i){
  const a=this.a
  return +(a.herb[i]>.85)+2*(a.fungus[i]>7)+4*(a.sedge[i]>1.5)
 }
 step(){
  integrate(this)
  this.endDay()
 }
 async stepAsync(cpu){
  await runStages10(this,cpu)
  this.endDay()
 }
 endDay(){
  this.day++
  this.sky=diagnose(this)
  this.record()
 }
 record(){
  const row={day:this.day,tide:this.sky.tide,deer:0,wolf:0,hare:0,fox:0,vole:0,boar:0,g:0,f:0,m:0,hardy:0,fire:0,humid:0,dust:0}
  for(const v of this.animals)row[v.kind]=(row[v.kind]||0)+1
  const a=this.a
  for(const i of this.land){row.g+=a.g[i];row.f+=a.f[i];row.m+=a.m[i];row.hardy+=a.hardy[i];row.humid+=a.humid[i];row.dust+=a.dust[i];row.fire+=+(a.fire[i]>0)}
  for(const k of ['g','f','m','humid','dust','hardy'])row[k]/=this.land.length
  if(this.food)Object.assign(row,this.food.stocks)
  if(this.series.at(-1)?.day===row.day)this.series.pop()
  if(this.diagnostics)archive(this,row)
  this.series.push(row);if(this.series.length>2000)this.series.shift()
 }
}

function allocate(n){return {m:new Float64Array(n),
s:new Float64Array(n),
snow:new Float64Array(n),
g:new Float64Array(n),
f:new Float64Array(n),
n:new Float64Array(n),
fire:new Float64Array(n),
ash:new Float64Array(n),
flood:new Float64Array(n),
temp:new Float64Array(n),
humid:new Float64Array(n),
aquifer:new Float64Array(n),
dust:new Float64Array(n),
hardy:new Float64Array(n),
organic:new Float64Array(n),
pressure:new Float64Array(n),
vapor:new Float64Array(n),
flow:new Float64Array(n),
wetland:new Float64Array(n),
soil:new Float64Array(n),
deep:new Float64Array(n),
ground:new Float64Array(n),
pool:new Float64Array(n),
ice:new Float64Array(n),
q:new Float64Array(n),
cloud:new Float64Array(n),
air:new Float64Array(n),
u:new Float64Array(n),
v:new Float64Array(n),
light:new Float64Array(n),
evap:new Float64Array(n),
drain:new Float64Array(n),
leaf:new Float64Array(n),
degree:new Float64Array(n),
saltMass:new Float64Array(n),
litter:new Float64Array(n),
mass:new Float64Array(n),
subT:new Float64Array(n),
meanT:new Float64Array(n),
bed:new Float64Array(n),
sediment:new Float64Array(n),
soilC:new Float64Array(n),
mineralN:new Float64Array(n),
fungus:new Float64Array(n),
herb:new Float64Array(n),
sedge:new Float64Array(n),
dayLength:new Float64Array(n),
speed:new Float64Array(n),
soilSalt:new Float64Array(n),
legume:new Float64Array(n),
algae:new Float64Array(n),
grazer:new Float64Array(n),
oxygen:new Float64Array(n),
waterN:new Float64Array(n),
anaerobe:new Float64Array(n),
upperT:new Float64Array(n),
upperQ:new Float64Array(n),
cirrus:new Float64Array(n),
upperMass:new Float64Array(n),
upperU:new Float64Array(n),
upperV:new Float64Array(n),
upperP:new Float64Array(n),
rockWater:new Float64Array(n),
rockT:new Float64Array(n),
pine:new Float64Array(n),
shrub:new Float64Array(n),
reed:new Float64Array(n),
fish:new Float64Array(n),
alpine:new Float64Array(n),broad:new Float64Array(n),riparian:new Float64Array(n),annual:new Float64Array(n),
seedBank:new Float64Array(n),pollinator:new Float64Array(n),pike:new Float64Array(n),
basinDepth:new Float64Array(n),basinHeat:new Float64Array(n),basinN:new Float64Array(n),basinSalt:new Float64Array(n),basinO:new Float64Array(n),...Object.fromEntries(extKeys10.map(k=>[k,new Float64Array(n)]))}}
