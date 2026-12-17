import {HandWheel} from './wheel.js?v=6.4.0';
import {originalURL} from './browse.js?v=6.4.0';
import {createCinema} from './phone-cinema.js?v=6.4.0';
import {PinchGate,AirDoubleGate,indexStraightness} from './gestures.js?v=6.4.0';
import {TapSelector,PointHoldGate,PlacementGate} from './selection.js?v=6.4.0';
import {createEnvironments,ENVIRONMENTS} from './environments.js?v=6.4.0';
import {Arcade,GAMES} from './arcade.js';
import {ImmersiveGames,IMMERSIVE_GAMES} from './immersive-games.js?v=6.4.0';
import {safeHTTPS,youtubeId,resolvePeerTube,wikiSearch,textPages,searchPeerTube} from './media-sources.js?v=6.4.0';
import {RemoteReceiver,destinationURL} from './remote.js';
import {Headset} from './headset.js?v=6.4.0';
import {setupJarvis} from './voice.js?v=6.4.0';
import {controls,settings,adjust,resetCalibration,applyReadabilityPreset,prepareComfortStartup,setupCalibration,cameraRect} from './calibration.js?v=6.4.0';
import {setupBrowser,setupKeyboard,button} from './workspace-tools.js';
import * as THREE from 'three';
import {CSS3DRenderer, CSS3DObject} from 'three/addons/renderers/CSS3DRenderer.js';
{
const $ = s => document.querySelector(s);
const cam = $('#cam'), env = $('#env'), hc = $('#hands'), fxc = $('#fx');
const hx = hc.getContext('2d'), ex = env.getContext('2d'), fx = fxc.getContext('2d');
let vr=false, headset=null, active=false, passthrough=true, grid=false, economical=false, stats=false;
let graphicsMode='auto';try{graphicsMode=localStorage.getItem('skv-graphics')||'auto'}catch{};if(!['auto','performance','balanced','ultra'].includes(graphicsMode))graphicsMode='auto';
let inputMode='head',selectionMode='double', renderScale=1, renderMax=1, renderMin=1, effectCamera=null, cinema=false;
let W = innerWidth, H = innerHeight;
const DPR = Math.min(devicePixelRatio || 1, 2);
const UP = new THREE.Vector3(0, 1, 0);
prepareComfortStartup();
const tapSelector=new TapSelector(1200);let tapHighlight=null;
const airGate=new AirDoubleGate();let airHighlight=null;
const pointHold=new PointHoldGate(),moveCancelHold=new PointHoldGate();let moveState=null;

/* ---------- renderers: CSS3D for screens, WebGL for 3D objects ---------- */
const camera = new THREE.PerspectiveCamera(66, W / H, 16, 20000);
const scene = new THREE.Scene(), glScene = new THREE.Scene();
const environments=createEnvironments(THREE,glScene);environments.setQuality(graphicsMode);
const css = new CSS3DRenderer(); $('#world').appendChild(css.domElement);
const gl = new THREE.WebGLRenderer({canvas: $('#gl'), alpha: true, antialias: true});
gl.setPixelRatio(DPR); gl.outputColorSpace=THREE.SRGBColorSpace; gl.setClearColor(0x000000, 0);
glScene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(800, 1600, 900); glScene.add(sun);
function resize(){
  headset?.resizeOverlays();
  W = vr ? innerWidth/2 : innerWidth; H = innerHeight;
  camera.fov=vr?settings.fov:66;camera.focus=settings.depth;
  camera.aspect = W / H; camera.updateProjectionMatrix();
  const pixelRatio=Math.min(devicePixelRatio||1,2.5);
  gl.setPixelRatio(vr?pixelRatio:DPR);
  css.setSize(W,H);gl.setSize(innerWidth,H,false);
  renderMax=Math.max(1,Math.min(pixelRatio,Math.sqrt(1800000/(W*H))));
  renderMin=Math.min(renderMax,Math.max(1.25,renderMax*.84));
  renderScale=renderMax;
  for (const c of [hc, env, fxc]){ c.width = Math.round(W * (vr?1:DPR)); c.height = Math.round(H * (vr?1:DPR)); }
  for (const x of [hx, ex, fx]) x.setTransform(vr?1:DPR, 0, 0, vr?1:DPR, 0, 0);
  if(vr&&headset){arrangeDock();if(mode==='immersiveGame')place(gameHud,rayDir(W/2,H*.15),gameHud.userData.dist)}
}
addEventListener('resize', resize); resize();
const focal = () => (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

/* ---------- phone motion -> camera direction ---------- */
let ori = null, motionOK = false, sensorOrigin=null;
const qT = new THREE.Quaternion(), qz = new THREE.Quaternion(), E = new THREE.Euler();
const sensorBase=new THREE.Quaternion(), sensorDelta=new THREE.Quaternion(), gainAngles=new THREE.Euler();
const q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), Z = new THREE.Vector3(0, 0, 1);
addEventListener('deviceorientation', e => { if ([e.alpha,e.beta,e.gamma].every(Number.isFinite)) ori=e; });
const levelAngles=new THREE.Euler(0,0,0,'YXZ');
function levelPose(quaternion){
  levelAngles.setFromQuaternion(quaternion,'YXZ');
  levelAngles.z=0;
  quaternion.setFromEuler(levelAngles);
}
// Start with a level view and the selected scene facing the user.
// Establish the new motion reference on the next available sensor sample.
function centreView(id){
  const yaw=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').y;
  camera.quaternion.setFromEuler(new THREE.Euler(0,yaw,0,'YXZ'));
  camera.updateMatrixWorld(true);sensorOrigin=null;
  const env=environments.roots.get(id);
  if(env)env.rotation.y=yaw;
  if(vr&&headset)arrangeDock();
}
function rebaseMotion(){
  ori=null;sensorOrigin=null;
  if(vr)levelPose(camera.quaternion);
}
function updCam(){
  if (ori){
    const d = Math.PI / 180, so = (screen.orientation?.angle ?? (Number.isFinite(window.orientation)?window.orientation:0)) * d;
    E.set(ori.beta * d, ori.alpha * d, -ori.gamma * d, 'YXZ');
    qT.setFromEuler(E); qT.multiply(q1); qT.multiply(qz.setFromAxisAngle(Z, -so));
    if(!sensorOrigin){sensorOrigin=qT.clone();sensorBase.copy(camera.quaternion)}
    sensorDelta.copy(sensorOrigin).invert().multiply(qT);
    if(settings.gain!==1){
      gainAngles.setFromQuaternion(sensorDelta,'YXZ');
      gainAngles.x*=settings.gain;gainAngles.y*=settings.gain;
      sensorDelta.setFromEuler(gainAngles);
    }
    qT.copy(sensorBase).multiply(sensorDelta);
    if(vr)levelPose(qT);
    if (camera.quaternion.angleTo(qT) > 0.004) camera.quaternion.slerp(qT, settings.motion);
  }
  if(vr)levelPose(camera.quaternion);
  camera.updateMatrixWorld();
}
screen.orientation?.addEventListener?.('change',rebaseMotion);
addEventListener('orientationchange',rebaseMotion);
const tv = new THREE.Vector3();
function scrOf(v){ tv.copy(v).project(effectCamera || camera); return [(tv.x + 1) / 2 * W, (1 - tv.y) / 2 * H, tv.z]; }
function rayDir(x, y){ return new THREE.Vector3(x / W * 2 - 1, -(y / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize(); }
function fwd(){ return new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); }
function flatFwd(){ const f = fwd(); f.y *= 0.5; return f.normalize(); }

/* ---------- floating screens ---------- */
const panels = [];
function makePanel(html, w, cls, dist){
  const el = document.createElement('div');
  el.className = 'panel ' + (cls || ''); el.style.width = w + 'px'; el.innerHTML = html;
  const o = new CSS3DObject(el); o.userData.dist = dist || 1600; o.userData.defaultDist=o.userData.dist;el._obj = o; scene.add(o); panels.push(o); return o;
}
const q = (o, s) => o.element.querySelector(s);
const vid = makePanel(`
  <div class="scr"><iframe class="yt" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
  <div class="grab"></div>
  <div class="bar">
    <button data-act="back">−10s</button><button data-act="play" class="playB">Play</button><button data-act="fwd">+10s</button>
    <button data-act="flat" data-p="vid">👆 Touch</button><button data-act="mute" class="muteB">Sound on</button><button data-act="closer">Bigger</button><button data-act="farther">Smaller</button>
  </div>`, 760, '', 1950);
vid.element.hidden=true;
const info = makePanel(`
  <h2>How to select</h2>
  <p><b>Point and hold</b> Aim the index finger until the progress ring completes. Move away to select again.</p>
  <p><b>Move windows</b> Hold Move, move your finger, then hold still to drop. Use Larger/Smaller and Maximise.</p>
  <p><b>Double pinch</b> is also available. Close and reopen thumb and index twice.</p>
  <p><b>Screen double-tap</b> works as a fallback.</p>
  <p><b>Head gaze</b> in Controls lets you select by looking and holding.</p>
  <p><b>Home / Close / Clear / Auto</b> are always available at the bottom.</p>
  <p>Optional hand tracking: point your index finger at a button to aim.</p>
  <p><b>Pinch</b> thumb + index, then release on the same target to click</p>
  <p><b>Pinch + hold</b> on a screen to move it, on a 3D object to spin it</p>
  <p><b>Both hands pinching</b>, pull apart to resize</p>
  <p><b>Open palm, hold still</b> for the menu</p>`, 400, 'info');
const web = makePanel(`
  <div class="wbar"><button data-act="wBack">Back</button><button data-act="wReload">Reload</button>
    <a class="btn wOpen" target="_blank" rel="noopener">Open in Safari</a><button data-act="flat" data-p="web">👆 Touch</button><button data-act="wClose">Close</button></div>
  <div class="wbox"><iframe class="wf" referrerpolicy="no-referrer"></iframe><div class="wtip">Blank page? That site blocks being opened inside other apps. Tap "Open in Safari".</div></div>
  <div class="wlinks">${[['Wikipedia','https://en.m.wikipedia.org/wiki/Virtual_reality'],['Maps','https://maps.google.com/maps?q=Coimbatore&output=embed'],['OpenStreetMap','https://www.openstreetmap.org/export/embed.html?bbox=76.90,10.98,77.02,11.06&layer=mapnik'],['Hacker News','https://news.ycombinator.com/'],['Example','https://example.com/']]
    .map(([n, u]) => `<button data-act="wGo" data-u="${u}">${n}</button>`).join('')}</div>`, 720, 'webp', 1300);
web.element.hidden = true;
const KROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const kb = makePanel(`<div class="kout"><span class="ktext"></span><i class="kcar"></i></div>
  ${KROWS.map(r => `<div class="krow">${[...r].map(c => `<button class="key" data-act="key" data-k="${c}">${c}</button>`).join('')}</div>`).join('')}
  <div class="krow"><button class="key" data-act="key" data-k=".">.</button><button class="key" data-act="key" data-k="/">/</button><button class="key wide" data-act="key" data-k=" ">space</button><button class="key" data-act="key" data-k="-">-</button><button class="key" data-act="bksp">⌫</button></div>
  <div class="krow"><button data-act="kClear">Clear</button><button data-act="kGo" class="kgo">Search / Go</button><button data-act="kYT">YouTube</button><button data-act="kStock">Stock chart</button><button data-act="kClose">Close</button></div>`, 760, 'kbp', 1350);
kb.element.hidden = true;
const PLAYLISTS = [['Top Hits', '37i9dQZF1DXcBWIGoYBM5M'], ['Top 50 India', '37i9dQZEVXbLZ52XmnySJg'], ['Top 50 Global', '37i9dQZEVXbMDoHDwVN2tF'], ['Lofi beats', '37i9dQZF1DWWQRwui0ExPn']];
const sp = makePanel(`
  <div class="wbar"><b style="font-size:22px;align-self:center;margin-right:auto;padding-left:6px">♫ Spotify</b><button data-act="flat" data-p="sp">👆 Touch</button><button data-act="spClose">Close</button></div>
  <div class="wbox" style="height:380px;background:#121212"><div class="spHost"></div></div>
  <div class="bar" style="margin-top:10px"><button data-act="spBack">−15s</button><button data-act="spToggle" class="spPlay">Play</button><button data-act="spFwd">+15s</button></div>
  <div class="wlinks">${PLAYLISTS.map(([n, id]) => `<button data-act="spList" data-id="${id}">${n}</button>`).join('')}</div>`, 720, 'spp', 1300);
sp.element.hidden = true;
let spCtl = null, spPaused = true, spPos = 0, spQueued = null;
function spInit(){
  if (window._spLoading) return; window._spLoading = true;
  window.onSpotifyIframeApiReady = api => {
    const host = q(sp, '.spHost');
    api.createController(host, {uri: 'spotify:playlist:' + PLAYLISTS[0][1], width: '100%', height: '380'}, c => {
      spCtl = c;
      c.addListener('playback_update', e => { spPaused = e.data.isPaused; spPos = e.data.position / 1000; q(sp, '.spPlay').textContent = spPaused ? 'Play' : 'Pause'; });
      if (spQueued){ c.loadUri(spQueued); spQueued = null; }
    });
  };
  const sc = document.createElement('script'); sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true;
  sc.onerror = () => toast('Spotify could not load right now'); document.head.appendChild(sc);
}
/* PS5 cast: Mac (PS Remote Play window) -> WebRTC -> this screen */
const ps = makePanel(`
  <div class="wbar"><b style="font-size:22px;align-self:center;margin-right:auto;padding-left:6px">Remote browser / cast</b>
    <button data-act="psCode">Enter code</button><button data-act="gameMode" class="gmB">⚡ Game mode</button><button data-act="psUnmute" class="psSnd">🔊 Sound</button><button data-act="psClose">Close</button></div>
  <div class="scr"><canvas class="castC" width="1280" height="720"></canvas></div>
  <p class="sub psSt" style="margin:10px 6px 0">On a computer, run the included browser companion or open cast.html. Pair using the code.</p>`, 960, 'psp', 1950);
ps.element.hidden = true;

/* the stream plays in a tiny hidden <video>; frames are painted onto a canvas in the 3D screen
   (iPhone drops video pictures inside tilted 3D layers, canvases don't have that bug) */
const castV = document.createElement('video');
castV.playsInline = true; castV.muted = true; castV.autoplay = true; castV.setAttribute('playsinline', '');
castV.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
document.body.appendChild(castV);
const castC = q(ps, '.castC'), castX = castC.getContext('2d');
function paintCast(){
  if (!document.hidden && !vr && castV.readyState >= 2 && !ps.element.hidden){
    const vw = castV.videoWidth || 16, vh = castV.videoHeight || 9, k = Math.min(1280 / vw, 720 / vh), w = vw * k, h = vh * k;
    castX.fillStyle = '#000'; castX.fillRect(0, 0, 1280, 720);
    castX.drawImage(castV, (1280 - w) / 2, (720 - h) / 2, w, h);
  }
  if (castV.requestVideoFrameCallback) castV.requestVideoFrameCallback(paintCast); else requestAnimationFrame(paintCast);
}
const psSt=t=>{q(ps,'.psSt').textContent=t;ps.element.dispatchEvent(new Event('surfacechange'))};
castC.addEventListener('click',e=>{if(vr||!remote.controlled)return;const b=castC.getBoundingClientRect();remote.send('click',{x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height})});
const remote=new RemoteReceiver(castV,t=>{psSt(t);if(castV.srcObject)paintCastOnce();if(remote.controlled&&queuedURL){const u=queuedURL;queuedURL='';remote.send('navigate',{url:u})}});
let paintingCast=false;
function paintCastOnce(){if(!paintingCast){paintingCast=true;paintCast()}}
function castConnect(code){front(ps);remote.connect(code)}
function psSound(){ const v = castV; if (!v.srcObject) return false; v.muted = false; v.volume = 1; v.play().catch(() => toast('Sound needs a physical phone tap')); q(ps, '.psSnd').textContent = '🔊 On'; return true; }
const SYMS = [['Apple', 'NASDAQ:AAPL'], ['Nvidia', 'NASDAQ:NVDA'], ['Tesla', 'NASDAQ:TSLA'], ['Bitcoin', 'BITSTAMP:BTCUSD'], ['Ethereum', 'BITSTAMP:ETHUSD'], ['USD/INR', 'FX_IDC:USDINR'], ['Gold', 'TVC:GOLD'], ['Crude oil', 'TVC:USOIL']];
const INDIA = [['NIFTY 50', 'NSE:NIFTY'], ['Bank Nifty', 'NSE:BANKNIFTY'], ['Reliance', 'NSE:RELIANCE'], ['TCS', 'NSE:TCS'], ['HDFC Bank', 'NSE:HDFCBANK']];
const stocks = makePanel(`
  <div class="wbar"><b class="stTitle" style="font-size:22px;align-self:center;margin-right:auto;padding-left:6px">Markets</b>
    <button data-act="stOverview">Market overview</button><button data-act="stClose">Close</button></div>
  <div class="wbox" style="background:#131722"><iframe class="stf" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
  <div class="wlinks">${SYMS.map(([n, s]) => `<button data-act="stSym" data-s="${s}" data-n="${n}">${n}</button>`).join('')}</div>
  <p class="sub" style="margin:10px 6px 6px">Indian stocks (NSE/BSE) can't be shown inside other apps. Tap one with your finger to open it in TradingView:</p>
  <div class="wlinks">${INDIA.map(([n, s]) => `<a class="btn" target="_blank" rel="noopener" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(s)}">${n} ↗</a>`).join('')}</div>`, 760, 'stockp', 1300);
stocks.element.hidden = true;
function stockChart(sym, name){
  q(stocks, '.stTitle').textContent = name || sym;
  q(stocks, '.stf').src = 'https://s.tradingview.com/widgetembed/?symbol=' + encodeURIComponent(sym) + '&interval=D&theme=dark&style=1&locale=in&hidesidetoolbar=1&symboledit=1&saveimage=0&withdateranges=1';
}
function stockOverview(){
  q(stocks, '.stTitle').textContent = 'Markets';
  const cfg = {colorTheme: 'dark', dateRange: '1D', showChart: true, locale: 'en', isTransparent: false, width: '100%', height: '100%',
    tabs: [{title: 'US', symbols: [{s: 'NASDAQ:AAPL', d: 'Apple'}, {s: 'NASDAQ:NVDA', d: 'Nvidia'}, {s: 'NASDAQ:MSFT', d: 'Microsoft'}, {s: 'NASDAQ:TSLA', d: 'Tesla'}]},
           {title: 'Crypto', symbols: [{s: 'BITSTAMP:BTCUSD', d: 'Bitcoin'}, {s: 'BITSTAMP:ETHUSD', d: 'Ethereum'}]},
           {title: 'Forex & gold', symbols: [{s: 'FX_IDC:USDINR', d: 'USD/INR'}, {s: 'FX:EURUSD', d: 'EUR/USD'}, {s: 'TVC:GOLD', d: 'Gold'}, {s: 'TVC:USOIL', d: 'Crude oil'}]}]};
  q(stocks, '.stf').src = 'https://s.tradingview.com/embed-widget/market-overview/?locale=en#' + encodeURIComponent(JSON.stringify(cfg));
}
let kText = '';
function front(o, yOff = 0, yaw = 0){
  if(moveState&&moveState.panel!==o)finishMove(false);
  const dir=fwd().applyAxisAngle(UP,yaw);
  dir.y+=yOff;dir.normalize();
  if(o!==hub){
    selectedObject=null;hub.element.hidden=true;
    if(vr){
      // Free the viewing direction before bringing a previously distant window forward.
      for(const other of panels){
        if(other===o||other===dock||other===hub||other.element.hidden)continue;
        if(other.position.clone().normalize().dot(dir)>.93)
          place(other,dir.clone().applyAxisAngle(UP,.82),other.userData.dist);
      }
      if(!o.userData.visitedInVR){o.userData.visitedInVR=true;o.userData.dist=o===kb?settings.keyboardDepth:settings.depth}
    }
    lastWindow=o;o.userData.minimised=false;
  }
  o.element.hidden=false;toggleMenu(false);place(o,dir,o.userData.dist);
}
let browserTools;
function openWeb(input){showCinema(input)}
function showCinema(input='',kind='web',first=false,stay=false){
  if(!stay&&input&&originalMode()&&['web','youtube'].includes(kind)){goOriginal(input,kind);return}
  if(flatO)flatOff();
  if(mode!=='ui')setMode('ui');
  ++mediaRequest;video.pause();castV.muted=true;stopSphere();
  if(spCtl&&!spPaused)spCtl.pause();
  if(yt().hasAttribute('src')){yt().onload=null;yt().removeAttribute('src');ytState=-1}
  toggleMenu(false);kb.element.hidden=true;resetInput();
  cinemaBase=null;phoneCinema.open(input,kind,vr,first);
}
const clock = makePanel(`<div class="clk"><b class="t">--:--</b><span class="d"></span></div>`, 330, 'clockp');
const wx = makePanel(`<div class="wx"><div class="wxTop"><b class="wxT">--°</b><span class="wxI">⛅</span></div>
  <div id="wxC" class="wxC">Getting weather…</div><div class="sub wxL"></div><div class="hrs wxH"></div></div>`, 380, 'wxp');

function tickClock(){
  const d = new Date();
  q(clock, '.t').textContent = d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  q(clock, '.d').textContent = d.toLocaleDateString([], {weekday: 'long', day: 'numeric', month: 'short'});
}
tickClock(); setInterval(tickClock, 5000);

function place(o, dir, dist){ o.position.copy(dir).normalize().multiplyScalar(dist); o.lookAt(0, 0, 0); }
function layout(){
  const f = flatFwd();
  [kb,sp,stocks,ps].forEach((p,i)=>place(p,f.clone().applyAxisAngle(UP,(i-1.5)*.65+Math.PI),p.userData.dist));
  if(!media.element.hidden)place(media,f.clone().applyAxisAngle(UP,-.85),media.userData.dist);
  place(vid, fwd(), vid.userData.dist);
  place(info, f.clone().applyAxisAngle(UP, -1.3), info.userData.dist);
  place(web, f.clone().applyAxisAngle(UP, -0.7), web.userData.dist);
  place(clock, f.clone().applyAxisAngle(UP, 0.6).add(new THREE.Vector3(0, .22, 0)), clock.userData.dist);
  place(wx, f.clone().applyAxisAngle(UP, 0.6).add(new THREE.Vector3(0, -.2, 0)), wx.userData.dist);
}
function resizeP(o, k){ o.userData.dist = THREE.MathUtils.clamp(o.userData.dist * k, 420, 3000); place(o, o.position.clone(), o.userData.dist); }

/* ---------- weather (Open-Meteo, no key) ---------- */
const WMO = c => c === 0 ? ['☀️', 'Clear'] : c <= 2 ? ['⛅', 'Partly cloudy'] : c === 3 ? ['☁️', 'Cloudy'] : c <= 48 ? ['🌫️', 'Fog'] :
  c <= 57 ? ['🌦️', 'Drizzle'] : c <= 67 ? ['🌧️', 'Rain'] : c <= 77 ? ['❄️', 'Snow'] : c <= 82 ? ['🌦️', 'Showers'] : ['⛈️', 'Thunderstorm'];
async function loadWeather(){
  let lat = 11.0168, lon = 76.9558, name = 'Coimbatore';
  try {
    const p = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, {timeout: 8000, maximumAge: 600000}));
    lat = p.coords.latitude; lon = p.coords.longitude; name = '';
  } catch {}
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto`);
    const d = await r.json(), c = d.current, [ic, txt] = WMO(c.weather_code);
    q(wx, '.wxT').textContent = Math.round(c.temperature_2m) + '°';
    q(wx, '.wxI').textContent = ic;
    q(wx, '.wxC').textContent = `${txt} · H ${Math.round(d.daily.temperature_2m_max[0])}° L ${Math.round(d.daily.temperature_2m_min[0])}°`;
    const i0 = Math.max(0, d.hourly.time.findIndex(t => t >= c.time.slice(0, 13)));
    q(wx, '.wxH').innerHTML = [1, 2, 3, 4, 5].map(k => {
      const i = i0 + k, t = d.hourly.time[i]; if (!t) return '';
      return `<div>${t.slice(11, 13)}h<i>${WMO(d.hourly.weather_code[i])[0]}</i>${Math.round(d.hourly.temperature_2m[i])}°</div>`;
    }).join('');
    if (!name){
      try {
        const g = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`)).json();
        name = g.city || g.locality || g.principalSubdivision || 'Your location';
      } catch { name = 'Your location'; }
    }
    q(wx, '.wxL').textContent = `${name} · Humidity ${c.relative_humidity_2m}% · Wind ${Math.round(c.wind_speed_10m)} km/h`;
  } catch { q(wx, '.wxC').textContent = 'Weather unavailable right now'; }
}

