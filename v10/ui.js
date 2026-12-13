'use strict'
const $=id=>document.getElementById(id),canvas=$('map'),ctx=canvas.getContext('2d')
let w,obs,sel,tab=0,tool=0,undo=[],timer=null,runMode='',branch=null,showSites=false,view={z:1,x:0,y:0},siteIndex=-1,batch=[],running=false
const tags=['淡水泉','盐泉','渗流带','矿脉'],keyNames=['inspect','rain','f','g','n','s','fire','clear','deer','wolf','dust']
const layerNames={earth:'生态全景',alpine:'高寒草碳',broad:'常绿阔叶碳',riparian:'河岸木本碳',annual:'一年生草碳',seedBank:'休眠种子碳',pollinator:'传粉者碳',pike:'捕食鱼碳',basinDepth:'底层水厚 mm',basinO:'底层溶氧 g/m²',upperT:'上层气温 °C',cirrus:'上层云水 mm',upperQ:'上层水汽 mm',rockWater:'深含水层 mm',rockT:'岩层温度 °C',pine:'针叶碳',reed:'芦苇碳',shrub:'灌木碳',fish:'小鱼碳',algae:'藻类碳',grazer:'浮游动物碳',oxygen:'溶氧储量',waterN:'水体无机氮',legume:'豆科植物碳',anaerobe:'厌氧分解者',sediment:'悬沙 kg/m²',bedChange:'床面升降 mm',subT:'深层温度 °C',speed:'峰值流速 m/s',mineralN:'无机氮',soilC:'土壤碳',fungus:'腐生菌碳',herb:'草花碳',sedge:'莎草碳',dayLength:'昼长 h',sky:'风与云',classes:'算法状态',leaf:'展叶比例',pool:'水深 mm',ice:'雪水当量 mm',air:'气温 °C',cloud:'云水 mm',light:'辐射 MJ/m²',evap:'蒸散 mm',drain:'出流 mm',deep:'根层 mm',ground:'地下水 mm',phi:'Ψ 推断场',pressure:'气压距平',vapor:'大气水汽',flow:'降水',wetland:'蓄水',z:'地势与水系',basin:'分水区',temp:'温度',humid:'湿度',wind:'东向风速',m:'土壤水分',aquifer:'地下水',s:'盐分',n:'肥力',organic:'腐殖质',snow:'积雪',g:'牧草',f:'树冠',hardy:'耐旱型频率',risk:'野火风险',dust:'示踪物储量',blue:'草花',amber:'腐生菌',orchid:'莎草',errors:'前瞻误差'}
for(const p of guildPlants10)layerNames[p.key]=p.name+' · 地上碳'
const pos=i=>'('+w.xy(i).join(', ')+')',site=i=>tags[w.geo.site[i]-1],date=d=>'第 '+(1+Math.floor(d/365))+' 年 · '+'天文日 '+(d%365+1)+' 日'
const options=(el,keys,f)=>$(el).innerHTML=keys.map(k=>'<option value="'+k+'">'+f(k)+'</option>').join('')
options('layer',Object.keys(layerNames),k=>layerNames[k])
options('target',topics,pretty);options('response',topics,pretty);$('response').value='g'
options('action',controls,pretty);options('curve',['tide','deer','wolf','hare','fox','vole','boar','pollinatorC','pikeC','fishC','algaeC','grazerC','legumeC','g','f','m','hardy','humid','dust','fire'],pretty)
options('size',[0,1,2,3],k=>['轻量','标准','大型','超大型'][k]+' · '+sizes[k].join(' × '))
options('preset',[0,1,2,3],k=>climates[k])
const kit=[
 ['探查','M4 10a6 6 0 1 0 12 0 6 6 0 1 0-12 0M14 14l6 6','点选地块查看环境。滚轮缩放，拖动平移。金框是当前样本。'],
 ['降雨','M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 1 4 4 0 0 1 1 7ZM8 17l-1 3m6-3-1 3m6-3-1 3','局部补水，稀释地表盐分，改变入渗。'],
 ['造林','M12 2 5 12h3l-4 6h16l-4-6h3ZM12 18v4','栽种小片树林。留意遮阴和土壤湿度的变化。'],
 ['播草','M12 21Q11 8 2 8q0 10 10 10m0-3Q11 4 22 3q0 11-10 12','播种牧草，为鹿群提供食物。'],
 ['堆肥','M3 17q9-14 18 0v3H3ZM12 10V4m0 4-5-4m5 4 5-4','增加土壤养分。观察肥力是否足以改变物候。'],
 ['引盐','M12 2 4 12a8 8 0 0 0 16 0ZM9 14h6m-3-3v6','把局部盐负荷调至海水参考值的 90%。盐分会抑制植物生长。'],
 ['引火','M12 2q8 8 8 13a8 8 0 0 1-16 0q0-4 3-7l2 4q4-3 3-10Z','在干燥地块引燃野火。火沿风势蔓延，烧后留下灰烬。'],
 ['防火带','M3 7h18M3 17h18M7 7 3 14m10-7-6 10M19 7l-6 10m8-5-3 5','清除周围草木与明火，阻断火势。'],
 ['放鹿','M7 8 3 4m4 4V2m10 6 4-4m-4 4V2M5 9h14l-4 11H9Z','在选中陆地放入一个鹿群。'],
 ['放狼','M4 3 10 8h4l6-5-1 12-7 6-7-6ZM8 12l2 1m6-1-2 1','在选中陆地放入一个狼群。']
,['溶质','M12 2 5 12l7 10 7-10ZM5 12h14','投放溶质，沿坡面观察输运及衰减。']
];
$('tools').innerHTML=kit.map(([name,path])=>'<button><svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+name+'</button>').join('');
let toastId;
function say(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,3400)}

function chooseTool(n){
 tool=n;[...$('tools').children].forEach((v,j)=>v.classList.toggle('on',n===j));$('toolnote').textContent=kit[n][2];
}
[...$('tools').children].forEach((v,j)=>v.onclick=()=>chooseTool(j));

async function safely(fn){try{return await fn()}catch(e){say(e.message)}}
function cellName(i){
 const a=w.a,b=w.geo
 return site(i)||(['','河道','外海','湖泊'][b.water[i]])||(a.fire[i]?'燃烧地':a.flood[i]?'深积水':a.snow[i]>.18?'雪地':a.ash[i]>.45?'火烧迹地':a.s[i]>.52?'盐沼':a.f[i]>.52?'密林':a.f[i]>.26?'疏林':a.m[i]>.73?'湿地':a.g[i]>.35?'草甸':b.z[i]>.65?'岩坡':'旱地')
}
const mix=(a,b,t)=>'rgb('+a.map((n,j)=>round(n+(b[j]-n)*clamp(t))).join(',')+')'
function rect(g,x,y,width,height,color){g.fillStyle=color;g.fillRect(round(x),round(y),width,height)}
function pine(g,x,y,size,snow){
 const dark=snow?'#476b69':'#1d503e',mid=snow?'#afccbf':'#317254',tip=snow?'#effafa':'#659e65';
 rect(g,x-5,y-2,13,4,'#122f304d');rect(g,x-1,y-7,3,8,'#745335');
 for(let h=0;h<3;h++){
  const d=size-h*2,Y=y-4-h*4;
  rect(g,x-d,Y-3,2*d+1,4,dark);rect(g,x-d+2,Y-6,2*d-3,4,mid);
  rect(g,x-d+2,Y-4,d-1,3,tip);
 }
 rect(g,x-1,y-20,3,5,tip);
}
function crystal(g,x,y,color){
 rect(g,x-1,y-7,3,15,'#102b33');rect(g,x-7,y-1,15,3,'#102b33');
 for(let n=-5;n<=5;n++){let d=5-Math.abs(n);rect(g,x-d,y+n,2*d+1,1,color)}
 rect(g,x-1,y-1,3,3,'#193742');
}

