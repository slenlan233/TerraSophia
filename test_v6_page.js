'use strict'
// DOM-light package wiring check. Visual and IndexedDB behavior require a real browser.
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync('grid_scientist_v6.html','utf8')
const script=html.split('<script>')[1].split('</script>')[0]
const noop=()=>{}, ctx=new Proxy({}, {get:(obj,key)=>obj[key]||noop})
const element=()=>({value:'',style:{},children:[],classList:{toggle:noop},getContext:()=>ctx,width:1280,height:960})
const dom=Object.fromEntries([...html.matchAll(/\sid="([^"]+)"/g)].map(m=>[m[1],element()]))
dom.tabs.children=Array.from({length:7},element)
dom.curve.value='m'
const document={getElementById:k=>dom[k]||(dom[k]=element()),addEventListener:noop}
new Function('document',script)(document)
assert.match(dom.worldName.textContent,/128/)
assert.match(dom.active.innerHTML,/冻结/)
dom.openPhi.onclick()
assert.match(dom.evidence.innerHTML,/留点/)
dom.openTwin.onclick()
assert.equal(dom.duality.hidden,false)
dom.tick.onclick()
assert.match(dom.validation.innerHTML,/RMSE/)
dom.undo.onclick()
assert.equal(dom.truthDate.textContent,'+0 天')
for(const v of dom.tabs.children)v.onclick()
console.log('Package startup, 7 tabs, field audit, one day, rewind OK')