/* ---------- YouTube via the embed's postMessage API ---------- */
let ytState = -1, ytTime = 0, muted = true, ytError='';
const yt = () => q(vid, '.yt');
function ytCmd(func, args = []){ yt().contentWindow && yt().contentWindow.postMessage(JSON.stringify({event: 'command', func, args}), 'https://www.youtube.com'); }
let ytId = '';
function loadYT(id){
  ytId = id; ytError='';const f = yt(); muted = true; ytState = -1; ytTime = 0;
  const origin = location.origin && location.origin !== 'null' ? '&origin=' + encodeURIComponent(location.origin) : '';
  f.onload = () => {f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'https://www.youtube.com');for(const event of ['onError','onAutoplayBlocked','onStateChange'])ytCmd('addEventListener',[event])};
  f.src = `https://www.youtube.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&mute=1${origin}`;
  syncBtns();
}
addEventListener('message', e => {
  if (e.origin!=='https://www.youtube.com' || e.source!==yt().contentWindow) return;
  let d; try { d = JSON.parse(e.data); } catch { return; }
  if(d?.event==='onError'){ytError='YouTube error '+d.info+' · Try another video or desktop casting.';toast(ytError);return}if(d?.event==='onAutoplayBlocked'){ytError='Playback needs a physical tap on the official player.';toast(ytError);return}const i = d && d.info; if (!i || typeof i !== 'object') return;
  if ('playerState' in i) ytState = i.playerState;
  if ('currentTime' in i) ytTime = i.currentTime;
  if ('muted' in i) muted = i.muted;
  syncBtns();
});
function syncBtns(){ q(vid, '.playB').textContent = ytState === 1 ? 'Pause' : 'Play'; q(vid, '.muteB').textContent = muted ? 'Sound on' : 'Mute'; }
function parseId(s){return youtubeId(s)}

/* ---------- space world ---------- */
let world = 'room', showSkel = true;
const stars = Array.from({length: 1400}, () => ({v: new THREE.Vector3().randomDirection().multiplyScalar(8000), s: Math.random() * 1.6 + .3, a: Math.random() * .7 + .3}));
const nebulas = [[0.6, 0.2, -1, '94,224,255'], [-1, 0.4, 0.2, '190,110,255'], [0.2, -0.3, 1, '255,120,170'], [0.3, 1, 0.2, '80,140,255']]
  .map(([x, y, z, c]) => ({v: new THREE.Vector3(x, y, z).normalize().multiplyScalar(8000), c}));
function drawEnv(){
  ex.fillStyle = '#03050b'; ex.fillRect(0, 0, W, H);
  for (const n of nebulas){
    const [x, y, z] = scrOf(n.v);
    if (z > 1 || !isFinite(x) || !isFinite(y) || Math.abs(x) > W * 4 || Math.abs(y) > H * 4) continue;
    const g = ex.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * .9);
    g.addColorStop(0, `rgba(${n.c},.32)`); g.addColorStop(1, `rgba(${n.c},0)`);
    ex.fillStyle = g; ex.fillRect(0, 0, W, H);
  }
  ex.fillStyle = '#fff';
  for (const s of stars){
    const [x, y, z] = scrOf(s.v);
    if (z > 1 || x < -5 || x > W + 5 || y < -5 || y > H + 5) continue;
    ex.globalAlpha = s.a; ex.fillRect(x, y, s.s, s.s);
  }
  ex.globalAlpha = 1;
}
function setWorld(m){
  world = ENVIRONMENTS.some(e=>e[0]===m)?m:'room'; environments.set(cinema?'room':world,mode==='immersiveGame'); document.body.classList.toggle('immersive',!['room','space'].includes(world)&&!cinema); cam.style.opacity = m === 'room' && passthrough && !cinema ? 1 : 0; env.style.display = m === 'space' && !cinema ? 'block' : 'none';
  $('#bRoom').classList.toggle('sel', m === 'room'); $('#bSpace').classList.toggle('sel', m === 'space');
}

/* ---------- 3D objects ---------- */
const objects = [];
const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .35, metalness: .2, ...o});
const MAKERS = [
  ['Planet', () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), std(0x3d7cff, {roughness: .6})));
    const ring = new THREE.Mesh(new THREE.RingGeometry(140, 205, 72), std(0xffc46b, {side: THREE.DoubleSide, transparent: true, opacity: .75}));
    ring.rotation.x = -1.2; g.add(ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), std(0xdddddd));
    moon.userData.orbit = 260; g.add(moon); g.userData.moon = moon; return g;
  }],
  ['Rocket', () => {
    const g = new THREE.Group(), red = std(0xff3b4e);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(42, 42, 190, 32), std(0xf2f4f8, {metalness: .4})));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(42, 95, 32), red); nose.position.y = 142; g.add(nose);
    const win = new THREE.Mesh(new THREE.SphereGeometry(17, 20, 14), std(0x5ee0ff, {metalness: .6, roughness: .1}));
    win.position.set(0, 40, 36); g.add(win);
    for (let i = 0; i < 3; i++){
      const fin = new THREE.Mesh(new THREE.BoxGeometry(6, 70, 55), red);
      const a = i * Math.PI * 2 / 3; fin.position.set(Math.sin(a) * 52, -80, Math.cos(a) * 52); fin.rotation.y = a; g.add(fin);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(30, 80, 24), new THREE.MeshBasicMaterial({color: 0xffa531}));
    flame.position.y = -135; flame.rotation.x = Math.PI; g.add(flame); g.userData.flame = flame; return g;
  }],
  ['Knot', () => new THREE.Group().add(new THREE.Mesh(new THREE.TorusKnotGeometry(85, 26, 180, 24), std(0xff4fd8, {metalness: .7, roughness: .2})))],
  ['Crystal', () => new THREE.Group().add(new THREE.Mesh(new THREE.IcosahedronGeometry(115, 0), std(0x5ee0ff, {flatShading: true, metalness: .3, roughness: .1, transparent: true, opacity: .9})))],
  ['Donut', () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(90, 45, 32, 64), std(0xc98a4b, {roughness: .8})));
    const icing = new THREE.Mesh(new THREE.TorusGeometry(90, 47, 32, 64, Math.PI * 2), std(0xff7eb8, {roughness: .4}));
    icing.scale.z = .55; icing.position.z = 14; g.add(icing); return g;
  }]
];
let nextObj = 0;let selectedObject=null;
function addObject(kind){
  const k = kind === undefined ? nextObj++ % MAKERS.length : kind, [name, make] = MAKERS[k];
  const g = make(); g.userData.isRoot = true; g.userData.spin = true; g.userData.kind = k;
  if (kind !== undefined){ glScene.add(g); objects.push(g); return g; }
  const n = objects.length, dir = fwd().applyAxisAngle(UP, ((n % 3) - 1) * .12);
  g.position.copy(dir.normalize()).multiplyScalar(850); g.scale.setScalar(.7); g.rotation.set(.3, 0, 0);
  glScene.add(g); objects.push(g);selectedObject=g;toast(name+' added. Open Objects to remove it.');
  return g;
}
const ray = new THREE.Raycaster();
function objAt(x, y){
  if (!objects.length) return null;
  ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), camera);
  const h = ray.intersectObjects(objects, true)[0]; if (!h) return null;
  let o = h.object; while (o && !o.userData.isRoot) o = o.parent; return o;
}
function animObjects(dt, t){
  for (const o of objects){
    if (o.userData.spin) o.rotation.y += dt * .5;
    const m = o.userData.moon; if (m) m.position.set(Math.cos(t * .8) * 260, Math.sin(t * .8) * 40, Math.sin(t * .8) * 260);
    const f = o.userData.flame; if (f) f.scale.y = .8 + Math.sin(t * 30) * .2;
  }
}

/* ---------- modes: ui / draw / game ---------- */
let mode = 'ui';
function setMode(m){
  if(moveState)finishMove(false);
  if (mode === 'game' && m !== 'game') endGame();
  if(mode==='arcade'&&m!=='arcade'){arcadePanel.element.hidden=true;arcade.paused=true;}
  if(mode==='immersiveGame'&&m!=='immersiveGame'){wheel.reset();gameTouch=stick=null;keysDown.clear();gameHold.reset();immersiveGame.clear();gameHud.element.hidden=true;for(const o of savedGameObjects)o.visible=true;savedGameObjects=[];if(savedGameWorld){centreView(savedGameWorld);setWorld(savedGameWorld);environments.set(savedGameWorld,false);savedGameWorld=null}if(savedGamePanels){for(const p of savedGamePanels)if(p!==gameHud)p.element.hidden=false;savedGamePanels=null}}
  if(vr)hub.element.hidden=true;
  mode = m; if(vr){refreshDock();arrangeDock()} $('#drawBar').hidden = m !== 'draw'; $('#gameBar').hidden = m !== 'game';
  toggleMenu(false);
}
/* air drawing: strokes live in 3D, hand size sets depth */
const strokes = []; let stroke = null, penColor = '#5ee0ff';
let penLine = false, brush=1;
function onPanel(o, x, y){
  const d = rayDir(x, y), n = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion), den = n.dot(d);
  if (Math.abs(den) < 1e-4) return null;
  const hit = d.multiplyScalar(n.dot(o.position) / den), loc = o.worldToLocal(hit); loc.z = 3; return loc;
}
const strokeWorld = (s, v) => s.panel ? s.panel.localToWorld(v.clone()) : v;
function penPoint(x, y, size){
  const d = THREE.MathUtils.clamp(110000 / Math.max(size, 40), 450, 1700);
  return rayDir(x, y).multiplyScalar(d);
}
/* pop game */
const balloons = [], parts = [];
let game = null;
function disposeObject(o){glScene.remove(o);o.traverse(child=>{child.geometry?.dispose();child.material?.dispose()})}
function startGame(){
  setMode('game'); balloons.forEach(disposeObject); balloons.length = 0;
  game = {t: 60, score: 0, spawn: 0, f: flatFwd()};
  toast('Touch balloons with your fingertip!');
}
function spawnBalloon(){
  const g = new THREE.Group(), col = new THREE.Color().setHSL(Math.random(), .85, .58);
  const b = new THREE.Mesh(new THREE.SphereGeometry(60, 28, 20), std(col, {roughness: .25, metalness: .1})); b.scale.y = 1.15; g.add(b);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(9, 14, 10), std(col)); knot.position.y = -72; knot.rotation.x = Math.PI; g.add(knot);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -78, 0), new THREE.Vector3(8, -150, 0), new THREE.Vector3(-4, -220, 0)]), new THREE.LineBasicMaterial({color: 0xffffff})));
  const dir = game.f.clone().applyAxisAngle(UP, (Math.random() - .5) * 2.2); dir.y += Math.random() * .3 - .3; dir.normalize();
  g.position.copy(dir).multiplyScalar(900 + Math.random() * 500);
  g.userData = {vy: 45 + Math.random() * 50, life: 0, col: '#' + col.getHexString(), ph: Math.random() * 6};
  glScene.add(g); balloons.push(g);
}
function updGame(dt, tips){
  if (!game) return;
  game.t -= dt; game.spawn -= dt;
  if (game.spawn <= 0){ spawnBalloon(); game.spawn = Math.max(.45, .95 - (60 - game.t) * .008); }
  const fl = focal();
  for (let i = balloons.length - 1; i >= 0; i--){
    const b = balloons[i], u = b.userData; u.life += dt;
    b.position.y += u.vy * dt; b.position.x += Math.sin(u.life * 2 + u.ph) * 12 * dt;
    if (u.life > 10){ disposeObject(b); balloons.splice(i, 1); continue; }
    const [x, y, z] = scrOf(b.position); if (z > 1) continue;
    const depth = -tv.copy(b.position).applyMatrix4(camera.matrixWorldInverse).z;
    const r = 70 * fl / depth;
    if (tips.some(p => Math.hypot(p[0] - x, p[1] - y) < r * 1.15)){
      game.score++; disposeObject(b); balloons.splice(i, 1);
      for (let k = 0; k < 16; k++){ const a = Math.random() * 7, s = 120 + Math.random() * 260; parts.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .6, c: u.col}); }
    }
  }
  $('#score').textContent = `${game.score} popped · ${Math.ceil(game.t)}s`;
  if (game.t <= 0) setMode('ui');
}
function endGame(){
  if (!game) return;
  let best = 0; try { best = Math.max(+localStorage.getItem('skv-best') || 0, game.score); localStorage.setItem('skv-best', best); } catch { best = game.score; }
  toast(`Game over! ${game.score} popped · Best ${best}`);
  balloons.forEach(disposeObject); balloons.length = 0; game = null;
}
function drawFx(dt){
  fx.clearRect(0, 0, W, H);
  fx.lineCap = fx.lineJoin = 'round';
  for (const s of strokes){
    if (s.pts.length < 2) continue;
    if (s.panel && s.panel.element.hidden) continue;
    const w = (s.brush || 1) * (s.panel ? 6 : 9) * 1000 / strokeWorld(s, s.pts[0]).length();
    for (const [lw, alpha, col] of [[w * 2.6, .25, s.c], [w, 1, s.c], [w * .35, .9, '#fff']]){
      fx.globalAlpha = alpha; fx.strokeStyle = col; fx.lineWidth = lw; fx.beginPath();
      let pen = false;
      for (const v of s.pts){
        const [x, y, z] = scrOf(strokeWorld(s, v));
        if (z > 1){ pen = false; continue; }
        pen ? fx.lineTo(x, y) : fx.moveTo(x, y); pen = true;
      }
      fx.stroke();
    }
  }
  fx.globalAlpha = 1;
  for (let i = parts.length - 1; i >= 0; i--){
    const p = parts[i]; p.l -= dt; if (p.l <= 0){ parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
    fx.globalAlpha = p.l / .6; fx.fillStyle = p.c; fx.beginPath(); fx.arc(p.x, p.y, 6, 0, 7); fx.fill();
  }
  fx.globalAlpha = 1;
}

/* ---------- actions (finger tap, point-and-hold, or pinch) ---------- */
const menu = $('#menu');
/* palm launcher: open palm -> app ring around your hand */
const APPS = [
  ['YouTube', '▶', '#ff2d2d', 'ytHere'], ['Browser', '🌐', '#3d7cff', 'webHere'], ['Spotify', '♫', '#1db954', 'spotify'],
  ['Maps', '📍', '#34a853', 'maps'], ['Keyboard', '⌨', '#6c7385', 'kb'], ['Draw', '✎', '#ff4f9a', 'draw'],
  ['Pop game', '🎈', '#ffb020', 'game'], ['3D', '🧊', '#14b8d6', 'obj'], ['Space', '✦', '#6b4cff', 'worldT'],
  ['Weather', '☀', '#f5a623', 'wxHere'], ['Instagram', '◎', '#d62976', 'ext', 'https://instagram.com'],
  ['X', '𝕏', '#222', 'ext', 'https://x.com'], ['Stocks', '📈', '#0f9d58', 'stHere'], ['Netflix', 'N', '#e50914', 'ext', 'https://www.netflix.com'], ['Snapshot', '📸', '#ff7a1a', 'snap'], ['Screen cast', '▣', '#2f5bd3', 'psHere'], ['Settings', '⚙', '#555b6e', 'menu'], ['Environments','✦','#567d98','environments'], ['Games','◈','#b05a89','arcadeMenu'], ['Remote browser','▣','#26747c','remoteOpen']
];
const ringEl = $('#ring');
ringEl.innerHTML = APPS.map(([n, ic, c, a, u], i) => {
  const ang = -Math.PI / 2 + i * Math.PI * 2 / APPS.length, R = 152;
  return `<button class="app" data-act="${a}" ${u ? `data-u="${u}"` : ''} style="left:${(Math.cos(ang) * R).toFixed(1)}px;top:${(Math.sin(ang) * R).toFixed(1)}px;background:${c};animation-delay:${i * 18}ms">${ic}<span>${n}</span></button>`;
}).join('') + `<button class="app rclose" data-act="ringClose" style="left:0;top:0;background:rgba(0,0,0,.55)">✕<span>Close</span></button>`;
let ringOn = false, ringKeep = 0, ringX = 0, ringY = 0;
function showRing(x, y){ if(vr){if(palmLock)return;palmLock=true;openHub('Apps');return} ringOn = true; ringKeep = 3.5; ringEl.hidden = false; ringX = x; ringY = y; ringAt(x, y, 1); ringEl.innerHTML = ringEl.innerHTML; }
function hideRing(){ ringOn = false; ringEl.hidden = true; }
function ringAt(x, y, k = .35){
  const R = 185; x = Math.min(Math.max(x, R), W - R); y = Math.min(Math.max(y, R + 40), H - R - 20);
  ringX += (x - ringX) * k; ringY += (y - ringY) * k; ringEl.style.transform = `translate(${ringX}px,${ringY}px)`;
}
function toggleMenu(v){ menu.hidden = v === undefined ? !menu.hidden : !v; }
let toastT;
function toast(t){ lastToast=t;toastUntil=performance.now()+2600;markDock();const el = $('#toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => el.style.opacity = 0, 2200); }
const acts = {
  menu: () => toggleMenu(), close: () => toggleMenu(false),
  play: () => ytCmd(ytState === 1 ? 'pauseVideo' : 'playVideo'),
  back: () => ytCmd('seekTo', [Math.max(0, ytTime - 10), true]),
  fwd: () => ytCmd('seekTo', [ytTime + 10, true]),
  mute: () => { ytCmd(muted ? 'unMute' : 'mute'); muted = !muted; syncBtns(); if (!muted) toast('Silent? Tap the Unmute button on the video itself once with your finger'); },
  closer: () => resizeP(vid, 0.82), farther: () => resizeP(vid, 1.22),
  room: () => setWorld('room'), space: () => setWorld('space'),
  wGo: e => { openWeb(e.dataset.u); },
  wOpenUrl: () => { const v = $('#wurl').value.trim(); if (!v) return toast('Type a website or a search'); openWeb(v); toggleMenu(false); },
  wClose: () => { web.element.hidden = true; },
  ytHere: () => front(vid),
  spotify: () => { if(vr){openWeb('https://open.spotify.com/');return} spInit(); front(sp); toast('First time: press 👆 Touch, then tap Spotify\'s play button with your finger'); },
  spToggle: () => spCtl ? spCtl.togglePlay() : toast('Spotify is still loading'),
  spBack: () => spCtl && spCtl.seek(Math.max(0, spPos - 15)), spFwd: () => spCtl && spCtl.seek(spPos + 15),
  spList: e => { const u = 'spotify:playlist:' + e.dataset.id; spCtl ? spCtl.loadUri(u) : (spQueued = u); },
  spClose: () => { sp.element.hidden = true; if (spCtl && !spPaused) spCtl.pause(); },
  maps:()=>openWeb('https://maps.google.com/maps?output=embed'),
  wxHere: () => { front(wx); $('#bWx').textContent = 'Hide weather'; },
  worldT: () => setWorld(world === 'room' ? 'space' : 'room'),
  ext:e=>openWeb(e.dataset.u),
  kClose: () => { kb.element.hidden = true; },
  kGo:()=>kText.trim()?openWeb(kText.trim()):toast('Type something first'),
  kYT:()=>showCinema(kText.trim(),'youtube'),
  ringClose: () => hideRing(),
  psHere: () => { front(ps); if (!castV.srcObject) toast('On your computer open the cast page, then choose Enter code here'); },
  psCode: () => { toggleMenu(true); $('#castCode').focus(); },
  castGo: () => { castConnect($('#castCode').value.trim()); },
  psUnmute: () => { if (!psSound()) toast('Connect to a desktop first'); },
  gameMode: e => { handsPaused = !handsPaused; if (handsPaused) res = null; e.textContent = handsPaused ? '⚡ Game mode: ON' : '⚡ Game mode'; toast(handsPaused ? 'Hand tracking paused for less lag. Use finger taps' : 'Hand tracking back on'); },
  psClose: () => { ps.element.hidden = true; },
  snap: () => snapshot(), shotClose: () => { $('#shot').hidden = true; },
  sound: () => { if (!ps.element.hidden && psSound()) return toast('PS5 sound on'); ytCmd('unMute'); ytCmd('setVolume', [100]); muted = false; syncBtns(); if(vr)toast('For online video audio, use a desktop tab cast.');else toast('If silent, tap the video player directly.'); },
  flat: e => { const o = NAMED[e.dataset.p]; if (o) flatOn(o); },
  flatOff: () => flatOff(),
  beep: () => { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 660; g.gain.value = .25; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + .4);
      toast('Heard a beep? Then the phone is fine. If not: volume up, Silent mode off'); } catch { toast('Tap Sound test with your finger'); } },
  resetLayout: () => {
    try { localStorage.removeItem(LKEY); } catch {}
    for(const p of panels){
      p.scale.setScalar(1);p.userData.prev=null;p.userData.viewZoom=1;
      p.userData.dist=vr&&p!==hub&&p!==dock?(p===kb?settings.keyboardDepth:settings.depth):p.userData.defaultDist;
    }
    layout();arrangeDock();toast('Window positions and sizes reset');
  },
  stHere: () => { if (!q(stocks, '.stf').src) stockOverview(); front(stocks); },
  stSym: e => stockChart(e.dataset.s, e.dataset.n), stOverview: () => stockOverview(), stClose: () => { stocks.element.hidden = true; },
  kStock: () => { let t = kText.trim().toUpperCase().replace(/\s+/g, ''); if (!t) return toast('Type a stock symbol, like AAPL or BTCUSD'); stockChart(t, t); front(stocks); },
  swapLR: () => { swapLR = !swapLR; toast('Swapped. Your hands are now labelled the other way'); },
  recenter: () => { if(vr&&world!=='room'){recoverCentre();return}sensorOrigin=null;homeYaw=yawOf(flatFwd());layout();arrangeDock(); objects.forEach((o, i) => o.position.copy(flatFwd().applyAxisAngle(UP, (i - (objects.length - 1) / 2) * .35)).multiplyScalar(900)); toast('Moved everything in front of you'); },
  skel: e => { showSkel = !showSkel; e.textContent = showSkel ? 'Hide hands' : 'Show hands'; },
  wx: e => { wx.element.hidden = !wx.element.hidden; e.textContent = wx.element.hidden ? 'Show weather' : 'Hide weather'; },
  load:()=>showCinema($('#url').value.trim(),'youtube'),
  draw: () => { setMode('draw'); toast('Pinch and move to draw. Hand closer = nearer'); },
  game: () => startGame(),
  obj: () => openHub('Objects'),
  clearObj: () => clearObjects(),
  col: e => { penColor = e.dataset.c; document.querySelectorAll('.sw').forEach(b => b.classList.toggle('sel', b === e)); },
  pBig: e => resizeP(e.closest('.panel')._obj, 0.85), pSmall: e => resizeP(e.closest('.panel')._obj, 1.18),
  keepDraw: e => { keepDraw = !keepDraw; try { localStorage.setItem('skv-keepdraw', keepDraw ? '1' : ''); } catch {} e.textContent = 'Keep drawings: ' + (keepDraw ? 'On' : 'Off'); },
  penMode: e => { penLine = !penLine; e.textContent = penLine ? '／ Line' : '✎ Free'; toast(penLine ? 'Line: pinch at start, move, let go at end' : 'Free drawing'); },
  undo: () => strokes.pop(), clearDraw: () => { strokes.length = 0; toast('Drawings cleared'); },
  exitMode: () => setMode('ui')
};
function run(b){
  if(!b||!b.isConnected||b.disabled)return;
  if(moveState&&!['cancelMove','dropMove','homeMenu','closeActive','clearScene','recenter'].includes(b.dataset.act))return;
  pointHold.cancel();resetAir();
  tapSelector.reset();if(tapHighlight){tapHighlight.classList.remove('armed');tapHighlight=null}
  b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 180);
  const inRing = !!b.closest('#ring');
  const f = acts[b.dataset.act]; f && f(b);
  if (inRing) hideRing();
}
document.addEventListener('click', e => { const b=e.target.closest('[data-act]'); if(b){e.preventDefault();run(b)} });

