const assert = require('node:assert/strict');
const fs = require('fs');
const { chromium } = require('playwright');
(async function(){
const b = await chromium.launch({args:['--no-sandbox']});
try {
const p = await b.newPage({viewport:{width:390,height:330}});
const js=[...fs.readFileSync('SKVision/Browser.swift','utf8').matchAll(/let source = """([\s\S]+?)"""/g)].map(x=>x[1]);
assert.equal(js.length,2);
await p.setContent('<body style="margin:0"><a href="https://example.org/clip"><span style="display:block;height:50px">Follow</span></a><button>ignore</button></body>');
const run=(i,x=0,y=0)=>p.evaluate(([src,x,y])=>new (Object.getPrototypeOf(async function(){}).constructor)('x','y',src)(x,y),[js[i],x,y]);
assert.equal(await run(1,.1,.09),'https://example.org/clip');
assert.equal(await run(1,.1,.18),null);
assert.equal(await run(0),false);
await p.setContent('<video id="small" width="25" height="20"></video><video id="big" width="210" height="140"></video>');
await p.evaluate(()=>{for(const v of document.querySelectorAll("video")) {v.play=async()=>window.started=v.id;v.pause=()=>window.stopped=v.id;}});
assert.equal(await run(0),true);assert.equal(await p.evaluate(()=>window.started),'big');
await p.evaluate(()=>Object.defineProperty(document.getElementById('big'),'paused',{value:false}));
assert.equal(await run(0),true);assert.equal(await p.evaluate(()=>window.stopped),'big');
console.log('PASS: Browser link hit test, ignored button, missing and largest inline video, mocked play and pause');
}finally{await b.close()}
})();
