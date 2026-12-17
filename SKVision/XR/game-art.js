// Shared court markings, vehicle details and aim guides. Everything is owned
// by the game root so leaving a round frees its buffers and materials.
export function dressCar(g,car){
  const T=g.T,part=o=>g.addTo(car,o);
  part(g.box(850,80,1380,0,-115,0,0x111c30));
  part(g.box(690,120,760,0,178,-22,0x384e74));
  part(g.box(850,35,165,0,236,565,0x182535));
  part(g.box(255,75,20,0,-40,667,0xffe9ad,true));
  for(const s of [-1,1]){
    part(g.box(40,140,55,s*300,165,570,0x303749));
    for(const z of [-420,420]){
      part(g.mesh(new T.CylinderGeometry(160,160,120,14),0x0e1121,s*375,-153,z)).rotation.z=Math.PI/2;
      part(g.mesh(new T.CylinderGeometry(80,80,124,12),0xa2abbc,s*375,-153,z)).rotation.z=Math.PI/2;
    }
  }
}
export function decorate(g){
  const {id,T}=g,cyan=0x42edff,red=0xff4280;
  const bar=(...args)=>g.box(...args,true);
  const stripe=(r,x,y,z,c)=>{const a=g.ring(r,12,x,y,z,c);a.rotation.x=Math.PI/2;return a};
  if(['neon','hoop3d','bowling3d','hockey3d'].includes(id))playingSurface(g);
  if(id==='neon'){
    g.track=g.group();
    for(const a of [...g.root.children])if(a!==g.track&&a!==g.wheel&&(a.position.y< -1000||Math.abs(a.position.x)>2300))g.track.add(a);
    for(let i=0;i<5;i++){
      const z=-2500-2900*i;
      g.track.add(g.box(5040,150,170,0,1300,z,0x232a47));
      g.track.add(bar(4660,36,180,0,1210,z,i%2?red:cyan));
    }
    // Keep the cockpit fixed while roadside scenery travels past it.
    g.portals=g.track.children.filter(o=>o.position.y>=0||Math.abs(o.position.x)>2300&&o.position.y>-1000);
    g.portals.forEach(o=>o.userData.startZ=o.position.z);
    const wheel=o=>g.addTo(g.wheel,o);
    g.wheel.position.set(0,-413,-1170);g.wheel.scale.setScalar(.69);
    g.wheel.material.dispose();
    g.wheel.material=new T.MeshStandardMaterial({color:0x223344,metalness:.44,roughness:.55});
    wheel(g.ring(297,5,0,0,16,0x658398));
    wheel(g.ring(245,4,0,0,14,0x6adff4));
    wheel(g.box(28,56,52,0,273,9,0xffad25,true));
    g.grips=[];g.needles=[];
    for(const s of [-1,1]){
      wheel(g.box(206,73,46,s*150,-10,2,0x293e52)).rotation.z=s*.11;
      wheel(g.box(166,12,54,s*123,-15,10,cyan,true)).rotation.z=s*.11;
      wheel(g.box(53,175,36,s*60,-167,3,0x526478)).rotation.z=s*.31;
      const grip=wheel(g.mesh(new T.TorusGeometry(274,39,12,26,1.09),0x0a1621));
      grip.rotation.z=(s<0?Math.PI:0)-.545;
      const strip=wheel(g.mesh(new T.TorusGeometry(274,8,8,26,1.06),cyan,0,0,40,true));
      strip.rotation.z=grip.rotation.z;g.grips.push(strip);
      const dial=g.ring(113,7,s*397,-495,-1400,cyan);
      g.addTo(dial,g.mesh(new T.CylinderGeometry(110,110,23,32),0x111c2c,0,0,-12)).rotation.x=1.57;
      const needle=g.addTo(dial,g.box(7,89,8,0,0,8,0xff5838,true));
      needle.geometry.translate(0,44,0);g.needles.push(needle);
      g.box(480,260,340,s*500,-630,-1390,0x101d2d).rotation.z=s*.15;
      bar(415,9,12,s*571,-423,-1550,cyan).rotation.z=s*.15;
    }
    wheel(g.mesh(new T.CylinderGeometry(101,107,60,32),0x0e1c2c,0,0,26)).rotation.x=1.57;
    wheel(g.ring(77,5,0,0,60,0x648899));
    for(const s of [-1,1])wheel(g.box(15,69,8,s*17,0,63,0xb6eeff,true)).rotation.z=-s*.52;
    g.dials=[];
    for(let i=-5;i<=5;i++)g.dials.push(bar(32,11,20,i*40,-380,-1540,cyan));
    // City tunnel lights use additive, tapered glow with a single draw call.
    const geometry=new T.BufferGeometry(),pos=[],col=[];
    for(let i=0;i<128;i++){
      const sign=i%2?1:-1,z=-(i*613%14000),x=sign*(2130+(i%7)*23);
      pos.push(x,-1140+(i%5)*75,z,x,-1140+(i%5)*75,z-310);
      col.push(.18,.74,1,0,0,0);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.streaks=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.82,depthWrite:false,blending:T.AdditiveBlending}));
    g.track.add(g.streaks);
  }
  if(['ocean','orbital'].includes(id)){
    g.instruments=[];
    for(const s of [-1,1]){
      const dial=g.ring(148,15,s*760,-550,-1500,cyan);
      g.ball(126,s*760,-550,-1530,0x13283d);
      g.addTo(dial,g.box(15,125,12,0,58,145,0xffd66f,true));g.instruments.push(dial);
      for(let i=0;i<5;i++)bar(45,18,36,s*(310+i*63),-650,-1510,i>3?red:cyan);
      g.box(960,110,200,s*840,-765,-1550,0x18273f).rotation.z=s*.09;
    }
    g.glass=g.ring(1250,58,0,0,-1450,0x283e53);g.glass.scale.y=.82;
  }
  if(id==='rhythm'){
    for(let i=-1;i<=1;i++)bar(15,15,10800,i*1300,-1280,-6200,i===0?cyan:red);
    g.beat=g.ring(490,16,0,0,-4200,cyan);
  }
  if(id==='hoop3d'||id==='bowling3d'){
    const hoop=id==='hoop3d',floor=hoop?-1305:-1209;
    for(const s of [-1,1]){
      const x=s*(hoop?3020:1360);
      bar(24,14,11000,x,floor+14,-5500,cyan);
      for(let i=0;i<6;i++){
        const z=-1800-i*1700;
        g.box(130,1460,1550,x+s*150,floor+700,z,0x172534);
        bar(36,66,1530,x+s*78,floor+1290,z,i%2?cyan:red);
        bar(40,920,40,x+s*78,floor+640,z-736,0x356392);
      }
    }
    const ball=hoop?g.basket:g.bowlingBall;
    if(hoop){
      stripe(1060,0,floor+21,-2670,0xfff3cd);
      stripe(2520,0,floor+21,-5170,0xfff3cd);
      for(const s of [-1,1]){
        bar(26,22,2640,s*1060,floor+18,-3990,0xfff3cd);
        bar(36,1150,30,s*937,1120,-5505,cyan);
        bar(1900,36,30,0,1120+s*560,-5505,cyan);
        bar(650,29,16,0,960+s*200,-5485,0xffffff);
        bar(25,415,16,s*315,960,-5485,0xffffff);
      }
      for(let i=1;i<=3;i++)stripe(300-i*34,0,620-i*152,-5100,0xf0eeee);
      for(let i=0;i<3;i++){const seam=g.addTo(ball,g.ring(149,5,0,0,0,0x36202a));seam.rotation.set(i===1?1.57:0,i===2?1.57:0,0)}
      ball.material.color.setHex(0xff7525);
    }else{
      for(let i=-3;i<=3;i++)bar(34,18,110,240*i,floor+12,-4950+Math.abs(i)*110,0x413337);
      for(const x of [-1,0,1])g.addTo(ball,g.ball(22,x*43,x?80:22,145,0x0d162a));
      g.box(3010,1800,150,0,-440,-11080,0x172539);
      for(let i=0;i<3;i++)bar(2440,40,40,0,290-i*180,-10990,i===1?cyan:red);
    }
    g.guide=Array.from({length:12},()=>g.ball(26,0,0,0,cyan,true));
    g.shadow=g.ball(175,0,floor+16,0,0x483531);g.shadow.scale.y=.045;
    g.marker=stripe(hoop?170:155,0,0,0,cyan);if(hoop)g.marker.rotation.x=0;
  }
  if(id==='hockey3d'){
    bar(3160,13,35,0,-1092,-3100,0x1a75a1);
    for(const s of [-1,1]){
      const end=-3100+s*2550;
      for(const a of [-1,1])g.box(1030,180,120,1110*a,-1030,end,0x213453);
      bar(24,30,4880,s*1620,-974,-3100,cyan);
      stripe(380,0,-1090,-3100+s*1900,s>0?0x0fa689:red);
      const m=s>0?g.paddle:g.enemy;
      g.addTo(m,g.mesh(new T.CylinderGeometry(100,114,154,20),s>0?0x087f83:0xaf164b,0,108,0));
      g.addTo(m,stripe(220,0,66,0,s>0?cyan:red));
    }
    g.addTo(g.puck,stripe(95,0,35,0,0xffae38));
    const rink=g.group();
    for(const o of [...g.root.children])if(o!==rink)rink.add(o);
    rink.position.set(0,40,-1740);
  }
  if(id==='mystery'){
    g.pedestals=g.crystals.map((p,i)=>{
      const c=p.material.color;
      const ring=stripe(344,p.position.x,-520,p.position.z,c);
      const cage=g.addTo(p,g.mesh(new T.OctahedronGeometry(310),0xffffff,0,0,0,true));
      cage.material.wireframe=true;
      bar(42,2260,65,p.position.x,120,-5860,c);
      bar(34,23,2500,p.position.x,-1270,p.position.z+1240,c);
      return ring;
    });
  }
}
export function guide(g,u,ax,ay=0){
  return g.id==='hoop3d'?[ax*900*u,-510+(1130+ay*750)*u+1250*Math.sin(Math.PI*u),-1740-3360*u]:
    [ax*950,-1010,-3000-5980*u];
}
export function updateArt(g,dt){
  if(g.deck)g.deck.material.uniforms.clock.value=g.id==='neon'?g.travel/3500:g.time;
  if(g.id==='neon'){
    g.track.position.x=-g.steer*1750;
    g.portals.forEach(o=>{o.position.z=500-((500-o.userData.startZ-g.travel)%14500+14500)%14500});
    g.streaks.position.z=g.travel%1100;
    g.grips.forEach(a=>a.material.color.setHex(g.grip?0x54ffab:0xf3b457));
    g.needles[0].rotation.z=1.8-g.speed/1900;
    g.needles[1].rotation.z=-g.steer*1.6;
    g.dials.forEach((d,i)=>d.material.color.setHex(i<5+g.steer*5?0x5fffe3:0x304563));
  }
  if(g.moving&&g.id!=='neon'){
    g.instruments[0].rotation.z=-g.steer*1.6;g.instruments[1].rotation.z=-g.aimY*1.6;
    g.glass.rotation.z=-g.steer*.1;
  }
  if(g.id==='rhythm'){
    g.beat.position.set(g.slopeX*4200,g.slopeY*4200,-4200);
    g.beat.material.color.setHex(g.target()?0x39ff92:0x5eedff);
  }
  if(g.id==='mystery')g.pedestals.forEach((m,i)=>m.scale.setScalar(g.focus===i?1.3+.06*Math.cos(g.time*8):1));
  if(!['hoop3d','bowling3d'].includes(g.id))return;
  const hoop=g.id==='hoop3d';
  g.guide.forEach((m,i)=>{
    m.visible=!g.shot;
    if(m.visible)m.position.set(...guide(g,(i+1)/13,g.aim,g.aimY));
  });
  const ball=hoop?g.basket:g.bowlingBall;
  g.shadow.visible=ball.position.z>-10800;g.shadow.position.x=ball.position.x;g.shadow.position.z=ball.position.z;
  g.marker.visible=!g.shot;g.marker.position.set(...guide(g,1,g.aim,g.aimY));
  if(!hoop)g.marker.position.y=-1180;
  else g.marker.material.color.setHex(Math.abs(g.aim)<.28&&Math.abs(g.aimY)<.34?0x54ff90:0xff617f);
}