/* ---------- grabbing screens and objects ---------- */
function inQuad(x, y, qd){
  let s = 0;
  for (let i = 0; i < 4; i++){
    const a = qd[i], b = qd[(i + 1) % 4], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (c){ if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; }
  }
  return true;
}
function panelAt(x, y){
  if(vr)return headset.hit(x,y,W,H)?.panel || null;
  let best = null;
  for (const o of panels){
    const el = o.element; if (el.hidden) continue;
    const w = el.offsetWidth / 2 + 30, h = el.offsetHeight / 2 + 30; if (!w || !h) continue;
    const qd = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([a, b]) => scrOf(o.localToWorld(new THREE.Vector3(a, b, 0))));
    if (qd.some(p => p[2] > 1 || !isFinite(p[0]))) continue;
    if (inQuad(x, y, qd)){ const c = scrOf(o.position), d = Math.hypot(c[0] - x, c[1] - y); if (!best || d < best.d) best = {o, d}; }
  }
  return best && best.o;
}
let drag = null;  // {kind:'panel'|'obj', o, ...}
function startDrag(kind, o, x, y){
  if (kind === 'panel'){
    const c=scrOf(o.position);
    drag={kind,o,ox:c[0]-x,oy:c[1]-y,span0:0,original:o.position.clone(),zoom:o.userData.viewZoom||1,scale:o.scale.x};
    if(o!==hub&&o!==dock)lastWindow=o;
    o.element.classList.add('held');
  }
  else { selectedObject=o;drag = {kind, o, x0: x, y0: y, ry: o.rotation.y, rx: o.rotation.x, span0: 0}; o.userData.spin = false; }
}
function endDrag(cancel=false){
  if (!drag) return;
  if(cancel&&drag.kind==='panel'){
    drag.o.position.copy(drag.original);drag.o.lookAt(0,0,0);
    drag.o.userData.viewZoom=drag.zoom;drag.o.scale.setScalar(drag.scale);
  }
  if (drag.kind === 'panel') drag.o.element.classList.remove('held'); else setTimeout(((o) => () => o.userData.spin = true)(drag.o), 2500);
  drag = null;
}
function dragTo(x, y){
  if (drag.kind === 'panel'){
    const cx=THREE.MathUtils.clamp(x+drag.ox,W*.12,W*.88);
    const cy=THREE.MathUtils.clamp(y+drag.oy,H*.15,H*.76);
    place(drag.o,rayDir(cx,cy),drag.o.userData.dist);
  }
  else { drag.o.rotation.y = drag.ry + (x - drag.x0) * .012; drag.o.rotation.x = drag.rx + (y - drag.y0) * .012; }
}
function twoHandScale(span){
  if (!drag.span0){ drag.span0 = span; drag.d0 = vr&&drag.kind==='panel'?(drag.o.userData.viewZoom||1):drag.o.scale.x; }
  const k = span / drag.span0;
  if (drag.kind === 'panel'){
    if(vr)drag.o.userData.viewZoom=THREE.MathUtils.clamp(drag.d0*k,.6,2);
    else drag.o.scale.setScalar(THREE.MathUtils.clamp(drag.d0*k,.4,2));
  }
  else {drag.o.scale.setScalar(THREE.MathUtils.clamp(drag.d0 * k,.3,4));drag.o.position.copy(rayDir(cur.x,cur.y)).multiplyScalar(drag.o.position.length())}
}
/* finger fallback on screens and objects */
let touchDrag = false;
document.addEventListener('dblclick', e => { if (e.target.closest('[data-act],input,iframe')) return; const p = e.target.closest('.panel'); if (p) focusToggle(p._obj); });
document.addEventListener('pointerdown', e => {
  if(!vr&&active&&!phoneCinema.active&&e.target.closest('[data-act=moveWindow]')){
    const p=e.target.closest('.panel')?._obj;
    if(p){e.target.setPointerCapture?.(e.pointerId);startDrag('panel',p,e.clientX,e.clientY);touchDrag=true;e.preventDefault()}
    return;
  }
  if(phoneCinema.active || vr || !active || mode==='immersiveGame'|| e.target.closest('[data-act],input,iframe,canvas,#menu,.tbar,dialog')) return;
  const p = e.target.closest('.panel');
  if (p) startDrag('panel', p._obj, e.clientX, e.clientY);
  else { const o = objAt(e.clientX, e.clientY); if (!o) return; startDrag('obj', o, e.clientX, e.clientY); }
  touchDrag = true; e.preventDefault();
});
document.addEventListener('pointermove', e => { if (!vr && drag && touchDrag) dragTo(e.clientX, e.clientY); });
document.addEventListener('pointerup', () => { if (touchDrag){ endDrag(); touchDrag = false; } });

/* ---------- hand tracking ---------- */
let hl = null, res = null, lastT = -1, frames = 0, fps = 0, fpsT = performance.now();
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const PALM = [0, 1, 5, 9, 13, 17];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
let trackingRect;
function toScr(p){
  const r=trackingRect;
  return [r.x+p.x*r.width,r.y+p.y*r.height];
}
async function loadHands(st){
  const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver, HandLandmarker} = await import(base + '/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(base + '/wasm');
  const opts = d => ({baseOptions: {modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: d},
    runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: settings.confidence, minTrackingConfidence: settings.confidence,minHandPresenceConfidence:settings.confidence});
  try { hl = await HandLandmarker.createFromOptions(files, opts('GPU')); }
  catch { st('GPU busy, using CPU…'); hl = await HandLandmarker.createFromOptions(files, opts('CPU')); }
}
let handsPaused=false,inferenceAt=-Infinity,lastGood=0,pinchAt=-Infinity,pinchSample=-Infinity,primarySide='';
function track(now){
  if(now-lastGood>260)res=null;
  if (document.hidden || inputMode==='head' || handsPaused || !hl || !cam.srcObject?.active || cam.readyState < 2 || cam.currentTime === lastT || now-inferenceAt<1000/(economical?Math.min(15,settings.hz):settings.hz)) return;
  inferenceAt=now;
  lastT = cam.currentTime;
  try { res = hl.detectForVideo(cam, now); lastGood=now; frames++; } catch {}
}

const cur = {x: 0, y: 0, on: false};
let pinching = false, hoverEl = null, pend = null;
let palmT = 0, palmPos = null, palmLock = false, fistT = 0;
let dwellEl = null, dwellT = 0, dwellDone = null;
const dwellNeed = () => hoverEl && hoverEl.classList.contains('key') ? .38 : hoverEl && hoverEl.classList.contains('app') ? .4 : .55;
function pick(x, y){
  if($('#voiceSetup').open)return null;
  if(vr){const hit=headset.hit(x,y,W,H);return hit?.button||null}
  const el = document.elementFromPoint(x, y), b = el ? el.closest('[data-act]') : null;
  if (b && mode !== 'ui' && !b.closest('#hud,.arcadep,.gamehud')) return null;   // drawing/game: screens ignore your hand
  return b;
}
function setHover(el){ if (el === hoverEl) return; hoverEl && hoverEl.classList.remove('hover'); hoverEl = el; el && el.classList.add('hover'); }
let lastPinch = {o: null, t: 0}, playTimer = 0;
function focusToggle(o){
  if (o.userData.prev){
    const p = o.userData.prev; o.userData.dist = p.d; o.position.copy(p.pos); o.lookAt(0, 0, 0); o.userData.prev = null; toast('Sent back');
  } else {
    o.userData.prev = {pos: o.position.clone(), d: o.userData.dist};
    o.userData.dist = Math.min(o.userData.dist, 1050); front(o); toast('In front. Draw on it, or double-pinch again to send it back');
  }
}
const pinchGate=new PinchGate();let pendingClick=null,pendingMedia=null,pendingAim=null;
function pinchStart(size){
  pinching = true;
  const t = pick(cur.x,cur.y);        // sticky: use what you were aiming at before fingers closed
  if(t){pendingClick=t===dwellDone?null:t;pendingAim={x:cur.x,y:cur.y};return;}
  const m=mediaHit(cur.x,cur.y);if(m){pendingMedia=m;return;}
  if (mode === 'draw'){
    const p = panelAt(cur.x, cur.y), loc = p && onPanel(p, cur.x, cur.y);
    stroke = loc ? {c: penColor, panel: p, pts: [loc]} : {c: penColor, pts: [penPoint(cur.x, cur.y, size)]};
    stroke.brush=brush; stroke.line = penLine; strokes.push(stroke); return;
  }
  if (mode !== 'ui') return;
  const o = objAt(cur.x, cur.y);
  if (o){ startDrag('obj', o, cur.x, cur.y); return; }
  const p = panelAt(cur.x, cur.y), now = performance.now();
  if (p && lastPinch.o === p && now - lastPinch.t < 450){ clearTimeout(playTimer); lastPinch = {o: null, t: 0}; focusToggle(p); return; }
  if (p){ pend = {o: p, x: cur.x, y: cur.y, t: now, video: p === vid}; lastPinch = {o: p, t: now}; }
}
function pinchEnd(commit=false){
  pinching = false;
  const selected=pendingClick,mediaSelection=pendingMedia,aim=pendingAim;pendingClick=pendingMedia=pendingAim=null;
  if(commit&&selected?.isConnected&&!selected.closest('[hidden]')){const target=pick(cur.x,cur.y);if(selected===target||(!target&&aim&&Math.hypot(cur.x-aim.x,cur.y-aim.y)<Math.max(10,W*.035)))run(selected);}
  if(commit&&mediaSelection){const h=mediaHit(cur.x,cur.y);if(h?.panel===mediaSelection.panel&&Math.hypot(h.x-mediaSelection.x,h.y-mediaSelection.y)<.18)mediaAction(h);}
  if (commit && pend && !drag && pend.video && performance.now() - pend.t < 350 && !vr) playTimer = setTimeout(() => acts.play(), 380);
  pend = null; stroke = null; endDrag();
}
/* left/right hands (labels checked on iPhone back camera).
   handCfg.pointer = which hand drives the cursor; more roles can be assigned later. */
let swapLR = false; const handCfg = {pointer: 'R'}; let sides = '';
function drawHand(P, size){
  hx.beginPath(); PALM.forEach((i, k) => k ? hx.lineTo(...P[i]) : hx.moveTo(...P[i])); hx.closePath();
  hx.fillStyle = 'rgba(210,220,255,.18)'; hx.fill();
  hx.lineCap = hx.lineJoin = 'round';
  hx.strokeStyle = 'rgba(210,220,255,.3)'; hx.lineWidth = size * .2;
  hx.beginPath(); for (const [a, b] of BONES){ hx.moveTo(...P[a]); hx.lineTo(...P[b]); } hx.stroke();
  hx.strokeStyle = 'rgba(255,255,255,.85)'; hx.lineWidth = 1.6; hx.stroke();
  hx.fillStyle = '#fff'; for (const p of P){ hx.beginPath(); hx.arc(p[0], p[1], 2.6, 0, 7); hx.fill(); }
  if (P.side && P.side !== '?'){
    const x = P[0][0], y = P[0][1] + 26;
    hx.fillStyle = P.side === 'R' ? '#5ee0ff' : '#ff4f9a'; hx.beginPath(); hx.arc(x, y, 14, 0, 7); hx.fill();
    hx.fillStyle = '#001018'; hx.font = '700 15px -apple-system,system-ui,sans-serif'; hx.textAlign = 'center'; hx.textBaseline = 'middle'; hx.fillText(P.side, x, y + 1);
  }
}
function setAirHighlight(el){
  if(airHighlight&&airHighlight!==tapHighlight)airHighlight.classList.remove('armed');
  airHighlight=el;
  if(el)el.classList.add('armed');
}
function resetAir(){airGate.reset();setAirHighlight(null);}
function airAim(x,y){
  const b=pick(x,y);
  if(b?.isConnected&&!b.disabled&&!b.closest('[hidden]'))return {key:b,button:b,point:[x,y]};
  const m=mediaHit(x,y);
  return m?{key:m.panel,media:m,point:[x,y]}:null;
}
function handleAir(P,size,pd,hands,dt){
  const raw=P.world||P.raw?.map(p=>({x:p.x,y:p.y*((cam.videoHeight||H)/(cam.videoWidth||W)),z:p.z??0}));
  const straight=indexStraightness(raw);
  const ext=(tip,joint)=>dist(P[0],P[tip])>dist(P[0],P[joint])*1.12;
  // Do not interpret a deliberately open palm as an index click.
  const openPalm=ext(12,10)&&ext(16,14)&&ext(20,18);
  const valid=size>12&&!openPalm&&(selectionMode==='pinchDouble'||Number.isFinite(straight));
  const pose=selectionMode==='pinchDouble'?(pd>.49*settings.sensitivity?'open':pd<.31*settings.sensitivity?'closed':'neutral'):(straight>=.94?'open':straight<=.89?'closed':'neutral');
  if(!cur.on){cur.x=P[8][0];cur.y=P[8][1];cur.on=true}
  const fresh=lastGood>airGate.stamp;
  // While the index is opening, track the tip. On a bend keep the last
  // pointed-at position locked so it cannot jump to an adjacent tile.
  if(pose==='open'||!valid){
    const f=fresh ? .72 : 0;
    cur.x+=(P[8][0]-cur.x)*f;cur.y+=(P[8][1]-cur.y)*f;
  }
  const aim=pose==='open'?airAim(cur.x,cur.y):null;
  const result=airGate.update({pose,aim,palm:P[9],scale:size,stamp:lastGood,valid});
  if(result?.type==='first'){
    setAirHighlight(result.aim.button||null);toast('First air click detected. Repeat on the same tile.');
  }else if(result?.type==='activate'){
    setAirHighlight(null);const a=result.aim;
    if(a.button?.isConnected&&!a.button.closest('[hidden]'))run(a.button);
    else if(a.media&&!a.media.panel.element.hidden)mediaAction(a.media);
  }else if(result?.type==='cancel'||!airGate.first)setAirHighlight(null);
  const locked=airGate.press?.aim;
  if(locked){cur.x=locked.point[0];cur.y=locked.point[1];setHover(locked.button||null)}
  else setHover(aim?.button||null);
  if(!touchState&&mode==='arcade'){const h=mediaHit(cur.x,cur.y);if(h?.panel===arcadePanel)arcade.move(h.x,h.y)}
  // No legacy fist, palm, drag, pinch, swipe or dwell actions run in
  // double-click mode: only explicit click pairs can activate UI.
  return hands.map(h=>h[8]);
}