function drawAnimal(a,phase,g){
 const T=24,X=i=>i%w.W,Y=i=>Math.floor(i/w.W),x=X(a.i)*T+12,y=Y(a.i)*T+15-(phase%6===a.i%6?2:0),wolf=a.kind==='wolf'||a.kind==='fox';
 if(['owl','seedBird'].includes(a.kind)){rect(g,x-9,y-6,18,3,display10.get(a.kind).color);rect(g,x-4,y-10,8,11,'#f4e7ce');rect(g,x+1,y-8,2,2,'#20363c');return}
 if(['locust','beetle'].includes(a.kind)){rect(g,x-6,y-4,12,6,display10.get(a.kind).color);rect(g,x+3,y-6,2,2,'#2d2f27');return}
 if(a.kind==='vole'){rect(g,x-4,y,7,4,'#654539');rect(g,x-6,y+3,2,1,'#c39e80');rect(g,x+1,y-1,2,2,'#30272b');return}
 const body=display10.get(a.kind)?.color||'#d68e49',hi=wolf?'#c1becd':'#ffd18c';
 rect(g,x-8,y+2,16,4,'#15282560');
 for(const k of [-5,3])rect(g,x+k,y,2,6,'#302f31');
 rect(g,x-7,y-6,13,8,'#383133');rect(g,x-6,y-6,11,6,body);rect(g,x-5,y-6,9,2,hi);
 rect(g,x+3,y-10,6,8,body);rect(g,x+4,y-12,2,4,'#463b36');rect(g,x+7,y-9,2,2,'#0d2027');
 rect(g,x+7,y-6,4,3,hi);rect(g,x-9,y-7,wolf?5:3,3,hi);
 if(a.kind==='hare'){rect(g,x+2,y-16,2,7,body);rect(g,x+6,y-17,2,7,body)}
 if(a.kind==='deer'||a.kind==='goat'){rect(g,x+1,y-15,2,6,'#f9e5c2');rect(g,x-1,y-13,4,2,'#f9e5c2')}
}

