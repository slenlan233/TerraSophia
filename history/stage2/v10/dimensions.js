'use strict'
// [mass, length, time, temperature]. Affine temperatures cannot silently enter products.
const measureUnits={
 one:[0,0,0,0,1],m:[0,1,0,0,1],mm:[0,1,0,0,.001],cm:[0,1,0,0,.01],km:[0,1,0,0,1000],
 s:[0,0,1,0,1],d:[0,0,1,0,86400],K:[0,0,0,1,1],degC:[0,0,0,1,1,273.15],deltaK:[0,0,0,1,1],
 kg:[1,0,0,0,1],g:[1,0,0,0,.001],hPa:[1,-1,-2,0,100],Pa:[1,-1,-2,0,1],
 'm/s':[0,1,-1,0,1],'mm/d':[0,1,-1,0,.001/86400],'MJ/m2/d':[1,0,-3,0,1e6/86400],
 'kg/m2':[1,-2,0,0,1],'m2/s':[0,2,-1,0,1]
}
const unitMap={day:'d',temp:'degC',air:'degC',pressure:'hPa',light:'MJ/m2/d',tide:'m',rain:'mm/d',wind:'m/s',evap:'mm/d',drain:'mm/d',pool:'mm',soil:'mm',q:'mm',deep:'mm',ground:'mm',ice:'mm',cloud:'mm'}
const dimEq=(a,b)=>a.every((v,i)=>v===b[i])
function measureDim(u){
 check(Object.hasOwn(measureUnits,u),'未知单位')
 const d=measureUnits[u]
 return {v:d.slice(0,4),scale:d[4],affine:u==='degC'}
}
function convertUnit(x,from,to){
 const a=measureDim(from),b=measureDim(to)
 check(dimEq(a.v,b.v)&&(![from,to].includes('deltaK')||from===to),'不能换算')
 return (x*a.scale+(measureUnits[from][5]||0)-(measureUnits[to][5]||0))/b.scale
}
function dimension(t,defs={}){
 const parse=x=>{
  if(typeof x==='number')return measureDim('one')
  if(typeof x==='string'){
   const key=x.replace(/^(lag_|nb_)/,'')
   if(Object.hasOwn(defs,key))return defs[key]
   return measureDim(Object.hasOwn(unitMap,key)?unitMap[key]:'one')
  }
  const [op,l,r,h]=x,a=parse(l),b=r===undefined?measureDim('one'):parse(r)
  const same=dimEq(a.v,b.v)&&a.scale===b.scale
  const pure=d=>d.v.every(v=>v===0)&&d.scale===1
  if(op==='gain'){
   check(typeof l==='number'&&typeof h==='string'&&!b.affine&&!parse(h).affine,'增益需声明单位，摄氏温标须先作差')
   return {...parse(h),affine:false}
  }
  if(op==='if'){
   const c=parse(h)
   check(pure(a)&&dimEq(b.v,c.v)&&b.scale===c.scale&&b.affine===c.affine,'条件分支单位不同');return b
  }
  if(op==='mul'||op==='div'){
   check(!a.affine&&!b.affine,'摄氏温标应先作差或换算')
   const s=op==='mul'?1:-1
   return {v:a.v.map((v,j)=>v+s*b.v[j]),scale:a.scale*b.scale**s,affine:false}
  }
  if(op==='sqrt'){check(!a.affine);return {v:a.v.map(x=>x/2),scale:Math.sqrt(a.scale),affine:false}}
  if(['abs','neg'].includes(op)){check(!a.affine);return a}
  if(['and','or','sin','cos','log1p'].includes(op)){check(pure(a)&&pure(b),'需要无量纲量');return measureDim('one')}
  check(same,'相加或比较需同量纲且同单位')
  if(op==='gt'||op==='max'||op==='min'){check(a.affine===b.affine);return op==='gt'?measureDim('one'):a}
  check(op==='sub'?a.affine||!b.affine:op==='add'&&!(a.affine&&b.affine),'仿射温标不匹配')
  return {...a,affine:a.affine!==b.affine}
 }
 return parse(t)
}
function checkEquation(ast,k,defs){
 const table={}
 for(const d of defs)table[d.name]=dimension(d.ast,table)
 const a=dimension(ast,table),b=dimension(k,table)
 check(dimEq(a.v,b.v)&&a.scale===b.scale&&a.affine===b.affine,'输出单位与目标不符')
 return a
}
