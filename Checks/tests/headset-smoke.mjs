// Run with Node 22+ and CHROME_PATH pointing to a Chrome/Chromium executable.
// Test-only inspection is injected into the loopback server's copy of app.js.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {jarvisCommand} from '../voice.js';
assert.equal(jarvisCommand('Hey Jarvis, calibrate it!',0,10).command,'calibrate');
const wake=jarvisCommand('Hey Jarvis',0,10).awakeUntil;
assert.equal(jarvisCommand('zoom in',wake,100).command,'larger');
assert.equal(jarvisCommand('exit vr',wake,7000).command,null);
assert.equal(jarvisCommand('calibrate it',0,10).command,null);
assert.equal(jarvisCommand('Hey Jarvis, open YouTube and place in front of me').command,'youtube');
assert.equal(jarvisCommand('Hey Jarvis, open the browser and put it in front of me').command,'browser');
const root=fileURLToPath(new URL('../',import.meta.url));
const profile=await mkdtemp(path.join(tmpdir(),'skv-smoke-'));
const chrome=process.env.CHROME_PATH || (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/chromium');
const hook=`
window.probe={
 testHold(){
  inputMode='combined';selectionMode='pointHold';gameReady=0;
  const goal=immersiveGame.hoop;immersiveGame.root.updateMatrixWorld();
  const pos=goal.getWorldPosition(new THREE.Vector3()).project(camera);
  const tx=(1+pos.x)*W/2,ty=(1-pos.y)*H/2;
  const aim=(x,y,n)=>{for(let i=0;i<n;i++){window.probe.handAt(x,y);gameFrame(.045,null,performance.now())}};
  aim(tx,ty,22);const first=!!immersiveGame.shot;
  aim(tx,ty,49);const after=immersiveGame.score,held=!!immersiveGame.shot;
  aim(W*.86,H*.6,8);aim(tx,ty,24);
  const again=!!immersiveGame.shot;
  window.probe.loseHand();selectMethod('double');return {first,after,held,again};
 },
 tilt(){camera.rotation.set(-.55,.48,0,'YXZ');camera.updateMatrixWorld()},
 get pitch(){return fwd().y},
 get aligned(){return environments.roots.get(world)?.rotation.y},
 testWheel(){
   selectMethod('pointHold');gameRelease=0;let t=performance.now();
   const sample=angle=>{
     res={landmarks:angle===null?[]:[-1,1].map(k=>Array.from({length:21},()=>({x:.5+k*.16,y:.5+k*angle})))};
     t+=50;lastGood=t;wheelTracking(t);gameFrame(.05,null,t);
   };
   for(let i=0;i<10;i++)sample(0);
   for(let i=0;i<12;i++)sample(.16);
   const right=immersiveGame.steer,locked=wheel.locked;
   for(let i=0;i<12;i++)sample(-.16);
   const left=immersiveGame.steer;t+=450;sample(null);
   const paused=immersiveGame.paused;selectMethod('double');acts.immersivePause();
   return {right,left,paused,locked};
 },
 get active(){return active},get resident(){return environments.photo},get gameInput(){return {pointer:!!gameTouch,aim:immersiveGame.aim,steer:immersiveGame.steer,shot:!!immersiveGame.shot,hidden:dock.element.hidden}},get screen(){return [W,H]},get vr(){return vr},get world(){return world},get mode(){return mode},get immersiveId(){return immersiveGame.id},get immersiveScore(){return immersiveGame.score},get immersiveRoot(){return !!immersiveGame.root},
 get title(){return titles.get(lastWindow)},get id(){return arcade.id},get score(){return arcade.score},
 get frame(){return prev},get cameraActive(){return !!cam.srcObject?.active},get fps(){return fps},get code(){return $('#castCode').value},
 get keyboard(){return !kb.element.hidden},get address(){return remoteAddr.value},get queued(){return queuedURL},
 get hub(){return q(hub,'h2').textContent},get method(){return selectionMode},get moving(){return !!moveState},get dwellProgress(){return pointHold.progress},get progressVisible(){return headset?.progressRing.visible},get windowState(){headset.sync();const sf=headset.surfaces.find(s=>s.panel===ps);return {pos:ps.position.toArray(),zoom:ps.userData.viewZoom||1,width:sf.mesh.scale.x,hidden:ps.element.hidden,min:!!ps.userData.minimised,max:!!ps.userData.maxPrev}},get airStatus(){return {method:selectionMode,first:airGate.first?.aim?.button?.dataset.act,pressed:!!airGate.press}},get tapDebug(){return {target:tapSelector.target?.dataset?.act,at:tapSelector.at,now:performance.now(),touch:touchState?.hit?.button?.dataset.act}},get hubVisible(){return !hub.element.hidden},get objects(){return objects.length},get count(){return panels.filter(p=>p!==hub&&p!==dock&&!p.element.hidden).length},get optics(){return {...settings}},get state(){return remote.kind},
 invoke:(a,d={})=>acts[a]({dataset:d,closest:()=>null}),
 addObjects:()=>{addObject();addObject()},
 aimAt:act=>{headset.sync();const sf=headset.surfaces.find(s=>s.mesh.visible&&s.regions.some(r=>r.el.dataset.act===act));const r=sf.regions.find(r=>r.el.dataset.act===act);camera.lookAt(sf.mesh.localToWorld(new THREE.Vector3((r.x+r.w/2)/sf.width-.5,.5-(r.y+r.h/2)/sf.height,0)));camera.updateMatrixWorld();for(let i=0;i<24;i++)gaze(.1)},
 chooseMethod:selectMethod,
 handFrame:(act,closed)=>{
  headset.sync();const sf=headset.surfaces.find(s=>s.mesh.visible&&s.regions.some(r=>r.el.dataset.act===act));
  if(!sf)throw Error('No visible target '+act);
  const r=sf.regions.find(r=>r.el.dataset.act===act);
  const v=sf.mesh.localToWorld(new THREE.Vector3((r.x+r.w/2)/sf.width-.5,.5-(r.y+r.h/2)/sf.height,0)).project(camera);
  const x=(v.x+1)*W/2,y=(1-v.y)*H/2;return window.probe.handAt(x,y,closed);
 },
 handAt:(x,y,closed=false)=>{
  const rect=cameraRect(W,H,cam.videoWidth||W,cam.videoHeight||H,settings);
  const screen=Array.from({length:21},()=>[x+18,y+48]);screen[0]=[x+12,y+86];screen[9]=[x+12,y+36];
  screen[5]=[x,y+45];screen[6]=[x,y+28];screen[7]=[x,y+15];screen[8]=[x,y+(closed?28:0)];
  screen[4]=selectionMode==='pinchDouble'&&closed?[x+3,y+28]:[x-25,y+28];
  for(const [t,j] of [[12,10],[16,14],[20,18]]){screen[j]=[x+18,y+45];screen[t]=[x+18,y+62]}
  const landmarks=screen.map(([px,py])=>({x:(px-rect.x)/rect.width,y:(py-rect.y)/rect.height,z:0}));
  const world=Array.from({length:21},()=>({x:0,y:0,z:0}));world[5]={x:0,y:0,z:0};world[6]={x:0,y:1,z:0};world[7]={x:0,y:2,z:0};world[8]=closed?{x:0,y:2,z:1}:{x:0,y:3,z:0};
  lastGood=Math.max(lastGood+45,performance.now());res={landmarks:[landmarks],worldLandmarks:[world],handednesses:[[{categoryName:'Left'}]]};handle(.05);gaze(.05);
 },
 loseHand:()=>{res=null;handle(.05)},
 loseDuringMove:()=>{res=null;handle(.05);if(moveState)moveState.lastSeen=performance.now()-1600;gaze(.05)},
 selectGame:id=>startArcade(id), selectEnv:id=>acts.envSelect({dataset:{id}}),
 enterURL:v=>{remoteAddr.value=v;remoteNavigate(v)}, setInput:()=>{inputMode='combined';resetInput()},
 setGame:(x,y)=>{arcade.move(x,y);arcade.click(x,y)},
 tickGame:n=>{for(let i=0;i<n;i++)arcade.update(.05);return {score:arcade.score,lives:arcade.lives}},
 pixels:()=>{headset.sync();headset.render(W,H,0,false,1,()=>{});const c=gl.getContext(),w=c.drawingBufferWidth,h=c.drawingBufferHeight;const b=new Uint8Array(w*h*4);c.readPixels(0,0,w,h,c.RGBA,c.UNSIGNED_BYTE,b);let left=0,right=0,diff=0;for(let y=0;y<h;y+=4)for(let x=0;x<w/2;x+=4){left+=b[(y*w+x)*4];right+=b[(y*w+x+Math.floor(w/2))*4];diff+=Math.abs(b[(y*w+x)*4]-b[(y*w+x+Math.floor(w/2))*4])}return {left,right,diff}},
 coords:(act,eye)=>{
   headset.sync();const sf=headset.surfaces.find(sf=>sf.mesh.visible&&sf.regions.some(r=>r.el.dataset.act===act));if(!sf)return null;
   const r=sf.regions.find(r=>r.el.dataset.act===act);const v=sf.mesh.localToWorld(new THREE.Vector3((r.x+r.w/2)/sf.width-.5,.5-(r.y+r.h/2)/sf.height,0));v.project(settings.stereoUI&&!settings.comfortView?(eye?headset.stereo.cameraR:headset.stereo.cameraL):camera);return [(eye+(v.x+1)/2)*W,(1-v.y)*H/2];
 },
 mockRemote:()=>{remote.kind='browser';remote.conn={open:true,send:d=>window.lastRemote=d,close(){}}},
 get lastRemote(){return window.lastRemote}, clickMedia:()=>{const sf=headset.surfaces.find(s=>s.panel===arcadePanel);headset.sync();const b=sf.mediaBox;const p=sf.mesh.localToWorld(new THREE.Vector3((b.x+b.w*.5)/sf.width-.5,.5-(b.y+b.h*.5)/sf.height,0)).project(camera);return [(p.x+1)*W/2,(1-p.y)*H/2]},
};`;
const server=createServer(async(req,res)=>{
  try{
    const name=new URL(req.url,'http://localhost').pathname.replace(/^\/sk-vision\//,'/').slice(1)||'index.html';
    if(!/^[\w./-]+$/.test(name)||name.includes('..')){res.writeHead(404).end();return}
    if(name.endsWith('.jpg')){res.setHeader('Content-Type','image/jpeg');res.end(await readFile(path.join(root,name)));return}
    let body=await readFile(path.join(root,name),'utf8');
    if(name==='app.js')body=body.trimEnd().slice(0,-1)+hook+'\n}';
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(body);
  }catch(e){res.writeHead(500).end(e.message)}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const child=spawn(chrome,['--headless=new','--no-sandbox','--no-first-run','--disable-extensions','--disable-background-networking','--disable-component-update','--remote-debugging-pipe','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-gpu-sandbox','--window-size=800,450','--force-device-scale-factor=1','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
const pending=new Map(),errors=[];let serial=0,session,buf='';
function send(method,params={},sessionId=session){
  const id=++serial;return new Promise((ok,no)=>{
    const timeout=setTimeout(()=>{pending.delete(id);no(Error('Timed out: '+method+' '+JSON.stringify(params).slice(0,200)))},60000);
    pending.set(id,p=>{clearTimeout(timeout);p.error?no(Error(p.error.message)):ok(p.result)});
    child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
child.stdio[3].on('error',()=>{});child.stdio[4].on('error',()=>{});
child.stdio[4].setEncoding('utf8');child.stdio[4].on('data',data=>{
  buf+=data;let end;while((end=buf.indexOf('\0'))>=0){const msg=JSON.parse(buf.slice(0,end));buf=buf.slice(end+1);
    if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id)}
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value||a.description).join(' '));
  }
});
async function js(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result.value;
}
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
async function until(expr,timeout=30000){
  const end=Date.now()+timeout;do{if(await js(expr))return;await sleep(150)}while(Date.now()<end);
  throw Error('Timed out waiting for '+expr+' | '+await js("document.querySelector('#st')?.textContent")+' | '+JSON.stringify(await js('window.probe?.timing'))+' | '+errors.join('\n'));
}
async function pointer(type,x,y){
 await send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
}
async function tap(act,eye,count=2,checkFirst=false){
  const xy=await js('probe.coords('+JSON.stringify(act)+','+eye+')');assert.ok(xy,'visible '+act);
  const [x,y]=xy;for(let n=0;n<count;n++){await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});if(n===0&&checkFirst){assert.ok((await js('probe.hub')).startsWith('Home'));assert.equal((await js('probe.tapDebug')).target,act)}if(n+1<count)await sleep(100)}
}
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  session=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Page.bringToFront');await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*','http://*.youtube.com/*']});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined,configurable:true});
    const pendingFrames=new Map();let nextFrame=0;window.requestAnimationFrame=cb=>{pendingFrames.set(++nextFrame,cb);return nextFrame};window.cancelAnimationFrame=id=>pendingFrames.delete(id);window.stepFrame=()=>{const list=[...pendingFrames.values()];pendingFrames.clear();for(const cb of list)cb(performance.now())};
    window.SpeechRecognition=class {
      start(){window.emitCommand=text=>this.onresult({resultIndex:0,results:[{0:{transcript:text},isFinal:true}]});this.onstart()}
      abort(){window.emitCommand=null}
    }`});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/sk-vision/'});
  await until('window.probe && !document.querySelector("#go").disabled');console.log('Loaded project');
  await js("document.querySelector('#prepare').click();const input=document.querySelector('#calibration input[data-setting=ipd]');input.value=65;input.dispatchEvent(new Event('input'));document.querySelector('#calibration .done').click()");
  assert.equal(await js("JSON.parse(localStorage.getItem('skv-headset-v4')).ipd"),65);
  await js("document.querySelector('#jarvisStart').click();document.querySelector('#jarvisPush').click()");
  assert.equal(await js("document.querySelector('#jarvisStart').textContent"),'Stop Jarvis');
  assert.equal(await js("document.querySelector('#startSelection').value"),'pointHold');
  await js("document.querySelector('#withoutCamVR').click()");console.log('Requested VR startup');
  await until('probe.active && probe.vr && probe.frame>0');console.log('VR active (deterministic frame scheduling)');
  assert.equal(await js('probe.optics.comfortView'),1);assert.equal(await js('probe.method'),'dwell');await js("probe.chooseMethod('double')");
  await js("probe.aimAt('objectMenu')");assert.ok((await js('probe.hub')).startsWith('Home'),'default gaze never auto-clicks');
  await js("probe.chooseMethod('dwell');probe.aimAt('objectMenu')");assert.ok((await js('probe.hub')).startsWith('Objects'),'explicit dwell activates button');
  await js("probe.chooseMethod('double');document.querySelector('[data-rescue=reset]').click()");
  console.log('PASS: gaze never auto-activates in double-tap mode; opt-in dwell activates');await js("probe.invoke('fullMenu')");
  await js("probe.chooseMethod('air');probe.invoke('fullMenu');for(let i=0;i<8;i++)probe.handFrame('objectMenu',false)");
  assert.ok((await js('probe.hub')).startsWith('Home'),'air pointing alone never selects');
  await js("for(const closed of [true,true,false,false])probe.handFrame('objectMenu',closed)");
  assert.equal((await js('probe.airStatus')).first,'objectMenu');
  assert.ok((await js('probe.hub')).startsWith('Home'),'one air click only arms');
  await js("for(const closed of [false,false,true,true,false,false])probe.handFrame('objectMenu',closed)");
  assert.ok((await js('probe.hub')).startsWith('Objects'),'second air click activates the target in VR');
  await js("probe.invoke('fullMenu');probe.chooseMethod('pinchDouble');for(let repeat=0;repeat<2;repeat++)for(const closed of [false,false,false,true,true,false,false])probe.handFrame('objectMenu',closed)");
  assert.ok((await js('probe.hub')).startsWith('Objects'),'two air pinches activate the target in VR');
  await js("probe.invoke('fullMenu');probe.chooseMethod('air');for(const closed of [false,false,true,true,false,false])probe.handFrame('objectMenu',closed);probe.loseHand()");
  assert.equal((await js('probe.airStatus')).first,undefined,'tracking loss disarms first air click');
  await js("probe.chooseMethod('double');probe.invoke('fullMenu')");
  console.log('PASS: actual VR hand handler with injected landmarks: no automatic click, first/second air click, double pinch and loss cancellation');
  // Hold the real tracked pointer over a VR button. Verify partial progress,
  // completion, and that staying still cannot activate the newly opened page.
  await js("probe.chooseMethod('pointHold');probe.invoke('fullMenu');window.target=probe.coords('objectMenu',0);for(let i=0;i<10;i++)probe.handAt(...window.target)");
  assert.ok((await js('probe.hub')).startsWith('Home'));assert.ok(await js('probe.dwellProgress')>0);assert.equal(await js('probe.progressVisible'),true);
  await js("for(let i=0;i<24;i++)probe.handAt(...window.target)");
  assert.ok((await js('probe.hub')).startsWith('Objects'));
  await js("for(let i=0;i<40;i++)probe.handAt(...window.target)");
  assert.equal(await js('probe.objects'),0,'stationary dwell cannot activate a second menu');
  await js("probe.invoke('remoteOpen');window.moveTarget=probe.coords('moveWindow',0);for(let i=0;i<27;i++)probe.handAt(...window.moveTarget)");
  assert.equal(await js('probe.moving'),true,'point-and-hold Move starts placement');
  const original=await js('probe.windowState');
  await js("for(let i=0;i<30;i++)probe.handAt(...window.moveTarget)");
  assert.equal(await js('probe.moving'),true,'holding the starting target does not drop');
  await js("for(let i=0;i<40;i++)probe.handAt(window.moveTarget[0]-77,window.moveTarget[1]+25)");
  assert.equal(await js('probe.moving'),false,'move then steady hold places window');
  const placed=await js('probe.windowState');assert.ok(Math.hypot(...placed.pos.map((v,i)=>v-original.pos[i]))>30);
  // A real hand dwell on the new window resizing toolbar.
  await js("window.resizeTarget=probe.coords('pSmall',0);for(let i=0;i<27;i++)probe.handAt(...window.resizeTarget)");
  const smaller=await js('probe.windowState');assert.ok(smaller.zoom<placed.zoom);assert.ok(smaller.width<placed.width);
  await js("window.resizeTarget=probe.coords('pBig',0);for(let i=0;i<27;i++)probe.handAt(...window.resizeTarget)");
  const bigger=await js('probe.windowState');assert.ok(bigger.width>smaller.width);
  await js("window.resizeTarget=probe.coords('maximise',0);for(let i=0;i<27;i++)probe.handAt(...window.resizeTarget)");
  assert.equal((await js('probe.windowState')).max,true);assert.ok((await js('probe.windowState')).width>bigger.width);
  await js("for(let i=0;i<8;i++)probe.handAt(5,5);window.restoreSizeTarget=probe.coords('maximise',0);for(let i=0;i<27;i++)probe.handAt(...window.restoreSizeTarget)");
  assert.equal((await js('probe.windowState')).max,false);assert.ok(Math.abs((await js('probe.windowState')).width-bigger.width)<1e-6);
  await js("window.resizeTarget=probe.coords('minimise',0);for(let i=0;i<27;i++)probe.handAt(...window.resizeTarget)");
  assert.equal((await js('probe.windowState')).min,true);
  await js("probe.invoke('windowManager');window.restoreTarget=probe.coords('bringWindow',0);for(let i=0;i<27;i++)probe.handAt(...window.restoreTarget)");
  assert.equal((await js('probe.windowState')).hidden,false);assert.equal((await js('probe.windowState')).min,false);
  // Cancellation restores the starting position and does not commit a drag.
  await js("probe.chooseMethod('double');probe.chooseMethod('pointHold');window.moveTarget=probe.coords('moveWindow',0);for(let i=0;i<27;i++)probe.handAt(...window.moveTarget)");
  assert.equal(await js('probe.moving'),true);const saved=await js('probe.windowState');
  await js("for(let i=0;i<7;i++)probe.handAt(window.moveTarget[0]-40,window.moveTarget[1]+10);window.cancelTarget=probe.coords('cancelMove',0);for(let i=0;i<25;i++)probe.handAt(...window.cancelTarget)");
  assert.equal(await js('probe.moving'),false);assert.ok(Math.hypot(...(await js('probe.windowState')).pos.map((v,i)=>v-saved.pos[i]))<1e-6);
  await js("probe.chooseMethod('double');probe.chooseMethod('pointHold');window.moveTarget=probe.coords('moveWindow',0);for(let i=0;i<27;i++)probe.handAt(...window.moveTarget)");
  assert.equal(await js('probe.moving'),true);const lostSaved=await js('probe.windowState');
  await js("for(let i=0;i<6;i++)probe.handAt(window.moveTarget[0]-40,window.moveTarget[1]+10);probe.loseDuringMove()");
  assert.equal(await js('probe.moving'),false);assert.ok(Math.hypot(...(await js('probe.windowState')).pos.map((v,i)=>v-lostSaved.pos[i]))<1e-6);
  await js("probe.loseHand();probe.chooseMethod('double')");
  for(const eye of [0,1]){
    const [x,y]=await js("probe.coords('moveWindow',"+eye+")"),dx=eye?48:-48;
    const original=await js('probe.windowState.pos');
    await pointer('mousePressed',x,y);await pointer('mouseMoved',x+dx,y+8);await pointer('mouseReleased',x+dx,y+8);
    const delta=Math.hypot(...(await js('probe.windowState.pos')).map((v,i)=>v-original[i]));
    assert.ok(delta>30,'direct drag did not move window in eye '+eye+' '+[x,y,delta]);
    assert.equal(await js('probe.moving'),false);
  }
  console.log('PASS: direct grip drag and release through both calibrated eye views');
  console.log('PASS: tracked point-and-hold with progress and anti-repeat, drag/drop, size changes, minimise/restore, cancel move');
  await js("probe.invoke('clearScene');probe.chooseMethod('double');probe.invoke('fullMenu')");


  
  await tap('objectMenu',0,2,true);await until("probe.hub.startsWith('Objects')");
  await tap('addObj',0);assert.equal(await js('probe.objects'),1);
  await js("document.querySelector('[data-rescue=close]').click()");assert.equal(await js('probe.objects'),0);
  await js("probe.addObjects();document.querySelector('[data-rescue=clear]').click()");assert.equal(await js('probe.objects'),0);assert.equal(await js('probe.count'),0);
  await js("document.querySelector('[data-rescue=auto]').click()");assert.ok((await js('probe.hub')).startsWith('Alignment'));
  await js("probe.invoke('fullMenu');window.emitCommand('Hey Jarvis, calibrate it')");await until("probe.hub.startsWith('Alignment')");assert.equal(await js('probe.optics.ipd'),64);
  console.log('PASS: first tap arms, second selects, object close/clear, mocked Jarvis calibration');
  console.log('PASS: calibrated headset startup without camera and mocked voice permission');
  await js("probe.invoke('fullMenu')");await tap('webHere',1);
  await until('probe.keyboard && probe.vr');
  await js("window.stepFrame()");
  const searchXY=await js("probe.coords('kGo',0)"),screen=await js('probe.screen');
  assert.ok(searchXY[1]<screen[1]-36&&searchXY[1]>0,'Search visible above recovery strip');
  await tap('kClose',0);await until('!probe.keyboard');
  await js("probe.invoke('fullMenu')");await tap('ytHere',1);await until('probe.keyboard');
  await js("window.stepFrame()");await tap('kClose',1);
  await js("probe.invoke('browserHub')");
  console.log('PASS: reachable keyboard and direct controls in both eye views');
  await until("probe.hub.startsWith('Browser') && probe.vr");await tap('remoteAddr',1);await until('probe.keyboard && probe.vr');
  assert.equal(await js("document.querySelector('#destination').open"),false);
  await js("probe.enterURL('bbc.co.uk')");assert.equal(await js('probe.queued'),'https://bbc.co.uk/');
  assert.equal(await js('probe.vr'),true);await js("probe.mockRemote();probe.invoke('remoteQueued')");assert.deepEqual(await js('probe.lastRemote'),{type:'navigate',url:'https://bbc.co.uk/'});
  await js("probe.invoke('remoteDown')");assert.deepEqual(await js('probe.lastRemote'),{type:'scroll',dy:520});
  console.log('PASS: real right-eye double tap opens VR keyboard; URL retained, paired navigation and scroll messages');
  await js("probe.tilt();probe.selectEnv('mountain')");
  assert.ok(Math.abs(await js('probe.pitch'))<.001);
  assert.ok(Math.abs((await js('probe.aligned'))-.48)<.001);
  await js("probe.tilt();document.querySelector('[data-rescue=reset]').click()");
  assert.ok(Math.abs(await js('probe.pitch'))<.001);
  for(const id of ['cinema','station','mountain','underwater','city','beach','aurora','zen','moon','lake','summit']){await js("probe.selectEnv('"+id+"')");await until("probe.world==='"+id+"'");if(!['station','moon','underwater'].includes(id))await until("probe.resident==='"+id+"'");const px=await js('probe.pixels()');assert.ok(px.left>10000&&px.right>10000,JSON.stringify(px));assert.equal(px.diff,0,JSON.stringify(px))}
  console.log('PASS: eleven environments including eight loaded photos render matching nonempty eye buffers');
  for(const id of ['hoop','orbit','race','bowling','drums','hockey']){await js("probe.selectGame('"+id+"')");await until("probe.id==='"+id+"' && probe.mode==='arcade'");const xy=await js('probe.clickMedia()');assert.ok(xy.every(Number.isFinite));await js('probe.setGame(.5,.27);probe.tickGame(20)');if(id==='hoop')assert.equal(await js('probe.score'),3);if(id==='drums')assert.ok(await js('probe.score')>=1)}
  console.log('PASS: six loaded arcade games with rendered interactive canvas; hoop/drum scoring');
  await js("probe.selectGame('drums')");const xy=await js('probe.clickMedia()');await send('Input.dispatchMouseEvent',{type:'mousePressed',x:xy[0],y:xy[1],button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:xy[0],y:xy[1],button:'left',clickCount:1});assert.ok(await js('probe.score')>=1);console.log('PASS: actual headset canvas tap scores in Drums');
  await js("probe.invoke('arcadeExit')");
  for(const id of ['neon','orbital','ocean','rhythm','bowling3d','hoop3d','hockey3d','mystery']){
    await js("probe.tilt();probe.invoke('immersiveStart',{id:'"+id+"'})");
    assert.ok(Math.abs(await js('probe.pitch'))<.001,'level on launch '+id);
    assert.equal(await js('probe.immersiveId'),id);assert.equal(await js('probe.mode'),'immersiveGame');
    await js('for(let i=0;i<3;i++)window.stepFrame()');
    const px=await js('probe.pixels()');assert.ok(px.left>10000&&px.right>10000,JSON.stringify(px));
    assert.ok((await js('probe.gameInput')).hidden,'dock hidden');
    const [w,h]=await js('probe.screen');
    if(id==='neon'){
      const sample=await js('probe.testWheel()');
      assert.ok(sample.locked&&sample.right>.8&&sample.left<-.8&&sample.paused,JSON.stringify(sample));
      console.log('PASS: level launch after tilt, two-palm steering lock, left, right and pause on loss');
      await pointer('mousePressed',w*.25,h*.55);await js('window.stepFrame()');
      let input=await js('probe.gameInput');assert.ok(input.pointer&&input.aim<-.35,JSON.stringify(input));
      await pointer('mouseMoved',w*.78,h*.55);await js('window.stepFrame();window.stepFrame()');
      input=await js('probe.gameInput');assert.ok(input.aim>.35,JSON.stringify(input));
      await pointer('mouseReleased',w*.78,h*.55);assert.equal((await js('probe.gameInput')).pointer,false);
    }
    if(id==='hoop3d'){
      assert.deepEqual(await js("probe.testHold()"),{first:true,after:3,held:false,again:true});
      console.log('PASS: tracked hoop shot, no repeated shot on hold, intentional release and new shot');
    }
    if(id==='bowling3d'){
      await pointer('mousePressed',w*1.5,h*.61);assert.equal((await js('probe.gameInput')).shot,false);
      await pointer('mouseReleased',w*1.5,h*.61);assert.equal((await js('probe.gameInput')).shot,true);
    }
    await js("probe.invoke('immersiveAction');probe.invoke('immersiveExit')");assert.equal(await js('probe.immersiveRoot'),false);
  }
  console.log('PASS: eight immersive games launch, render in both eyes, accept action and cleanly exit');
  await js("probe.invoke('headset')");assert.equal(await js('probe.vr'),false);
  const exceptions=errors.filter(e=>!/(ERR_|Failed to load resource|WebGL:|THREE.WebGLRenderer)/i.test(e));assert.deepEqual(exceptions,[]);
  console.log('PASS: headset exits explicitly; no uncaught app exceptions');
  await send('Page.reload');await until('window.probe&&!document.querySelector("#goVR").disabled');await js("document.querySelector('#goVR').click()");await until('probe.active&&probe.vr&&probe.cameraActive');console.log('PASS: VR startup with a synthetic rear camera');
}finally{
  await send('Browser.close').catch(()=>{});if(child.exitCode===null)await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(1800)]);
  if(child.exitCode===null)child.kill();server.closeAllConnections();server.close();
  if(path.dirname(profile)===path.resolve(tmpdir())&&path.basename(profile).startsWith('skv-smoke-'))await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250}).catch(()=>{});
}
