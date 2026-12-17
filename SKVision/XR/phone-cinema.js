import {createResults} from './search-ui.js?v=6.4.0';
import {resolveInput,bookmark,saved,toggleSaved,originalURL} from './browse.js?v=6.4.0';
import {routeSource,embedURL,fitMovie} from './media-sources.js?v=6.4.0';
import {PointHoldGate} from './selection.js?v=6.4.0';

let api;
function youtubeAPI(){
  if(window.YT?.Player) return Promise.resolve(window.YT);
  if(!api) api=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const fail=()=>{api=null;script.remove();reject(Error('Use the player controls.'))};
    const timer=setTimeout(fail,12000);
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)};
    script.onerror=()=>{clearTimeout(timer);fail()};
    script.src='https://www.youtube.com/iframe_api';
    document.head.append(script);
  });
  return api;
}

export function createCinema({onClose=()=>{},onReader=null,onType=null}={}){
  const root=document.createElement('section');
  root.id='pc-room';root.hidden=true;
  root.innerHTML=`
  <div class="pc-start">
    <div class="pc-row pc-brand">SK VISION / XR 6.4<button data-pc="close">Exit cinema</button></div>
    <h1>Phone Cinema</h1>
    <p>Search by name, choose a result and switch to Both eyes.</p>
    <form>
      <input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"
        aria-label="Website, video link or search" placeholder="Video title, website name or URL">
      <div class="pc-row">
        <button class="primary" type="submit">Web / Go</button>
        <button type="button" data-pc="youtube">YouTube search</button>
        <button type="button" data-pc="saved">Saved</button>
        <button type="button" data-pc="video">Direct stream</button>
        <button type="button" data-pc="reader">Read in VR</button>
      </div>
      <div class="pc-msg" role="status"></div>
      <a class="pc-result" target="_blank" rel="noopener noreferrer" hidden></a>
    </form>
    <div class="pc-row">
      <label>Choose video<input hidden type="file" accept="video/*,.m3u8"></label>
      <button data-pc="check">Eye check</button>
      <a href="./setup.html">Search setup</a>
      <a href="./safari.html" target="_blank" rel="noopener">Playing in Safari?</a>
    </div>
    <p>Web searches use Mwmbl. Add a restricted key in Search setup for YouTube title search. Websites can block embeds. Split video is experimental.</p>
  </div>
  <div class="pc-watch" hidden>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <filter id="pc-copy" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feOffset in="SourceGraphic" dx="0" dy="0" result="otherEye"/>
        <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="otherEye"/></feMerge>
      </filter>
    </defs></svg>
    <div class="pc-stage"><div class="pc-layer"><div class="pc-slot"></div></div><canvas hidden></canvas></div>
    <div class="pc-hint" role="status"></div>
    <div class="pc-controls"></div>
    <i class="pc-point" hidden></i><i class="pc-point" hidden></i>
  </div>`;
  document.body.append(root);
  const $=s=>root.querySelector(s);
  const start=$('.pc-start'),watch=$('.pc-watch'),field=$('input[type=text]'),file=$('input[type=file]');
  const message=$('.pc-msg'),link=$('.pc-result'),stage=$('.pc-stage'),layer=$('.pc-layer'),slot=$('.pc-slot');
  const screen=$('canvas'),ctx=screen.getContext('2d',{alpha:false}),bar=$('.pc-controls'),hint=$('.pc-hint');
  const gate=new PointHoldGate(),dots=[...root.querySelectorAll('i')];
  let source=null,video=null,player=null,objectURL='',split=false,scale=1,raf=0,callback=null,session=0,hover=null;
  $('[data-pc=reader]').hidden=!onReader;
  let lastMode='web',blockedPoint=null,waitForMotion=false;
  const results=createResults(root,{
    onPick:(url,dual,title)=>{
      const item=routeSource(url);
      if(new URL(url).origin===location.origin||item.kind==='external'){
        results.message(url,'web',dual,'This page needs its own tab. Use Original to leave VR.');return;
      }
      launch({...item,title},dual);
    },
    onExit:close,onNew:newSearch,onSaved:showSaved,
    onExternal:(term,mode)=>location.assign(originalURL(term,mode)),
    onRead:onReader?term=>{close();onReader(term)}:null
  });
  function showSaved(dual=split||results.dual,page=0){
    release();root.hidden=false;start.hidden=watch.hidden=true;
    results.showList(saved(),dual,page);
  }
  function newSearch(mode,value=''){
    const wasDual=results.dual||split;
    results.clear();home();lastMode=mode;field.value=value;
    if(onType&&wasDual){root.hidden=true;onType(mode,value);return}
    field.placeholder=mode==='youtube'?'Video title':'Website name or address';
    field.focus();
  }
  function showResults(){
    if(!results.exists)return false;
    if(results.list){showSaved(split||results.dual,results.page);return true}
    release();watch.hidden=true;start.hidden=true;results.back();return true;
  }
  function say(s){
    hint.textContent='';
    if(!s)return;
    if(!split){hint.textContent=s;return}
    for(let i=0;i<2;i++){const t=document.createElement('span');t.style.cssText='display:inline-block;width:50%;padding:0 5px';t.textContent=s;hint.append(t)}
  }
  function saveCurrent(){
    const entry=bookmark(source,source?.title);
    if(!entry)return false;
    try{const added=toggleSaved(entry);controls();say(added?'Saved on this device':'Removed from Saved')}
    catch(e){say(e.message||'Storage unavailable')}
    return true;
  }
  function stopDrawing(){
    cancelAnimationFrame(raf);
    if(callback!=null)video?.cancelVideoFrameCallback?.(callback);
    callback=null;raf=0;
  }
  function release(){
    ++session;stopDrawing();
    try{player?.destroy()}catch{}
    if(video){video.pause();video.removeAttribute('src');video.load()}
    video=null;player=null;source=null;split=false;
    slot.textContent='';layer.classList.remove('pc-twin');
    screen.hidden=true;screen.width=1;screen.height=1;
    if(objectURL)URL.revokeObjectURL(objectURL);
    objectURL='';gate.reset();point(null);
    bar.textContent='';bar.classList.remove('pc-compact');say('');
  }
  function close(){results.clear();release();root.hidden=true;onClose()}
  function home(){
    results.hide();release();watch.hidden=true;start.hidden=false;link.hidden=true;message.textContent='';
    root.scrollTop=0;
  }
  function paint(){
    if(!video||!split||video.readyState<2||!video.videoWidth)return;
    if(video.mediaKeys||video.webkitKeys){single('Protected video needs its original player.');return}
    const {width:w,height:h}=screen;
    const box=fitMovie(w,h,video.videoWidth,video.videoHeight,scale);
    try{
      ctx.fillStyle='#03070d';ctx.fillRect(0,0,w,h);
      for(const x of [box.x,box.x+w/2])ctx.drawImage(video,x,box.y,box.w,box.h);
    }catch{single('Split playback unavailable. Use Single.')}
  }
  function draw(){
    stopDrawing();paint();
    if(!video||!split||document.hidden||video.paused||video.ended)return;
    if(video.requestVideoFrameCallback)callback=video.requestVideoFrameCallback(()=>{callback=null;draw()});
    else raf=requestAnimationFrame(draw);
  }
  function layout(){
    if(!source)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(source.kind==='youtube'&&!split&&(w<200||h<200)){
      slot.style.visibility='hidden';say('Make room for the player. Rotate or hide browser controls.');return;
    }
    slot.style.visibility='';
    if(split&&source.kind==='youtube'&&w>=500&&h>=120&&h<200){
      // Keep delayed player feedback from taking a second row and shrinking the player.
      if(!bar.classList.contains('pc-compact')){bar.classList.add('pc-compact');layout();return}
    }
    if(split&&(w<500||h<120||(source.kind==='youtube'&&h<200))){
      single('Rotate to landscape or make more room for both eyes.');return;
    }
    if(split&&video){
      const d=Math.min(2,devicePixelRatio||1,2048/w);
      screen.width=2*Math.round(w*d/2);screen.height=Math.round(h*d);draw();
    }else if(split){
      const min=source.kind==='youtube'?200:1;
      layer.style.setProperty('--view-width',Math.max(min,Math.floor(w*.48*scale))+'px');
      layer.style.setProperty('--view-height',Math.max(min,Math.floor(h*scale))+'px');
      $('feOffset').setAttribute('dx',String(w/2));
    }
  }
  function controls(){
    bar.textContent='';bar.classList.toggle('pc-split',split);
    for(let eye=0;eye<(split?2:1);eye++){
      const rail=document.createElement('div');rail.className='pc-rail';
      function add(id,text){
        const b=document.createElement('button');b.dataset.pc=id;b.textContent=text;
        rail.append(b);return b;
      }
      add('split',split?'Single':'Both eyes').className='primary';
      if(video||source.kind==='youtube'){
        add('back','-10');add('toggle','Play / II');add('ahead','+10');
      }
      if(split)add('size',Math.round(scale*100)+'%');
      if(!split&&source.url){
        const a=document.createElement('a');a.textContent='Open original';a.href=source.url;
        a.target='_blank';a.rel='noopener noreferrer';rail.append(a);
      }
      if(results.exists)add('results',results.list?'Saved':'Results');
      if(results.canAdvance)add('advance','Next');
      const entry=bookmark(source,source.title);
      if(entry)add('save',saved().some(row=>row.url===entry.url)?'Unsave':'Save');
      add('search','New');
      if(split&&source.url)add('original','Original');
      add('close','Exit');bar.append(rail);
    }
  }
  function display(both){
    stopDrawing();split=both;screen.hidden=!(video&&split);
    layer.classList.toggle('pc-twin',split&&!video);
    if(video)video.controls=!split;
    controls();
    say(split?(source.kind==='site'?'Blank? Original opens outside VR.':''):source.kind==='check'?'Both eyes should show the same readable text.':
      source.kind==='site'?'Use touch here. Blank page? Choose Open original.':
      'Tap the player to start, then try Both eyes. Blank lens? Return to Single.');
    layout();
  }
  function single(note){display(false);say(note)}
  function launch(item,dual){
    if(item.kind==='youtube'||item.kind==='site')lastMode=item.kind==='youtube'?'youtube':'web';
    home();start.hidden=true;watch.hidden=false;source=item;scale=1;
    const token=session;
    if(item.kind==='check'){
      const card=document.createElement('div');card.className='pc-card';
      card.textContent='LEFT   1  2  3   RIGHT';slot.append(card);
    }else if(item.kind==='video'){
      const el=document.createElement('video');video=el;
      el.playsInline=true;el.controls=true;el.preload='metadata';
      for(const name of ['play','playing','loadeddata','pause','seeked','resize'])el.addEventListener(name,()=>{if(session===token)draw()});
      el.onerror=()=>{if(session===token)single('Video unavailable. Check format and access, or try the original page.')};
      el.onencrypted=()=>{if(session===token)single('Use the original authorised player for protected content.')};
      if(item.file)objectURL=URL.createObjectURL(item.file);
      el.src=objectURL||item.url;slot.append(el);
    }else{
      const frame=document.createElement('iframe');
      frame.title=item.kind==='youtube'?'YouTube player':'Website preview';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      if(item.kind==='youtube'){
        frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
        frame.src=embedURL(item,location.origin);
      }else{
        frame.setAttribute('sandbox','allow-forms allow-scripts');
        frame.allow="camera 'none'; microphone 'none'; geolocation 'none'";
        frame.src=item.url;
      }
      slot.append(frame);
      if(item.kind==='youtube')youtubeAPI().then(YT=>{
        if(session!==token)return;
        const notify=(text)=>{
          if(session!==token)return;
          if(!split){say(text);return}
          hint.textContent='';
          for(let i=0;i<2;i++){
            const message=document.createElement('span');
            message.style.cssText='display:inline-block;width:50%;padding:0 6px';
            message.textContent=text;hint.append(message);
          }
        };
        new YT.Player(frame,{events:{
          onReady:e=>{if(session===token){
            player=e.target;
            player.playVideo?.();
          }},
          onStateChange:e=>{if(session===token&&e.data===1&&split)say('')},
          onError:e=>notify('YouTube error '+e.data+'. Try Results or Single → Open original.'),
          onAutoplayBlocked:()=>notify('Tap Play directly on the YouTube player.')
        }});
      }).catch(()=>{if(session===token)say('Use the player or Original outside VR.')});
    }
    display(dual);
    if(video)play();
  }
  function play(){
    if(!video)return;
    const token=session;
    video.play().catch(()=>{if(token===session&&video&&video.paused&&!video.error)single('Tap the player to start playback.')});
  }
  function command(id,arg){
    if(results.command(id,arg))return true;
    if(id==='results')return results.visible||showResults();
    if(id==='newSearch'){newSearch(lastMode);return true}
    if(id==='saved'){showSaved();return true}
    if(id==='advance')return results.advance();
    if(id==='saveItem'){if(source&&saved().some(row=>row.url===bookmark(source)?.url))return true;return saveCurrent()}

    if(!source)return false;
    if(id==='bothEyes'||id==='singleView'){display(id==='bothEyes');return true}
    if(id==='close'){close();return true}
    if(!['play','pause','mute','unmute','toggle','back','ahead'].includes(id))return false;
    if(!video&&!player){
      if(source.kind==='youtube'){say('Player loading. Tap Play if prompted.');return true}
      return false;
    }
    if(id==='toggle')id=(video?!video.paused:player.getPlayerState()===1)?'pause':'play';
    if(id==='play')video?play():player.playVideo();
    else if(id==='pause')video?video.pause():player.pauseVideo();
    else if(id==='mute'||id==='unmute'){
      if(video)video.muted=id==='mute';else player[id==='mute'?'mute':'unMute']();
    }else{
      const t=Math.max(0,(video?video.currentTime:player.getCurrentTime())+(id==='ahead'?10:-10));
      if(video&&video.readyState)video.currentTime=Math.min(t,video.duration||t);
      else if(player)player.seekTo(t,true);
    }
    return true;
  }
  function submit(mode='web',dual=false,first=false){
    link.hidden=true;results.clear();
    const term=field.value.trim();
    lastMode=mode==='youtube'?'youtube':'web';
    function fail(note){
      if(dual){start.hidden=watch.hidden=true;results.message(term,lastMode,true,note)}
      else message.textContent=note;
    }
    let item;
    try{item=resolveInput(term,mode)}
    catch(e){fail(e.message);return}
    field.blur();root.scrollTop=0;
    if(item.kind==='type'){
      if(onType&&dual){root.hidden=true;onType(item.mode,'');return}
      newSearch(item.mode);return;
    }
    if(item.kind==='find'){
      lastMode=item.mode;start.hidden=watch.hidden=true;
      results.search(item.term,item.mode,dual,first);return;
    }
    if(item.kind==='external'||new URL(item.url).origin===location.origin){
      fail('This page needs its own tab. Original leaves VR.');
      link.href=item.url;link.hidden=false;link.textContent='Open original';return;
    }
    launch(item,dual);
  }
  function prefill(value){
    results.clear();root.hidden=false;home();field.value=value;
    if(value)message.textContent='Check the shared address, then tap Web / Go.';
  }
  function open(value='',mode='web',dual=false,first=false){
    results.clear();root.hidden=false;home();field.value=value;
    waitForMotion=!!dual;blockedPoint=null;
    if(mode==='saved'){showSaved(dual);return}
    if(value)submit(mode,dual,first);
  }
  root.querySelector('form').onsubmit=e=>{e.preventDefault();submit(e.submitter?'web':lastMode)};
  field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit(lastMode)}});

  file.onchange=()=>{const f=file.files[0];file.value='';if(f)launch({kind:'video',file:f},false)};
  root.addEventListener('click',e=>{
    const id=e.target.closest('[data-pc]')?.dataset.pc;
    if(!id)return;
    if(id==='close')close();
    else if(id==='home'){results.clear();home()}
    else if(id==='results')showResults();
    else if(id==='search')newSearch(lastMode);
    else if(id==='save')saveCurrent();
    else if(id==='saved')showSaved();
    else if(id==='original'&&source?.url)location.assign(source.url);
    else if(id==='reader'){const term=field.value.trim();if(term){close();onReader(term)}else message.textContent='Enter a Wikipedia topic.'}
    else if(id==='check')launch({kind:'check'},true);
    else if(id==='youtube'||id==='video')submit(id);
    else if(id==='split')display(!split);
    else if(id==='size'){scale=scale===1 ? .85 : scale===.85 ? .7 : 1;controls();layout()}
    else command(id);
  });
  dots.forEach(dot=>root.append(dot));
  root.addEventListener('pointerdown',e=>e.stopPropagation());
  window.addEventListener('keydown',e=>{
    if(root.hidden)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();if(results.visible||!showResults())close()}
    else if(e.code==='Space'&&source&&!e.target.closest('button,input,a')){e.preventDefault();command('toggle')}
  },true);
  window.addEventListener('resize',layout);
  if(window.ResizeObserver)new ResizeObserver(layout).observe(stage);
  document.addEventListener('visibilitychange',draw);
  window.addEventListener('pagehide',e=>{if(!e.persisted)release()});
  // Only our own visible controls can receive tracked input. No synthetic frame events.
  function point(pos,stamp,interval=900){
    const valid=pos&&!root.hidden;
    const dual=results.dual||split;
    const x=valid?pos[0]*innerWidth/(dual?2:1):0,y=valid?pos[1]*innerHeight:0;
    const b=valid?document.elementFromPoint(x,y)?.closest('#pc-room .pc-rail button,#pc-room .sr-eye button:not(:disabled),#pc-room .pc-start button[data-pc=close]'):null;
    if(hover!==b){hover?.classList.remove('pc-hover');hover=b;hover?.classList.add('pc-hover')}
    dots.forEach((dot,i)=>{
      dot.hidden=!valid||(!dual&&i===1)||(!watch.hidden&&y<bar.getBoundingClientRect().top);
      if(!dot.hidden){dot.style.left=x+i*innerWidth/2+'px';dot.style.top=y+'px'}
    });
    if(!valid){gate.cancel();return}
    if(waitForMotion){waitForMotion=false;blockedPoint=[...pos];gate.reset()}
    if(blockedPoint&&Math.hypot(pos[0]-blockedPoint[0],pos[1]-blockedPoint[1])<.06)return;
    blockedPoint=null;
    if(gate.update({key:b,point:[x,y],stamp,interval,tolerance:18,release:22})){
      blockedPoint=[...pos];gate.reset();b.click();
    }
    for(const dot of dots)dot.style.background='conic-gradient(#6bead3 '+gate.progress*360+'deg, #384665 0)';
  }
  return {open,prefill,close,command,point,get active(){return !root.hidden}};
}