// A single floor pass keeps the grain and strip lighting continuous along
// the lane. Distances are in game-space units, independent of screen scale.
export function playingSurface(g){
 const {T,id}=g;
 const road=id==='neon',ice=id==='hockey3d',hoop=id==='hoop3d';
 const [width,length,height,z]=road?[4450,14900,-1200,-7100]:ice?[3200,4970,-1101,-3100]:hoop?[6150,10900,-1300,-5500]:[2060,10900,-1204,-5500];
 const material=new T.ShaderMaterial({
  uniforms:{clock:{value:0},width:{value:width},kind:{value:road?0:ice?1:2}},
  vertexShader:`varying vec3 v; void main(){
   v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`varying vec3 v;uniform float clock,kind,width;
   float hash(vec2 p){return fract(sin(dot(mod(p,150.),vec2(23.342,82.465)))*14375.43);}
   void main(){
    float x=abs(v.x)*2./width;
    float y=v.y+(kind<.5?clock*3500.:0.);
    float noise=hash(floor(vec2(v.x*.31,y*.045)));
    float beams=.54+.32*cos(.0043*y)+.14*sin(.007*y);
    vec3 light=mix(vec3(.02,.61,1.),vec3(1.,.04,.21),smoothstep(-.55,.55,sin(.00216*y)));
    vec3 rgb;
    if(kind<.5){
     rgb=vec3(.012,.018,.038)*(.82+.45*noise);
     rgb+=light*(.025+.05*noise+.12*beams)*pow(x,3.);
     rgb+=vec3(.015,.045,.085)*pow(1.-x,4.)*beams;
     rgb+=vec3(.02,.08,.18)*exp(-22.*abs(x-.319));
    }else if(kind<1.5){
     rgb=mix(vec3(.17,.54,.68),vec3(.78,.92,.99),1.-pow(x,2.));
     rgb+=.055*noise+.03*sin(y*.012+v.x*.002);
    }else{
     vec2 st=vec2(v.x/150.,y/1680.);
     st.y+=hash(vec2(floor(st.x),1.));
     float grain=.5+.5*sin(v.x*.36+3.*sin(y*.009+v.x*.035)+.8*noise);
     float wood=.63+.29*hash(floor(st))+.041*grain+.03*noise;
     wood*=.81+.19*smoothstep(0.,.034,fract(st.x))*smoothstep(.0,.004,fract(st.y));
     rgb=vec3(.69,.365,.148)*wood;
     rgb+=vec3(.9,.68,.54)*(.035+.19*beams)*exp(-9.*abs(.6-x));
     rgb+=light*pow(x,4.)*.24*beams;
    }
    gl_FragColor=vec4(rgb,1.);
    #include <colorspace_fragment>
   }`
 });
 g.deck=new T.Mesh(new T.PlaneGeometry(width,length),material);
 g.deck.rotation.x=-Math.PI/2;g.deck.position.set(0,height,z);g.root.add(g.deck);
}
