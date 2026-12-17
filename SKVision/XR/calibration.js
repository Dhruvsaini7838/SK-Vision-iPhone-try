// Optical offsets are fractions of one eye viewport. Scene distances use millimetres.
export const controls = {
  comfortView: ['Comfort view (1 = matching eyes)', 0, 1, 1, 1],
  stereoUI: ['Stereo panels (0 = comfort)', 0, 1, 1, 0],
  ipd: ['Virtual IPD (mm)', 50, 76, 1, 64],
  eyeSpacing: ['Display eye separation', -.15, .15, .005, 0],
  left: ['Left eye horizontal', -.18, .18, .005, 0],
  right: ['Right eye horizontal', -.18, .18, .005, 0],
  vertical: ['Vertical alignment', -.15, .15, .005, 0],
  distortion: ['Radial correction', -.25, .5, .01, 0],
  fov: ['Vertical field of view (°)', 45, 100, 1, 58],
  scale: ['Screen scale', .65, 1.25, .025, 1],
  zoom: ['Camera zoom', 1, 2.5, .05, 1],
  crop: ['Camera edge crop (%)', 0, 30, 1, 0],
  panX: ['Camera horizontal', -.3, .3, .01, 0],
  panY: ['Camera vertical', -.3, .3, .01, 0],
  depth: ['Window distance (mm)', 800, 2800, 100, 1500],
  ui: ['Window scale', .6, 1.6, .05, 1.25],
  keyboardDepth: ['Keyboard distance (mm)', 800, 2200, 100, 1100],
  keyboardSize: ['Keyboard scale', .6, 1.5, .05, 1],
  cursor: ['Cursor size', .5, 2, .1, 1.2],
  sensitivity: ['Pinch sensitivity', .65, 1.35, .05, 1],
  smoothing: ['Cursor response', .15, .9, .05, .55],
  confidence: ['Tracking confidence', .3, .85, .05, .5],
  debounce: ['Pinch debounce (ms)', 80, 350, 10, 120],
  handDwell: ['Auto hand click (0 = off)',0,1,1,0],
  headDwell: ['Combined auto gaze (0 = off)',0,1,1,0],
  dwell: ['Gaze dwell (seconds)', .4, 2, .1, .9],
  gain: ['Head movement gain', .5, 1.5, .05, 1],
  motion: ['Head response', .1, 1, .05, .4],
  hz: ['Tracking rate (Hz)', 8, 48, 1, 24],
  quality: ['Camera height (pixels)', 360, 1080, 360, 1080]
};
// v4 deliberately ignores v1 offsets that may have caused double vision.
const key = 'skv-headset-v4';
const defaults = Object.fromEntries(Object.entries(controls).map(([k,v]) => [k,v[4]]));
export const settings = {...defaults};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  for (const [k,[,min,max]] of Object.entries(controls))
    if (Number.isFinite(saved?.[k])) settings[k] = Math.max(min, Math.min(max, saved[k]));
} catch {}
export function updateSettings(values) {
  for (const [k,value] of Object.entries(values)) {
    const [,min,max] = controls[k];
    settings[k] = +Math.max(min, Math.min(max, value)).toFixed(3);
  }
  try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
}
export function adjust(k,value) { updateSettings({[k]:value}); }
export function applyReadabilityPreset() {
  updateSettings({...defaults,comfortView:1,stereoUI:0,ipd:64,eyeSpacing:0,left:0,right:0,vertical:0,fov:58,scale:1,distortion:0,zoom:1,crop:0,panX:0,panY:0,depth:1400,ui:1.25,handDwell:0,headDwell:0,quality:1080});
}
export function prepareComfortStartup(){
  let stored=false;try{stored=!!localStorage.getItem(key)}catch{}
  if(!stored)applyReadabilityPreset();
  return !stored;
}
export function resetCalibration() {
  Object.assign(settings, defaults);
  try { localStorage.removeItem(key); } catch {}
}
// Maps a displayed pixel, including the lens correction, into the undistorted eye.
export function eyeUV(x, y, eye, s = settings) {
  const px = (x - .5 - (eye ? s.right+s.eyeSpacing : s.left-s.eyeSpacing)) * 2 / s.scale;
  const py = (y - .5 - s.vertical) * 2 / s.scale;
  const k = 1 + s.distortion * (px*px + py*py);
  return [.5 + px*k/2, .5 + py*k/2];
}
export function cameraRect(w,h,vw,vh,s=settings) {
  const factor = Math.max(w/vw,h/vh) * s.zoom / (1 - s.crop/100);
  const width=vw*factor, height=vh*factor;
  return {x:(w-width)/2+s.panX*w, y:(h-height)/2+s.panY*h, width,height};
}
export function setupCalibration(onChange) {
  const dialog = document.querySelector('#calibration');
  const list = dialog.querySelector('.sliders');
  const preview = dialog.querySelector('canvas');
  const inputs = [];
  function paint() {
    const w = preview.width = Math.max(160,Math.min(900,preview.clientWidth));
    const h = preview.height = Math.round(w * innerHeight / Math.max(innerWidth,innerHeight));
    const ctx = preview.getContext('2d'), img = ctx.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const eye = +(x>=w/2), [u,v]=eyeUV(x/(w/2)-eye,(y+.5)/h,eye);
      const px=(u-.5)*w/2, py=(v-.5)*h, radius=Math.hypot(px,py);
      const cross=Math.abs(px)<1 || Math.abs(py)<1 || Math.abs(radius-h*.1)<1;
      const grid=Math.abs(px/24-Math.round(px/24))<.025 || Math.abs(py/24-Math.round(py/24))<.025;
      const inside=u>=0 && u<=1 && v>=0 && v<=1, i=(x+y*w)*4;
      img.data[i]=inside?(cross?94:grid?65:11):0; img.data[i+1]=inside?(cross?224:grid?94:19):0;
      img.data[i+2]=inside?(cross?255:grid?110:30):0; img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  }
  function sync(){ inputs.forEach(([k,input,out])=>{input.value=settings[k]; out.value=settings[k]}); paint(); }
  for(const [k,[label,min,max,step]] of Object.entries(controls)) {
    const row=document.createElement('label'), input=document.createElement('input'), out=document.createElement('output');
    row.append(label,out,input); list.append(row);
    input.dataset.setting=k;
    Object.assign(input,{type:'range',min,max,step,value:settings[k]});
    input.oninput=()=>{adjust(k,+input.value);out.value=settings[k];paint();onChange(k)};
    inputs.push([k,input,out]);
  }
  dialog.querySelector('.reset').onclick=()=>{resetCalibration();sync();onChange('all')};
  dialog.querySelector('.done').onclick=()=>dialog.close();
  window.addEventListener('resize',()=>{if(dialog.open) paint()});
  return ()=>{dialog.showModal();sync()};
}