function trackPoint(P,size){
  if(!cur.on){cur.x=P[8][0];cur.y=P[8][1];cur.on=true;cur.sample=-Infinity}
  if(lastGood>cur.sample){cur.sample=lastGood;const alpha=.65;cur.x+=(P[8][0]-cur.x)*alpha;cur.y+=(P[8][1]-cur.y)*alpha}
  return size>12&&Number.isFinite(cur.x)&&Number.isFinite(cur.y);
}
function handlePointHold(P,size,hands){
  const valid=trackPoint(P,size);
  if(moveState||touchState){if(!valid)cur.on=false;pointHold.cancel();setHover(null);return hands.map(h=>h[8])}
  const target=valid?airAim(cur.x,cur.y):null;
  setHover(target?.button||null);
  if(!valid){pointHold.cancel();return []}
  const tolerance=Math.max(13,W*.031),release=Math.max(21,W*.045);
  if(pointHold.update({key:target?.key,point:[cur.x,cur.y],stamp:lastGood,interval:Math.max(500,settings.dwell*1000),tolerance,release,allowWithin:!!target?.media})){
    if(target?.button?.isConnected&&!target.button.closest('[hidden]'))run(target.button);
    else if(target?.media&&!target.media.panel.element.hidden)mediaAction(target.media);
  }
  if(!touchState&&mode==='arcade'){const h=mediaHit(cur.x,cur.y);if(h?.panel===arcadePanel)arcade.move(h.x,h.y)}
  return hands.map(h=>h[8]);
}
function handle(dt){
  hx.clearRect(0, 0, W, H);
  if(res)trackingRect=cameraRect(W,H,cam.videoWidth||W,cam.videoHeight||H,vr?settings:{zoom:1,crop:0,panX:0,panY:0});
  const hd = (res && (res.handednesses || res.handedness)) || [];
  const hands = ((res && res.landmarks) || []).map((lm, i) => {
    const P = lm.map(toScr), n = hd[i] && hd[i][0] && hd[i][0].categoryName;
    P.side = n ? (((n === 'Left') !== swapLR) ? 'L' : 'R') : '?'; P.raw=lm;P.world=res.worldLandmarks?.[i];return P;
  });
  hands.sort((a, b) => (b.side === handCfg.pointer) - (a.side === handCfg.pointer));
  sides = hands.map(h => h.side).sort().join('+');
  if (!hands.length || inputMode==='head'){
    resetAir();pointHold.cancel();pend=null; pinchGate.reset();if (pinching) pinchEnd(); primarySide='';pinchSample=-Infinity;fistT=0;palmPos=null;dwellDone=dwellEl=null;swipe=null; cur.on = false; palmT = 0; palmLock = false; dwellT = 0; setHover(null); sides = '';
    if (ringOn){ ringKeep -= dt; if (ringKeep <= 0) hideRing(); }
    for (const o of panels) if(o.element.classList.contains('aim'))o.element.classList.remove('aim');
    return [];
  }
  if (showSkel) hands.forEach(P => drawHand(P, dist(P[0], P[9])));
  const P = hands[0], size = dist(P[0], P[9]) || 1, pd = dist(P[4], P[8]) / size;
  if(primarySide && primarySide!==P.side){resetAir();pointHold.cancel();pend=null;pinchGate.reset();pinchEnd();cur.on=false;setHover(null);dwellT=0;dwellDone=dwellEl=null;swipe=null;pinchAt=performance.now()}
  primarySide=P.side;
  if(vr&&(moveState||selectionMode==='pointHold'))return handlePointHold(P,size,hands);
  if(vr&&isAirMode())return handleAir(P,size,pd,hands,dt);
  const ext = (t, p) => dist(P[0], P[t]) > dist(P[0], P[p]) * 1.12;
  const pointing = ext(8, 6) && !ext(12, 10) && !ext(16, 14) && pd > .42;

  // cursor: fingertip when pointing, between thumb and index otherwise
  const tx = pointing ? P[8][0] : (P[4][0] + P[8][0]) / 2, ty = pointing ? P[8][1] : (P[4][1] + P[8][1]) / 2;
  if (!cur.on){ cur.x = tx; cur.y = ty; cur.on = true; }
  const k = 1-Math.pow(1-settings.smoothing*(pinching?.75:1),dt*60); cur.x += (tx - cur.x) * k; cur.y += (ty - cur.y) * k;

  const now=performance.now();
  const gesture=pinchGate.update(size>12?pd:NaN,lastGood,settings.sensitivity,settings.debounce);
  if(gesture==='down')pinchStart(size);
  else if(gesture==='up')pinchEnd(true);
  else if(gesture==='cancel')pinchEnd(false);
  if(!touchState&&mode==='arcade'){const h=mediaHit(cur.x,cur.y);if(h?.panel===arcadePanel)arcade.move(h.x,h.y)}
  motionGestures(P,ext,pd,size);
  if (pend && !drag && (dist([cur.x, cur.y], [pend.x, pend.y]) > 18 || performance.now() - pend.t > 250)) startDrag('panel', pend.o, pend.x, pend.y);
  if (pinching && stroke){
    const np = stroke.panel ? onPanel(stroke.panel, cur.x, cur.y) : penPoint(cur.x, cur.y, size);
    if (np){
      if (stroke.line) stroke.pts[1] = np;
      else { const [lx, ly] = scrOf(strokeWorld(stroke, stroke.pts[stroke.pts.length - 1])); if (Math.hypot(lx - cur.x, ly - cur.y) > 3) stroke.pts.push(np); }
    }
  }
  if (drag && pinching){
    const H2 = hands[1];
    if (H2 && dist(H2[4], H2[8]) / (dist(H2[0], H2[9]) || 1) < .36*settings.sensitivity) twoHandScale(Math.max(30, dist([cur.x, cur.y], [(H2[4][0] + H2[8][0]) / 2, (H2[4][1] + H2[8][1]) / 2])));
    else drag.span0 = 0;
    dragTo(cur.x, cur.y);
  }
  if (!pinching) setHover(pick(cur.x, cur.y));
  const over = !pinching && mode === 'ui' && !hoverEl && panelAt(cur.x, cur.y);
  for (const o of panels) o.element.classList.toggle('aim', o === over || (drag && drag.o === o));

  // point-and-hold to click
  if (settings.handDwell && pointing && !pinching && hoverEl && hoverEl !== dwellDone){
    if (hoverEl === dwellEl) dwellT += dt; else { dwellEl = hoverEl; dwellT = 0; }
    if (dwellT > dwellNeed()){ const selected=hoverEl;run(selected); dwellDone=selected; dwellT=0; }
  } else { dwellT = 0; if (hoverEl !== dwellDone) dwellDone = null; if (!hoverEl) dwellDone = null; }

  // fist (all four fingers curled) closes the app ring and the settings menu
  const isFist = Q => [[8, 6], [12, 10], [16, 14], [20, 18]].every(([t, p]) => dist(Q[0], Q[t]) < dist(Q[0], Q[p]) * 1.0);
  if (hands.some(isFist)){ fistT += dt; if (fistT > .25 && (ringOn || !menu.hidden || (vr && !hub.element.hidden))){ hideRing(); toggleMenu(false);hub.element.hidden=true; fistT = -1; } } else fistT = 0;
  // open palm (either hand) held still -> app ring around that hand
  const isOpen = Q => { const sz = dist(Q[0], Q[9]) || 1, e2 = (t, p) => dist(Q[0], Q[t]) > dist(Q[0], Q[p]) * 1.12;
    return dist(Q[4], Q[8]) / sz > .6 && [[8, 6], [12, 10], [16, 14], [20, 18]].every(([t, p]) => e2(t, p)); };
  const PH = hands.find(h => h !== P && isOpen(h)) || (isOpen(P) && !pinching ? P : null);
  if (PH && !pinching && !drag && mode==='ui'){
    const psz = dist(PH[0], PH[9]) || 1;
    if (palmPos && dist(palmPos, PH[9]) < psz * .35) palmT += dt; else { palmT = 0; palmPos = PH[9]; }
    if (!ringOn && palmT > .45) showRing(PH[9][0], PH[9][1] - psz * .3);
    if (ringOn){ ringAt(PH[9][0], PH[9][1] - psz * .3); ringKeep = 2.5; }
  } else {
    palmT = 0; palmPos = null;palmLock=false;
    if (ringOn){ ringKeep -= dt; if (ringKeep <= 0) hideRing(); }
  }

  // ray + cursor
  if(vr)return hands.map(h=>h[8]);
  const hot = !!hoverEl || pinching || !!over;
  const g = hx.createLinearGradient(P[0][0], P[0][1], cur.x, cur.y);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, hot ? 'rgba(94,224,255,.95)' : 'rgba(255,255,255,.8)');
  if (!pointing){ hx.strokeStyle = g; hx.lineWidth = 3; hx.beginPath(); hx.moveTo(...P[0]); hx.lineTo(cur.x, cur.y); hx.stroke(); }
  hx.beginPath(); hx.arc(cur.x, cur.y, pinching ? 9 : pointing ? 11 : 15, 0, 7);
  hx.lineWidth = 3; hx.strokeStyle = mode === 'draw' ? penColor : hot ? '#5ee0ff' : '#fff'; hx.stroke();
  if (pinching){ hx.fillStyle = mode === 'draw' ? penColor : '#5ee0ff'; hx.fill(); }
  if (dwellT > .03){
    hx.beginPath(); hx.arc(cur.x, cur.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, dwellT / dwellNeed()));
    hx.strokeStyle = '#5ee0ff'; hx.lineWidth = 5; hx.stroke();
  }
  if (palmT > .05 && !ringOn && palmPos){
    hx.beginPath(); hx.arc(palmPos[0], palmPos[1], size * .7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, palmT / .9));
    hx.strokeStyle = '#5ee0ff'; hx.lineWidth = 6; hx.stroke();
  }
  return hands.map(h => h[8]);   // fingertips, for the pop game
}