const colors=['#80bfff','#ffbc5e','#efa2ff']
const scales={temp:[[114,188,234],[230,97,61]],m:[[163,110,64],[72,201,205]],s:[[39,82,72],[255,181,220]],risk:[[44,81,76],[255,91,41]],dust:[[15,39,55],[97,255,213]],z:[[193,218,145],[117,87,78]],wind:[[111,185,248],[255,169,84]]}
const ramp=(lo,hi)=>Array.from({length:101},(_,i)=>mix(lo,hi,i*.01))
const palettes=Object.fromEntries(Object.entries(scales).map(([k,v])=>[k,ramp(...v)])),normal=ramp([37,68,74],[172,225,122])
const sea=ramp([14,57,88],[44,146,154]),grass=ramp([196,158,93],[126,174,88]),forest=ramp([116,164,83],[35,102,73]),wet=ramp([136,172,97],[61,144,124]),snow=ramp([166,194,179],[238,248,242])
const valueAt=(i,k)=>k==='z'?w.a.bed[i]/1800:k==='bedChange'?(w.a.bed[i]-w.geo.z[i]*1800)*1000:k==='wind'?w.a.u[i]:k==='risk'?w.risk(i):w.a[k]?.[i]
function terrainColor(i,layer){
 const a=w.a,b=w.geo
 if(b.water[i]&&['earth','classes','basin','bedChange','phi'].includes(layer))return b.water[i]===2?sea[round(100*clamp(1+b.seaDist[i]*4+b.porous[i]*.1))]:b.water[i]===3?'#247d99':'#329ba8'
 if(layer==='classes')return classPixel(i)
 if(layer==='sky')return mix([22,66,94],[225,248,243],1-Math.exp(-a.cloud[i]*.6))
 if(layer==='phi')return anomalyPixel(i)
 if(layer==='basin')return ['','#9cae61','#558e81','#c08c6c'][b.basin[i]]
 if(layer==='errors')return '#213737'
 if(species.includes(layer)){let j=species.indexOf(layer);return w.flags(i)&(1<<j)?colors[j]:'#203f3e'}
 if(layer!=='earth'){
  let v=valueAt(i,layer)
  if(waterScale10[layer])return mix([25,45,55],[104,213,248],Math.log1p(Math.max(0,v))/Math.log1p(waterScale10[layer]))
  if(layer==='bedChange')return v>0?mix([26,47,55],[144,240,209],Math.log1p(v*500)/5):mix([26,47,55],[248,143,99],Math.log1p(-v*500)/5)
  if(layer==='sediment')return mix([21,48,60],[255,192,108],Math.log1p(v*1e8)/13)
  if(logScale10[layer])v=Math.log1p(v*logScale10[layer][0])/logScale10[layer][1]
  if(range10[layer]){const [lo,hi]=range10[layer];v=(v-lo)/(hi-lo)}
  return (palettes[layer]||normal)[round(100*clamp(v))]
 }
 if(a.fire[i])return '#ff7939'
 if(a.pool[i]>4)return mix([65,150,147],[23,90,150],a.pool[i]/90)
 if(a.snow[i]>.075)return snow[round(100*clamp(a.snow[i]*1.7))]
 if(a.ash[i]>.18)return '#6c6755'
 if(a.s[i]>.37)return '#bdac8d'
 if(a.f[i]>.25)return mix([150,121,80],[35,102,72],a.leaf[i]*.68+a.f[i]*.32)
 if(a.m[i]>.69)return wet[round(100*clamp((a.m[i]-.69)*2.3))]
 if(b.z[i]>.74)return '#a69c84'
 return grass[round(100*clamp(a.g[i]+.08*b.porous[i]))]
}
function mapLegend(k){
 const pair=scales[k]||[[37,68,74],[172,225,122]],scale=scaleLegend10(k)
 const items=k==='bedChange'?[['#f88f63','侵蚀'],['#90f0d1','沉积']]:k==='sediment'?[['#15303c','低'],['#ffc06c','高 · 对数']]:k==='classes'?classLegend():k==='sky'?[['#e1f8f3','云水'],['#ffdc99','风向']]:['pool','ice','drain','flow','evap','cloud'].includes(k)?[['#192d37','低'],['#68d5f8',waterScale10[k]+' mm · 对数']]:k==='phi'?[['#50c0f1','负偏差'],['#ffb95b','正偏差'],['#192831','未推断'],['#fff19a',activeField()?'Ψ'+activeField().id+' '+pretty(activeField().k):'暂无空间假设']]:k==='earth'?[[sea[68],'海面'],['#247d99','湖'],[grass[80],'草甸'],[forest[95],'林地'],[snow[100],'雪'],['#ff7939','火'],...[...highlight10].map(k=>[display10.get(k).color,pretty(k)])]:k==='errors'?[['#ffc374','高估'],['#d898ff','低估'],['#95d5b1','微小误差'],['#294647','未评估']]:k==='basin'?[['#9cae61','北支'],['#558e81','南支'],['#c08c6c','岛屿']]:species.includes(k)?[[colors[species.indexOf(k)],pretty(k)+'检出']]:[[mix(...pair,0),scale[0]],[mix(...pair,1),scale[1]]]
 if(showSites)items.push(['#bcffde','公开站'],['#ffbd86','东部保留站'])
 $('legend').innerHTML=items.map(([c,label])=>'<span><i style="background:'+c+'"></i>'+label+'</span>').join('')
}
function selectedPaper(){return obs.book.papers.find(e=>e.id===+$('paperId').value)||obs.book.papers.at(-1)}
const texture=document.createElement('canvas')
let textureKey=null,frameRequest=null
function draw(){
 if(!frameRequest)frameRequest=requestAnimationFrame(()=>{frameRequest=null;if(w){const t=performance.now();paintMap();perf9.draw=performance.now()-t}})
}
function paintMap(){
 const {W,H,geo:b,a}=w,g=ctx,cell=canvas.width*view.z/W,k=$('layer').value,d=cell/24
 if(w.layer!==k&&!['earth','z','risk','phi','errors','basin',...species].includes(k)){requestPoint();return}
 const signature=[w.day,k,phi,obs.book.latent.length,latestStudy()?.day,w.focus10,cell>15?3:cell>13?2:cell>6?1:0].join('/')
 if(signature!==textureKey&&(!drag||!textureKey||textureKey.split('/')[1]!==k)){
 textureKey=signature
 const g=texture.getContext('2d'),px=Math.min(24,Math.floor(2048/W))
 const x0=0,y0=0,x1=W,y1=H
 if(texture.width!==W*px||texture.height!==H*px){texture.width=W*px;texture.height=H*px}
 g.setTransform(px/24,0,0,px/24,0,0)
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*W+x,X=x*24,Y=y*24,h=hash(i^w.seed)
  rect(g,X,Y,25,25,terrainColor(i,k))
  if(k!=='earth')continue
  if(b.water[i]||a.pool[i]>4){
   if(h%3===0)rect(g,X+(w.day+h)%11,Y+9,11,2,'#bcf6ea66')
   if(b.water[i]&&x<W-1&&!b.water[i+1])rect(g,X+21,Y,3,24,'#b7ebcd91')
  }else{
   if(cell>=7)rect(g,X+(h%14),Y+((h>>>4)%16),5,3,'#f3f6c52c')
   if(cell>15)for(let j=0;j<5;j++)rect(g,X+((h>>>(j*3))%19),Y+((h>>>(j*5))%20),3,3,j%2?'#fff8b737':'#26432b2b')
   if(b.z[i]>.7&&a.f[i]<.3&&h%3===0){rect(g,X+4,Y+12,16,7,'#666961');rect(g,X+7,Y+8,10,7,'#b4ae99')}
   if(cell>6&&h%100<100*clamp(a.pine[i]/540))pine(g,X+11+h%4,Y+22,8,a.snow[i]>.12)
    else if(cell>6&&h%100<100*clamp((a.broad[i]+a.reed[i])/470)){
     const wood=a.broad[i]>a.reed[i];rect(g,X+10,Y+9,3,12,'#664832')
     rect(g,X+6,Y+5,12,wood?10:13,wood?'#146447':'#909942');rect(g,X+8,Y+3,8,5,wood?'#34945d':'#bcbe74')
    }else if(a.f[i]>.23&&h%100<a.f[i]*(58+68*a.leaf[i])){
    if(cell>6)pine(g,X+11+h%4,Y+22,7,a.snow[i]>.12)
    else rect(g,X+6,Y+5,13,14,'#235f47')
   }
   if(cell>13&&h%4===0){
    const flags=w.flags(i)
    for(let j=0;j<3;j++)if(flags&(1<<j))rect(g,X+3+j*6,Y+15+h%4,4,4,colors[j])
   }
   if(a.fire[i])rect(g,X+8,Y+5,7,15,'#ffdf68')
  }
 }
 if(k==='sky'||k==='wind')drawWind(g,x0,y0,x1,y1,cell)
 if(k==='earth'){
  for(const animal of w.animals)drawAnimal(animal,w.day,g)
  if(highlight10.size)overlay10(g)
  for(const i of w.sites){let [x,y]=w.xy(i);g.save();g.translate(x*24+12,y*24+12);g.scale(Math.max(1,20/cell),Math.max(1,20/cell));crystal(g,0,0,['','#73ffff','#ffebda','#ff8750','#ceff59'][b.site[i]]);g.restore()}
 }
 }
 g.setTransform(1,0,0,1,0,0);g.imageSmoothingEnabled=false
 g.drawImage(texture,-view.x*cell,-view.y*cell,W*cell,H*cell)
 const mark=(i,c,r,square=false)=>{
  if(i===null)return
  const [x,y]=w.xy(i),u=(x-view.x+.5)*cell,v=(y-view.y+.5)*cell
  g.beginPath();if(square)g.rect(u-r,v-r,r*2,r*2);else g.arc(u,v,r,0,TAU)
  g.strokeStyle='#103337';g.lineWidth=5;g.stroke();g.strokeStyle=c;g.lineWidth=2.5;g.stroke()
 }
 if(k==='phi'&&activeField())for(const c of activeField().components){
  g.beginPath();g.ellipse((c.x+.5-view.x)*cell,(c.y+.5-view.y)*cell,cell*c.width*c.aspect,cell*c.width/c.aspect,0,0,TAU);g.strokeStyle='#fcf7dd';g.lineWidth=2;g.stroke()
 }
 if(w.patch&&tab===14)mark(w.patch.i,'#ffa55a',8,true)
 if(tab===6&&obs.twin){
  const {ox,oy,W,H}=obs.twin.seed;g.strokeStyle='#fce9a8';g.lineWidth=3;g.strokeRect((ox-view.x)*cell,(oy-view.y)*cell,W*cell,H*cell)
 }
 if(showSites){
  obs.ids.forEach(i=>mark(i,'#bcffde',5))
  stationIds(w,true).forEach(i=>mark(i,'#ffbd86',5,true))
 }
 if(k==='errors'){
  const p=selectedPaper()
  if(p)for(const a of p.points){
   const er=(a.p-a.y)/Math.max(.00001,p.public.rmse)
   mark(a.i,Math.abs(er)<.18?'#95d5b1':er>0?'#ffc374':'#d898ff',clamp(5+4*Math.abs(er),5,17))
  }
 }
 mark(sel,'#fff19a',Math.max(8,cell*.5),true)
 $('coord').textContent=pos(sel)+' · '+cellName(sel)+'  '+(k==='errors'?'记录 #'+(selectedPaper()?.id||'—'):['earth','basin',...species].includes(k)?round(a.temp[sel])+'°C':fmt(valueAt(sel,k)))
 $('zoom').textContent=view.z+'×';$('inset').hidden=view.z===1
 if(view.z>1){
  const mini=$('inset').getContext('2d')
  mini.drawImage(texture,0,0,180,135)
  mini.strokeStyle='#ffe785';mini.lineWidth=2;mini.strokeRect(180*view.x/W,135*view.y/H,180/view.z,135/view.z)
 }
}
function camera(z,x=sel%w.W+.5,y=Math.floor(sel/w.W)+.5,fx=.5,fy=.5){
 z=clamp(z,1,10)
 view={z,x:clamp(x-w.W*fx/z,0,w.W-w.W/z),y:clamp(y-w.H*fy/z,0,w.H-w.H/z)}
 draw()
}
function focusCell(i){
 if(!inRange(i,0,w.N-1))return
 sel=i;camera(Math.max(3,view.z));refresh()
}
function coords(e){
 const b=canvas.getBoundingClientRect(),fx=clamp((e.clientX-b.left)/b.width,0,.99999),fy=clamp((e.clientY-b.top)/b.height,0,.99999)
 const x=view.x+fx*w.W/view.z,y=view.y+fy*w.H/view.z
 return {x,y,fx,fy,i:Math.floor(x)+Math.floor(y)*w.W}
}
let drag=null
canvas.onpointerdown=e=>{if(e.button===0){canvas.setPointerCapture(e.pointerId);drag={...view,px:e.clientX,py:e.clientY};$('hover').style.display='none'}}
canvas.onpointermove=e=>{
 const b=canvas.getBoundingClientRect(),{i}=coords(e)
 if(drag){
  const dx=e.clientX-drag.px,dy=e.clientY-drag.py
  if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true
  if(drag.moved)camera(view.z,drag.x-dx*w.W/b.width/view.z,drag.y-dy*w.H/b.height/view.z,0,0)
 }else{
  const h=$('hover');h.style.display='block';h.textContent=hover10(i)
  h.style.left=clamp(e.clientX-b.left+10,0,b.width-h.offsetWidth)+'px';h.style.top=Math.max(2,e.clientY-b.top-36)+'px'
 }
}
canvas.onpointerleave=()=>$('hover').style.display='none'
canvas.onpointerup=e=>{if(drag&&!drag.moved)selectCell(coords(e).i);drag=null;draw()}
canvas.onpointercancel=()=>drag=null
canvas.onwheel=e=>{e.preventDefault();const p=coords(e);camera(view.z-Math.sign(e.deltaY),p.x,p.y,p.fx,p.fy)}
canvas.onkeydown=e=>{
 const j=['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].indexOf(e.key)
 if(j>=0){e.preventDefault();sel=w.near(sel)[[1,0,2,3][j]];camera(view.z);refresh()}
 if(e.key==='Enter')selectCell(sel)
}
$('inset').onclick=e=>{const b=e.target.getBoundingClientRect();camera(view.z,w.W*e.offsetX/b.width,w.H*e.offsetY/b.height)}
$('minus').onclick=()=>camera(view.z-1);$('plus').onclick=()=>camera(view.z+1);$('zoom').onclick=()=>camera(1)
$('stations').onclick=()=>{showSites=!showSites;$('stations').classList.toggle('on',showSites);refresh()}
$('goto').onclick=$('locate').onclick=()=>{chooseTool(0);$('layer').value='earth';switchTab(1);focusCell(w.sites[++siteIndex%w.sites.length])}
$('layer').onchange=()=>{
 if($('layer').value==='errors'&&!selectedPaper()?.hold){$('layer').value='earth';say('请先在知识库选中一份已验证的局地理论。')}
 refresh()
}

const stats=rows=>'<div class="metrics">'+rows.map(([value,title])=>'<div><b>'+value+'</b><small>'+title+'</small></div>').join('')+'</div>'
const meter=(title,v,color)=>'<div class="meter"><span>'+title+'</span><div class="track"><i style="width:'+pct(clamp(v))+';background:'+color+'"></i></div><output>'+pct(v)+'</output></div>'
const status=e=>'<span class="pill '+(e.stale?'soft':e.status==='支持'?'':e.status==='失配'?'warn':'soft')+'">'+(e.stale?'待复核':e.status)+'</span>'
const line=(name,value)=>'<div class="spread line"><span>'+name+'</span><span class="mono">'+value+'</span></div>'
function plot(el,rows,keys,colors){
 const g=el.getContext('2d'),W=el.width,H=el.height,values=keys.flatMap(k=>rows.map(v=>v[k])).filter(Number.isFinite)
 const lo=Math.min(...values),hi=Math.max(...values)
 g.clearRect(0,0,W,H);if(!values.length)return
 g.font='16px Consolas';g.fillStyle='#9db5b3'
 for(let i=0;i<=2;i++){const y=14+i*(H-28)/2;rect(g,74,y,W-82,1,'#355052');g.fillText(fmt(hi-i*(hi-lo)/2,3),1,y+5)}
 keys.forEach((key,j)=>{
  g.beginPath();g.strokeStyle=colors[j];g.lineWidth=2.8
  rows.forEach((v,i)=>{
   if(!Number.isFinite(v[key]))return
   const x=75+i*(W-86)/Math.max(1,rows.length-1),y=14+(H-28)*(hi-v[key])/Math.max(1e-9,hi-lo)
   g.lineTo(x,y);if(i===rows.length-1)rect(g,x-3,y-3,6,6,colors[j])
  })
  g.stroke()
 })
}
function trend(){
 const k=$('curve').value,v=w.series.at(-1)
 plot($('trend'),w.series.slice(-96),[k],['#98e4bc'])
 $('numbers').innerHTML=['鹿 '+v.deer,'狼 '+v.wolf,'树冠 '+pct(v.f),'牧草 '+pct(v.g),'耐旱型 '+pct(v.hardy),'火点 '+v.fire].map(t=>'<span>'+t+'</span>').join('')
}
$('curve').onchange=trend
function trialSummary(t){
 if(!t)return ''
 if(t.series)return doseHTML(t)
 const last=t.history.at(-1)
 return '<div class="line fine"><b>'+pretty(t.k)+'</b>　<button class="link" data-i="'+t.i+'">'+pos(t.i)+' ↗</button>　D'+t.start+'<br>'+t.edits.map(v=>pretty(v.key)+' → '+fmt(v.value)+'，半径 '+v.r).join(' / ')+
 (t.forecast!=null?'<br>次日差值预测 '+fmt(t.forecast)+'，实测 '+fmt(t.history[0].diff)+'<br>候选效应标准差 '+fmt(t.disagree)+(t.failed?' · 干预失配':''):'')+
 (last?'<br>第 '+t.history.length+' 天 B − A = '+fmt(last.diff,6)+' · '+t.cost+' 分支日':'')+'</div>'
}
let queue=[],queueDay=-100
function renderAgent(){
 const b=obs.book,p=obs.pending,last=b.papers.at(-1),e=p||last
 $('openPhi').textContent='Ψ 隐变量 · '+b.latent.length+' ↗'
 $('defs').innerHTML=b.defs.map(d=>line(d.name,renderExpr(d.ast))).join('')+'<small>可用局地量 '+obs.fieldList.join(' · ')+'</small>'
 $('summary').innerHTML=stats([[b.papers.length,'已检验'],[b.papers.filter(v=>v.status==='支持'&&!v.stale).length,'短期支持'],[b.invalid.length,'失配记录']])
 const compareOpen=$('compare')&&!$('compare').hidden
 const text=p?'<span class="label">已冻结 · 前瞻验证 '+p.steps+' / 5</span>':last?status(last):'<span class="label">准备观测</span>'
 $('active').innerHTML=e?'<div class="spread">'+text+'<small>#'+e.id+' · D'+e.day+'</small></div><h2>'+titleOf(e.k)+'</h2><p class="fine">'+e.reason+'</p><div class="rule">'+formula(e.model)+'</div>'+
 (p?'<div id="progress"><i style="width:'+(p.steps*20)+'%"></i></div><p class="fine">'+p.n+' 个建模样本，复用 '+p.used+' 条分叉读数 · '+['基础变量','邻域、滞后与折线','双变量交互'][p.level]+'</p>':'<p class="fine">前瞻 RMSE '+fmt(e.public.rmse)+' · 基线 '+fmt(e.public.base)+'</p>')+
 (e.test?trialSummary(e.test):'')+
 '<div class="spread"><small>'+e.models.length+' 个竞争模型</small><button class="link" id="rivals">比较公式 ↓</button></div><div hidden id="compare">'+[e.model,...e.models].map((m,j)=>'<div class="line fine">'+(j?'竞争 '+j+' · ':'当前 · ')+formula(m)+'<br><small>筛选 RMSE '+fmt(Math.sqrt(m.err))+' · 相对权重 '+(m.weight==null?'人工':pct(m.weight))+'</small></div>').join('')+'</div>':
 '<h2>建立观测序列</h2><p class="fine">已有 '+obs.frames.length+' 帧。启动自主科研后，研究员会从环境变化中选题并登记预测。</p>'
 if(e&&compareOpen)$('compare').hidden=false
 if(e)$('rivals').onclick=()=>$('compare').hidden=!$('compare').hidden
 if(Math.abs(w.day-queueDay)>=5||queueDay<0){queue=obs.queue||[];queueDay=obs.cacheDay??w.day}
 $('survey').textContent='D'+queueDay+' · '+obs.ids.length+' 个公开站'
 $('queue').innerHTML=queue.slice(0,9).map((v,i)=>'<div class="queue"><span class="label">0'+(i+1)+'</span><div><b>'+pretty(v.k)+'</b>　<small style="display:inline">优先度 '+fmt(v.score,2)+'</small><small>'+v.reason+(v.gap?' 推演偏差 '+fmt(v.gap,2)+'σ。':'')+(v.links?' 下游 '+v.links+' 项。':'')+'</small></div><button data-target="'+v.k+'">选题</button></div>').join('')||'<small>等待更多变化</small>'
 for(const id of ['start','manual'])$(id).disabled=!!p||obs.frames.length<10
}
function renderCell(){
 if(w.selected!==sel){$('cell').textContent='读取样方…';return}
 const a=w.a,b=w.geo,i=sel,near=w.animals.filter(v=>w.distance(v.i,i)<5),t=w.ledger
 $('cell').innerHTML='<div class="spread"><h2>'+cellName(i)+'</h2><small>样方 '+pos(i)+'</small></div>'+stats([[round(a.temp[i])+'°C','温度'],[round(a.bed[i])+' m','海拔'],[pct(w.risk(i)),'火险']])+
 ['m','humid','aquifer','s','n','organic','g','f','hardy','snow'].map((k,j)=>meter(pretty(k),a[k][i],['#83d0e8','#a2d9e3','#76ccdf','#ecacca','#ddbb81','#eab78b','#c1db76','#73cf99','#f2c578','#daeff4'][j])).join('')+
 ['pressure','vapor','flow','wetland'].map(k=>line(pretty(k),fmt(a[k][i]))).join('')+line('示踪物储量',fmt(a.dust[i],6))+line('附近动物','鹿 '+near.filter(v=>v.kind==='deer').length+'　狼 '+near.filter(v=>v.kind==='wolf').length)+
 species.map((k,j)=>'<div class="spread line"><span style="color:'+colors[j]+'">'+pretty(k)+'</span><small>'+(w.flags(i)&(1<<j)?'检出':'低于检出限')+'</small><button class="link" data-target="'+k+'">研究 →</button></div>').join('')
 $('cell').innerHTML+=['upperT','upperQ','cirrus','rockT','rockWater',...additions10,'pine','shrub','reed','fish','legume','anaerobe','algae','grazer','waterN','oxygen','herb','sedge','fungus','soilC','mineralN','meanT','subT','dayLength','speed','sediment'].map(k=>line(pretty(k),fmt(a[k][i],6))).join('')+line('床面变化 mm',b.water[i]?'海界':fmt(valueAt(i,'bedChange'),7))
 $('ledger').innerHTML=t?'<h3>最近一步溶质收支 · 全域</h3>'+line('期初 / 期末',fmt(t.before,6)+' / '+fmt(t.after,6))+line('矿源 / 衰减','+'+fmt(t.source,6)+' / −'+fmt(t.removed,6))+line('数值残差',t.residual.toExponential(2))+'<small>人工投放在下一步期初计入。水和养分采用开放边界近似。</small>':'等待第一次演化。'
}
function renderBranch(){
 const prior=obs.book.trials.findLast(v=>v.series)
 $('doseTable').innerHTML=prior?doseHTML(prior):''
 const t=branch?.receipt()||obs.last
 $('oneDay').disabled=!branch||branch.history.length>=16;$('fiveDays').disabled=!branch||branch.history.length>11
 $('trials').innerHTML=obs.book.trials.slice(-25).reverse().map(trialSummary).join('')||'还没有分叉实验。'
 $('experiment').innerHTML='<small>当前选区 '+pos(sel)+' · '+cellName(sel)+'</small>'+(t?'<div class="lead">'+(branch?'手动分叉':'最近自主实验')+trialSummary(t)+'</div>':'')
 $('duo').hidden=!branch
 if(!branch)return
 const {maps,i,k}=branch,r=branch.read()
 $('experiment').innerHTML+=stats([[fmt(r.a),'A 对照'],[fmt(r.b),'B 干预'],[fmt(r.diff),'B − A']])+'<small>左 A · 右 B　中心 15 × 15 样方的'+(globalTarget(k)?'地表水分':pretty(k))+'，亮色为高值。</small>'
 if(t.history.length)$('experiment').innerHTML+='<details><summary>逐日效应</summary><table><tr><th>日期</th><th>A</th><th>B</th><th>差值</th></tr>'+t.history.map(h=>'<tr><td>'+h.day+'</td><td>'+fmt(h.a,6)+'</td><td>'+fmt(h.b,6)+'</td><td>'+fmt(h.diff,6)+'</td></tr>').join('')+'</table></details>'
 const g=$('duo').getContext('2d'),[x,y]=w.xy(i)
 g.clearRect(0,0,480,155)
 for(const [j,u] of maps.entries())for(let v=-7;v<=7;v++)for(let d=-7;d<=7;d++){
  if(x+d<0||x+d>=w.W||y+v<0||y+v>=w.H)continue
  const p=x+d+(y+v)*w.W
  let c=u[p]
  if(k==='temp')c=(c+13)/52
  rect(g,6+j*240+(d+7)*15,2+(v+7)*10,15,10,mix([23,55,68],[164,242,151],c))
 }
 g.strokeStyle='#ffd276';g.lineWidth=2;for(let j=0;j<2;j++)g.strokeRect(111+j*240,72,15,10)
}
function renderLibrary(){
 const b=obs.book,rows=b.papers,old=$('paperId').value
 options('paperId',rows.slice().reverse().map(v=>v.id),id=>{const v=rows[id-1]?.id===id?rows[id-1]:rows.find(r=>r.id===id);return '#'+id+'　'+titleOf(v.k)+' · '+v.status})
 if(!$('follow').checked&&rows.some(v=>v.id===+old))$('paperId').value=old
 const p=selectedPaper(),g=$('network').getContext('2d')
 g.clearRect(0,0,620,196);g.font='16px sans-serif';g.textAlign='center'
 const nodes=rows.slice(-12).map((v,j)=>({v,x:57+(j%6)*101,y:40+Math.floor(j/6)*99}))
 for(const {v,x,y} of nodes)for(const id of v.deps){
  let src=nodes.find(n=>n.v.id===id);if(!src)continue
  g.beginPath();g.strokeStyle='#83b9bd';g.moveTo(src.x,src.y);g.quadraticCurveTo((src.x+x)/2,96,x,y);g.stroke()
 }
 for(const {v,x,y} of nodes){
  g.beginPath();g.arc(x,y,19,0,TAU);g.fillStyle=v.stale?'#92aaac':v.status==='支持'?'#8fe3c1':v.status==='失配'?'#fbac76':'#92aaac';g.fill()
  if(p===v){g.lineWidth=3;g.strokeStyle='#fcf8d2';g.stroke()}
  g.fillStyle='#13282b';g.fillText(v.id,x,y+5);g.fillStyle='#d7e6de';g.fillText(pretty(v.k),x,y+40)
 }
 $('network').onclick=ev=>{const a=ev.target.getBoundingClientRect(),n=nodes.find(v=>Math.hypot(v.x-ev.offsetX*620/a.width,v.y-ev.offsetY*196/a.height)<30);if(n){$('follow').checked=false;$('paperId').value=n.v.id;renderLibrary()}}
 $('retry').disabled=!p;$('errors').disabled=!p?.hold
 $('unsolved').innerHTML='<h3>未解与待复核</h3><div class="scroll">'+rows.filter(e=>e.status!=='支持'||e.stale).slice(-16).reverse().map(v=>line('#'+v.id+' '+pretty(v.k),status(v))).join('')+'</div>'
 $('curveBox').hidden=!p
 if(!p){$('paper').innerHTML='完成一轮前瞻检验后，这里会保留冻结公式和反例。';return}
 const score=(m,name)=>'<div class="fine"><b>'+name+' · '+m.n+' 条</b>'+line('RMSE / 基线',fmt(m.rmse,6)+' / '+fmt(m.base,6))+line('技能分',fmt(m.skill,3))+(m.brier!=null?line('Brier / 平衡正确率',fmt(m.brier)+' / '+(m.bal==null?'—':pct(m.bal))):'')+'</div>'
 const daily=Array.from({length:5},(_,j)=>{
  const part=p.evidence.filter(r=>r[0]===p.day+1+j)
  return {p:mean(part.map(r=>r[1])),y:mean(part.map(r=>r[2]))}
 })
 plot($('trace'),daily,['p','y'],['#8ee5c0','#ffd286'])
 const v=p.example
 $('paper').innerHTML='<div class="spread"><b>'+p.scope+' · D'+(p.day+1)+'–'+p.end+'</b>'+status(p)+'</div>'+line('证据分类',p.kind)+(p.dose?line('剂量预测误差',fmt(p.dose.error,6)):'')+'<div class="rule">'+formula(p.model)+'</div>'+(p.model.binary?'<small>输出按 0–1 截断，表示发生概率。</small>':'')+'<small>拟合资料 D'+p.first+'–'+p.day+' · 复杂度 '+p.model.cost+' · 复用 '+p.used+' 条分叉读数 · 引用 '+(p.deps.join(', ')||'无')+'</small>'+score(p.public,'未来五天')+(p.hold?score(p.hold,'东部留区'):'')+(p.ablation?line('去掉跨题引用后 RMSE',fmt(p.ablation.rmse,6)):'')+(p.previous?line('旧理论 #'+p.previous.id+' 同窗技能分',fmt(p.previous.skill,3)):'')+(p.multi!=null?line('冻结五步 RMSE',fmt(p.multi,6)):'')+
 '<div class="fine">最大公开误差 · D'+v.day+' '+(v.i!==null?pos(v.i):'')+'，预测 '+fmt(v.p,6)+'，实测 '+fmt(v.y,6)+'</div>'+trialSummary(p.test)
}
function renderScores(){
 const rows=obs.book.papers,experiments=rows.filter(v=>v.test)
 $('liveScores').innerHTML='<h3>近期研究记录 · 活跃窗口</h3>'+line('对照实验 / 分支日',obs.book.trials.length+' / '+obs.book.trials.reduce((a,t)=>a+t.cost,0))+line('次日干预效应 MAE',experiments.length?fmt(mean(experiments.map(e=>e.test.error)),6):'—')+line('跨题引用 / 扩展检验',rows.filter(e=>e.deps.length).length+' / '+rows.filter(e=>e.level>0).length)+line('已登记隐变量 / 衍生量',obs.book.latent.length+' / '+obs.book.defs.length)+line('配对反证 / 调用次数',obs.book.latent.filter(f=>f.challenge).length+' / '+obs.book.usage.calls)+line('已迁移搜索阶数',Object.keys(obs.book.methods).map(k=>pretty(k)+' '+obs.book.methods[k]).join('，')||'无')+line('可用预算',obs.budget-obs.book.spent)
}
function refresh(){
 const start=performance.now();lastDraw=start;runningLabel();requestPoint()
 $('worldName').textContent=climates[w.preset]+'　'+w.W+' × '+w.H+'　'+w.dx/1000+' km / 格　#'+w.seed
 $('date').textContent=date(w.day)
 $('weather').innerHTML='<i>'+(w.sky.rain>.65?'☂':w.sky.kind==='少云'?'☀':'☁')+'</i>'+w.sky.kind+' '+round(w.sky.temp)+'°C'
 $('tide').textContent='潮位 '+fmt(w.sky.tide,3)+' m'+'　风 '+('→↘↓↙←↖↑↗'[(round(Math.atan2(w.sky.south,w.sky.wind)*4/Math.PI)+8)%8])
 $('undo').disabled=!perf9.checkpoints
 if(w.selected===sel)updateArchive();updateEarth();draw();mapLegend($('layer').value);trend();showAtlas10();if(tab===14)renderLiveNest10()
 const pane=$(['scientist','sample','lab','library','bench','latent','twin','system','exchanges','methods','food','performance9','science10','protect10','cross10'][tab])
 const opened=[...pane.querySelectorAll('details')].map(d=>d.open)
 const redraw=[renderAgent,renderCell,renderBranch,renderLibrary,renderScores,renderLatent,renderTwin,renderSystem,renderExchange,renderMethods,renderFood,renderPerf,renderTimeline,showHealth,renderCross][tab]
 const stamp=[tab,obs.book.papers.at(-1)?.id,obs.book.spent,phi,sel,obs.book.paths.length,flowView].join('/')
 if(![3,5,7,9].includes(tab)||lastPanes.get(tab)!==stamp){redraw();lastPanes.set(tab,stamp);[...pane.querySelectorAll('details')].forEach((d,i)=>{if(opened[i])d.open=true})}
 $('resources').textContent='已用 '+obs.book.spent+' · '+freeLabel()
 const logs=[...w.events,...obs.book.notes,...obs.book.papers.slice(-40).map(e=>({day:e.end,text:'#'+e.id+' '+pretty(e.k)+' · '+e.status+'　技能分 '+fmt(e.public.skill,3),id:e.id}))]
 $('events').innerHTML=logs.sort((a,b)=>b.day-a.day).slice(0,38).map(v=>'<div class="entry"><time>D'+v.day+'</time><span>'+(v.text||v.reason)+'</span>'+(v.i!=null?'<button data-i="'+v.i+'">'+pos(v.i)+' ↗</button>':v.id?'<button data-id="'+v.id+'">证据 →</button>':'')+'</div>').join('')||'<small>等待首轮观测。</small>'
 perf9.refresh=performance.now()-start
}
function switchTab(j){
 tab=j;[...$('tabs').children].forEach((v,i)=>{v.classList.toggle('on',j===i);$(['scientist','sample','lab','library','bench','latent','twin','system','exchanges','methods','food','performance9','science10','protect10','cross10'][i]).hidden=j!==i})

 refresh()
}
;[...$('tabs').children].forEach((v,i)=>v.onclick=()=>switchTab(i))


function selectCell(i){
 sel=i
 if(tool){
  if(w.limited||w.geo.water[i]){say('请使用理想模式下的陆地样点');return}
  pause();textureKey=null
  safely(()=>command9('edit',{i,key:keyNames[tool],radius:tool===6?0:1}))
 }
 if(tab<=1)switchTab(1);else refresh()
}
let studyWait10=''
function setRun10(mode){
 clearTimeout(timer);timer=null;runToken++;runMode=mode;studyWait10=''
 const nature=['play','both','round'].includes(mode),science=['auto','both','round'].includes(mode)
 $('play').textContent=nature?'Ⅱ 暂停演化':'▶ 演化'
 $('auto').textContent=science?'Ⅱ 暂停科研':'◎ 自主科研'
 $('play').setAttribute('aria-pressed',nature);$('auto').setAttribute('aria-pressed',science)
 $('round').textContent=mode==='round'?'停止本轮':'研究一轮'
 runningLabel()
}
function pause(){verifying=false;stopAt=0;setRun10('')}
async function loop(token){
 if(!runMode||token!==runToken)return
 if(stepping){timer=setTimeout(()=>loop(token),30);return}
 stepping=true
 try{
  const mode=runMode
  const r=await command9(mode==='auto'?'think':'step',{auto:mode!=='play'})
  if(token!==runToken)return
  if(r?.wait){studyWait10=r.wait;return}
  if((mode==='round'&&!obs.pending&&!perf9.fit&&obs.frames.length>10)||(stopAt&&w.day>=stopAt)||(mode!=='auto'&&+$('until').value>0&&w.day>=+$('until').value)){
   if(verifying)preview=0
   pause();refresh();return
  }
  timer=setTimeout(()=>loop(token),mode==='round'?30:mode==='auto'?250:+$('speed').value)
 }catch(e){if(token===runToken){pause();say('计算中断 · '+e.message)}}
 finally{stepping=false;runningLabel()}
}
function run(k){
 const nature=['play','both','round'].includes(runMode),science=['auto','both','round'].includes(runMode)
 const n=k==='play'?!nature:nature,s=k==='auto'?!science:science
 stopAt=0;verifying=false
 setRun10(k==='round'?(runMode==='round'?'':'round'):n?(s?'both':'play'):s?'auto':'')
 perf9.window=[];perf9.previous=null
 if(runMode)loop(runToken)
}
$('halt10').onclick=pause
$('cancelFit10').onclick=()=>safely(()=>command9('discard'))
for(const id of ['play','auto','round'])$(id).onclick=()=>run(id)
$('tick').onclick=()=>safely(async()=>{if(stepping||['play','round','both'].includes(runMode))return;await command9('step',{auto:runMode==='auto'});if(runMode==='auto'&&studyWait10){studyWait10='';loop(runToken)}})
$('undo').onclick=()=>{pause();safely(()=>command9('undo'))}
function factors(){
 const k=$('target').value
 options('factor',globalTarget(k)?['day','tide','deer','wolf','m','g','f','humid','fire']:obs.fieldList,pretty)
 $('factor').value=k
}
$('target').onchange=factors
function register(manual){
 safely(async()=>{
  const k=$('target').value

  const e=manual?await toolCall('register_hypothesis',{k,factor:$('factor').value,slope:+$('slope').value,intercept:+$('intercept').value}):await toolCall('plan_research',{k})
  say('已登记 #'+e.id+'。推进 5 天或点「研究一轮」检验。');refresh()
 })
}
$('start').onclick=()=>register(false);$('manual').onclick=()=>register(true)
$('paperId').onchange=()=>{$('follow').checked=false;renderLibrary();if($('layer').value==='errors'){$('layer').value=selectedPaper().hold?'errors':'earth';refresh()}}
$('retry').onclick=()=>{const p=selectedPaper();$('target').value=p.k;factors();switchTab(0);if(!obs.pending)register(false);else say('已选题，请先完成当前验证。')}
$('errors').onclick=()=>{$('layer').value='errors';camera(1);refresh()}
$('branchHere').onclick=()=>switchTab(2)

$('follow').onchange=renderLibrary
$('fork').onclick=()=>safely(async()=>{
 const value=+$('dose').value
 check(!w.geo.water[sel]&&!w.limited&&value>=0&&value<=1&&$('dose').value!=='','请选择理想模式陆地样本和 0–1 的数值')
 await command9('fork',{i:sel,k:$('response').value,key:$('action').value,radius:+$('radius').value,value})
})
function advanceLab(days){safely(()=>command9('advance',{days}))}
$('oneDay').onclick=()=>advanceLab(1);$('fiveDays').onclick=()=>advanceLab(5)
document.addEventListener('click',ev=>{
 const d=ev.target.dataset
 if(!d)return
 if('i'in d){focusCell(+d.i)}
 if('id'in d){$('follow').checked=false;switchTab(3);$('paperId').value=d.id;renderLibrary()}
 if('target'in d){
  $('target').value=d.target;factors();switchTab(0)
  say('已选 '+pretty(d.target)+(obs.pending?'。本轮结束后可登记。':'。点击「登记课题」开始。'))
 }
})
function download(name,content,type='application/json'){
 const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('csv').onclick=()=>{const keys=Object.keys(w.series[0]);download('world-'+w.seed+'.csv',[keys.join(','),...w.series.map(r=>keys.map(k=>r[k]).join(','))].join('\n'),'text/csv')}

$('export').onclick=()=>safely(async()=>download('science-'+w.seed+'-'+w.day+'.json',await command9('export')))
$('batchOut').onclick=()=>batch.length?download('paired-evaluation.json',JSON.stringify({strategies,suites,batch})):say('请先运行对照')
function renderBatch(){
 const results=aggregate(batch)
 $('results').innerHTML='<p class="fine">每列为独立 240 点的 RMSE，显示跨种子均值 ± 标准误。此处使用可控的数值响应台，测量建模和取样能力。</p>'+
 '<table><thead><tr><th>检验</th>'+results.map(v=>'<th>'+v.name.replace(' · ','<br>')+'</th>').join('')+'</tr></thead><tbody>'+
 suites.map((v,j)=>'<tr><td>'+v+'</td>'+results.map(r=>'<td>'+fmt(r.metrics[j].m)+'<br><small>± '+fmt(r.metrics[j].se)+'</small></td>').join('')+'</tr>').join('')+
 '</tbody></table><small>换参数时冻结公式。隐藏驱动额外引入不可见的随机相位。对照结果不代表整套智能体的水平。</small>'
}
$('batch').onclick=async()=>{
 if(running){running=false;return}

 const n=+$('reps').value,budget=+$('budget').value
 if(!inRange(n,2,40)){say('种子数应为 2–40 的整数。');return}
 running=true;batch=[]
 for(let i=0;i<n&&running;i++){
  for(let j=0;j<3;j++)batch.push(await auxiliary('batch',[81001+i,j,budget]))
  renderBatch();$('batch').textContent='停止 '+(i+1)+' / '+n
  await new Promise(resolve=>setTimeout(resolve,16))
 }
 running=false;$('batch').textContent='运行批量对照'
}

$('save').onclick=()=>safely(async()=>{
 if(confirm('写入 V10 手动存档位？三代自动备份将保留。'))say('已保存 · D'+await command9('save',{sel}))
})
function restore9(legacy){
 if(!confirm('恢复'+(legacy?' V'+legacy+' ':' V10 最新有效 ')+'存档将替换当前进度，继续？'))return
 pause();epoch++
 safely(async()=>{await command9('load',{legacy});say('已恢复 · D'+w.day+(perf9.health.fallback?.length?' · 已跳过损坏版本':''))})
}
$('load').onclick=()=>restore9(false);$('import8').onclick=()=>restore9(8)
$('apply').onclick=()=>safely(async()=>{
 const settings=readCredit('live')
 await command9('credit',{settings,bonus:settings.initial,threads:+$('threads').value})
 say('经费与并行设置已更新 · D'+w.day)
 if(runMode==='auto'&&studyWait10){studyWait10='';loop(runToken)}
})
$('netVersion').onchange=renderExchange;$('methodVersion').onchange=renderMethods
$('meterBtn').onclick=$('costBtn').onclick=()=>switchTab(11)
$('groupTest').onclick=()=>safely(()=>toolCall('group_test'))
$('blindTest').onclick=()=>safely(()=>toolCall('blind_test'))
$('runFood').onclick=()=>safely(()=>toolCall('food_test'))
$('runPath').onclick=()=>safely(()=>toolCall('research_paths',{i:sel}))
function setup(){
 archiveFrame=-1;$('unitNote').textContent='';$('pulseOutput').innerHTML=''
 phi=preview=0;verifying=false
 highlight10.clear();pause();branch=null;undo=[];siteIndex=-1;queueDay=-1;chooseTool(0)
 view={z:1,x:0,y:0};canvas.height=canvas.width*w.H/w.W
 highlight10.clear();$('layer').value='earth';$('paperId').innerHTML='';$('target').value='tide';factors()
 switchTab(0)
}

function start(config,warm,methods={}){
 pause();epoch++
 const previous=host,worker=new Worker(url9),dlg=$('startup')
 for(const v of waiting.values())v.reject(Error('上个世界的操作已取消'))
 waiting.clear();host=worker;listen(worker)
 $('cancelStart').hidden=!previous;dlg.showModal()
 function cancel(){
  if(!previous)return
  terminate9(worker);host=previous;waiting.clear();dlg.close()
 }
 dlg.oncancel=e=>{e.preventDefault();cancel()};$('cancelStart').onclick=cancel
 command9('init',{url:url9,config,warm,methods,threads:+$('threads').value}).then(()=>{
  terminate9(previous);dlg.close()
 }).catch(e=>{if(host!==worker)return;dlg.close();say(e.message);console.error(e);cancel()})
}
$('configure').onclick=()=>{for(const k of ['seed','size','dx','preset','mode','instrument','sub','limited','adaptiveFlow','diverse','nest'])$(k).value=+w[k];$('settings').showModal()}
$('dice').onclick=()=>$('seed').value=crypto.getRandomValues(new Uint32Array(1))[0]
$('cancel').onclick=()=>$('settings').close()
$('new').onclick=()=>{
 if(!$('seed').value||!$('seed').checkValidity()){say('请输入有效种子');return}
 const config={resources:readCredit('new'),prior:+$('carry').value?obs.book.procedures:[],spin:+$('spin').value};for(const k of ['seed','size','dx','preset','mode','instrument','sub','limited','adaptiveFlow','diverse','nest'])config[k]=+$(k).value
 $('settings').close();safely(()=>start(config,+$('warm').value,+$('carry').value?transfer(obs.book):{}))
}
$('help').onclick=()=>{$('manualGuide').open=true;$('manualGuide').scrollIntoView({behavior:'smooth'})}
initLab();initArchive();initExchange()
initConsole10()
registerAtlas10()
start({seed:42,size:0,preset:0,mode:1,diverse:true,nest:4},36)
