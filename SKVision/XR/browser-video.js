// SK Vision 6.1. Run on a trusted video page using Safari Shortcuts.
// No network requests, saved data, pixel readback or access to other frames.
(function(){
  function done(text){
    if(typeof completion==='function')completion(text);
    else if(text)console.info(text);
  }
  const id='skv-inline-view-61';
  if(document.getElementById(id))return done('Already running. Use Exit to return.');
  if(/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(location.hostname))
    return done('Copy the YouTube link into Phone Cinema instead.');
  const area=v=>v.clientWidth*v.clientHeight;
  const v=Array.from(document.querySelectorAll('video'))
    .filter(el=>el.readyState>=2&&el.videoWidth&&area(el)>0&&!el.mediaKeys&&!el.webkitKeys&&!el.srcObject)
    .sort((a,b)=>Number(a.paused)-Number(b.paused)||area(b)-area(a))[0];
  if(!v)return done('No supported inline video. Start a normal video in the page, outside fullscreen. Protected and framed players are unavailable.');
  if(document.fullscreenElement||v.webkitDisplayingFullscreen)return done('Leave fullscreen and run again.');
  const host=document.createElement('div');host.id=id;
  host.style.cssText='position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;background:#03070d!important;color:white!important;top:0!important;left:0!important;right:0!important;bottom:0!important';
  const root=host.attachShadow({mode:'open'});
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  canvas.style.cssText='width:100%;height:calc(100% - 56px);display:block';
  const bar=document.createElement('div');
  bar.style.cssText='display:flex;width:100%;justify-content:space-around;align-items:center';
  root.append(canvas,bar);document.body.append(host);
  let raf=0,frame=null,scale=1,closed=false;
  const events=['play','pause','playing','seeked','loadeddata','resize'];
  function stop(){
    cancelAnimationFrame(raf);
    if(frame!=null)v.cancelVideoFrameCallback?.(frame);
    frame=null;
  }
  function exit(){
    closed=true;stop();host.remove();
    events.forEach(n=>v.removeEventListener(n,draw));
    v.removeEventListener('encrypted',exit);
    v.removeEventListener('emptied',exit);
    window.removeEventListener('resize',draw);
    window.removeEventListener('pagehide',exit);
    document.removeEventListener('visibilitychange',draw);
    document.removeEventListener('keydown',key,true);
  }
  function key(e){if(e.key==='Escape')exit()}
  function draw(){
    stop();
    if(closed||!host.isConnected||!v.isConnected||v.mediaKeys||v.webkitKeys||v.srcObject)return exit();
    if(document.hidden||v.readyState<2||!v.videoWidth)return;
    const d=Math.min(devicePixelRatio||1,2,2048/innerWidth);
    const w=2*Math.round(canvas.clientWidth*d/2),h=Math.round(canvas.clientHeight*d);
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const f=Math.min(w*.48/v.videoWidth,h/v.videoHeight)*scale;
    const a=v.videoWidth*f,b=v.videoHeight*f;
    ctx.fillStyle='#03070d';ctx.fillRect(0,0,w,h);
    try{
      for(const x of [w/4,w*3/4])ctx.drawImage(v,x-a/2,(h-b)/2,a,b);
    }catch{return exit()}
    if(!v.paused&&!v.ended){
      if(v.requestVideoFrameCallback)frame=v.requestVideoFrameCallback(draw);
      else raf=requestAnimationFrame(draw);
    }
  }
  for(let eye=0;eye<2;eye++){
    const rail=document.createElement('div');bar.append(rail);
    rail.style.cssText='display:flex;gap:4px;flex-wrap:wrap;justify-content:center;width:50%';
    const add=(label,action)=>{
      const button=document.createElement('button');button.textContent=label;
      button.style.cssText='background:#17293e;color:#e2fffa;border:1px solid #365968;border-radius:12px;font:600 13px system-ui;padding:10px 7px';
      button.onclick=e=>{e.stopPropagation();action()};rail.append(button);
    };
    add('-10',()=>{v.currentTime=Math.max(0,v.currentTime-10)});
    add('Play / Pause',()=>v.paused?v.play().catch(exit):v.pause());
    add('+10',()=>{v.currentTime=Math.min(v.duration||Infinity,v.currentTime+10)});
    add('Size',()=>{scale=scale===1?0.8:1;draw()});
    add('Exit',exit);
  }
  events.forEach(n=>v.addEventListener(n,draw));
  v.addEventListener('encrypted',exit);
  v.addEventListener('emptied',exit);
  window.addEventListener('resize',draw);
  window.addEventListener('pagehide',exit);
  document.addEventListener('visibilitychange',draw);
  document.addEventListener('keydown',key,true);
  draw();done(closed?'This player cannot be displayed.':'Rotate to landscape. Tap Exit to return to the page.');
})();