/* ---------- remember layout (saved on this phone) ---------- */
const LKEY = 'skv-layout-v4';
let keepDraw = false; try { keepDraw = localStorage.getItem('skv-keepdraw') === '1'; } catch {}
const NAMED = {vid, info, clock, wx, web, kb, stocks, sp, ps};
for (const o of panels) o.element.insertAdjacentHTML('beforeend', '<div class="pctl"><button data-act="pSmall" aria-label="Smaller">−</button><button data-act="pBig" aria-label="Bigger">+</button></div>');
let homeYaw = 0;
const yawOf = v => Math.atan2(-v.x, -v.z);
const rel = v => v.clone().applyAxisAngle(UP, -homeYaw).toArray().map(n => Math.round(n));
const abs = a => new THREE.Vector3().fromArray(a).applyAxisAngle(UP, homeYaw);
function saveLayout(){
  if(moveState)return;
  try {
    const L = {world, yt: ytId, web: browserTools.url(), st: q(stocks, '.stf').getAttribute('src') || '', panels: {}, objs: [], strokes: []};
    for (const [k, o] of Object.entries(NAMED)) L.panels[k] = {p: rel(o.position), scale:o.scale.x, viewZoom:o.userData.viewZoom, d: Math.round(o.userData.dist), h: !!o.element.hidden,min:!!o.userData.minimised};
    L.objs = objects.map(o => ({k: o.userData.kind, p: rel(o.position), s: +o.scale.x.toFixed(2), r: [+o.rotation.x.toFixed(2), +o.rotation.y.toFixed(2)]}));
    const keyOf = o => Object.keys(NAMED).find(k => NAMED[k] === o);
    L.strokes = !keepDraw ? [] : strokes.slice(-80).map(s => s.panel ? {c: s.c, brush:s.brush,line:s.line, on: keyOf(s.panel), pts: s.pts.map(v => v.toArray().map(n => Math.round(n)))} : {c: s.c, brush:s.brush,line:s.line, pts: s.pts.map(rel)});
    localStorage.setItem(LKEY, JSON.stringify(L));
  } catch {}
}
function restoreLayout(){
  homeYaw = yawOf(flatFwd());
  let L = null; try { L = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch {}
  if (!L){ layout(); toast('Welcome. Open Home for games, environments or media.'); return false; }
  for (const [k, v] of Object.entries(L.panels || {})){
    const o = NAMED[k]; if (!o || !v.p) continue;
    o.userData.viewZoom=THREE.MathUtils.clamp(v.viewZoom||1,.6,2);o.scale.setScalar(THREE.MathUtils.clamp(v.scale || 1,.4,2));o.userData.visitedInVR=true;o.userData.dist = v.d || o.userData.dist; o.position.copy(abs(v.p)); o.lookAt(0, 0, 0); o.element.hidden = !!v.h;o.userData.minimised=!!v.min;
  }
  $('#bWx').textContent = wx.element.hidden ? 'Show weather' : 'Hide weather';
  if(L.web)browserTools.open(L.web,false);
  if (L.st && !/NSE|BSE/.test(L.st)) q(stocks, '.stf').src = L.st;
  if (!sp.element.hidden) spInit();
  vid.element.hidden=true;
  if(parseId(L.yt))ytId=parseId(L.yt);
  for (const d of L.objs || []){ const g = addObject(d.k); g.position.copy(abs(d.p)); g.scale.setScalar(d.s || .7); g.rotation.set(d.r[0], d.r[1], 0); }
  $('#bKeep').textContent = 'Keep drawings: ' + (keepDraw ? 'On' : 'Off');
  if (keepDraw) for (const s of L.strokes || []){ if (s.on){ if (NAMED[s.on]) strokes.push({c: s.c, brush:s.brush,line:s.line,panel: NAMED[s.on], pts: s.pts.map(a => new THREE.Vector3().fromArray(a))}); } else strokes.push({c: s.c, brush:s.brush,line:s.line,pts: s.pts.map(abs)}); }
  setWorld(L.world);
  toast('Welcome back. Workspace restored.');
  return true;
}

/* ---------- touch mode: lay one screen flat so finger taps reach the player inside it ---------- */
let flatO = null, flatSaved = null;
function flatOn(o){
  const fromVR=vr;
  if(vr)switchMode(false);
  $('#embedBack').hidden=!fromVR;
  if (flatO) flatOff();
  flatO = o; o.element.hidden = false;
  document.body.classList.toggle('watching',o===vid);o.element.classList.toggle('live-player',o===vid);
  hideRing(); toggleMenu(false);
  const camEl = css.domElement.firstChild.firstChild, el = o.element;
  flatSaved = {camT: camEl.style.transform, camS: camEl.style.transformStyle, elT: el.style.transform};
  camEl.style.transform = 'none'; camEl.style.transformStyle = 'flat';
  for (const p of panels) if (p !== o) p.element.style.visibility = 'hidden';
  $('#gl').style.visibility = 'hidden';
  fitFlatPanel();
  $('#flatBar').hidden = false;
}
function fitFlatPanel(){
  if(!flatO)return;
  const el=flatO.element,w=el.offsetWidth,h=el.offsetHeight;
  const availableH=flatO===vid?Math.max(80,H-58):Math.max(100,H-100);
  const k=Math.min(W*.98/w,availableH/h,2);
  el.style.transform=`translate(${W/2-w/2}px, ${availableH/2-h/2}px) scale(${k})`;
}
addEventListener('resize',fitFlatPanel);
function flatOff(){
  if (!flatO) return;
  const camEl = css.domElement.firstChild.firstChild, el = flatO.element;
  camEl.style.transform = flatSaved.camT; camEl.style.transformStyle = flatSaved.camS || 'preserve-3d'; el.style.transform = flatSaved.elT;
  for (const p of panels) p.element.style.visibility = '';
  $('#gl').style.visibility = '';
  flatO.position.x += .01;   // make the 3D renderer redraw this screen
  el.classList.remove('live-player');document.body.classList.remove('watching');
  flatO = null; $('#flatBar').hidden = true;
}

/* ---------- snapshot: room + screens + 3D + drawings in one picture ---------- */
const PNAME = {vid: '▶ YouTube', info: 'Hand controls', clock: '', wx: '', web: '🌐 Browser', kb: '⌨ Keyboard', stocks: '📈 Stocks', sp: '♫ Spotify', ps: '🎮 PS5'};
function snapshot(){
  if(vr){
    const c=document.createElement('canvas'),src=gl.domElement;
    // Capture inside the rendering turn while the default framebuffer is valid.
    headset.sync();headset.render(W,H,cinema?0:world==='space'?2:world==='room'&&passthrough&&cam.readyState>=2?1:0,grid,renderScale,(eye)=>{effectCamera=eye;drawFx(0);effectCamera=null});
    c.width=Math.floor(src.width/2);c.height=src.height;
    c.getContext('2d').drawImage(src,0,0,c.width,c.height,0,0,c.width,c.height);
    const image=q(photo,'img');image.onload=()=>photo.element.dispatchEvent(new Event('surfacechange'));
    image.src=c.toDataURL('image/jpeg',.9);front(photo);return;
  }
  const c = document.createElement('canvas'); c.width = W * DPR; c.height = H * DPR;
  const x = c.getContext('2d'); x.scale(DPR, DPR);
  if (world === 'room' && passthrough && !cinema && cam.videoWidth){const r=cameraRect(W,H,cam.videoWidth,cam.videoHeight,vr?settings:{zoom:1,crop:0,panX:0,panY:0});x.drawImage(cam,r.x,r.y,r.width,r.height);}
  else if(world==='space'&&!cinema){x.drawImage(env,0,0,W,H)}else{x.fillStyle='#070a10';x.fillRect(0,0,W,H)}
  for (const [k, o] of Object.entries(NAMED)){
    const el = o.element; if (el.hidden) continue;
    const w = el.offsetWidth / 2, h = el.offsetHeight / 2;
    const qd = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([a, b]) => scrOf(o.localToWorld(new THREE.Vector3(a, b, 0))));
    if (qd.some(p => p[2] > 1 || !isFinite(p[0]))) continue;
    x.beginPath(); qd.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath();
    x.fillStyle = 'rgba(18,20,28,.82)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 1.5; x.stroke();
    const cx = qd.reduce((a, p) => a + p[0], 0) / 4, cy = qd.reduce((a, p) => a + p[1], 0) / 4, pw = Math.hypot(qd[1][0] - qd[0][0], qd[1][1] - qd[0][1]);
    const label = k === 'clock' ? q(clock, '.t').textContent : k === 'wx' ? `${q(wx, '.wxI').textContent} ${q(wx, '.wxT').textContent}` : PNAME[k];
    x.fillStyle = '#fff'; x.font = `700 ${Math.max(12, Math.min(40, pw / 9))}px -apple-system,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(label, cx, cy);
  }
  gl.render(glScene, camera); x.drawImage($('#gl'), 0, 0, W, H);
  x.drawImage(fxc, 0, 0, W, H); x.drawImage(hc, 0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(W - 128, H - 40, 116, 28);
  x.fillStyle = '#5ee0ff'; x.font = '700 15px -apple-system,system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('SK Vision', W - 70, H - 25);
  const url = c.toDataURL('image/jpeg', .9);
  $('#shotImg').src = url; $('#shot').hidden = false; hideRing(); toggleMenu(false);
  $('#shareB').onclick = async () => {
    try { const blob = await (await fetch(url)).blob(), f = new File([blob], 'sk-vision.jpg', {type: 'image/jpeg'});
      if (navigator.canShare && navigator.canShare({files: [f]})) await navigator.share({files: [f], title: 'SK Vision'}); else toast('Long-press the picture to save it');
    } catch {}
  };
}

/* Headset controls operate on the same panels and actions as the phone UI. */
const hub=makePanel('<h2></h2><div class="bar"></div>',800,'settings',1050);
const dock=makePanel('<div class="bar"></div>',600,'dock',1450);
hub.element.hidden=dock.element.hidden=true;
hub.userData.fit=[.98,.88];hub.userData.priority=3;dock.userData.fit=[.97,.23];dock.userData.priority=2;
let hubTab='Home', hubPage=0, lastWindow=vid, gazeEl=null,gazeTime=0,gazeDone=false,gazeLock=null;
let swipe=null, nextGesture=0, lastToast='',toastUntil=0, showMedia360=false;let voiceState='Mic off';
const titles=new Map([[vid,'YouTube'],[info,'How to select'],[clock,'Clock'],[wx,'Weather'],[web,'Browser'],[kb,'Keyboard'],[sp,'Spotify'],[stocks,'Markets'],[ps,'Remote browser / cast'],[hub,'Settings'],[dock,'SK Vision']]);
const photo=makePanel('<img alt="Captured left-eye view" style="width:100%"><div class="bar"><button data-act="savePhoto">Save picture</button><button data-act="windowClose">Close</button></div>',800,'photo',1300);
photo.element.hidden=true;titles.set(photo,'Snapshot');
const media=makePanel('<video playsinline controls style="width:100%;max-height:460px;background:black"></video><div class="bar"></div>',800,'localmedia',1500);
media.element.hidden=true;titles.set(media,'Local cinema');
const arcadePanel=makePanel('<canvas class="arcadeC" width="960" height="540" style="width:100%;display:block;touch-action:none"></canvas><div class="bar"></div>',1000,'arcadep',1500);
arcadePanel.element.hidden=true;titles.set(arcadePanel,'Spatial arcade');
const arcadeCanvas=q(arcadePanel,'canvas');
let arcadeStatus='';
const arcade=new Arcade(arcadeCanvas,t=>{arcadeStatus=t;arcadePanel.element.dispatchEvent(new Event('surfacechange'))});
const wheel=new HandWheel();
function wheelTracking(now){
  if(mode!=='immersiveGame'||immersiveGame.id!=='neon'||!hub.element.hidden||immersiveGame.paused||immersiveGame.done||gameTouch||now<gameRelease||inputMode==='head'){
    wheel.reset();immersiveGame.grip=false;return false;
  }
  const feed=res?.landmarks;
  wheel.sample(feed,cam.videoWidth/(cam.videoHeight||1)||16/9,lastGood,now);
  const help={level:'Bring both hands level at 9 and 3',align:'Hold level to grip…',
    drive:'Grip locked · tilt to steer · lower hands to pause',lost:'Hands lost · select Resume, then grip again',
    free:cam.srcObject?.active?'Hold both hands level at 9 and 3':'Drag to steer · camera needed for two hands'};
  immersiveGame.grip=wheel.locked;immersiveGame.driverHint=help[wheel.state];
  if(wheel.state==='lost'){
    immersiveGame.paused=true;immersiveGame.publish(true);gameHold.reset();
    wheel.reset();return false;
  }
  return wheel.state!=='free';
}
const gameHud=makePanel('<h2>Immersive games</h2><p class="status"></p><p class="hint"></p><div class="bar"></div>',720,'gamehud',1300);
gameHud.element.hidden=true;gameHud.userData.fit=[.92,.26];gameHud.userData.priority=2;titles.set(gameHud,'Immersive game');
q(gameHud,'.bar').append(button('immersiveAction','Action'),button('immersivePause','Pause'),button('immersiveRestart','Restart'),button('immersiveAssist','Assist'),button('gameCentre','Centre'),button('immersiveExit','Exit'));
let savedGameObjects=[],savedGameWorld=null,savedGamePanels=null,gameStatus='',gameHint='';const gameHold=new PointHoldGate();let gameAim=null;
let gameTouch=null,gameRelease=0,gameReady=0,stick=null;
const keysDown=new Set();
function updateGameTouch(x,y){
  gameAim={x:THREE.MathUtils.clamp(x,0,1),y:THREE.MathUtils.clamp(y,0,1)};
  immersiveGame.aimFromCamera(gameAim);
}
function beginGameTouch(id,x,y){
  if(gameTouch)return;
  immersiveGame.enableAudio();gameTouch={id};gameHold.reset();updateGameTouch(x,y);
}
function finishGameTouch(){
  gameTouch=null;gameRelease=performance.now()+350;
  if(!immersiveGame.moving&&immersiveGame.id!=='hockey3d'&&immersiveGame.target())acts.immersiveAction();
}
function gameFrame(dt,pad,now){
  if(vr&&gameHud.position.clone().normalize().dot(fwd())<.5)place(gameHud,rayDir(W/2,H*.15),gameHud.userData.dist);
  if(!hub.element.hidden||immersiveGame.paused||immersiveGame.done){gameHold.cancel();return}
  const x=cur.on?cur.x:W/2,y=cur.on?cur.y:H/2;
  const ui=vr?headset.hit(x,y,W,H):document.elementFromPoint(x,y)?.closest('.panel,button,input');
  const axis=(n,a,b)=>keysDown.has(a)?-1:keysDown.has(b)?1:Math.abs(pad?.axes[n]||0)>.14?pad.axes[n]:0;
  const ax=axis(0,'ArrowLeft','ArrowRight'),ay=axis(1,'ArrowUp','ArrowDown');
  const touch=gameTouch||now<gameRelease;
  if(!touch){
    if(ax||ay){
      const steer=immersiveGame.moving||immersiveGame.id==='hockey3d';
      stick=steer?{x:.5+ax*.34,y:.5+ay*.34}:{
        x:THREE.MathUtils.clamp((stick?.x??.5)+ax*dt*.43,.04,.96),
        y:THREE.MathUtils.clamp((stick?.y??.5)+ay*dt*.43,.05,.95)};
      gameAim=stick;
    }else if(!ui){
      if(cur.on||immersiveGame.moving||immersiveGame.id==='hockey3d')stick=null;
      gameAim=stick||(cur.on?{x:x/W,y:y/H}:null);
    }
  }
  const steering=immersiveGame.id==='neon'&&wheel.locked&&!touch&&!ax&&!ay;
  if(steering)gameAim={wheel:wheel.value};
  if(immersiveGame.id==='neon'&&!steering&&gameAim?.wheel!=null)gameAim=null;
  immersiveGame.update(dt,gameAim);
  const auto=cur.on?selectionMode==='pointHold':vr&&selectionMode==='dwell';
  const key=immersiveGame.target();
  // Include head rotation so turning away releases a head-gaze selection.
  const aimPoint=[immersiveGame.slopeX*W,immersiveGame.slopeY*W];
  if(!auto||touch||stick||now<gameReady)gameHold.cancel();
  else if(gameHold.update({key:ui?null:key,point:ui?[x+W,y+H]:aimPoint,stamp:cur.on?lastGood:now,interval:immersiveGame.id==='rhythm'?500:620,
    tolerance:Math.max(15,W*.05),release:Math.max(20,W*.06),allowWithin:true}))immersiveGame.action();
}
addEventListener('keydown',e=>{
  if(mode!=='immersiveGame'||!kb.element.hidden)return;
  if(e.key.startsWith('Arrow')){keysDown.add(e.key);e.preventDefault()}
  if(e.code==='KeyP'&&!e.repeat)acts.immersivePause();
});
addEventListener('keyup',e=>keysDown.delete(e.key));
addEventListener('blur',()=>{keysDown.clear();gameTouch=null;gameHold.reset()});

const immersiveGame=new ImmersiveGames(THREE,glScene,camera,(title,status,hint)=>{titles.set(gameHud,title);q(gameHud,'h2').textContent=title;q(gameHud,'.status').textContent=status;q(gameHud,'.hint').textContent=hint;q(gameHud,'[data-act=immersivePause]').textContent=immersiveGame.paused?'Resume':'Pause';
q(gameHud,'[data-act=immersiveAssist]').textContent=immersiveGame.assist?'Assist on':'Assist off';
q(gameHud,'[data-act=immersiveAction]').hidden=immersiveGame.moving||immersiveGame.id==='hockey3d';
gameStatus=status;gameHint=hint;gameHud.element.dispatchEvent(new Event('surfacechange'))});
function startImmersive(id){
 const game=IMMERSIVE_GAMES.find(g=>g[0]===id);if(!game)return;
 grid=false;
 if(navigator.userActivation?.isActive)immersiveGame.enableAudio();
 if(mode==='immersiveGame')immersiveGame.clear();else{setMode('immersiveGame');savedGameWorld=world;savedGameObjects=objects.filter(o=>o.visible);for(const o of savedGameObjects)o.visible=false;savedGamePanels=panels.filter(p=>!p.element.hidden&&p!==hub&&p!==dock&&p!==gameHud)}
 cinema=false;stopSphere();video.pause();ytCmd('pauseVideo');centreView(game[3]);wheel.reset();setWorld(game[3]);for(const p of panels)if(p!==dock&&p!==gameHud)p.element.hidden=true;
 immersiveGame.start(id);gameHold.reset();gameAim=gameTouch=stick=null;gameReady=performance.now()+650;gameRelease=0;dock.element.hidden=true;gameHud.element.hidden=false;place(gameHud,rayDir(W/2,H*.15),gameHud.userData.dist);lastWindow=gameHud;refreshDock();toast(game[2]);
}
const reader=makePanel('<h2>Wikipedia Reader</h2><p class="readerBody" style="white-space:pre-line;font-size:24px;line-height:1.5"></p><div class="bar"></div>',850,'reader',1400);
reader.element.hidden=true;titles.set(reader,'Wikipedia Reader');reader.userData.fit=[.95,.86];
let readerResults=[],readerIndex=0,readerPage=0,readerLines=['Search Wikipedia for a topic.'],readerToken=0;
const readerField=document.createElement('input');readerField.type='text';
function drawReader(){const result=readerResults[readerIndex];if(result){const pages=textPages(result.text);readerPage=Math.max(0,Math.min(pages.length-1,readerPage));readerLines=[result.title+' · result '+(readerIndex+1)+'/'+readerResults.length+' · page '+(readerPage+1)+'/'+pages.length,...pages[readerPage]]}
 q(reader,'.readerBody').textContent=readerLines.join('\n');reader.element.dispatchEvent(new Event('surfacechange'))}
q(reader,'.bar').append(button('wikiSearch','Search topic'),button('wikiPrev','Previous page'),button('wikiNext','Next page'),button('wikiResult','Next result'),button('wikiOpen','Open original'),button('windowClose','Close'));
async function searchWiki(value){let token=++readerToken;readerResults=[];readerLines=['Searching Wikipedia…'];drawReader();front(reader);try{const results=await wikiSearch(value);if(token!==readerToken)return;readerResults=results;readerIndex=readerPage=0;readerLines=['No matching articles.'];drawReader()}catch(e){if(token===readerToken){readerLines=['Reader unavailable. Check connection and try again.'];drawReader()}}}

q(arcadePanel,'.bar').append(button('arcadeRestart','Restart'),button('arcadePause','Pause / resume'),button('arcadeAudio','Enable sound'),button('arcadeShoot','Action'),button('arcadeMenu','Games'),button('arcadeExit','Exit game'));
function mediaHit(x,y){if(!vr)return null;const h=headset.hit(x,y,W,H);return h?.media?{panel:h.panel,...h.media}:null}
function mediaAction(h){if(h.panel===ps){if(!remote.send('click',{x:h.x,y:h.y}))toast('View-only cast or no browser connected')}else if(h.panel===arcadePanel)arcade.click(h.x,h.y)}
function startArcade(id){centreView(world);setMode('arcade');arcade.start(id);titles.set(arcadePanel,GAMES.find(g=>g[0]===id)[1]);front(arcadePanel);arcadePanel.element.dispatchEvent(new Event('surfacechange'));toast('Aim to steer. Tap or press controller A to act.')}
arcadeCanvas.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();arcade.enableAudio();const b=arcadeCanvas.getBoundingClientRect();arcade.click((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)});
arcadeCanvas.addEventListener('pointermove',e=>{const b=arcadeCanvas.getBoundingClientRect();arcade.move((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)});
const remoteText=document.createElement('input');remoteText.type='text';
const remoteAddr=document.createElement('input');remoteAddr.type='text';
let queuedURL='';
function remoteNavigate(value,mode='web'){
  const u=destinationURL(value,mode);if(!u){toast('Enter an HTTP or HTTPS URL');return}
  queuedURL=u;front(ps);if(remote.send('navigate',{url:u})){queuedURL='';psSt('Loading '+u)}else psSt('Pair the interactive desktop browser first. Address saved: '+u)
}
function remoteAddress(mode='web',value=''){remoteAddr.value=value;edit(remoteAddr,()=>remoteNavigate(remoteAddr.value,mode),mode==='youtube'?'YouTube search or link':'Website or search')}
const remoteBar=document.createElement('div');remoteBar.className='bar';ps.element.append(remoteBar);remoteBar.append(button('remoteControls','All controls'));
for(const [a,l] of [['remoteAddr','Address'],['remoteYT','YouTube'],['remoteText','Type into page'],['remoteEnter','Enter'],['remoteBackspace','Backspace'],['remoteTab','Tab'],['remoteBack','Back'],['remoteForward','Forward'],['remoteReload','Reload'],['remoteUp','Scroll up'],['remoteDown','Scroll down'],['remoteNew','New tab'],['remoteNext','Next tab'],['remoteCloseTab','Close tab'],['remoteQueued','Open saved address'],['remoteDisconnect','Disconnect']])remoteBar.append(button(a,l));
const video=q(media,'video');
video.crossOrigin='anonymous';
const mediaField=document.createElement('input');mediaField.type='text';let mediaRequest=0,lastMediaName='';
let ptInstance='https://peertube.cpy.re',ptResults=[],ptStatus='Search public videos on a PeerTube server',ptRequest=0;const ptField=document.createElement('input');ptField.type='text';const ptHost=document.createElement('input');ptHost.type='text';
async function findPeerTube(term){const token=++ptRequest;ptResults=[];ptStatus='Searching '+ptInstance;openHub('PeerTube results');try{const results=await searchPeerTube(ptInstance,term);if(token!==ptRequest)return;ptResults=results;ptStatus=results.length?'Select a video from '+ptInstance:'No public results. Change instance and try again.'}catch(e){if(token!==ptRequest)return;ptStatus=e.message}if(hubTab==='PeerTube results')renderHub()}

const mediaBar=q(media,'.bar');
mediaBar.append(button('chooseVideo','Choose file'),button('mediaURL','Video URL'),button('streamFallback','Phone player'),button('peerTube','PeerTube link'),button('localPlay','Play / pause'),button('seekBack','−10 sec'),button('seekAhead','+10 sec'),button('mediaMute','Mute / sound'),button('spherical','360° view'),button('hemisphere','180° view'),button('stereoMovie','3D SBS'),button('cinema','Cinema room'));
async function onlineMedia(value,peer=false){const token=++mediaRequest;let u=safeHTTPS(value);let title='Internet video';if(peer){toast('Checking PeerTube stream…');try{const resolved=await resolvePeerTube(value);if(token!==mediaRequest)return;u=safeHTTPS(resolved.url);title=resolved.title;if(resolved.hls&&!video.canPlayType('application/vnd.apple.mpegurl'))return toast('This browser needs a compatible MP4 stream. Try another video.')}catch(e){if(token===mediaRequest)toast(e.message);return}}
 if(!u||token!==mediaRequest)return toast('Enter a public HTTPS video link');stopSphere();video.pause();if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null}video.crossOrigin='anonymous';video.src=u.href;lastMediaName=title;front(media);video.play().catch(()=>toast('Select Play or physically tap the player. Source must allow cross-origin playback.'))}

let sphere=null,sphere180=false,localUrl=null,volume=80;
function stopSphere(){if(sphere)sphere.visible=false;if(showMedia360)environments.set(world);showMedia360=false}
$('#localFile').onchange=e=>{
  const file=e.target.files[0];if(!file)return;++mediaRequest;lastMediaName=file.name;
  video.pause();if(localUrl)URL.revokeObjectURL(localUrl);localUrl=URL.createObjectURL(file);
  video.src=localUrl;video.play().catch(()=>toast('Select Play to start'));front(media);e.target.value='';
};
video.onloadedmetadata=()=>media.element.dispatchEvent(new Event('surfacechange'));
video.onerror=()=>{toast('Video blocked or unsupported. Try Phone player for direct URLs.');media.element.dispatchEvent(new Event('surfacechange'))};
$('#panoramaFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const url=URL.createObjectURL(f),im=new Image();im.onload=()=>{if(im.width/im.height<1.75||im.width/im.height>2.25){toast('Choose a 2:1 equirectangular panorama');URL.revokeObjectURL(url);return}const max=gl.capabilities.maxTextureSize;let image=im;if(im.width>Math.min(4096,max)){const c=document.createElement('canvas');c.width=Math.min(4096,max);c.height=Math.round(im.height*c.width/im.width);c.getContext('2d').drawImage(im,0,0,c.width,c.height);image=c}environments.setPanorama(image);centreView('panorama');setWorld('panorama');URL.revokeObjectURL(url);hub.element.hidden=true};im.onerror=()=>{URL.revokeObjectURL(url);toast('Could not open panorama')};im.src=url;e.target.value=''};
const captions=p=>p===hub?q(hub,'h2').textContent:titles.get(p)||'Window';
const openKeyboard=setupKeyboard(kb,acts,front,()=>vr,t=>{kText=t});
function edit(...args){
  delete kb.element.dataset.search;genericRow.hidden=false;quickRow.hidden=searchButtons.hidden=true;
  openKeyboard(...args);
  if(vr){
    kb.userData.priority=2.5;kb.userData.fit=[.97,.80];
    place(kb,rayDir(W/2,H*.435),kb.userData.dist);
  }
}
browserTools=setupBrowser(web,acts,front,edit,toast);
q(web,'.wtip').textContent='Some websites block embeds. Use Open externally or the remote browser.';
q(ps,'.psSt').textContent='Open desktop companion for interactive browsing, or cast.html for view-only video and sound. Pair with the 16-character code.';
q(web,'.wbar').prepend(button('browserSite','Phone Cinema'),button('psHere','Cast a tab'));
q(vid,'.bar').prepend(button('watchPhone','Watch on phone'),button('youtubeSite','Search YouTube'),button('videoURL','Enter YouTube link'),button('psHere','Cast a tab'),button('mediaHub','Media options'));
q(vid,'.bar').append(button('videoURL','Video URL'),button('cinema','Cinema'),button('volumeDown','Vol −'),button('volumeUp','Vol +'));
const embedPanels=[vid,web,sp,stocks];
for(const p of embedPanels) {
  const b=button('phoneView','View on phone');b.className='vrOnly';p.element.append(b);
}
for(const p of [...Object.values(NAMED),media,photo,arcadePanel,reader]){
  let bar=q(p,'.pctl');if(!bar){bar=document.createElement('div');bar.className='pctl';p.element.append(bar)}
  bar.replaceChildren(button('moveWindow','Move'),button('pSmall','Smaller −'),button('pBig','Larger +'),button('maximise','Maximise'),button('minimise','Minimise'),button('windowClose','Close'));
}
// The hub also has a real grip. Dock and game HUD stay fixed.
const hubGrip=button('moveWindow','Move');
hubGrip.style.display='none';hub.element.append(hubGrip);
function arrangeDock(){
  if(!vr)return;
  camera.updateMatrixWorld();
  const d=rayDir(W/2,H*.78);
  place(dock,d,dock.userData.dist);dock.element.hidden=mode==='immersiveGame'||(!kb.element.hidden&&hub.element.hidden&&!moveState);
}
function cycleWindow(delta){
  const list=[...Object.values(NAMED),media].filter(p=>!p.element.hidden||p.userData.minimised);
  if(!list.length)return openHub('Apps');
  const i=list.indexOf(lastWindow);front(list[(i+delta+list.length)%list.length]);
}
function settingButton(k,step){
  const [, , ,unit]=controls[k];adjust(k,settings[k]+unit*step);
  changed(k);renderHub();
}
let optionsTimer=0;
function changed(k){
  if(k==='confidence'||k==='all'){
    clearTimeout(optionsTimer);
    optionsTimer=setTimeout(()=>hl?.setOptions({minHandDetectionConfidence:settings.confidence,minHandPresenceConfidence:settings.confidence,minTrackingConfidence:settings.confidence}).catch(()=>toast('Tracking settings unavailable')),150);
  }
  if(k==='quality'||k==='all'){
    const track=cam.srcObject?.getVideoTracks()[0];
    track?.applyConstraints({height:{ideal:settings.quality},width:{ideal:Math.round(settings.quality*16/9)}}).catch(()=>toast('Camera kept its supported resolution'));
  }
  if((k==='depth'||k==='all')&&active){if(lastWindow!==kb){lastWindow.userData.dist=settings.depth;place(lastWindow,lastWindow.position,settings.depth)}}
  if(active&&(k==='keyboardDepth'||k==='all')){kb.userData.dist=settings.keyboardDepth;place(kb,kb.position,settings.keyboardDepth)}
  if(active && (k==='all'||k==='depth'||k==='fov'))resize();
}
const calibrate=setupCalibration(changed);
function setVolume(delta){
  volume=THREE.MathUtils.clamp(volume+delta,0,100);ytCmd('setVolume',[volume]);video.volume=castV.volume=volume/100;toast('Player volume '+volume+'%');
}
function openHub(tab='Home'){
  if(moveState)finishMove(false);pointHold.cancel();resetAir();
  if(vr && flatO)flatOff();
  tapSelector.reset();hubTab=tab;hubPage=0;hideRing();toggleMenu(false);renderHub();front(hub);
  // Keep the menu in front even when a window has been brought very close.
  const dir=vr?rayDir(W/2,H*.43):fwd();let nearest=1500;
  for(const p of panels)if(p!==hub&&p!==dock&&!p.element.hidden && p.position.clone().normalize().dot(dir)>.82)nearest=Math.min(nearest,p.position.length());
  hub.userData.dist=Math.max(330,Math.min(1450,nearest*.85));place(hub,dir,hub.userData.dist);
  arrangeDock();
}
const shortSettings=['comfortView','handDwell','headDwell','stereoUI','depth','ui','sensitivity','dwell','cursor','ipd','eyeSpacing','left','right','vertical','distortion','scale','fov','zoom','crop','panX','panY','smoothing','confidence','debounce','hz','motion','gain','quality','keyboardDepth','keyboardSize'];
function renderHub(){
  const bar=q(hub,'.bar');
  const items=[];
  if(hubTab==='Home'){
    for(const [a,l,i] of [['calHub','Calibrate','OPTICS'],['ytHere','YouTube','PLAY'],['arcadeMenu','Games','PLAY'],['environments','Environments','WORLD'],['webHere','Browser','WEB'],['objectMenu','3D objects','3D'],['windowManager','Windows','APPS'],['input','Controls','SETUP'],['local','Local cinema','FILM'],['quick','Settings','SETUP'],['launcher','All apps','APPS'],['voiceMenu','Jarvis / mic','SETUP'],['browserHub','Browser tools','WEB'],['remoteOpen','Remote browser','LINK'],['mediaHub','Media hub','FILM'],['graphics','Graphics','SETUP'],['closeActive','Close active','CLOSE'],['clearScene','Clear scene','RESET']])items.push(button(a,l,{icon:i}));
  } else if(hubTab==='Windows'){
    const list=panels.filter(p=>p!==hub&&p!==dock&&(!p.element.hidden||p.userData.minimised));
    if(!list.length)items.push(button('launcher','Open an app'));
    for(const p of list)items.push(button('bringWindow',(p.userData.minimised?'Restore ':'Bring ')+captions(p),{id:p.uuid}));
  } else if(hubTab==='Objects'){
    items.push(button('addObj','Add object'),button('removeObj','Remove last / selected'),button('clearObjects','Remove ALL objects'));
    for(const [i,m] of MAKERS.entries())items.push(button('spawnObject',m[0],{id:String(i)}));
  } else if(hubTab==='Voice'){
    items.push(button('voiceListen','Start mic'),button('voicePush','One command'),button('voiceStop','Stop mic'),button('voiceTyped','Type command'),button('voiceHelp','Commands'),button('voiceLang','Voice language'),button('voiceFeedback',jarvis.speaking?'Voice replies on':'Voice replies off'),button('autoSetup','Calibrate now'),button('recenter','Recenter'),button('clearScene','Clear scene'));
  } else if(hubTab==='Environments'){for(const [id,name] of ENVIRONMENTS)items.push(button('envSelect',name,{id}));}
  else if(hubTab==='Media'){items.push(button('ytDirectSearch','YouTube search'),button('phoneCinema','Phone Cinema'),button('videoURL','YouTube link'),button('local','Local cinema'),button('streamURL','Direct stream'),button('peerSearch','PeerTube search'),button('mediaURL','3D video URL'),button('peerTube','PeerTube video'),button('environments','Cinema environments'),button('remoteOpen','Desktop cast + audio'),button('remoteYT','Desktop YouTube'))}
  else if(hubTab==='PeerTube results'){items.push(button('peerSearch','Search videos'),button('peerInstance','Change instance'));for(const [i,result] of ptResults.entries())items.push(button('peerPlay',result.name,{id:String(i)}));}
  else if(hubTab==='Browser'){items.push(button('phoneCinema','Phone Cinema'),button('localAddress','Website or search'),button('wikiOpenReader','Wikipedia reader (VR)'),button('mediaHub','Media'),button('phoneTabs','Phone tabs'),button('remoteAddr','Desktop browser'),button('remoteOpen','Pair your computer'),button('externalBrowser','External browser (phone)'))}
  else if(hubTab==='Graphics'){for(const [id,name] of [['auto','Automatic'],['performance','Performance'],['balanced','Balanced'],['ultra','Ultra']]){const b=button('qualityMode',name,{id});b.classList.toggle('sel',graphicsMode===id);items.push(b)}}
  else if(hubTab==='Voice commands'){for(const [id,name] of [['calibrate','Calibrate'],['open menu','Home'],['open phone cinema','Phone Cinema'],['open games','Games'],['open youtube','YouTube'],['open browser','Browser'],['open mountain lodge','Mountain lodge'],['play neon drift','Neon Drift'],['recenter','Recenter'],['pause video','Pause video'],['exit game','Exit game']])items.push(button('voiceQuick',name,{id}));items.push(button('voiceTyped','Type any command'))}
  else if(hubTab==='Voice language'){for(const [id,name] of [['en-GB','English UK'],['en-US','English US'],['en-IN','English India']])items.push(button('voiceLocale',name,{id}));}

  else if(hubTab==='Browser controls'){for(const b of remoteBar.querySelectorAll('button'))items.push(button(b.dataset.act,b.textContent));items.push(button('remoteOpen','Return to browser'));}
  else if(hubTab==='Games'){for(const [id,name] of IMMERSIVE_GAMES)items.push(button('immersiveStart',name,{id}));items.push(button('classicGames','Classic arcade'));}else if(hubTab==='Classic arcade'){for(const [id,name] of GAMES)items.push(button('arcadeStart',name,{id}));items.push(button('game','Original balloon pop'));}
  else if(hubTab==='Full menu'){
    for(const [act,label] of [
      ['ytHere','YouTube'],['webHere','Browser'],['psHere','Remote browser / cast'],['local','Local cinema'],['environments','Environments'],['arcadeMenu','Games'],
      ['browserHub','Browser tools'],['mediaHub','Media hub'],['launcher','All apps'],['quick','Settings'],['calHub','Calibration'],['levelView','Level view'],
      ['kb','Keyboard'],['nextWindow','Next window'],['saveNow','Save workspace'],['helpHere','Hand controls']
    ])items.push(button(act,label));
  } else if(hubTab==='Apps'){
    items.push(button('fullMenu','Full menu'));
    for(const [n,, ,act,u] of APPS)items.push(button(act==='menu'?'quick':act,n,u?{u}:{}));
    items.push(button('local','Local cinema'),button('clockHere','Clock'),button('helpHere','How to select'));
  } else if(hubTab==='Alignment'){
    items.push(button('grid','Grid '+(grid?'on':'off')),button('autoSetup','Auto clarity'),button('resetOptics','Reset optics'),button('comfortToggle',settings.comfortView?'Matching eyes: ON':'Matching eyes: OFF'));
    for(const k of ['eyeSpacing','vertical','left','right','scale','distortion','ipd','fov']){items.push(button('settingMinus',controls[k][0]+' − '+settings[k],{k}),button('settingPlus',controls[k][0]+' +',{k}))}items.push(button('advancedCal','Advanced calibration'));
  } else if(hubTab==='Calibration'){
    items.push(button('autoSetup','Auto setup'),button('grid','Grid '+(grid?'on':'off')),button('resetOptics','Reset defaults'));
    for(const k of shortSettings){items.push(button('settingMinus',controls[k][0]+' − '+settings[k],{k}),button('settingPlus',controls[k][0]+' +',{k}))}
  } else if(hubTab==='Controls'){
    for(const [v,l] of [['pointHold','Point & hold'],['dwell','Head gaze hold'],['double','Screen double-tap'],['single','Screen single-tap'],['air','Air double-click'],['pinchDouble','Double pinch'],['pinch','Classic pinch']]){const b=button('selectMethod',l,{id:v});b.classList.toggle('sel',selectionMode===v);items.push(b)}
    items.push(button('voiceMenu','Jarvis / mic'),button('helpHere','How to select'),button('dwellSlower','Hold longer'),button('dwellFaster','Hold shorter'));
  } else {
    items.push(button('launcher','Apps'),button('recenter','Recenter'),button('headset',vr?'Exit VR':'Enter VR'),button('handsToggle','Tracking '+(handsPaused?'off':'on')),
      button('pass','Passthrough '+(passthrough?'on':'off')),button('autoSetup','Auto setup'),button('voice',jarvis.enabled?'Stop Jarvis':'Enable Jarvis'),button('cameraPower','Camera '+(cam.srcObject?.active?'on':'off')),button('input','Control method'),button('calHub','Calibration'),
      button('graphics','Graphics '+graphicsMode),button('perfStats','Frame rate '+(stats?'on':'off')),
      button('volumeDown','Volume −'),button('volumeUp','Volume +'),button('grid','Alignment grid '+(grid?'on':'off')),
      button('resetLayout','Reset windows'),button('saveNow','Save workspace'),button('nextWindow','Next window'),
      button('castInput','Cast code'),button('brush','Brush ×'+brush),button('saveDraw','Save drawings '+(keepDraw?'on':'off')));
  }
  const pageSize=6;
  const pages=Math.ceil(items.length/pageSize);
  hubPage=(hubPage+pages)%pages;
  q(hub,'h2').textContent=hubTab+'   '+(hubPage+1)+' / '+pages;
  const displayed=items.slice(hubPage*pageSize,(hubPage+1)*pageSize);
  if(pages>1)displayed.push(button('prevPage','Previous'),button('nextPage','Next'));
  displayed.push(button('homeMenu','Home'),button('closeHub','Close'));
  const key=b=>[b.dataset.act,b.dataset.k,b.dataset.u,b.dataset.id].join('|');
  const previous=new Map(Array.from(bar.children,b=>[key(b),b]));
  bar.replaceChildren(...displayed.map(b=>{
    const retained=previous.get(key(b));
    if(!retained)return b;
    if(retained.textContent!==b.textContent)retained.textContent=b.textContent;retained.classList.toggle('sel',b.classList.contains('sel'));
    return retained;
  }));
}
function refreshDock(){
  const bar=q(dock,'.bar');if(moveState){bar.replaceChildren(button('dropMove','Place here'),button('cancelMove','Cancel move'));return}
  bar.replaceChildren(button('homeMenu','Home'),button('windowManager','Windows'),button('closeActive','Close'),button('recenter','Centre'));
  if(mode==='draw')bar.append(button('drawColor','Colour'),button('brush','Brush ×'+brush),button('undo','Undo'),button('clearDraw','Clear'),button('penMode',penLine?'Line':'Free'),button('exitMode','Done'));
  if(mode==='game')bar.append(button('exitMode','End game'));
  if(mode==='arcade')bar.append(button('arcadeShoot','Action'),button('arcadeExit','Exit game'));
  if(mode==='immersiveGame')bar.append(button('immersiveAction','Action'),button('immersiveExit','Exit game'));
}
function setInput(){openHub('Controls')}
function isAirMode(){return selectionMode==='air'||selectionMode==='pinchDouble'}
function selectMethod(value){
  if(!['pointHold','air','pinchDouble','double','dwell','single','pinch'].includes(value))return;
  if(selectionMode!==value){pointHold.reset();if(value==='pointHold'&&cur.on)pointHold.lock={key:null,point:[cur.x,cur.y],allowWithin:true}}
  selectionMode=value;gazeLock=null;inputMode=(value==='pointHold'||isAirMode()||value==='pinch')?'combined':'head';handsPaused=inputMode==='head';
  resetInput();if(inputMode==='combined'&&cam.srcObject?.active)ensureHands();
  toast(value==='pointHold'?(cam.srcObject?.active?'Point and hold to select':'Camera needed for hand pointing'):isAirMode()?(cam.srcObject?.active?'Aim your index finger, then '+(value==='air'?'bend twice':'pinch twice'):'Camera required for air clicks'):'Selection: '+value);
  if(!hub.element.hidden)renderHub();
}
function resetInput(){if(moveState)finishMove(false);pointHold.cancel();resetAir();tapSelector.reset();if(tapHighlight){tapHighlight.classList.remove('armed');tapHighlight=null}pend=null;pinchGate.reset();pinchEnd();setHover(null);cur.on=false;res=null;dwellDone=dwellEl=gazeEl=null;dwellT=gazeTime=0;gazeDone=false;swipe=null;primarySide='';pinchSample=-Infinity;palmLock=false;palmT=0;}
function requestLandscape(){
  const lock=()=>screen.orientation?.lock?.('landscape')?.catch(()=>{});
  if(!document.fullscreenElement && document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().then(lock,lock);
  else lock();
}
function switchMode(value){
  if(vr===value)return;
  flatOff();resetInput();hub.element.hidden=true;hideRing();toggleMenu(false);vr=value;
  document.body.classList.toggle('headset',vr);$('#rescue').hidden=!vr;if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  rebaseMotion();camera.updateMatrixWorld();resize();css.render(scene,camera);
  if(vr){
    if(!requestedVR)selectMethod($('#startSelection').value);
    headset??=new Headset(gl,glScene,camera,cam,[hc,fxc,env],panels,describe);
    headset.group.visible=true;refreshDock();arrangeDock();requestLandscape();
    openHub('Home');headset.sync();
  }else{
    headset.group.visible=false;dock.element.hidden=true;stopSphere();
    try{screen.orientation?.unlock?.()}catch{}if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  }
}
function zoomPanel(p,factor){
  if(!vr){resizeP(p,1/factor);return}
  p.userData.maxPrev=null;
  p.userData.viewZoom=THREE.MathUtils.clamp((p.userData.viewZoom||1)*factor,.52,1.6);
  updateMaxLabel(p);saveLayout();toast('Window size '+Math.round(p.userData.viewZoom*100)+'%');
}
function updateMaxLabel(p){const b=q(p,'[data-act=maximise]');if(b)b.textContent=p.userData.maxPrev?'Restore size':'Maximise'}
function maximisePanel(p){
  if(!vr){focusToggle(p);return}
  if(p.userData.maxPrev){const old=p.userData.maxPrev;p.userData.maxPrev=null;p.userData.viewZoom=old.zoom;p.userData.dist=old.dist;p.position.copy(old.pos);p.lookAt(0,0,0)}
  else{p.userData.maxPrev={zoom:p.userData.viewZoom||1,dist:p.userData.dist,pos:p.position.clone()};p.userData.viewZoom=1.6;front(p)}
  updateMaxLabel(p);saveLayout();
}
function startWindowMove(p){
  if(!vr){return}
  if(!p||p===dock||p===gameHud||p.element.hidden)return;
  if(moveState)finishMove(false);
  const source=cur.on&&inputMode==='combined'?'hand':'head';
  const x=source==='hand'?cur.x:W/2,y=source==='hand'?cur.y:H/2;
  const centre=scrOf(p.position);
  const ox=centre[0]-x,oy=centre[1]-y;
  const origin=rayDir(THREE.MathUtils.clamp(centre[0],W*.14,W*.86),THREE.MathUtils.clamp(centre[1],H*.15,H*.78));
  moveState={panel:p,source,ox,oy,saved:p.position.clone(),dist:p.userData.dist,gate:new PlacementGate(origin.toArray(),{hold:760,minimum:.046,tolerance:.043}),lastSeen:performance.now()};
  moveCancelHold.reset();pointHold.cancel();p.element.classList.add('held');dock.userData.priority=5;lastWindow=p;refreshDock();arrangeDock();toast('Move pointer to reposition; hold still to place');
}
function finishMove(commit){
  if(!moveState)return;
  const m=moveState;moveState=null;
  if(!commit){m.panel.position.copy(m.saved);m.panel.lookAt(0,0,0)}
  m.panel.element.classList.remove('held');dock.userData.priority=2;moveCancelHold.reset();pointHold.cancel();
  // Require a fresh movement away from the drop position before another selection.
  pointHold.lock={key:null,point:[m.source==='hand'?cur.x:W/2,m.source==='hand'?cur.y:H/2],allowWithin:true};
  if(m.source==='head'){gazeLock=camera.quaternion.clone();gazeTime=0;gazeDone=true}
  refreshDock();if(commit){saveLayout();toast('Window placed')}else toast('Move cancelled');
}
function movementFrame(now){
  const m=moveState;if(!m)return;
  const hand=m.source==='hand',valid=!hand||(cur.on&&now-lastGood<350);
  const x=hand?cur.x:W/2,y=hand?cur.y:H/2;
  if(!valid){m.gate.pause();moveCancelHold.cancel();if(now-m.lastSeen>1400)finishMove(false);return {x,y,on:false,progress:0}}
  m.lastSeen=now;
  const stamp=hand?lastGood:now;
  const cancel=pick(x,y);const cancelButton=['dropMove','cancelMove'].includes(cancel?.dataset.act)?cancel:null;
  if(cancelButton){
    m.gate.pause();setHover(cancelButton);
    if(moveCancelHold.update({key:cancelButton,point:[x,y],stamp,interval:760})){finishMove(cancelButton.dataset.act==='dropMove');return {x,y,on:true,progress:0}}
    return {x,y,on:true,progress:moveCancelHold.progress};
  }
  moveCancelHold.cancel();setHover(null);
  const cx=THREE.MathUtils.clamp(x+m.ox,W*.14,W*.86),cy=THREE.MathUtils.clamp(y+m.oy,H*.15,H*.78);
  const direction=rayDir(cx,cy);
  place(m.panel,direction,m.dist);
  if(m.gate.update(direction.toArray(),stamp)){finishMove(true);return {x,y,on:true,progress:0}}
  return {x,y,on:true,progress:m.gate.progress};
}
const zoomTarget=()=>hub.element.hidden?lastWindow:hub;
function clearObjects(){
  if(drag?.kind==='obj')endDrag();
  while(objects.length)disposeObject(objects.pop());
  selectedObject=null;saveLayout();toast('3D objects removed');
}
function removeObject(){
  const o=selectedObject&&objects.includes(selectedObject)?selectedObject:objects.at(-1);
  if(!o){toast('No 3D objects');return}
  if(drag?.o===o)endDrag();
  objects.splice(objects.indexOf(o),1);disposeObject(o);selectedObject=null;saveLayout();toast('Object removed');
}
function closeActive(){
  if(moveState){finishMove(false);return}
  resetInput();if(!hub.element.hidden){hub.element.hidden=true;grid=false;return}
  if(mode!=='ui'){setMode('ui');return}
  if(showMedia360){stopSphere();video.pause();return}
  if(selectedObject&&objects.includes(selectedObject)){removeObject();return}
  const windowToClose=lastWindow&&!lastWindow.element.hidden&&lastWindow!==hub&&lastWindow!==dock?lastWindow:panels.find(p=>p!==hub&&p!==dock&&!p.element.hidden);
  if(windowToClose){acts.windowClose({closest:()=>windowToClose.element});return}
  if(objects.length){removeObject();return}
  openHub('Home');
}
function clearScene(){
  resetInput();setMode('ui');stopSphere();video.pause();clearObjects();
  if(spCtl)spCtl.pause();ytCmd('pauseVideo');remote.close();
  for(const p of panels)if(p!==hub&&p!==dock){p.element.hidden=true;p.userData.minimised=false}
  strokes.length=0;stroke=null;
  grid=false;cinema=false;setWorld(cam.srcObject?.active?'room':'space');openHub('Home');saveLayout();toast('Workspace cleared. Home ready.');
}
function recoverHome(){resetInput();if(mode!=='ui')setMode('ui');stopSphere();grid=false;openHub('Home');}
function recoverCentre(){resetInput();centreView(world);wheel.reset();
  if(mode==='immersiveGame'){immersiveGame.grip=false;immersiveGame.recenter();gameAim=stick=null;gameHold.reset();place(gameHud,rayDir(W/2,H*.15),gameHud.userData.dist)}
  else if(!hub.element.hidden)openHub(hubTab);else if(!kb.element.hidden)place(kb,rayDir(W/2,H*.435),kb.userData.dist);else if(world==='room')recoverHome();toast('View recentred')}

function autoSetup(){
  applyReadabilityPreset();
  economical=false;grid=false;sensorOrigin=null;
  if(!active){st('Clarity preset ready · align each target through its lens if needed');return}
  resetInput();
  for(const p of panels){
    p.userData.viewZoom=1;p.userData.prev=null;p.userData.maxPrev=null;updateMaxLabel(p);
    if(p===hub||p===dock)continue;
    p.scale.setScalar(1);
    p.userData.dist=p===kb?settings.keyboardDepth:settings.depth;
  }
  changed('all');homeYaw=yawOf(flatFwd());layout();
  if(vr){openHub('Alignment');grid=true;}
  toast('Neutral optics and clarity applied');
}
let cinemaBase=null;
const phoneCinema=createCinema({onClose:()=>{resetInput();recoverHome()},onReader:searchWiki,onType:(kind,value)=>typeCinema(kind,kind==='youtube'?'YouTube':'Browser',value)});
const cinemaQuery=document.createElement('input');
cinemaQuery.oninput=()=>{delete kb.element.dataset.error};
let browseMode='web';
const searchButtons=document.createElement('div');searchButtons.className='krow';searchButtons.hidden=true;
searchButtons.append(button('kGo','Search / Go'),button('openReal','Original ↗'),button('openSaved','Saved'),button('kClose','Close'));
kb.element.append(searchButtons);
const genericRow=q(kb,'[data-act=kStock]').parentElement;
const quickRow=document.createElement('div');quickRow.className='krow';
quickRow.append(button('kClear','Clear'),button('key','.com',{k:'.com'}),button('key','.uk',{k:'.uk'}),button('swapEngine','Switch'));
kb.element.insertBefore(quickRow,searchButtons);quickRow.hidden=true;
function typeCinema(kind,label,value=''){
  if(mode!=='ui')setMode('ui');
  resetInput();delete kb.element.dataset.error;cinemaQuery.value=value||'';browseMode=kind;
  const searching=['youtube','web'].includes(kind);
  edit(cinemaQuery,()=>{
    const term=cinemaQuery.value.trim();
    if(!term){typeCinema(kind,label);toast('Enter a title or website');return}
    showCinema(term,kind);
  },searching?(kind==='youtube'?'YouTube':'Browser'):label);
  if(searching){
    genericRow.hidden=true;searchButtons.hidden=false;quickRow.hidden=false;
    quickRow.lastChild.textContent=kind==='youtube'?'To web':'To YouTube';
    searchButtons.firstChild.textContent=originalMode()?'Open ↗':kind==='youtube'?'Search':'Search / Go';
    searchButtons.children[1].textContent=originalMode()?'VR view':'Original ↗';
    kb.element.dataset.search='1';
  }
}
function originalMode(){return $('#browseMode').value==='original'}
function goOriginal(term,kind){
  try{
    const url=originalURL(term,kind);
    if(new URL(url).origin===location.origin)throw Error('Use a different address');
    location.assign(url);
  }catch(e){typeCinema(kind,'Search',term);kb.element.dataset.error=e.message;toast(e.message)}
}
$('#browseMode').value='original';
try{if(localStorage.getItem('skv-open-original')==='no')$('#browseMode').value='vr'}catch{}
$('#browseMode').onchange=()=>{try{localStorage.setItem('skv-open-original',originalMode()?'yes':'no')}catch{}};
Object.assign(acts,{
  openReal:()=>{
    const value=cinemaQuery.value.trim();
    if(!value){toast('Type a title or site first');return}
    if(originalMode())showCinema(value,browseMode,false,true);
    else goOriginal(value,browseMode)
  },
  openSaved:()=>showCinema('','saved'),
  swapEngine:()=>typeCinema(browseMode==='youtube'?'web':'youtube','Search',cinemaQuery.value)
});
const voiceField=document.createElement('input');voiceField.type='text';
const jarvis=setupJarvis((command,query,playFirst=false)=>{
  if(!active && command!=='calibrate')return false;
  if(phoneCinema.active){
    if(command==='recenter'){cinemaBase=camera.quaternion.clone().invert();return true}
    if(phoneCinema.command(command,query))return true;
    if(!['menu','close','exit','fullMenu','browser','youtube','webSearch','youtubeSearch','wikiSearch','local'].includes(command))return false;
    phoneCinema.close();
    if(['close','exit','menu'].includes(command))return true;
  }
  if(flatO && ['youtube','browser','fullMenu','menu','cast','local','settings'].includes(command))flatOff();
  switch(command){
    case 'calibrate':autoSetup();break;
    case 'close':closeActive();break;case 'clear':clearScene();break;case 'clearObjects':clearObjects();break;case 'removeObject':removeObject();break;
    case 'phoneCinema':showCinema();break;
    case 'results':case 'result':case 'newSearch':case 'bothEyes':case 'singleView':case 'ahead':case 'back':return false;
    case 'youtube':acts.ytHere();break;
    case 'browser':acts.webHere();break;
    case 'fullMenu':acts.fullMenu();break;
    case 'cast':acts.psHere();break;
    case 'local':acts.local();break;
    case 'environments':acts.environments();break;case 'games':acts.arcadeMenu();break;
    case 'environment':acts.envSelect({dataset:{id:query}});break;
    case 'gameStart':startImmersive(query);break;
    case 'wikiSearch':searchWiki(query);break;case 'reader':acts.wikiOpenReader();break;case 'help':openHub('Voice commands');break;
    case 'maximize':acts.maximise({closest:()=>lastWindow.element});break;case 'minimize':acts.minimise({closest:()=>lastWindow.element});break;case 'nextWindow':cycleWindow(1);break;
    case 'pause':video.pause();ytCmd('pauseVideo');break;case 'play':if(!media.element.hidden||showMedia360)video.play().catch(()=>toast('Tap the player to start'));else ytCmd('playVideo');break;
    case 'mute':video.muted=castV.muted=true;ytCmd('mute');break;case 'unmute':video.muted=false;psSound();ytCmd('unMute');break;
    case 'volumeUp':setVolume(10);break;case 'volumeDown':setVolume(-10);break;
    case 'gameAction':if(mode==='immersiveGame')immersiveGame.action();else if(mode==='arcade')acts.arcadeShoot();else return false;break;
    case 'restartGame':if(mode==='immersiveGame')acts.immersiveRestart();else if(mode==='arcade')acts.arcadeRestart();else return false;break;
    case 'pauseGame':case 'resumeGame':if(mode==='immersiveGame'){immersiveGame.paused=command==='pauseGame';immersiveGame.publish(true)}else if(mode==='arcade'){arcade.paused=command==='pauseGame';arcade.draw()}else return false;break;
    case 'endGame':if(mode==='immersiveGame'||mode==='arcade'||mode==='game'){setMode('ui');openHub('Games')}else return false;break;
    case 'qualityLow':case 'qualityBalanced':case 'qualityHigh':case 'qualityAuto':acts.qualityMode({dataset:{id:{qualityLow:'performance',qualityBalanced:'balanced',qualityHigh:'ultra',qualityAuto:'auto'}[command]}});break;

    case 'level':acts.levelView();break;
    case 'nextPage':case 'prevPage':if(!hub.element.hidden)acts[command]();break;
    case 'saved':showCinema('','saved');break;
    case 'webSearch':case 'youtubeSearch':showCinema(query,command==='youtubeSearch'?'youtube':'web',command==='youtubeSearch'&&!!playFirst);break;
    case 'menu':if(active)recoverHome();break;
    case 'settings':if(active)openHub('Quick settings');break;
    case 'bring':if(active){lastWindow.userData.dist=settings.depth;lastWindow.userData.viewZoom=1;front(lastWindow);arrangeDock()}break;
    case 'larger':if(active)zoomPanel(zoomTarget(),1.2);break;
    case 'smaller':if(active)zoomPanel(zoomTarget(),1/1.2);break;
    case 'recenter':if(active)recoverCentre();break;
    case 'grid':if(vr){grid=!grid;toast(grid?'Alignment grid on':'Alignment grid off')}break;
    case 'exit':if(vr)switchMode(false);break;
  }
},(enabled,message)=>{
  $('#jarvisStart').textContent=enabled?'Stop Jarvis':'Enable Jarvis';
  $('#jarvisState').textContent=message;voiceState=message;
  if(active){toast(message);if(!hub.element.hidden&&hubTab==='Voice')hub.element.dispatchEvent(new Event('surfacechange'))}
});
$('#jarvisStart').disabled=!jarvis.supported;
$('#jarvisConsent').onclick=()=>{$('#voiceSetup').close();jarvis.start()};
$('#jarvisPush').onclick=()=>{$('#voiceSetup').close();jarvis.start(true)};
function toggleVoice(){
  if(jarvis.enabled){jarvis.stop();return}
  if(!jarvis.supported){toast('Voice recognition unavailable · use Auto setup');return}
  if(vr){openHub('Voice');return}
  $('#voiceSetup').showModal();
}
const destination=$('#destination'), destinationInput=$('#destinationInput');
let destinationMode='web';
function updateDestination(){
  const value=destinationInput.value.trim();
  const link=$('#destinationLink');
  let target='';
  if(destinationMode==='youtube'){
    const id=parseId(value);
    target=id?'https://www.youtube.com/watch?v='+id:value?'https://www.youtube.com/results?search_query='+encodeURIComponent(value):'https://www.youtube.com/';
  }else if(value){
    if(/^https?:\/\//i.test(value)||/^[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(value)&&! /\s/.test(value)){
      try{target=new URL(/^https?:\/\//i.test(value)?value:'https://'+value).href}catch{}
    }else if(!/^[a-z][\w+.-]*:/i.test(value))target='https://www.google.com/search?q='+encodeURIComponent(value);
  }
  if(target)link.href=target;else link.removeAttribute('href');
  link.setAttribute('aria-disabled',String(!target));
}
function openDestination(mode,value){
  if(vr)return showCinema(value,mode);
  destinationMode=mode;destinationInput.value=value||'';
  $('#destinationTitle').textContent=mode==='youtube'?'Search YouTube':'Full browser';
  destinationInput.placeholder=mode==='youtube'?'Video title or YouTube link':'Website address or search';
  $('#destinationLink').textContent=mode==='youtube'?'Open YouTube':'Open in browser';
  updateDestination();if(!destination.open)destination.showModal();destinationInput.select();
}
destinationInput.oninput=updateDestination;
destinationInput.onkeydown=e=>{if(e.key==='Enter' && $('#destinationLink').hasAttribute('href'))$('#destinationLink').click()};
$('#destinationLink').onclick=()=>{if($('#destinationLink').hasAttribute('href'))destination.close()};
$('#destinationClose').onclick=()=>destination.close();
const owner=b=>b.closest('.panel')?._obj || lastWindow;
Object.assign(acts,{
  autoSetup,voice:toggleVoice,fullMenu:()=>openHub('Home'),homeMenu:recoverHome,
  closeActive,clearScene,clearObjects,removeObj:removeObject,objectMenu:()=>openHub('Objects'),addObj:()=>{addObject();hub.element.hidden=true},spawnObject:b=>{const o=addObject(+b.dataset.id);if(o){o.position.copy(fwd()).multiplyScalar(1000);o.scale.setScalar(.7);selectedObject=o;hub.element.hidden=true;toast('Object added. Open Home > 3D objects to remove it.')}},
  voiceMenu:()=>openHub('Voice'),voiceListen:()=>jarvis.start(false),voicePush:()=>jarvis.start(true),voiceStop:()=>jarvis.stop(),voiceTyped:()=>{voiceField.value='';edit(voiceField,()=>jarvis.command(voiceField.value),'Jarvis: type command')},voiceHelp:()=>openHub('Voice commands'),voiceQuick:b=>jarvis.command(b.dataset.id),voiceLang:()=>openHub('Voice language'),voiceFeedback:()=>{jarvis.setSpeak(!jarvis.speaking);toast(jarvis.speaking?'Spoken replies enabled for one-command and typed modes':'Spoken replies disabled');renderHub()},voiceLocale:b=>{jarvis.setLanguage(b.dataset.id);openHub('Voice')},
  comfortToggle:()=>{adjust('comfortView',settings.comfortView?0:1);changed('all');renderHub()},
  selectMethod:b=>selectMethod(b.dataset.id),
  levelView:()=>{rebaseMotion();levelPose(camera.quaternion);camera.updateMatrixWorld();if(vr)openHub('Full menu')},
  environments:()=>openHub('Environments'),envSelect:b=>{grid=false;if(mode!=='ui')setMode('ui');cinema=false;stopSphere();if(b.dataset.id==='panorama'&&!environments.hasPanorama()){toast('Choose a 2:1 panorama using a physical file picker tap');$('#panoramaFile').click();return}centreView(b.dataset.id);setWorld(b.dataset.id);hub.element.hidden=true;toast(ENVIRONMENTS.find(e=>e[0]===world)[1])},
  arcadeMenu:()=>{if(mode==='immersiveGame')setMode('ui');openHub('Games')},classicGames:()=>openHub('Classic arcade'),arcadeStart:b=>startArcade(b.dataset.id),immersiveStart:b=>startImmersive(b.dataset.id),gameCentre:()=>recoverCentre(),immersiveAssist:()=>{immersiveGame.assist=!immersiveGame.assist;immersiveGame.publish(true)},immersiveAction:()=>{immersiveGame.enableAudio();immersiveGame.action()},immersivePause:()=>{wheel.reset();immersiveGame.grip=false;immersiveGame.driverHint='';immersiveGame.paused=!immersiveGame.paused;immersiveGame.publish(true)},immersiveRestart:()=>{if(immersiveGame.id)startImmersive(immersiveGame.id)},immersiveAudio:()=>{immersiveGame.enableAudio();toast('Sound enabled')},immersiveExit:()=>{setMode('ui');openHub('Games')},
  arcadeRestart:()=>{if(arcade.id)arcade.start(arcade.id)},arcadePause:()=>{arcade.paused=!arcade.paused;arcade.draw()},arcadeAudio:()=>{arcade.enableAudio();toast('Game sound enabled')},arcadeShoot:()=>{arcade.click(arcade.target.x,arcade.target.y)},arcadeExit:()=>{setMode('ui');openHub('Games')},
  remoteControls:()=>openHub('Browser controls'),remoteOpen:()=>{if(mode==='arcade'||mode==='immersiveGame')setMode('ui');front(ps)},remoteAddr:()=>remoteAddress('web',remote.url||''),remoteYT:()=>remoteAddress('youtube'),
  remoteText:()=>{remoteText.value='';edit(remoteText,()=>{if(!remote.send('text',{text:remoteText.value}))toast('Pair the browser first');front(ps)},'Type text for the focused webpage field')},
  remoteEnter:()=>remote.send('key',{key:'Enter'}),remoteBackspace:()=>remote.send('key',{key:'Backspace'}),remoteTab:()=>remote.send('key',{key:'Tab'}),
  remoteBack:()=>remote.send('back'),remoteForward:()=>remote.send('forward'),remoteReload:()=>remote.send('reload'),
  remoteUp:()=>remote.send('scroll',{dy:-520}),remoteDown:()=>remote.send('scroll',{dy:520}),remoteNew:()=>remote.send('newTab'),remoteNext:()=>remote.send('nextTab'),remoteCloseTab:()=>remote.send('closeTab'),
  remoteQueued:()=>{if(queuedURL)remoteNavigate(queuedURL);else toast('No saved address')},
  remoteDisconnect:()=>{remote.close();psSt('Disconnected')},
  phoneCinema:()=>showCinema(),streamFallback:()=>safeHTTPS(video.src)?showCinema(video.src,'video'):showCinema(),streamURL:()=>typeCinema('video','Direct HTTPS video URL'),
  youtubeSite:()=>acts.ytDirectSearch(),mediaHub:()=>openHub('Media'),ytDirectSearch:()=>typeCinema('youtube','YouTube'),
  browserSite:()=>showCinema(browserTools.address.value),phoneTabs:()=>{if(vr)return showCinema(browserTools.address.value);front(web)},
  externalBrowser:()=>openDestination('web',browserTools.address.value),
  browserHub:()=>openHub('Browser'),webHere:()=>acts.localAddress(),ytHere:()=>acts.ytDirectSearch(),localAddress:()=>typeCinema('web','Website address or search'),wikiOpenReader:()=>{front(reader);drawReader()},wikiSearch:()=>{readerField.value='';edit(readerField,()=>searchWiki(readerField.value),'Wikipedia topic')},wikiPrev:()=>{readerPage--;drawReader()},wikiNext:()=>{readerPage++;drawReader()},wikiResult:()=>{if(readerResults.length){readerIndex=(readerIndex+1)%readerResults.length;readerPage=0;drawReader()}},wikiOpen:()=>{if(readerResults[readerIndex]){openWeb(readerResults[readerIndex].url)}},
  watchPhone:()=>showCinema(ytId||'','youtube'),
  zoomMore:b=>zoomPanel(b.closest('.panel')===hub.element?hub:zoomTarget(),1.2),
  zoomLess:()=>zoomPanel(zoomTarget(),1/1.2),
  pBig:b=>zoomPanel(owner(b),1.2),pSmall:b=>zoomPanel(owner(b),1/1.2),
  moveWindow:b=>startWindowMove(owner(b)),dropMove:()=>finishMove(true),cancelMove:()=>finishMove(false),
  windowManager:()=>openHub('Windows'),bringWindow:b=>{const p=panels.find(p=>p.uuid===b.dataset.id);if(p){if(p===arcadePanel){setMode('arcade');arcade.paused=false}front(p);saveLayout();toast('Window ready')}},
  dwellSlower:()=>{adjust('dwell',settings.dwell+.1);toast('Hold '+settings.dwell.toFixed(1)+' s')},dwellFaster:()=>{adjust('dwell',settings.dwell-.1);toast('Hold '+settings.dwell.toFixed(1)+' s')},
  embedBack:()=>switchMode(true),
  savePhoto:()=>{const a=document.createElement('a');a.download='sk-vision.jpg';a.href=q(photo,'img').src;a.click();toast('Use a finger tap if your browser requests confirmation')},
  fullscreen:async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
      else toast('Fullscreen is unavailable in this browser');
    }catch{toast('Tap Fullscreen to allow the browser to enter fullscreen')}
  },
  quick:()=>openHub('Quick settings'),launcher:()=>openHub('Apps'),menu:()=>vr?openHub('Quick settings'):toggleMenu(),
  resetOptics:()=>{resetCalibration();changed('all');renderHub();toast('Calibration defaults restored')},
  calibrate:()=>vr?acts.calHub():calibrate(),calHub:()=>{grid=true;openHub('Alignment')},advancedCal:()=>openHub('Calibration'),closeHub:()=>{if(hubTab==='Alignment'||hubTab==='Calibration')grid=false;hub.element.hidden=true},
  nextPage:()=>{hubPage++;renderHub()},prevPage:()=>{hubPage--;renderHub()},
  settingPlus:b=>settingButton(b.dataset.k,1),settingMinus:b=>settingButton(b.dataset.k,-1),
  headset:()=>switchMode(!vr),grid:()=>{grid=!grid;renderHub()},input:setInput,
  handsToggle:()=>selectMethod(inputMode==='head'?'pointHold':'dwell'),
  cameraPower:async()=>{
    if(cameraBusy)return;
    if(cam.srcObject?.active){
      cam.srcObject.getTracks().forEach(t=>t.stop());cam.srcObject=null;resetInput();
      if(inputMode==='combined')selectMethod('dwell');toast('Camera off');
    }else{
      try{await openCamera();lastT=-1;ensureHands();toast('Camera on')}
      catch(e){toast('Camera unavailable · '+e.message)}
    }
    renderHub();
  },
  pass:()=>{passthrough=!passthrough;setWorld(world);renderHub()},
  performance:()=>{economical=!economical;renderHub()},graphics:()=>openHub('Graphics'),qualityMode:b=>{graphicsMode=b.dataset.id;environments.setQuality(graphicsMode);economical=graphicsMode==='performance';try{localStorage.setItem('skv-graphics',graphicsMode)}catch{}renderHub();toast('Graphics: '+graphicsMode)},perfStats:()=>{stats=!stats;renderHub()},
  volumeUp:()=>setVolume(10),volumeDown:()=>setVolume(-10),nextWindow:()=>cycleWindow(1),
  local:()=>{stopSphere();front(media)},chooseVideo:()=>{$('#localFile').click();toast('If file picker does not open, tap the button physically')},mediaURL:()=>{mediaField.value='';edit(mediaField,()=>onlineMedia(mediaField.value),'Public HTTPS MP4 / WebM / HLS URL')},peerTube:()=>{mediaField.value='';edit(mediaField,()=>onlineMedia(mediaField.value,true),'Public PeerTube video link')},peerSearch:()=>{ptField.value='';edit(ptField,()=>findPeerTube(ptField.value),'Search public PeerTube videos')},peerInstance:()=>{ptHost.value=ptInstance;edit(ptHost,()=>{const u=safeHTTPS(ptHost.value);if(u){ptInstance=u.origin;ptResults=[];ptStatus='Search '+ptInstance;openHub('PeerTube results')}else toast('Enter HTTPS instance URL')},'PeerTube instance address')},peerPlay:b=>{const result=ptResults[+b.dataset.id];if(result)onlineMedia(result.url,true)},seekBack:()=>{if(Number.isFinite(video.duration))video.currentTime=Math.max(0,video.currentTime-10)},seekAhead:()=>{if(Number.isFinite(video.duration))video.currentTime=Math.min(video.duration,video.currentTime+10)},mediaMute:()=>{video.muted=!video.muted;toast(video.muted?'Muted':'Sound on')},localPlay:()=>video.paused?video.play().catch(()=>toast('Choose a supported video or physically tap Play')):video.pause(),
  spherical:()=>{if(!video.videoWidth)return toast('Choose an equirectangular video first');
    if(!sphere||sphere180){stopSphere();if(sphere){glScene.remove(sphere);sphere.geometry.dispose();sphere.material.map.dispose();sphere.material.dispose()}sphere180=false;const tex=new THREE.VideoTexture(video);tex.colorSpace=THREE.SRGBColorSpace;
      sphere=new THREE.Mesh(new THREE.SphereGeometry(9500,56,32),new THREE.MeshBasicMaterial({map:tex,side:THREE.BackSide}));sphere.geometry.scale(-1,1,1);sphere.material.side=THREE.FrontSide;glScene.add(sphere)}
    showMedia360=!showMedia360;sphere.visible=showMedia360;environments.set(showMedia360?'room':world);if(showMedia360)media.element.hidden=true;toast(showMedia360?'360° video · Open Local cinema to return':'Flat video')},
  hemisphere:()=>{if(!video.videoWidth)return toast('Choose a monoscopic equirectangular 180° video');stopSphere();if(sphere){glScene.remove(sphere);sphere.geometry.dispose();sphere.material.map.dispose();sphere.material.dispose()}sphere180=true;const tex=new THREE.VideoTexture(video);tex.colorSpace=THREE.SRGBColorSpace;const geom=new THREE.SphereGeometry(9500,48,32,Math.PI,Math.PI);geom.scale(-1,1,1);sphere=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({map:tex,side:THREE.FrontSide}));sphere.rotation.y=Math.atan2(-fwd().x,-fwd().z);glScene.add(sphere);showMedia360=true;environments.set('room');media.element.hidden=true;toast('180° view · Home to exit')},stereoMovie:()=>{stopSphere();media.userData.mediaStereo=media.userData.mediaStereo==='sbs'?'mono':'sbs';media.element.dispatchEvent(new Event('surfacechange'));front(media);toast(media.userData.mediaStereo==='sbs'?'Side-by-side 3D ON · use correctly formatted video':'Standard video')},clockHere:()=>front(clock),helpHere:()=>front(info),phoneView:b=>flatOn(owner(b)),
  videoURL:()=>typeCinema('id','YouTube link or video ID'),
  castInput:()=>edit($('#castCode'),()=>acts.castGo(),'16-character pairing code'),psCode:()=>acts.castInput(),
  cinema:()=>{cinema=false;setWorld(world==='cinema'?'room':'cinema');if(world==='cinema'){media.userData.dist=1450;front(media);maximisePanel(media)}toast(world==='cinema'?'Cinema environment':'Passthrough environment')},
  minimise:b=>{const p=owner(b);p.userData.minimised=true;p.element.hidden=true;if(p===arcadePanel)setMode('ui');saveLayout();toast('Minimised · restore from Windows')},
  maximise:b=>maximisePanel(owner(b)),windowClose:b=>{const p=owner(b);p.userData.minimised=false;p.element.hidden=true;if(p===arcadePanel)setMode('ui');if(p.userData.maxPrev)p.userData.viewZoom=p.userData.maxPrev.zoom;p.userData.maxPrev=null;updateMaxLabel(p);saveLayout();if(p===media){video.pause();stopSphere()}if(p===sp&&spCtl)spCtl.pause();if(p===vid)ytCmd('pauseVideo')},
  saveNow:()=>{saveLayout();toast('Workspace saved')},saveDraw:()=>{acts.keepDraw($('#bKeep'));renderHub()},
  drawColor:()=>{const colors=Array.from(document.querySelectorAll('#drawBar .sw'));acts.col(colors[(colors.findIndex(c=>c.dataset.c===penColor)+1)%colors.length]);toast('Brush '+penColor)},
  brush:()=>{brush=brush===3?1:brush+1;refreshDock();renderHub();toast('Brush ×'+brush)}
});

const phoneMenu=document.querySelector('#menu');phoneMenu?.append(button('phoneCinema','Phone Cinema'),button('environments','Environments'),button('arcadeMenu','Games'),button('remoteOpen','Remote browser'),button('mediaHub','Media hub'),button('voiceMenu','Jarvis commands'),button('graphics','Graphics'));
const brushButton=button('brush','Brush size');$('#drawBar').append(brushButton);
const editUrls=button('videoURL','Keyboard');$('#url').parentNode.append(editUrls);
$('#castCode').parentNode.append(button('castInput','Keyboard'));
$('#wurl').parentNode.append(button('typeSearch','Keyboard'));acts.typeSearch=()=>edit($('#wurl'),acts.wOpenUrl,'Website or search');
function chunks(items,size){const rows=[];for(let i=0;i<items.length;i+=size)rows.push(items.slice(i,i+size));return rows}
function describe(p){
  const title=captions(p),lines=[];let movie;
  const toolbar=q(p,'.pctl'),windowRows=toolbar?chunks(Array.from(toolbar.querySelectorAll('button')),3):[];
  if(p===hub){
    const btns=Array.from(q(hub,'.bar').children);const n=btns.findIndex(b=>['prevPage','homeMenu','closeHub'].includes(b.dataset.act));const body=n<0?btns:btns.slice(0,n),footer=n<0?[]:btns.slice(n);
    const note=hubTab==='Voice'?voiceState:hubTab==='Media'?'Phone videos, PeerTube and desktop casting':hubTab==='PeerTube results'?ptStatus:hubTab==='Browser'?'Read in VR or connect a full desktop browser':hubTab==='Games'?'Immersive games · play seated':hubTab==='Alignment'?'Align each target. Neutral optics first.':hubTab==='Controls'?'Choose a reliable selection method.':hubTab==='Windows'?'Restore or centre a window':hubTab==='Home'?selectionMode==='pointHold'?'Point and hold to select':selectionMode==='air'?'Point, bend and straighten twice':selectionMode==='pinchDouble'?'Point, pinch and release twice':selectionMode==='dwell'?'Look and hold to select':'Double tap a tile, or aim + confirm':null;
    return {title,moveButton:hubGrip,lines:note?[note]:[],rows:[...chunks(body,2),...chunks(footer,4)]};
  }
  if(p===dock){
    if(moveState)lines.push(moveState.source==='hand'?'Move finger, then hold still to place':'Turn head, then hold still to place');
    else if(performance.now()<toastUntil)lines.push(lastToast);
    else if(game)lines.push($('#score').textContent);
    else if(selectionMode==='pointHold')lines.push(handsLoading?'Loading hand tracking…':!hl?'Hand tracking unavailable or starting':cur.on?'Hand tracked · hold to select':'Show index finger to rear camera');
    else if(isAirMode())lines.push(handsLoading?'Loading hand tracking…':!hl?'Hand tracking unavailable or starting':cur.on?'Hand tracked · click twice':'Show index finger to rear camera');
    else if(stats)lines.push(perfText);
  }
  if(p===clock)lines.push(q(clock,'.t').textContent,q(clock,'.d').textContent);
  if(p===wx)lines.push(q(wx,'.wxT').textContent+' '+q(wx,'.wxC').textContent,q(wx,'.wxL').textContent,q(wx,'.wxH').textContent);
  if(p===info)lines.push(...Array.from(p.element.querySelectorAll('p'),n=>n.textContent));
  if(p===ps){lines.push(q(ps,'.psSt').textContent);if(castV.srcObject)movie=castV}
  if(p===arcadePanel)lines.push(arcadeStatus);
  if(p===gameHud)return {title,lines:[gameStatus,gameHint],rows:[Array.from(gameHud.element.querySelectorAll('button:not([hidden])'))]};
  if(p===reader)lines.push(...readerLines);
  if(p===ps){const actions=remote.controlled?['remoteAddr','remoteText','remoteUp','remoteDown','remoteControls','psUnmute','remoteDisconnect']:['psCode','remoteQueued','remoteControls','psUnmute'];return {title,lines,rows:[...chunks(actions.map(a=>q(ps,'[data-act='+a+']')),4),...windowRows],video:movie,moveButton:q(p,'[data-act=moveWindow]')}}
  if(p===media){if(video.currentSrc)movie=video;lines.push(lastMediaName||'Choose a local video or online source')}
  if(p===vid || p===web){
    const actions=p===vid ? ['videoURL','youtubeSite','psHere','watchPhone','mediaHub']
      : ['browserSite','psHere','phoneView'];
    lines.push(p===vid?(ytError||'Try Both eyes in Phone Cinema. Some videos require the original player.'):browserTools.address.value||'Choose a website or search');
    const buttons=actions.map(a=>q(p,'[data-act="'+a+'"]'));
    return {title,lines,rows:[...chunks(buttons,3),...windowRows],moveButton:q(p,'[data-act=moveWindow]')};
  }
  if(embedPanels.includes(p))lines.push('View on phone opens the live embedded page.');
  if(p===stocks)lines.push(q(stocks,'.stTitle').textContent);
  if(p===kb){
    lines.push((q(kb,'.kout input')?.placeholder||'Keyboard')+' · '+(p.element.dataset.preview||''));
    if(p.element.dataset.search)lines.push(p.element.dataset.error|| (originalMode()?'Open uses the iPhone browser · VR view uses previews':'Search previews · Original opens iPhone browser'));
    const rows=Array.from(p.element.querySelectorAll('.krow:not([hidden])'),r=>Array.from(r.querySelectorAll('button')));
    if(!p.element.dataset.search)rows.push(...windowRows);return {title,lines,rows,moveButton:q(p,'[data-act=moveWindow]')};
  }
  const buttons=Array.from(p.element.querySelectorAll('button[data-act],a[data-act]')).filter(b=>b.dataset.act!=='flat'&&!b.closest('.pctl')&&(!toolbar||b.dataset.act!=='windowClose'));
  return {title,lines,rows:[...chunks(buttons,4),...windowRows],video:movie,canvas:p===arcadePanel?arcadeCanvas:null,image:p===photo?q(photo,'img'):null,moveButton:q(p,'[data-act=moveWindow]')};
}
for(const p of panels)p.element.addEventListener('surfacechange',()=>{const surface=headset?.surfaces.find(s=>s.panel===p);if(surface)surface.dirty=true});
function markDock(){dock.element.dispatchEvent(new Event('surfacechange'))}
function gaze(dt){
  if(vr&&touchState){gazeTime=0;return}
  if(vr&&moveState){const view=movementFrame(performance.now());if(view)headset.point(view.x,view.y,W,H,view.on,true,view.progress,objects);return}
  const use=!document.querySelector('dialog[open]') && (vr&&(inputMode==='head'||!cur.on)||(!vr&&selectionMode==='dwell'&&!flatO));
  const target=use?pick(W/2,H/2):null;
  if(use&&!touchState&&mode==='arcade'){const h=mediaHit(W/2,H/2);if(h?.panel===arcadePanel)arcade.move(h.x,h.y)}
  if(target!==gazeEl){gazeEl?.classList.remove('hover');gazeEl=target;target?.classList.add('hover');gazeTime=0;gazeDone=false}
  const auto=!wheel.locked&&(selectionMode==='dwell'||(selectionMode==='pinch'&&settings.headDwell));
  if(gazeLock&&camera.quaternion.angleTo(gazeLock)>.055){gazeLock=null;gazeTime=0;gazeDone=false}
  if(target&&auto&&!gazeDone&&!gazeLock){if((gazeTime+=dt)>=settings.dwell){gazeDone=true;gazeLock=camera.quaternion.clone();run(target)}}
  airGate.expire(performance.now());if(!airGate.first&&airHighlight)setAirHighlight(null);
  if(tapHighlight&&!tapSelector.pending(tapHighlight)){tapHighlight.classList.remove('armed');tapHighlight=null}
  if(use&&!vr){hx.strokeStyle=target?'#5ee0ff':'#fff';hx.lineWidth=3;hx.beginPath();hx.arc(W/2,H/2,10*settings.cursor,0,Math.PI*2);hx.stroke()}
  if(vr)headset.point(use?W/2:cur.x,use?H/2:cur.y,W,H,!wheel.locked&&(use||cur.on),pinching||!!tapHighlight||!!airHighlight||!!airGate.press,selectionMode==='pointHold'&&cur.on?Math.max(pointHold.progress,mode==='immersiveGame'?gameHold.progress:0):use&&auto?Math.max(mode==='immersiveGame'?gameHold.progress:0,Math.min(1,gazeTime/settings.dwell)):dwellT,mode==='immersiveGame'?[]:objects);
}
function confirmTap(target,action){
  if(!target)return;
  const n=['single','dwell','pointHold'].includes(selectionMode)?1:2;
  if(tapSelector.tap(target,performance.now(),n)){
    if(tapHighlight){tapHighlight.classList.remove('armed');tapHighlight=null}action();
  }else if(target instanceof HTMLElement){if(tapHighlight)tapHighlight.classList.remove('armed');tapHighlight=target;target.classList.add('armed');}
}
function activateHead(){const b=pick(W/2,H/2);if(b){run(b);return true}const h=mediaHit(W/2,H/2);if(h){mediaAction(h);return true}return false}
function motionGestures(P,ext,pd,size){
  const now=performance.now();
  if(mode!=='ui'||pinching||drag||pd<.55||now<nextGesture||!ext(8,6)||!ext(12,10)||ext(16,14)||ext(20,18)){swipe=null;return}
  const [x,y]=P[8];
  if(!swipe || now-swipe.t>650){swipe={x,y,t:now};return}
  const dx=x-swipe.x,dy=y-swipe.y;
  if(Math.abs(dx)>Math.max(55,size*1.5)&&Math.abs(dx)>2*Math.abs(dy)){
    cycleWindow(dx>0?1:-1);nextGesture=now+650;swipe=null;toast('Switched window');
  }else if(Math.abs(dy)>Math.max(24,size*.55)&&Math.abs(dy)>2*Math.abs(dx)){
    if(!hub.element.hidden){hubPage+=dy<0?1:-1;renderHub()}
    else if(!vr&&!menu.hidden)menu.scrollBy(0,-dy*3);
    else {const p=panelAt(x,y);if(p){const f=q(p,'iframe');try{f?.contentWindow.scrollBy(0,-dy*3)}catch{toast('Use Touch to scroll this website')}}}
    swipe={x,y,t:now};nextGesture=now+180;
  }
}
let touchState=null, secondTouch=null;const emptyTapKey={};
const eyeCanvas=$('#gl');
function touchSpan(){
  return Math.hypot(touchState.px-secondTouch.px,touchState.py-secondTouch.py);
}
eyeCanvas.addEventListener('pointerdown',e=>{
  if(!vr)return;
  headset.sync();
  if(touchState){
    if(secondTouch||e.pointerType!=='touch'||drag?.kind!=='panel')return;
    secondTouch={id:e.pointerId,px:e.clientX,py:e.clientY};
    drag.span0=0;twoHandScale(Math.max(20,touchSpan()));
    touchState.moved=true;eyeCanvas.setPointerCapture(e.pointerId);
    return;
  }
  const eye=+(e.clientX>=W);
  const {x,y,hit}=headset.touch(e.clientX,e.clientY,W,H,eye);
  touchState={id:e.pointerId,eye,hit,px:e.clientX,py:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};
  eyeCanvas.setPointerCapture(e.pointerId);
  if(mode==='game')touchTip=[x,y];
  if(hit?.media&&hit.panel===arcadePanel){arcade.enableAudio();arcade.move(hit.media.x,hit.media.y)}
  if(mode==='immersiveGame'&&hub.element.hidden&&!hit){beginGameTouch(e.pointerId,x/W,y/H);return}
  if(moveState)return;
  if(mode!=='ui'&&mode!=='arcade')return;
  if(hit?.panel&&hit.panel!==dock&&hit.panel!==gameHud&&
     (hit.button?.dataset.act==='moveWindow'||(!hit.button&&!hit.media)))startDrag('panel',hit.panel,x,y);
  else if(!hit){const o=objAt(x,y);if(o)startDrag('obj',o,x,y)}
});
eyeCanvas.addEventListener('pointermove',e=>{
  if(!vr||!touchState)return;
  const finger=[touchState,secondTouch].find(t=>t?.id===e.pointerId);
  if(!finger)return;
  if(!ori&&!drag&&!touchState.hit&&mode==='ui'){
    const yaw=(e.clientX-finger.px)*.003,pitch=(e.clientY-finger.py)*.003;
    camera.rotateOnWorldAxis(UP,yaw);camera.rotateX(pitch);camera.updateMatrixWorld();
  }
  finger.px=e.clientX;finger.py=e.clientY;
  if(secondTouch){if(drag)twoHandScale(Math.max(20,touchSpan()));return}
  if(Math.hypot(e.clientX-finger.startX,e.clientY-finger.startY)>6)finger.moved=true;
  const {x,y,hit}=headset.touch(e.clientX,e.clientY,W,H,touchState.eye);
  if(hit?.media&&hit.panel===arcadePanel)arcade.move(hit.media.x,hit.media.y);
  if(mode==='immersiveGame'&&gameTouch?.id===e.pointerId)updateGameTouch(x/W,y/H);
  if(drag&&finger.moved)dragTo(x,y);
  if(mode==='game')touchTip=[x,y];
});
eyeCanvas.addEventListener('pointerup',e=>{
  if(!vr||!touchState)return;
  if(secondTouch?.id===e.pointerId){
    secondTouch=null;
    if(drag){drag.span0=0;const {x,y}=headset.touch(touchState.px,touchState.py,W,H,touchState.eye);
      const center=scrOf(drag.o.position);drag.ox=center[0]-x;drag.oy=center[1]-y}
    return;
  }
  if(touchState.id!==e.pointerId)return;
  headset.sync();
  const {hit,x:dropX,y:dropY}=headset.touch(e.clientX,e.clientY,W,H,touchState.eye);
  const mediaPressed=touchState.hit,pressed=touchState.hit?.button,moved=touchState.moved;
  const direct=drag?.kind==='panel';
  touchState=secondTouch=null;endDrag();
  if(gameTouch?.id===e.pointerId){updateGameTouch(dropX/W,dropY/H);finishGameTouch();return}
  if(moveState){
    if(hit?.button?.dataset.act==='cancelMove')finishMove(false);
    else{
      if(hit?.button?.dataset.act!=='dropMove')place(moveState.panel,rayDir(THREE.MathUtils.clamp(dropX,W*.12,W*.88),THREE.MathUtils.clamp(dropY,H*.15,H*.76)),moveState.dist);
      finishMove(true);
    }
    return;
  }
  if(moved&&mediaPressed?.media&&hit?.media&&hit.panel===arcadePanel&&mediaPressed.panel===arcadePanel){
    if(['hoop','bowling','drums','orbit'].includes(arcade.id))mediaAction({panel:arcadePanel,...hit.media});
    return
  }
  if(moved){if(direct){saveLayout();tapSelector.reset();toast('Window placed')}return}
  if(pressed?.dataset.act==='moveWindow'&&pressed===hit?.button){
    confirmTap(pressed,()=>{cur.on=false;run(pressed);toast('Tap a position or look and hold to place')});return
  }
  // Direct double-tap targets work in either eye. A headset button that taps
  // empty space can confirm the centre reticle instead.
  if(pressed&&pressed===hit?.button){confirmTap(pressed,()=>run(pressed));return}
  if(mediaPressed?.media&&hit?.media&&mediaPressed.panel===hit.panel){if(hit.panel===arcadePanel){mediaAction({panel:hit.panel,...hit.media});return}confirmTap(hit.panel,()=>mediaAction({panel:hit.panel,...hit.media}));return}
  const centred=pick(W/2,H/2);
  if(centred){confirmTap(centred,()=>run(centred));return}
  const centredMedia=mediaHit(W/2,H/2);
  if(centredMedia){confirmTap(centredMedia.panel,()=>mediaAction(centredMedia));return}
  if(mode==='immersiveGame')return;
  confirmTap(emptyTapKey,recoverHome);
});
addEventListener('pointercancel',()=>{touchState=secondTouch=null;touchDrag=false;endDrag(true);gameTouch=null;touchTip=null});
addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  if(mode==='immersiveGame'&&kb.element.hidden&&e.code==='Space'){e.preventDefault();acts.immersiveAction();return}
  if(mode==='arcade'&&kb.element.hidden&&e.code==='Space'){e.preventDefault();arcade.enableAudio();arcade.click(arcade.target.x,arcade.target.y);return}
  if(vr&&e.key==='Escape'){if($('#voiceSetup').open)return;e.preventDefault();recoverHome();return}
  if(vr&&(e.key==='Enter'||e.code==='Space')&&kb.element.hidden&&mode!=='arcade'){e.preventDefault();if(!activateHead())recoverHome();return}
  if(vr&&e.key.toLowerCase()==='m'&&kb.element.hidden&&!$('#voiceSetup').open)recoverHome();
});

/* ---------- main loop ---------- */
let prev=performance.now(),renderFrames=0,perfText='',raf=0;let padA=false,padB=false;
function gamepad(){try{return Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected)}catch{return null}}
function loop(now){
  raf=0;if(!active||document.hidden)return;
  const dt=Math.min(.1,Math.max(0,(now-prev)/1000));prev=now;
  updCam();
  if(phoneCinema.active){
    const hands=selectionMode==='pointHold'&&!handsPaused&&inputMode!=='head';
    const stream=cam.srcObject?.getVideoTracks()[0];
    if(stream)stream.enabled=hands;
    if(hands)track(now);
    const hand=hands&&res?.landmarks?.[0];
    const finger=hand?.[8];
    let position=null;
    if(finger){
      trackingRect=cameraRect(W,H,cam.videoWidth||W,cam.videoHeight||H,vr?settings:{zoom:1,crop:0,panX:0,panY:0});
      const points=hand.map(toScr);
      const valid=trackPoint(points,dist(points[0],points[9]));
      const {x,y}=cur;
      if(valid&&x>=0&&x<W&&y>=0&&y<H)position=[x/W,y/H];
    }
    if(!position)cur.on=false;
    const gazeMode=vr&&selectionMode==='dwell';
    if(gazeMode){
      if(!cinemaBase)cinemaBase=camera.quaternion.clone().invert();
      const dir=fwd().applyQuaternion(cinemaBase);
      if(dir.z<-.35)position=[THREE.MathUtils.clamp(.5+dir.x*1.5,.01,.99),THREE.MathUtils.clamp(.5-dir.y*1.5,.01,.99)];
    }
    phoneCinema.point(position,gazeMode?now:lastGood,Math.max(600,settings.dwell*1000));
    raf=requestAnimationFrame(loop);return;
  }
  if(vr){
    const hideDock=mode==='immersiveGame'||(!kb.element.hidden&&hub.element.hidden&&!moveState);
    if(dock.element.hidden!==hideDock)arrangeDock();
    const [dx,dy,dz]=scrOf(dock.position);if(dz>1||dx< -W*.2||dx>W*1.2||dy< -H*.5||dy>H*1.5)arrangeDock();headset.sync()}
  const source=cam.srcObject?.getVideoTracks()[0];
  if(source)source.enabled=(passthrough&&world==='room'&&!cinema)||(!handsPaused&&inputMode!=='head');
  track(now);
  const gripping=wheelTracking(now);
  if(gripping){
    if(pinching)pinchEnd(false);pend=null;
    hx.clearRect(0,0,W,H);cur.on=false;setHover(null);pointHold.cancel();resetAir();pinchGate.reset();
  }
  const tips=gripping?[]:handle(dt);
  const controller=gamepad();if(controller&&!moveState){const a=!!controller.buttons[0]?.pressed,b=!!controller.buttons[1]?.pressed;if(mode==='immersiveGame'&&a&&!padA){const ui=vr&&pick(W/2,H/2);if(ui)run(ui);else acts.immersiveAction()}else if(vr&&mode!=='arcade'&&a&&!padA){const target=pick(W/2,H/2);if(target)run(target);else{const h=mediaHit(W/2,H/2);if(h)mediaAction(h)}}if(vr&&b&&!padB)recoverHome();padA=a;padB=b}else{padA=padB=false}
  if(touchTip)tips.push(touchTip);
  updGame(dt,tips);animObjects(dt,now/1000);environments.update(now/1000);if(mode==='arcade'){const pad=controller;if(pad){arcade.move(THREE.MathUtils.clamp(arcade.target.x+(pad.axes[0]||0)*dt*.65,.04,.96),THREE.MathUtils.clamp(arcade.target.y+(pad.axes[1]||0)*dt*.65,.04,.96));const pressed=!!pad.buttons[0]?.pressed;if(pressed&&!arcade.padDown)arcade.click(arcade.target.x,arcade.target.y);arcade.padDown=pressed}arcade.update(dt);}
  if(mode==='immersiveGame')gameFrame(dt,controller,now);
  if(world==='space'&&!cinema)drawEnv();
  if(vr){
    gaze(dt);headset.sync();
    const background=cinema?0:world==='space'?2:world==='room'&&passthrough&&cam.readyState>=2?1:0;
    headset.render(W,H,background,grid,graphicsMode==='performance'||economical?Math.max(.75,renderMax*.55):graphicsMode==='balanced'?Math.min(1.4,renderScale):graphicsMode==='ultra'?renderMax:renderScale,(eye,i)=>{
      effectCamera=eye;drawFx(i?0:dt);effectCamera=null;
    });
  }else{
    gaze(dt);drawFx(dt);gl.render(glScene,camera);if(!flatO)css.render(scene,camera);
  }
  renderFrames++;
  if(now-fpsT>=1000){
    const sec=(now-fpsT)/1000;fps=Math.round(renderFrames/sec);const hz=Math.round(frames/sec);
    if(vr)renderScale=THREE.MathUtils.clamp(renderScale+(fps<28?-.10:fps>50?.08:0),renderMin,renderMax);
    perfText=fps+' fps · tracking '+hz+' Hz';frames=renderFrames=0;fpsT=now;markDock();
    $('#dot').classList.toggle('ok',tips.length>0);
    $('#chipT').textContent=(hl?(sides?'Hands: '+sides:'Show your hand'):'Hands off')+' · '+perfText+(ori?' · Motion on':' · Motion off');
  }
  raf=requestAnimationFrame(loop);
}
let touchTip=null;
addEventListener('pointerdown',e=>{
  if(!vr&&mode==='game')touchTip=[e.clientX,e.clientY];
  if(!vr&&mode==='immersiveGame'&&!gameTouch&&!e.target.closest('button,input,a,.panel')){
    e.target.setPointerCapture?.(e.pointerId);beginGameTouch(e.pointerId,e.clientX/W,e.clientY/H);
  }
});
addEventListener('pointermove',e=>{
  if(!vr&&touchTip)touchTip=[e.clientX,e.clientY];
  if(!vr&&gameTouch?.id===e.pointerId)updateGameTouch(e.clientX/W,e.clientY/H)
});
addEventListener('pointerup',e=>{
  touchTip=null;
  if(!vr&&gameTouch?.id===e.pointerId){updateGameTouch(e.clientX/W,e.clientY/H);finishGameTouch()}
});
let requestedVR=false;
const st=t=>$('#st').textContent=t;
const startButtons=[$('#go'),$('#goVR'),$('#prepare'),$('#withoutCam'),$('#withoutCamVR')];
function ready(value){for(const b of startButtons)b.disabled=!value}
let cameraBusy=false,handsLoading=null;
async function openCamera(){
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Use HTTPS or localhost in a camera-capable browser.');
  cameraBusy=true;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},height:{ideal:settings.quality},width:{ideal:Math.round(settings.quality*16/9)}}});
    cam.srcObject=stream;await cam.play();
    stream.getVideoTracks()[0].addEventListener('ended',()=>{resetInput();toast('Camera disconnected. Reopen it in Quick settings.')});
  }catch(e){cam.srcObject?.getTracks().forEach(t=>t.stop());cam.srcObject=null;throw e}
  finally{cameraBusy=false}
}
async function ensureHands(){
  if(hl||handsLoading)return handsLoading;
  toast('Loading hand tracking…');
  handsLoading=loadHands(toast).then(()=>toast(selectionMode==='pointHold'?'Hands ready. Point and hold.':isAirMode()?'Hands ready. Point, then click twice.':'Hands ready · hold an open palm for Apps'))
    .catch(()=>toast('Hand tracking unavailable. Use touch or headset gaze.')).finally(()=>handsLoading=null);
  return handsLoading;
}
async function start(wantVR,skipCamera=false){
  ready(false);requestedVR=wantVR;
  try {
    motionOK=typeof window.DeviceOrientationEvent?.requestPermission==='function'
      ?await DeviceOrientationEvent.requestPermission()==='granted':'DeviceOrientationEvent' in window;
  }catch{motionOK=false}
  if(!skipCamera){
    try{
      st('Opening rear camera…');await openCamera();
    }catch(err){
      cam.srcObject?.getTracks().forEach(t=>t.stop());cam.srcObject=null;
      st('Camera unavailable. Check site permissions and retry, or continue with touch and head controls. '+err.message);$('#withoutCam').hidden=false;ready(true);return;
    }
  }
  active=true;$('#start').hidden=true;$('#start').style.display='none';
  css.render(scene,camera);updCam();layout();
  if(!restoreLayout()&&wantVR){for(const p of panels)if(p!==hub&&p!==dock)p.element.hidden=true;setWorld(skipCamera?'space':'room');}if(!wantVR){loadWeather();setInterval(()=>{if(!document.hidden)loadWeather()},15*60*1000)}
  if(wantVR){selectMethod(skipCamera&&['pointHold','air','pinchDouble','pinch'].includes($('#startSelection').value)?'dwell':$('#startSelection').value);switchMode(true)}else{inputMode='combined';selectionMode='single';handsPaused=false;}
  prev=performance.now();raf=requestAnimationFrame(loop);
  if(!skipCamera&&inputMode==='combined')await ensureHands();
}
$('#go').onclick=()=>start(false);$('#goVR').onclick=()=>{start(true);requestLandscape()};
$('#withoutCam').onclick=()=>start(false,true);
$('#withoutCamVR').onclick=()=>{requestLandscape();start(true,true)};
$('#rescue').addEventListener('click',e=>{const b=e.target.closest('[data-rescue]');if(!b)return;const a=b.dataset.rescue;if(a==='home')recoverHome();else if(a==='close')closeActive();else if(a==='clear')clearScene();else if(a==='reset')recoverCentre();else if(a==='auto')autoSetup();else if(a==='voice'){if(jarvis.enabled)jarvis.stop();else jarvis.start(false)}});
$('#prepare').onclick=calibrate;$('#startAuto').onclick=autoSetup;$('#jarvisStart').onclick=toggleVoice;ready(true);st('');
document.addEventListener('visibilitychange',()=>{
  if(!active)return;
  if(document.hidden){touchState=secondTouch=gameTouch=null;touchDrag=false;endDrag(true);if(mode==='immersiveGame'){gameHold.reset();keysDown.clear();immersiveGame.paused=true;immersiveGame.publish(true)}cam.srcObject?.getVideoTracks().forEach(t=>t.enabled=false);cancelAnimationFrame(raf);raf=0;saveLayout();resetInput()}
  else if(!raf){prev=fpsT=performance.now();frames=renderFrames=0;raf=requestAnimationFrame(loop)}
});
addEventListener('pagehide',e=>{if(active)saveLayout();if(!e.persisted){if(jarvis.enabled)jarvis.stop();cam.srcObject?.getTracks().forEach(t=>t.stop());hl?.close();remote.close();if(localUrl)URL.revokeObjectURL(localUrl)}});
setInterval(()=>{if(active&&!document.hidden)saveLayout()},3000);
}
