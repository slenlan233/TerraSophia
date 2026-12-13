'use strict'
// DOM-light package wiring check. Visual and IndexedDB behavior require a real browser.
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync('grid_scientist_v8.html','utf8')
const script=html.split('<script>')[1].split('</script>')[0]
const payload=[]
const self={postMessage:v=>payload.push(structuredClone(v))}
new Function('self',script.split('// END SCIENCE ENGINE')[0]+'\n})();')(self)
self.onmessage({data:{config:{size:0,spin:9},warm:12,methods:{}}})
assert.equal(payload.at(-1).data.day,21)
assert.equal(payload.at(-1).data.science.frames[0].day,9)
const noop=()=>{}, ctx=new Proxy({}, {get:(obj,key)=>obj[key]||noop})
const element=()=>({value:'',style:{},children:[],classList:{toggle:noop},getContext:()=>ctx,width:1280,height:960})
const dom=Object.fromEntries([...html.matchAll(/\sid="([^"]+)"/g)].map(m=>[m[1],element()]))
dom.tabs.children=Array.from({length:9},element)
dom.curve.value='m'
const document={getElementById:k=>dom[k]||(dom[k]=element()),addEventListener:noop}
new Function('document',script)(document)
assert.match(dom.worldName.textContent,/64/)
assert.match(dom.active.innerHTML,/冻结/)
dom.openPhi.onclick()
assert.match(dom.evidence.innerHTML,/留点/)
dom.openSystem.onclick();assert.match(dom.mechanisms.innerHTML,/封闭土柱/)
for(const k of ['earth','sky','classes','leaf','ground','pool','flow','wind','phi']){dom.layer.value=k;dom.layer.onchange()}
dom.focusBalance.onclick();assert.match(dom.cycleAudit.innerHTML,/收支漂移/);dom.openTwin.onclick()
assert.equal(dom.duality.hidden,false)
dom.tick.onclick()
assert.match(dom.validation.innerHTML,/RMSE/)
dom.undo.onclick()
assert.equal(dom.truthDate.textContent,'+0 天')
for(const v of dom.tabs.children)v.onclick()
console.log('Package startup, 9 tabs, field audit, one day, rewind OK')
