import * as T from 'three';
import {settings as s, eyeUV, cameraRect} from './calibration.js?v=6.4.0';

const vertex = 'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fragment = `
varying vec2 coord;
uniform sampler2D color, feed, hands, effects, sky;
uniform vec4 cameraBox;
uniform vec2 offset;
uniform float scale, radial, background, grid, aspect;
vec3 over(vec3 a,vec4 b){return mix(a,b.rgb,b.a);}
void main(){
  vec2 p=(coord-.5-offset)*2./scale;
  vec2 uv=.5+.5*p*(1.+radial*dot(p,p));
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 v=(uv-cameraBox.xy)/cameraBox.zw;
  vec3 base=vec3(.012,.018,.028);
  if(background>1.5)base=texture2D(sky,uv).rgb;
  else if(background>.5 && all(greaterThanEqual(v,vec2(0.))) && all(lessThanEqual(v,vec2(1.))))base=texture2D(feed,v).rgb;
  vec4 scene=texture2D(color,uv);
  // Render target stores linear light. Camera and canvas overlays already contain display RGB.
  scene.rgb=mix(scene.rgb*12.92,1.055*pow(max(scene.rgb,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,scene.rgb));
  base=over(over(over(base,scene),texture2D(effects,uv)),texture2D(hands,uv));
  if(grid>.5){
    vec2 d=(uv-.5)*vec2(aspect,1.);
    vec2 lines=abs(fract(d*10.+.5)-.5);
    float target=min(min(abs(d.x),abs(d.y)),abs(length(d)-.1));
    if(min(lines.x,lines.y)<.012)base=mix(base,vec3(.37,.88,1.),.22);
    if(target<.0025)base=mix(base,vec3(.37,.88,1.),.70);
  }
  gl_FragColor=vec4(base,1.);
}`;
function label(el){return el.getAttribute('aria-label') || el.dataset.label || el.textContent.trim() || el.value || 'Open'}
function text(ctx,str,x,y,max,size=26,accent=false){
  ctx.font=(accent?'650 ':'500 ')+size+'px Arial, DejaVu Sans, sans-serif';
  ctx.fillStyle=accent?'#83e5ff':'#f4f7ff';ctx.fillText(str,x,y,max);
}

// Each surface references the original controls. Both eyes sample the same texture and media.
class Surface {
  constructor(panel, describe) {
    this.panel=panel; this.describe=describe; this.regions=[];this.dirty=true;
    this.canvas=document.createElement('canvas'); this.texture=new T.CanvasTexture(this.canvas);
    this.texture.colorSpace=T.SRGBColorSpace;this.texture.minFilter=T.LinearFilter;this.texture.generateMipmaps=false;
    this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:this.texture}));
    this.mesh.userData.surface=this;
    this.mediaMesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0xffffff}));
    this.mesh.add(this.mediaMesh);this.mediaMesh.visible=false;
    this.observer=new MutationObserver(()=>this.dirty=true);
    this.observer.observe(panel.element,{subtree:true,attributes:true,childList:true,characterData:true});
  }
  paint() {
    const {title,lines=[],rows=[],video,image,canvas,moveButton}=this.describe(this.panel);
    const isHub=this.panel.element.matches('.settings'),w=1120,rowH=isHub?112:90,mediaH=(video||image||canvas)?480:0, top=96+lines.length*44+mediaH;
    const h=top+rows.length*rowH+16;
    if(this.canvas.width!==w || this.canvas.height!==h){this.texture.dispose();this.canvas.width=w;this.canvas.height=h;}
    const ctx=this.canvas.getContext('2d');
    const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#172d43');bg.addColorStop(1,'#080f1c');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);ctx.lineWidth=5;ctx.strokeStyle=this.panel.element.matches('.held,.aim')?'#5ee0ff':'#536e8c';ctx.strokeRect(2,2,w-4,h-4);
    ctx.textBaseline='middle';ctx.textAlign='left';text(ctx,title,25,46,w-220,44,true);
    if(moveButton){
      ctx.fillStyle=moveButton.matches('.hover,.flash')?'#127f85':'#214559';
      ctx.beginPath();ctx.roundRect?.(w-232,8,216,77,22);ctx.fill();
      ctx.textAlign='center';text(ctx,this.panel.element.classList.contains('held')?'Moving':'↔ Move',w-124,46,186,35,true);ctx.textAlign='left';
    }
    lines.forEach((v,i)=>text(ctx,v,25,100+i*44,w-50,31));
    if(image?.naturalWidth){
      const fit=Math.min((w-32)/image.naturalWidth,mediaH/image.naturalHeight);
      const iw=image.naturalWidth*fit,ih=image.naturalHeight*fit;
      ctx.drawImage(image,(w-iw)/2,top-(mediaH+ih)/2,iw,ih);
    }
    this.regions=moveButton?[{x:w-242,y:0,w:242,h:92,el:moveButton},{x:0,y:0,w:w-242,h:92,el:moveButton}]:[];
    rows.forEach((row,i)=>row.forEach((el,j)=>{
      const cell=(w-32)/row.length,x=16+j*cell,y=top+i*rowH;
      const armed=el.matches('.armed'),lit=el.matches('.hover,.sel'),foot=el.matches('[data-act=homeMenu],[data-act=closeHub],[data-act=nextPage],[data-act=prevPage]');
      ctx.fillStyle=armed?'#9a5f16':el.matches('.flash')?'#216c52':lit?'#155873':foot?'#1a3048':'#233e59';
      ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+5,y+5,cell-10,rowH-10,15);else ctx.rect(x+5,y+5,cell-10,rowH-10);ctx.fill();
      ctx.strokeStyle=armed?'#ffd17e':lit?'#73eaff':'#45617c';ctx.lineWidth=armed||lit?4:2;ctx.stroke();
      const icons={OPTICS:'◎',SETUP:'⚙',PLAY:'▶',WORLD:'✧',WEB:'◉',FILM:'▣','3D':'◇',APPS:'▦',LINK:'↗',CLOSE:'×',RESET:'↺'};
      const icon=icons[el.dataset.icon];ctx.textAlign='center';
      if(icon){text(ctx,icon,x+cell/2,y+29,cell-20,35,true);text(ctx,label(el),x+cell/2,y+76,cell-22,37)}
      else text(ctx,label(el),x+cell/2,y+rowH/2,cell-24,foot?34:37);
      this.regions.push({x,y,w:cell,h:rowH,el});
    }));
    this.texture.needsUpdate=true;this.width=w;this.height=h;
    this.mediaBox=null;const source=video||canvas;this.mediaMesh.visible=!!source;
    if(source){
      if(this.video!==source){
        this.mediaMesh.material.map?.dispose();
        const map=video?new T.VideoTexture(video):new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
        this.mediaMesh.material.map=map;this.mediaMesh.material.needsUpdate=true;this.video=source;
      }
      const ar=video?((video.videoWidth/(video.videoHeight||1)||16/9)/(this.panel.userData.mediaStereo==='sbs'?2:1)):canvas.width/canvas.height;
      const mw=Math.min(w-32,mediaH*ar), mh=mw/ar;
      this.mediaBox={x:(w-mw)/2,y:top-(mediaH+mh)/2,w:mw,h:mh};
      this.mediaMesh.scale.set(mw/w,mh/h,1);
      this.mediaMesh.position.set(0,.5-(top-mediaH/2)/h,.001);
    }
    this.dirty=false;
  }
  sync(scale, camera) {
    const p=this.panel,m=this.mesh;m.visible=!p.element.hidden;
    if(!m.visible)return;
    if(this.dirty)this.paint();
    if(this.mediaMesh.visible&&this.video instanceof HTMLCanvasElement)this.mediaMesh.material.map.needsUpdate=true;
    m.position.copy(p.position);m.quaternion.copy(p.quaternion);
    const viewportHeight=2*p.position.length()*Math.tan(T.MathUtils.degToRad(camera.fov/2));
    const viewportWidth=viewportHeight*camera.aspect;
    const fit=p.userData.fit || [.97,.92];
    const zoom=p.userData.viewZoom||1;
    const fill=Math.min(1,(p.userData.fit?.[0] ? .97 : .85)*zoom);
    const priority=p.userData.priority||0;m.material.depthTest=!priority;m.material.depthWrite=!priority;m.renderOrder=priority?1000+priority:0;
    const size=Math.min(scale*p.scale.x*zoom,viewportWidth*fit[0]*fill/this.width,viewportHeight*fit[1]*fill/this.height);
    m.scale.set(this.width*size,this.height*size,1);
    m.updateMatrixWorld();
  }
  setEye(i){const map=this.mediaMesh.material.map;if(!map)return;if(this.panel.userData.mediaStereo==='sbs'&&this.mediaMesh.visible){map.repeat.set(.5,1);map.offset.set(i*.5,0)}else{map.repeat.set(1,1);map.offset.set(0,0)}}
  mediaAt(uv){const b=this.mediaBox;if(!b)return null;const x=(uv.x*this.width-b.x)/b.w,y=((1-uv.y)*this.height-b.y)/b.h;return x>=0&&x<=1&&y>=0&&y<=1?{x,y}:null}
  hit(uv){
    const x=uv.x*this.width,y=(1-uv.y)*this.height;
    return this.regions.find(r=>x>=r.x && y>=r.y && x<r.x+r.w && y<r.y+r.h)?.el;
  }
}

export class Headset {
  constructor(gl,scene,camera,cam,canvases,panels,describe){
    Object.assign(this,{gl,scene,camera,cam});
    this.stereo=new T.StereoCamera();this.group=new T.Group();scene.add(this.group);this.group.visible=false;
    this.group.matrixAutoUpdate=false;
    this.centreProjection=new T.Matrix4();
    this.surfaces=panels.map(p=>new Surface(p,describe));
    this.meshes=this.surfaces.map(s=>s.mesh);this.group.add(...this.meshes);
    this.ray=new T.Raycaster();this.ndc=new T.Vector2();
    this.cursor=new T.Mesh(new T.RingGeometry(.7,1,32),new T.MeshBasicMaterial({color:0x5ee0ff,depthTest:false}));
    this.cursor.renderOrder=3000;this.group.add(this.cursor);this.cursor.visible=false;
    this.progressGeometries=Array.from({length:24},(_,i)=>new T.RingGeometry(.97,1.20,48,1,Math.PI/2,2*Math.PI*(i+1)/24));
    this.progressRing=new T.Mesh(this.progressGeometries[0],new T.MeshBasicMaterial({color:0x6cffb8,depthTest:false,depthWrite:false}));
    this.progressRing.renderOrder=3001;this.progressRing.visible=false;this.group.add(this.progressRing);
    this.target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    this.target.texture.colorSpace=T.SRGBColorSpace;
    this.camTexture=new T.VideoTexture(cam);
    this.overlays=canvases.map(c=>{const t=new T.CanvasTexture(c);t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t});
    const val=value=>({value});
    const uniforms={color:val(this.target.texture),feed:val(this.camTexture),hands:val(this.overlays[0]),effects:val(this.overlays[1]),sky:val(this.overlays[2]),
      cameraBox:val(new T.Vector4(0,0,1,1)),offset:val(new T.Vector2()),scale:val(1),radial:val(0),background:val(0),grid:val(0),aspect:val(1)};
    this.uniforms=uniforms;this.quadScene=new T.Scene();this.quadCam=new T.Camera();
    this.quadScene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,depthTest:false,depthWrite:false})));
  }
  resizeOverlays(){for(const overlay of this.overlays)overlay.dispose()}
  sync(){for(const surface of this.surfaces)surface.sync(s.ui*(surface.panel.element.matches('.kbp')?s.keyboardSize:1),this.camera)}
  hit(x,y,w,h,eye){
    const cam=eye??this.camera;
    this.ray.setFromCamera(this.ndc.set(2*x/w-1,1-2*y/h),cam);
    const hits=this.ray.intersectObjects(this.meshes.filter(m=>m.visible),false);
    if(!hits.length)return null;
    hits.sort((a,b)=>(b.object.userData.surface.panel.userData.priority||0)-(a.object.userData.surface.panel.userData.priority||0)||a.distance-b.distance);
    const h0=hits[0],surface=h0.object.userData.surface;
    return {panel:surface.panel,button:surface.hit(h0.uv),media:surface.mediaAt(h0.uv),point:h0.point};
  }
  touch(x,y,w,h,eye=+(x>=w)){
    const [u,v]=eyeUV(x/w-eye,y/h,eye);
    const view=s.stereoUI&&!s.comfortView ? (eye?this.stereo.cameraR:this.stereo.cameraL) : this.camera;
    const hit=this.hit(u*w,v*h,w,h,view);
    const p=this.ray.ray.at(this.camera.focus,new T.Vector3());
    const v3=p.clone().project(this.camera);
    return {x:(v3.x+1)*w/2,y:(1-v3.y)*h/2,hit};
  }
  point(x,y,w,h,on,pressed,progress=0,objects=[]){
    this.cursor.visible=on;this.progressRing.visible=on&&progress>.01;if(!on)return;
    const hit=this.hit(x,y,w,h);
    const objectHit=objects.length?this.ray.intersectObjects(objects,true)[0]:null;
    const pos=objectHit && (!hit || objectHit.distance<this.ray.ray.origin.distanceTo(hit.point))
      ?objectHit.point:hit?.point || this.ray.ray.at(this.camera.focus,new T.Vector3());
    this.cursor.position.copy(pos);this.cursor.quaternion.copy(this.camera.quaternion);
    this.cursor.scale.setScalar(pos.distanceTo(this.camera.position)*Math.tan(T.MathUtils.degToRad(this.camera.fov/2))*2/h*(pressed?6:8+progress*4)*s.cursor);
    this.cursor.material.color.setHex(pressed?0xffbc55:hit?.button?0x5ee0ff:0xffffff);
    if(this.progressRing.visible){this.progressRing.position.copy(this.cursor.position);this.progressRing.quaternion.copy(this.cursor.quaternion);this.progressRing.scale.copy(this.cursor.scale);this.progressRing.geometry=this.progressGeometries[Math.min(23,Math.max(0,Math.floor(progress*24)-1))]} 
  }
  render(w,h,background,grid,resolution,drawEffects){
    const gl=this.gl,u=this.uniforms,c=this.camera;
    this.stereo.eyeSep=s.ipd;this.stereo.update(c);
    if(!s.stereoUI&&!s.comfortView)this.centreProjection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    this.target.setSize(Math.max(1,Math.round(w*resolution)),Math.max(1,Math.round(h*resolution)));
    const r=cameraRect(w,h,this.cam.videoWidth||w,this.cam.videoHeight||h);
    u.cameraBox.value.set(r.x/w,1-(r.y+r.height)/h,r.width/w,r.height/h);
    u.background.value=background;u.scale.value=s.scale;u.radial.value=s.distortion;u.grid.value=+grid;u.aspect.value=w/h;
    this.overlays[0].needsUpdate=true;if(background===2)this.overlays[2].needsUpdate=true;
    const stereoMedia=this.surfaces.some(surface=>surface.mesh.visible&&surface.mediaMesh.visible&&surface.panel.userData.mediaStereo==='sbs');
    if(s.comfortView){
      this.group.matrix.identity();this.group.matrixWorldNeedsUpdate=true;this.group.updateMatrixWorld(true);
      if(!stereoMedia){for(const surface of this.surfaces)surface.setEye(0);drawEffects(c,0);this.overlays[1].needsUpdate=true;gl.setRenderTarget(this.target);gl.render(this.scene,c);gl.setRenderTarget(null);}
    }
    for(const [i,eye] of [this.stereo.cameraL,this.stereo.cameraR].entries()){
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      if(!s.stereoUI&&!s.comfortView){
        // Keep the same screen projection for panels in both eyes while the scene stays stereo.
        this.group.matrix.copy(eye.matrixWorld).multiply(eye.projectionMatrixInverse).multiply(this.centreProjection);
        this.group.matrixWorldNeedsUpdate=true;
      }
      if(!s.comfortView||stereoMedia){
      for(const surface of this.surfaces)surface.setEye(i);
      const view=s.comfortView?c:eye;
      drawEffects(view,i);this.overlays[1].needsUpdate=true;
      gl.setRenderTarget(this.target);gl.render(this.scene,view);gl.setRenderTarget(null);}
      // setViewport uses CSS pixels. Scissor limits clearing to the current eye.
      const start=Math.round(i*w),end=Math.round((i+1)*w);
      gl.setViewport(start,0,end-start,h);gl.setScissor(start,0,end-start,h);gl.setScissorTest(true);
      u.offset.value.set(i?s.right+s.eyeSpacing:s.left-s.eyeSpacing,-s.vertical);
      gl.render(this.quadScene,this.quadCam);
      gl.setScissorTest(false);
    }
    if(!s.stereoUI){
      this.group.matrix.identity();this.group.matrixWorldNeedsUpdate=true;this.group.updateMatrixWorld(true);
    }
    gl.setViewport(0,0,Math.round(2*w),h);
  }
}
