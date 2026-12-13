'use strict'
// Self-contained Wasm encoder for one fixed numerical kernel. No user bytecode, compiler or network.
function diffusionCode(simd){
 const leb=n=>n<128?[n]:[(n&127)|128,...leb(n>>>7)]
 const sec=(k,b)=>[k,...leb(b.length),...b],get=i=>[32,i]
 const load=i=>[...get(0),...(simd?[253,0]:[43]),3,i]
 const op=k=>simd?[253,...leb(240+k)]:[160+k]
 const inc=i=>[...get(i),65,simd?16:8,106,33,i]
 // (srcBase, dstFirst, byteEnd, alpha) -> void, with one ghost cell on each side.
 // dst = centre + ((left + right) - (centre + centre))*alpha
 const body=[0,3,64,...get(1),...load(8),...load(0),...load(16),...op(0),...load(8),...load(8),...op(0),...op(1),
  ...get(3),...(simd?[253,20]:[]),...op(2),...op(0),...(simd?[253,11]:[57]),3,0,
  ...inc(0),...inc(1),...get(0),...get(2),73,13,0,11,11]
 return Uint8Array.from([0,97,115,109,1,0,0,0,...sec(1,[1,96,4,127,127,127,124,0]),
  ...sec(2,[1,1,101,1,109,2,0,1]),...sec(3,[1,0]),...sec(7,[1,1,102,0,0]),...sec(10,[1,...leb(body.length),...body])])
}
function cpuDiffusion(initial,steps,mode){
 const n=initial.length,wasm=mode.startsWith('wasm'),scalar=mode==='js32',T=scalar?Float32Array:Float64Array
 check(n>=8&&n<=131072&&n%2===0&&steps>0&&steps<=512)
 const pages=Math.ceil((n+2)*16/65536),t0=performance.now()
 const m=wasm?new WebAssembly.Memory({initial:pages,maximum:pages}):null
 const f=wasm?new WebAssembly.Instance(new WebAssembly.Module(diffusionCode(mode==='wasm2')),{e:{m}}).exports.f:null
 const data=m?.buffer||new ArrayBuffer(2*(n+2)*T.BYTES_PER_ELEMENT)
 let a=new T(data,0,n+2),b=new T(data,a.byteLength,n+2)
 a.set(initial,1)
 const start=performance.now(),r=Math.fround
 for(let t=0;t<steps;t++){
  a[0]=a[n];a[n+1]=a[1]
  if(f)f(a.byteOffset,b.byteOffset+8,a.byteOffset+n*8,.125)
  else if(scalar)for(let i=1;i<=n;i++)b[i]=r(a[i]+r(r(r(a[i-1]+a[i+1])-r(a[i]+a[i]))*.125))
  else for(let i=1;i<=n;i++)b[i]=a[i]+((a[i-1]+a[i+1])-(a[i]+a[i]))*.125
  ;[a,b]=[b,a]
 }
 return {value:a.slice(1,n+1),compute:performance.now()-start,init:start-t0}
}
async function gpuDiffusion(input,steps){
 check(input.length<=131072&&steps<=512&&steps>0&&input.length>=8)
 check(globalThis.navigator?.gpu,'此环境未提供 WebGPU')
 const start=performance.now(),adapter=await navigator.gpu.requestAdapter({powerPreference:'low-power'})
 check(adapter,'没有可用的 WebGPU 适配器')
 const device=await adapter.requestDevice(),size=input.length*4,buffers=[]
 const make=usage=>{const b=device.createBuffer({size,usage});buffers.push(b);return b}
 try{
  const a=make(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST)
  const b=make(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const output=make(GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
  const code=`@group(0) @binding(0) var<storage,read> src:array<f32>;
  @group(0) @binding(1) var<storage,read_write> dst:array<f32>;
  @compute @workgroup_size(64) fn advance(@builtin(global_invocation_id) gid:vec3<u32>){
    let n=arrayLength(&src);
    let i=gid.x;
    if(i>=n){return;}
    let x=src[i];
    dst[i]=x+((src[(i+n-1u)%n]+src[(i+1u)%n])-(x+x))*0.125;
  }`
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code}),entryPoint:'advance'}})
  const groups=[[a,b],[b,a]].map(pair=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:pair.map((buffer,binding)=>({binding,resource:{buffer}}))}))
  device.queue.writeBuffer(a,0,Float32Array.from(input));await device.queue.onSubmittedWorkDone()
  const ready=performance.now(),enc=device.createCommandEncoder(),pass=enc.beginComputePass()
  pass.setPipeline(pipeline)
  for(let i=0;i<steps;i++){pass.setBindGroup(0,groups[i%2]);pass.dispatchWorkgroups(Math.ceil(input.length/64))}
  pass.end();device.queue.submit([enc.finish()]);await device.queue.onSubmittedWorkDone()
  const end=performance.now(),download=device.createCommandEncoder()
  download.copyBufferToBuffer(steps%2?b:a,0,output,0,size);device.queue.submit([download.finish()])
  await output.mapAsync(GPUMapMode.READ)
  const value=new Float32Array(output.getMappedRange().slice(0));output.unmap()
  return {value,compute:end-ready,init:ready-start,read:performance.now()-end,adapter:adapter.info?.description||adapter.info?.architecture||'未披露'}
 }finally{for(const b of buffers)b.destroy();device.destroy()}
}
async function computeTest10(){
 const n=65536,initial=Float64Array.from({length:n},(_,i)=>1.2+.51*Math.sin(i*126*Math.PI/n)+.17*Math.cos(i*7308*Math.PI/n))
 const rows=[]
 for(const steps of [1,128]){
  const ref=cpuDiffusion(initial,steps,'js64').value
  for(const mode of ['js64','wasm1','wasm2','js32','gpu32']){
   try{
    const cpu=mode!=='gpu32',samples=[]
    let r
    if(cpu)cpuDiffusion(initial,2,mode)
    for(let rep=0;rep<(cpu?3:1);rep++){
     r=cpu?cpuDiffusion(initial,steps,mode):await gpuDiffusion(initial,steps)
     samples.push(r.compute)
    }
    const {value,init,read,adapter}=r
    let max=0,drift=0,min=Infinity
    for(let i=0;i<n;i++){
     min=Math.min(min,value[i]);max=Math.max(max,Math.abs(value[i]-ref[i]))
     drift+=value[i]-initial[i]
    }
    check(Number.isFinite(max),'数值发散')
    rows.push({mode,steps,ms:samples.slice().sort((a,b)=>a-b)[samples.length>>1],samples,init,read,adapter,max,min,drift:drift/n})
   }catch(e){rows.push({mode,steps,error:e.message})}
  }
 }
 return {n,alpha:.125,rows}
}
