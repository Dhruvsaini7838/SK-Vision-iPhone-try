import {decorate,updateArt,dressCar,guide} from './game-art.js?v=6.4.0';
// Original seated 3D games. One shared renderer; no extra WebGL contexts.
export const IMMERSIVE_GAMES=[
 ['neon','Neon Drift','Hold hands level at 9 and 3 · tilt to steer','city'],
 ['orbital','Orbital Explorer','Steer toward blue energy rings · avoid asteroids','space'],
 ['ocean','Ocean Quest','Steer toward glowing pearls · avoid mines','underwater'],
 ['rhythm','Rhythm Arena','Hold over a block or tap to hit','space'],
 ['bowling3d','Bowling Pro','Point along lane · hold or release to bowl','cinema'],
 ['hoop3d','Hoop Arena','Aim for green · hold or release to shoot','city'],
 ['hockey3d','Air Hockey 3D','Move your paddle to return the puck','station'],
 ['mystery','Mystery Escape','Look or point at a crystal and use Action','moon']
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class ImmersiveGames{
 constructor(T,scene,camera,notify){Object.assign(this,{T,scene,camera,notify});this.root=null;this.id=null;this.audio=null;this.assist=true;this.best={};try{this.best=JSON.parse(localStorage.getItem('skv-immersive-scores')||'{}')}catch{}}
 mesh(geo,color,x=0,y=0,z=0,glow=false){const T=this.T,m=glow?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.42,metalness:.26});const o=new T.Mesh(geo,m);o.position.set(x,y,z);this.root.add(o);return o}
 box(w,h,d,x,y,z,c,glow=false){return this.mesh(new this.T.BoxGeometry(w,h,d),c,x,y,z,glow)}
 ball(r,x,y,z,c,glow=false){return this.mesh(new this.T.SphereGeometry(r,16,12),c,x,y,z,glow)}
 ring(r,t,x,y,z,c){return this.mesh(new this.T.TorusGeometry(r,t,8,32),c,x,y,z,true)}
 group(){const g=new this.T.Group();this.root.add(g);return g}
 addTo(g,o){g.add(o);return o}
 clear(){if(!this.root)return;this.scene.remove(this.root);this.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});this.root=null;this.id=null;this.portals=[];this.streaks=null;this.grips=[];this.needles=[];this.wheel=null;this.deck=null;this.track=null;this.entities=[];this.guide=[];this.pins=[];this.pedestals=[];this.instruments=[];this.crystals=[];this.markers=[];this.dials=[]}
 recenter(){
  if(!this.root)return;
  this.root.quaternion.copy(this.camera.quaternion);
  // Lift low playing surfaces into the middle of a phone's narrow field.
  const lift={bowling3d:.16,hockey3d:.178,neon:.073,mystery:.058}[this.id]||0;
  this.root.rotateX(lift);
  this.relative=this.root.quaternion.clone().invert();
 }
 start(id){
  const data=IMMERSIVE_GAMES.find(g=>g[0]===id);if(!data)return false;this.clear();const T=this.T;this.root=new T.Group();this.scene.add(this.root);this.id=id;this.recenter();
  Object.assign(this,{id,data,grip:false,driverHint:'',speed:0,travel:0,rolls:0,valid:true,focus:-1,slopeX:0,slopeY:0,score:0,lives:3,time:0,spawn:.1,entities:[],aim:0,aimY:0,steer:0,paused:false,done:false,shot:null,cooldown:0,statusAt:-1,round:1,combo:0,lastAction:''});
  this.moving=['neon','orbital','ocean'].includes(id);
  this.width=1850;
  if(id==='neon'){
    this.box(4500,130,15500,0,-1270,-7100,0x131e2c);
    for(const s of [-1,1]){this.box(90,60,15500,s*2240,-1180,-7100,0x1dc9fa,true);this.box(130,370,15500,s*2350,-1060,-7100,0x302448)}
    this.markers=[];for(let i=0;i<17;i++)for(const s of [-1,1])this.markers.push(this.box(55,25,540,s*710,-1190,-i*900,0xd2ebff,true));
    this.box(2200,380,900,0,-875,-680,0x1b243c);
    this.wheel=this.ring(275,30,0,-420,-790,0x192d44);
    for(let i=0;i<10;i++){const z=-i*1500-900;for(const s of [-1,1]){this.box(130,2500,140,s*2400,0,z,0x2d385a);this.box(80,1200,80,s*2310,0,z,i%2?0xff459c:0x2de4ff,true)}}
  }
  if(['orbital','ocean'].includes(id)){
    const c=id==='orbital'?0x6fe8ff:0x57f6d4;this.box(2250,280,850,0,-1000,-680,0x183346);this.box(1250,40,160,0,-840,-880,c,true);
    for(const s of [-1,1]){this.box(100,1600,120,s*1300,-20,-1250,0x385064).rotation.z=s*.24;this.box(300,100,750,s*1040,-710,-800,c,true)}
    this.ring(105,12,0,-30,-1750,c);this.box(400,18,30,0,-30,-1750,c,true);this.box(18,230,30,0,-30,-1750,c,true);
  }
  if(id==='rhythm'){this.box(4500,100,12000,0,-1350,-6000,0x172039);for(const s of [-1,1])this.box(55,30,12000,s*2200,-1280,-6000,0x8c5cff,true);for(let i=0;i<9;i++)this.ring(1900,20,0,-100,-2100-i*1200,i%2?0x914cf4:0x1cdeef)}
  if(id==='bowling3d'){
    for(let s of [-1,1]){this.box(200,100,11200,s*1300,-1250,-5600,0x3d4658);this.box(35,25,11200,s*1050,-1200,-5600,0x6ce8ff,true)}
    this.pins=[];for(let row=0;row<4;row++)for(let n=0;n<=row;n++){const g=this.group(),x=(n-row*.5)*340,z=-9000-row*440;g.position.set(x,-1190,z);this.addTo(g,this.mesh(new T.CylinderGeometry(72,104,320,14),0xf7f7ec,0,160,0));this.addTo(g,this.mesh(new T.CylinderGeometry(55,72,120,12),0xe85b62,0,380,0));this.addTo(g,this.ball(77,0,490,0,0xffffff));this.pins.push({g,x,z,up:true})}
    this.bowlingBall=this.ball(175,0,-1010,-1250,0x238ec3);
  }
  if(id==='hoop3d'){
    this.box(6200,110,11000,0,-1370,-5400,0x97755a);this.box(550,2900,130,0,80,-5700,0x44566a);this.box(1900,1150,70,0,1120,-5550,0xf0e8df);
    this.box(640,410,12,0,960,-5500,0x536d83);this.hoop=this.ring(310,34,0,620,-5100,0xff9b47);this.hoop.rotation.x=-Math.PI/2;
    for(let i=0;i<12;i++){const a=i*Math.PI/6,b=a+.22;const v1=new T.Vector3(Math.cos(a)*300,0,Math.sin(a)*300),v2=new T.Vector3(Math.cos(b)*190,-480,Math.sin(b)*190);const line=new T.Line(new T.BufferGeometry().setFromPoints([v1,v2]),new T.LineBasicMaterial({color:0xffffff}));line.position.set(0,620,-5100);this.root.add(line)}
    this.basket=this.ball(150,0,-680,-1000,0xd38645);
  }
  if(id==='hockey3d'){
   this.box(3400,150,5100,0,-1180,-3100,0xe0edf3);for(const s of [-1,1]){this.box(100,160,5100,s*1680,-1050,-3100,0x314e70);this.box(1200,100,100,0,-1050,-3100+s*2550,0xfc527b,true)}
   const line=this.ring(520,15,0,-1085,-3100,0x329bc7);line.rotation.x=Math.PI/2;
   const make=(c,z)=>this.mesh(new T.CylinderGeometry(245,280,120,24),c,0,-1010,z);this.paddle=make(0x10b955,-1150);this.enemy=make(0xf05b72,-5100);this.puck=this.mesh(new T.CylinderGeometry(125,125,65,24),0x263445,0,-1060,-3100);this.vx=650;this.vz=1250;this.opponent=0;
  }
  if(id==='mystery'){
   this.box(5200,130,5700,0,-1350,-3200,0x343f52);
   for(const s of [-1,1])this.box(150,3200,5500,s*2650,200,-3200,0x3e4b67);
   this.box(5200,3200,150,0,200,-5980,0x263952);this.door=this.box(1650,2500,80,0,-30,-5860,0x273147);
   this.sequence=[1,3,0,2];this.solved=0;this.crystals=[];
   for(let i=0;i<4;i++){const x=(i-1.5)*1200,z=-3550-((i%2)*650);this.box(560,760,560,x,-920,z,0x233349);const p=this.mesh(new T.OctahedronGeometry(300),[0x4cf0e8,0xe18bff,0xffc263,0x87adff][i],x,-250,z,true);this.crystals.push(p)}
  }
  decorate(this);this.aimFromCamera(null);updateArt(this,0);this.publish(true);return true
 }
 enableAudio(){try{this.audio??=new (window.AudioContext||window.webkitAudioContext)();this.audio.resume().catch(()=>{})}catch{}}
 sound(won=true){try{if(this.audio?.state!=='running')return;const o=this.audio.createOscillator(),g=this.audio.createGain();o.type='sine';o.frequency.setValueAtTime(won?530:155,this.audio.currentTime);o.frequency.exponentialRampToValueAtTime(won?780:75,this.audio.currentTime+.15);g.gain.setValueAtTime(.1,this.audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,this.audio.currentTime+.22);o.connect(g);g.connect(this.audio.destination);o.start();o.stop(this.audio.currentTime+.25)}catch{}}
 publish(force=false){if(!this.id)return;if(!force&&this.time-this.statusAt<.35)return;this.statusAt=this.time;if(this.score>(this.best[this.id]||0)){this.best[this.id]=this.score;try{localStorage.setItem('skv-immersive-scores',JSON.stringify(this.best))}catch{}}
  const hint=this.id==='mystery'?'Crystal order: violet, blue, cyan, amber':this.data[2];this.notify(this.data[1],(this.done?'Finished · ':this.paused?'Paused · ':'')+'Score '+this.score+' · Best '+(this.best[this.id]||0)+' · '+(this.id==='hockey3d'?'Rival '+this.opponent:this.moving?'Lives '+this.lives:this.id==='bowling3d'?'Frame '+this.round:this.id==='mystery'?'Keys '+this.solved:'Streak '+this.combo)+' · '+Math.max(0,Math.ceil(90-this.time))+'s',(this.id==='neon'&&this.driverHint)||this.lastAction||hint)
 }
 remove(e){this.root.remove(e.o);e.o.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});this.entities=this.entities.filter(a=>a!==e)}
 spawnEntity(){
  let x=(Math.floor(Math.random()*3)-1)*1300,y=this.id==='neon'?-870:Math.random()*1100-420,z=-12500,o,good=this.id==='neon'?false:Math.random()>.3;
  if(this.id==='neon'){
    o=this.group();o.position.set(x,y,z);this.addTo(o,this.box(790,320,1300,0,0,0,Math.random()>.5?0xfe5b8d:0x326aca));this.addTo(o,this.box(570,240,600,0,230,35,0x1e2948));for(const s of [-1,1])this.addTo(o,this.box(170,75,30,s*260,20,665,0xff5470,true));
  }else if(this.id==='orbital'&&good){o=this.ring(560,58,x,y,z,0x40eaff)}
  else if(this.id==='ocean'&&good){o=this.ball(210,x,y,z,0xffdf9a,true)}
  else if(this.id==='rhythm'){good=true;y=Math.random()*1000-300;o=this.box(650,650,450,x,y,z,Math.random()>.5?0x44e3ff:0xff70bd,true)}
  else{o=this.mesh(new this.T.IcosahedronGeometry(430,1),this.id==='ocean'?0xf86a86:0x75695d,x,y,z)}
  if(this.id==='neon')dressCar(this,o);
  if(this.id==='rhythm'){this.addTo(o,this.ring(192,22,0,0,232,0x172149));this.addTo(o,this.ball(55,0,0,240,0xffffff,true))}
  if(this.id==='orbital'&&good)this.addTo(o,this.ring(705,10,0,0,-90,0xd8fbff));
  if(this.id==='ocean')for(let i=0;i<3;i++){
    const band=this.addTo(o,this.ring(good?260:445,15,0,0,0,good?0xffe3ae:0xff3d66));band.rotation.y=i*1.04;
  }
  this.entities.push({o,good,x,y})
 }
 aimFromCamera(pointer){
  if(this.id==='neon'&&Number.isFinite(pointer?.wheel)){
    this.aim=clamp(pointer.wheel,-1,1);this.aimY=0;this.valid=true;return;
  }
  const T=this.T, nx=pointer?2*pointer.x-1:0,ny=pointer?1-2*pointer.y:0;
  this.camera.updateMatrixWorld();
  const d=new T.Vector3(nx,ny,.5).unproject(this.camera).sub(this.camera.position).normalize().applyQuaternion(this.relative);
  const x=this.slopeX=d.x/Math.max(.12,-d.z),y=this.slopeY=d.y/Math.max(.12,-d.z);
  this.valid=d.z<-.4;
  this.aim=clamp(x*2.65,-1,1);this.aimY=clamp(y*2.65,-1,1);
  if(this.id==='neon'&&this.assist){
    const lane=Math.round(this.aim*1.36)/1.36;
    this.aim=lane*.8+this.aim*.2;
  }
  if(this.id==='hockey3d')this.aim=clamp(x*2890/1280,-1,1);
  if(this.id==='hoop3d'){
    const dx=x*5100,dy=y*5100-620;
    this.valid&&=Math.abs(dx)<1130&&Math.abs(dy)<1080;
    const snap=this.assist&&Math.hypot(dx,dy)<425;
    this.aim=snap?0:clamp(dx/900,-1,1);this.aimY=snap?0:clamp(dy/750,-1,1);
  }
  if(this.id==='bowling3d'){
    const depth=clamp(1190/Math.max(.1,-y),3000,9000);
    this.aim=clamp(x*depth/950,-1,1);
    if(this.assist&&Math.abs(this.aim)<.16)this.aim=0;
    this.valid&&=Math.abs(x*depth)<1370&&y<.02;
  }
  if(this.id==='mystery'){
    let delta=this.assist?.156:.095;this.focus=-1;
    this.crystals.forEach((c,i)=>{
      const p=c.position,r=Math.hypot(x+p.x/p.z,y+p.y/p.z);
      if(r<delta){this.focus=i;delta=r}
    });
    this.valid&&=this.focus>=0;
    if(this.valid)this.aim=this.focus/1.5-1;
  }
 }
 target(){
   if(this.shot||!this.valid||this.done||this.paused)return null;
   if(this.id==='rhythm')return this.entities.filter(e=>{
     const p=e.o.position;
     return p.z>-8500&&Math.hypot(p.x+p.z*this.slopeX,p.y+p.z*this.slopeY)<(this.assist?960:520)
   }).sort((a,b)=>b.o.position.z-a.o.position.z)[0]||null;
   if(this.id==='mystery')return this.crystals[this.focus];
   return ['hoop3d','bowling3d'].includes(this.id)?this.id:null;
 }
 action(){
  if(!this.id||this.paused||this.done||this.cooldown>0||!this.valid)return;this.cooldown=.35;
  if(this.id==='rhythm'){const hit=this.target();if(hit){this.score+=10;this.combo++;this.remove(hit);this.sound()}else{this.combo=0;this.sound(false)}}
  else if(this.id==='bowling3d'&&!this.shot){this.shot={t:0,x:this.aim*950,start:this.time};this.lastAction='Rolling…';this.sound()}
  else if(this.id==='hoop3d'&&!this.shot){this.shot={t:0,x:this.aim*900,y:this.aimY*750};this.sound()}
  else if(this.id==='mystery'&&this.valid){const i=clamp(Math.round((this.aim+1)*1.5),0,3);if(i===this.sequence[this.solved]){this.solved++;this.score+=25;this.crystals[i].scale.setScalar(.55);this.lastAction='Crystal '+this.solved+' / 4';this.sound();if(this.solved===4){this.done=true;this.door.position.y=2900;this.lastAction='Door unlocked!'}}else{this.solved=0;this.crystals.forEach(p=>p.scale.setScalar(1));this.lastAction='Try the colour sequence again';this.sound(false)}}
  else if(this.moving){this.lastAction='Keep steering to collect and avoid obstacles'}
  this.publish(true)
 }
 update(dt,pointer=null){
  if(!this.id||this.paused||this.done)return;dt=clamp(dt,0,.06);this.time+=dt;this.cooldown=Math.max(0,this.cooldown-dt);this.aimFromCamera(pointer);this.steer+=(this.aim-this.steer)*Math.min(1,dt*(this.id==='hockey3d'?16:8));
  if(this.moving||this.id==='rhythm'){
   const speed=(this.id==='neon'?4800+Math.min(2200,this.score*15):this.id==='rhythm'?3300:3500)*(this.assist?.82:1);this.speed=speed;this.travel+=speed*dt;this.spawn-=dt;if(this.spawn<=0){this.spawn=this.id==='neon'?(this.assist?1.23:.95):1.15;this.spawnEntity()}
   for(const e of [...this.entities]){e.o.position.z+=speed*dt;if(this.moving){e.o.position.x=e.x-this.steer*1750;if(this.id!=='neon')e.o.position.y=e.y-this.aimY*800}if(this.id!=='neon')e.o.rotation.z+=dt*.5;
    if(e.o.position.z>-1150){if(this.id!=='rhythm'){const match=Math.abs(e.x-this.steer*1750)<770&&(this.id==='neon'||Math.abs(e.y-this.aimY*800)<850);if(e.good&&match){this.score+=10;this.sound()}else if(!e.good&&match){this.lives--;this.sound(false)}else if(this.id==='neon')this.score+=5}else{this.combo=0}this.remove(e)}
   }
   if(this.id==='neon'){this.wheel.rotation.z=-this.steer*.86;for(const m of this.markers){m.position.z+=speed*dt;if(m.position.z>550)m.position.z-=15300}}
  }
  if(this.id==='bowling3d'){
    if(!this.shot)this.bowlingBall.position.set(...guide(this,0,this.aim));
    else{
      const s=this.shot;s.t+=dt;
      this.bowlingBall.position.set(s.x,-1010,-3000-s.t*3050);this.bowlingBall.rotation.x-=dt*15;
      for(const pin of this.pins){
        if(pin.up&&Math.abs(pin.z-this.bowlingBall.position.z)<215){
          const carried=this.pins.some(a=>!a.up&&a.fell>=s.start&&a.z>pin.z&&a.z-pin.z<500&&Math.abs(a.x-pin.x)<195&&(pin.x-a.x)*a.dir>=0);
          if(Math.abs(pin.x-s.x)<295||carried){
            pin.up=false;pin.fell=this.time;pin.dir=Math.sign(pin.x-s.x);this.score+=10;this.sound();
          }
        }
        if(!pin.up&&pin.fell>=s.start){
          const k=Math.min(1,(this.time-pin.fell)*4.6);
          pin.g.rotation.set(-1.39*k,0,(pin.dir||1)*k*.6);
          pin.g.position.set(pin.x+pin.dir*300*k,-1190+84*k,pin.z-k*380);
        }
      }
      if(s.t>3.05){
        this.shot=null;this.rolls++;
        const down=this.pins.filter(p=>!p.up).length;
        this.lastAction=down===10?(this.rolls===1?'Strike!':'Spare!'):down+' / 10 pins · '+(this.rolls===1?'One more roll':'Next frame');
        if(this.rolls===2||down===10){
          this.rolls=0;this.round++;
          for(const pin of this.pins){pin.up=true;pin.g.rotation.set(0,0,0);pin.g.position.set(pin.x,-1190,pin.z)}
        }
      }
    }
  }
  if(this.id==='hoop3d'){
    if(!this.shot)this.basket.position.set(...guide(this,0,this.aim));
    else{
      const s=this.shot;s.t+=dt*.89;const u=Math.min(1,s.t);
      this.basket.position.set(...guide(this,u,s.x/900,s.y/750));this.basket.rotation.x-=dt*6;
      if(s.t>=1&&!s.checked){
        s.checked=true;s.hit=Math.abs(s.x)<250&&Math.abs(s.y)<255;
        if(s.hit){this.score+=3;this.combo++}else this.combo=0;
        this.sound(s.hit);this.lastAction=s.hit?'Basket! · Streak '+this.combo:'Miss · Aim for the green circle';
      }
      if(s.checked)this.basket.position.y-=(s.t-1)*4100;
      if(s.t>1.39)this.shot=null;
    }
  }
  if(this.id==='hockey3d'){const p=this.puck.position;this.paddle.position.x=this.steer*1280;this.enemy.position.x+=(clamp(p.x,-1250,1250)-this.enemy.position.x)*dt*(this.assist?1.38:2.25);p.x+=this.vx*dt;p.z+=this.vz*dt;if(Math.abs(p.x)>1450){p.x=clamp(p.x,-1450,1450);this.vx*=-1}
   if(this.vz>0&&Math.abs(p.z-this.paddle.position.z)<230&&Math.abs(p.x-this.paddle.position.x)<(this.assist?485:385)){this.vz=-Math.abs(this.vz)*1.04;this.vx+=(p.x-this.paddle.position.x)*2;this.sound()}
   if(this.vz<0&&Math.abs(p.z-this.enemy.position.z)<230&&Math.abs(p.x-this.enemy.position.x)<420){this.vz=Math.abs(this.vz)*1.04;this.vx+=(p.x-this.enemy.position.x)*1.5}
   if((p.z>-730||p.z<-5470)&&Math.abs(p.x)>505){p.z=clamp(p.z,-5470,-730);this.vz*=-1;this.sound(false)}else if(p.z>-550||p.z<-5650){const won=p.z<-5650;if(won)this.score++;else this.opponent++;p.set(0,-1060,-3100);this.vz=won?1200:-1200;this.vx=(Math.random()-.5)*800;if(this.score>=7||this.opponent>=7)this.done=true}this.vz=clamp(this.vz,-2600,2600);this.vx=clamp(this.vx,-2200,2200)
  }
  if(this.id==='mystery')for(const p of this.crystals)p.rotation.y+=dt;
  updateArt(this,dt);
  if(this.lives<=0||this.time>=90)this.done=true;this.publish(this.done)
 }
}
