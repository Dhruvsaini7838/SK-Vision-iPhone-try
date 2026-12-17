import {scenery,detailWorlds} from './scenery.js?v=6.4.0';
// Original, procedural 3D scenery. No external textures or model downloads required.
export const ENVIRONMENTS=[
 ['room','Camera passthrough'],['space','Starfield'],['cinema','Grand cinema'],['station','Space observatory'],
 ['mountain','Alpine meadow'],['underwater','Underwater retreat'],['city','Shanghai skyline'],
 ['beach','Salt Rock Beach'],['aurora','Northern lights'],['zen','Garden pond'],['moon','Moon base'],['lake','Shudu Lake'],['summit','Table Mountain'],['panorama','Personal 360° photo']
];
export function createEnvironments(T,scene){
 const earths=[],roots=new Map(),anim=[];let selected='room',seed=127,panorama=null,quality='auto';
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rr=(a,b)=>a+(b-a)*rand();
 const mats=new Map(),geos=new Map();
 const mat=(c,metal=0,rough=.8)=>{const key=[c,metal,rough].join();if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,metalness:metal,roughness:rough}));return mats.get(key)};
 const lightmat=c=>{if(!mats.has(c))mats.set(c,new T.MeshBasicMaterial({color:c}));return mats.get(c)};
 const geo=(kind,...args)=>{const key=[kind,...args].join();if(!geos.has(key))geos.set(key,new T[kind](...args));return geos.get(key)};
 const mesh=(g,geometry,material,x=0,y=0,z=0)=>{const o=new T.Mesh(geometry,material);o.position.set(x,y,z);g.add(o);return o};
 const box=(g,w,h,d,x,y,z,c,metal=0)=>mesh(g,geo('BoxGeometry',w,h,d),mat(c,metal),x,y,z);
 const lamp=(g,w,h,d,x,y,z,c)=>mesh(g,geo('BoxGeometry',w,h,d),lightmat(c),x,y,z);
 const ball=(g,r,x,y,z,c)=>mesh(g,geo('SphereGeometry',r,24,16),mat(c),x,y,z);
 const cyl=(g,rt,rb,h,x,y,z,c,n=12)=>mesh(g,geo('CylinderGeometry',rt,rb,h,n),mat(c),x,y,z);
 function sky(g,top,horizon,bottom){
  const sm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(top)},horizon:{value:new T.Color(horizon)},bottom:{value:new T.Color(bottom)}},vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v; uniform vec3 top,horizon,bottom; void main(){float y=normalize(v).y; vec3 col=mix(horizon,top,smoothstep(0.,.7,y));col=mix(col,bottom,smoothstep(0.,.35,-y));gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}'});
  mesh(g,geo('SphereGeometry',17000,40,24),sm);
 }
 function root(id,top,horizon,bottom){
  const g=new T.Group();g.name='environment-'+id;g.visible=false;scene.add(g);roots.set(id,g);sky(g,top,horizon,bottom);return g
 }
 function texture(base,kind){
  const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
  for(let i=0;i<8000;i++){const alpha=rr(.025,.18);ctx.fillStyle=rand()>.55?'rgba(255,255,255,'+alpha+')':'rgba(0,0,0,'+alpha+')';const x=rr(0,256),y=rr(0,256);ctx.fillRect(x,y,kind==='wood'?rr(5,60):rr(1,4),kind==='wood'?rr(.3,1.5):rr(1,4))}
  if(kind==='wood'){for(let y=0;y<256;y+=32){ctx.fillStyle='#241c1970';ctx.fillRect(0,y,256,1.5)}}
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(10,10);t.colorSpace=T.SRGBColorSpace;return t;
 }
 const wood=new T.MeshStandardMaterial({map:texture('#795238','wood'),roughness:.87});
 const stone=new T.MeshStandardMaterial({map:texture('#807f79','stone'),roughness:.93});
 const sand=new T.MeshStandardMaterial({map:texture('#b7a27e','sand'),roughness:.94});
 function floor(g,w,d,y,m){const o=mesh(g,geo('PlaneGeometry',w,d),m,0,y,0);o.rotation.x=-Math.PI/2;return o}
 function stars(g,n=1000){const vs=[],cs=[];for(let i=0;i<n;i++){const a=rr(0,Math.PI*2),y=rr(-.22,1),r=15500,q=Math.sqrt(1-y*y),c=rr(.3,1);vs.push(Math.cos(a)*q*r,y*r,Math.sin(a)*q*r);cs.push(c*.86,c*.93,c)}const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(vs,3));b.setAttribute('color',new T.Float32BufferAttribute(cs,3));g.add(new T.Points(b,new T.PointsMaterial({size:22,vertexColors:true,sizeAttenuation:true,transparent:true,opacity:.9})))}
 function planet(g,r,x,y,z,earth=true){
  const c=document.createElement('canvas');c.width=1024;c.height=512;const a=c.getContext('2d');a.fillStyle=earth?'#174a86':'#a09b96';a.fillRect(0,0,1024,512);
  for(let j=0;j<1200;j++){const x=rr(0,1024),y=rr(0,512),v=Math.sin(x*.013)+Math.cos(y*.023)+Math.sin(x*.009-y*.012);a.fillStyle=earth?(v>.55?'rgba(95,143,80,.25)':'rgba(12,65,116,.15)'):'rgba(55,48,44,.13)';a.beginPath();a.ellipse(x,y,rr(9,65),rr(3,22),rr(-1,1),0,7);a.fill()}
  if(earth)for(let j=0;j<220;j++){a.fillStyle='rgba(255,255,255,.10)';a.beginPath();a.ellipse(rr(0,1024),rr(0,512),rr(18,90),rr(2,8),rr(-.5,.5),0,7);a.fill()}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const p=mesh(g,geo('SphereGeometry',r,48,32),new T.MeshStandardMaterial({map:t,roughness:1}),x,y,z);earths.push(p);anim.push([g,dt=>p.rotation.y=dt*.012+.4]);return p
 }
 function terrain(g,{radius=13500,color=0x909999,snow=false,height=2200,y=-1450,flat=2050}={}){
  const p=new T.PlaneGeometry(radius*2,radius*2,72,72);p.rotateX(-Math.PI/2);const pos=p.attributes.position,colors=[];const base=new T.Color(color);
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z),ridge=Math.sin(x*.00056+Math.cos(z*.00031))*Math.sin(z*.00048)+Math.sin(x*.0012+z*.0008)*.22;const h=Math.max(0,(r-flat)/(radius*.55))*height*(.6+ridge*.48)+Math.max(0,r-flat)*.06;pos.setY(i,y+h);const c=base.clone().multiplyScalar(.83+rr(0,.28));if(snow)c.lerp(new T.Color(0xeceef4),Math.max(0,Math.min(1,(h-900)/1100)));colors.push(c.r,c.g,c.b)}
  p.setAttribute('color',new T.Float32BufferAttribute(colors,3));p.computeVertexNormals();mesh(g,p,new T.MeshStandardMaterial({vertexColors:true,roughness:.99}))
 }
 function trees(g,n,mode='pine'){
  const trunkGeo=geo('CylinderGeometry',38,70,850,7),leafGeo=mode==='palm'?geo('SphereGeometry',240,9,6):geo('ConeGeometry',360,1050,9);
  const tr=new T.InstancedMesh(trunkGeo,mat(0x584037),n),le=new T.InstancedMesh(leafGeo,mat(mode==='palm'?0x367342:0x23493d),n*(mode==='palm'?5:3));g.add(tr,le);const d=new T.Object3D();
  for(let i=0;i<n;i++){let a=rr(0,6.283),r=rr(2900,9200),x=Math.cos(a)*r,z=Math.sin(a)*r,s=rr(.7,1.45);d.position.set(x,-1350+425*s,z);d.scale.set(s,s,s);d.rotation.set(0,a,0);d.updateMatrix();tr.setMatrixAt(i,d.matrix);
   for(let j=0;j<(mode==='palm'?5:3);j++){d.position.set(x+(mode==='palm'?Math.cos(j*1.25)*280*s:0),-1350+(700+j*(mode==='palm'?0:260))*s,z+(mode==='palm'?Math.sin(j*1.25)*280*s:0));d.scale.set(s*(mode==='palm'?1.8:1-j*.18),s*(mode==='palm'?.36:1),s*.9);d.rotation.set(0,j*1.25+a,mode==='palm'?.25:0);d.updateMatrix();le.setMatrixAt(i*(mode==='palm'?5:3)+j,d.matrix)}
  }
 }
 function lodge(g){
  floor(g,5300,5000,-1280,wood);for(const x of [-2560,2560])for(const z of [-2350,2350])box(g,180,3000,180,x,200,z,0x604532);box(g,5400,180,5100,0,1690,0,0x59402f);
  for(let i=-2;i<=2;i++)box(g,160,180,4900,i*990,1510,0,0x805b3e);
  for(const x of [-2450,2450]){box(g,130,650,4700,x,-930,0,0x6b4b32);box(g,180,100,4700,x,-570,0,0x8b6444)}
  box(g,1900,360,850,0,-1060,1350,0x57534a);box(g,1900,650,150,0,-720,1700,0x666359);box(g,1000,100,550,0,-780,-160,0x3d3026);for(const x of [-440,440])box(g,80,510,70,x,-1040,-160,0x2c2520);
  for(const x of [-2200,2200])lamp(g,35,120,100,x,1060,-2250,0xffc37d)
 }
 const theater=root('cinema',0x080b13,0x181626,0x100c12);floor(theater,14500,16000,-1400,new T.MeshStandardMaterial({map:texture('#412333','stone'),roughness:.99}));
 box(theater,14500,7400,120,0,2200,-7000,0x171825);box(theater,8200,4700,120,0,850,-6940,0x252a35);box(theater,7660,4200,25,0,850,-6860,0x090d16);
 for(const side of [-1,1]){box(theater,130,6500,16000,side*7000,1750,0,0x251b2c);for(let i=0;i<9;i++){box(theater,220,4700,520,side*6800,1000,-6000+i*1400,0x382539);lamp(theater,60,750,100,side*6610,900,-6000+i*1400,0xeaa84d)}}
 for(let r=0;r<4;r++)for(let i=-4;i<=4;i++){const x=i*1030,z=1800+r*1130;box(theater,820,510,780,x,-1000+r*70,z,0x542b40);box(theater,760,800,220,x,-660+r*70,z+350,0x6b3450);for(const d of [-1,1])box(theater,115,220,770,x+d*442,-710+r*70,z,0x201922)}
 const st=root('station',0x010611,0x020713,0x070b15);stars(st);planet(st,4570,-1480,670,-11800);floor(st,7600,11500,-1370,stone);
 for(let z=-5200;z<=4700;z+=2400){for(const side of [-1,1]){box(st,250,3300,230,side*3600,250,z,0x87989f,.45);lamp(st,60,1600,90,side*3440,450,z,0x47d7fc)}box(st,7400,210,240,0,1950,z,0x76848e,.35)}
 for(const s of [-1,1]){box(st,200,420,11400,s*3600,-1160,0,0x4e6774,.6);lamp(st,60,35,11400,s*3480,-910,0,0x44dcfd)}
 const mountain=root('mountain',0x487da0,0xcfc5b4,0x838a93);terrain(mountain,{color:0x64747a,snow:true,height:3800});trees(mountain,85);lodge(mountain);
 const beach=root('beach',0x237eb6,0xf0b781,0x527f87);floor(beach,25000,25000,-1440,sand);const water=mesh(beach,geo('PlaneGeometry',25000,11000,36,20),new T.MeshStandardMaterial({color:0x14758c,metalness:.35,roughness:.32,transparent:true,opacity:.91}),0,-1420,-7900);water.rotation.x=-Math.PI/2;anim.push([beach,t=>{water.position.y=-1420+Math.sin(t*.8)*17}]);trees(beach,20,'palm');floor(beach,4200,3400,-1290,wood);for(const x of [-1350,1350]){box(beach,900,180,1650,x,-1110,100,0xb8c9bd);box(beach,900,160,800,x,-890,530,0xe7ded0).rotation.x=-.28}
 const ocean=root('underwater',0x1b7183,0x12495d,0x062b43);terrain(ocean,{color:0x497e80,height:800});for(let i=0;i<45;i++){const a=rr(0,6.28),r=rr(2500,10000),x=Math.cos(a)*r,z=Math.sin(a)*r;const b=ball(ocean,rr(180,580),x,-1250,z,[0x3a6269,0x759a93,0x8d6573][i%3]);b.scale.y=.5;for(let k=0;k<3;k++){const c=cyl(ocean,16,50,rr(170,490),x+k*110,-1030,z,[0xde8767,0xce788f,0xc7b66d][i%3]);c.rotation.z=rr(-.6,.6)}}
 for(let i=0;i<32;i++){const g=new T.Group();ocean.add(g);const b=ball(g,95,0,0,0,[0xefa448,0x21abb5,0xe8d4a1,0xf28f8f][i%4]);b.scale.set(1.9,.66,.43);const tail=mesh(g,geo('ConeGeometry',96,170,4),mat(0xffbb6f),-190,0,0);tail.rotation.z=-Math.PI/2;const phase=rr(0,6.28),r=rr(2800,8900),y=rr(-600,2900),speed=rr(.12,.29);anim.push([ocean,t=>{const p=t*speed+phase;g.position.set(Math.cos(p)*r,y+Math.sin(p*2)*150,Math.sin(p)*r);g.rotation.y=-p-Math.PI/2;tail.rotation.y=Math.sin(t*5+phase)*.2}])}
 floor(ocean,4600,3600,-1270,stone);for(const x of [-2100,2100])lamp(ocean,40,45,3600,x,-1190,0,0x39d5d9);
 const city=root('city',0x090b2a,0x49345a,0x121223);stars(city,300);floor(city,5000,5000,-1400,stone);for(let i=0;i<56;i++){const a=rr(0,6.28),r=rr(3600,12600),x=Math.cos(a)*r,z=Math.sin(a)*r,w=rr(450,1150),h=rr(1800,6200);box(city,w,h,w,x,-4000+h/2,z,[0x18283e,0x25334c,0x222239][i%3],.25);for(let j=0;j<6;j++){lamp(city,w*.7,44,20,x,-3900+h*(j+1)/7,z+w/2+12,[0x4dd5ff,0xfd73b0,0xffcb83][i%3]);lamp(city,20,44,w*.7,x+w/2+12,-3900+h*(j+1)/7,z,0x59a5ce)}}
 box(city,4800,160,4800,0,1680,0,0x253446);for(const x of [-2350,2350]){box(city,100,3000,100,x,160,-2300,0x2a4655);lamp(city,35,25,4600,x,-1160,0,0x7ce7fb)}lodge(city);
 const aurora=root('aurora',0x030b20,0x183149,0x46566b);stars(aurora,1600);terrain(aurora,{color:0x798b9f,snow:true,height:2300});trees(aurora,50);lodge(aurora);
 const zen=root('zen',0x558ea7,0xeac69d,0x718175);terrain(zen,{color:0x5b7950,height:740});floor(zen,4800,3300,-1300,stone);for(let i=0;i<23;i++){const a=rr(0,6.28),r=rr(3300,7900),x=Math.cos(a)*r,z=Math.sin(a)*r;const trunk=cyl(zen,25,45,rr(1000,2300),x,-300,z,0x486139);for(let j=0;j<3;j++)ball(zen,rr(180,380),x+rr(-150,150),500+j*270,z,[0x5a803f,0xaac078,0x6b854a][j])}
 for(const x of [-1300,1300])box(zen,160,2500,160,x,0,-3700,0x853b2c);box(zen,3150,160,310,0,1210,-3700,0x873e2b);box(zen,3550,190,450,0,1600,-3700,0x362b28);const pond=mesh(zen,geo('CircleGeometry',1650,50),new T.MeshStandardMaterial({color:0x276c76,metalness:.55,roughness:.2}),0,-1290,-3200);pond.rotation.x=-Math.PI/2;
 const moon=root('moon',0x020309,0x080b13,0x13191f);stars(moon,1400);terrain(moon,{color:0x8a8884,height:950});planet(moon,2940,1800,1850,-12100);floor(moon,6500,5500,-1290,stone);for(const x of [-2600,2600]){box(moon,350,2700,500,x,0,-2350,0x95a4ad,.5);lamp(moon,70,1100,90,x,220,-2070,0x87ebff)}box(moon,5800,220,5100,0,1400,0,0x75838d);for(let i=0;i<15;i++){let a=rr(0,6.28),r=rr(3000,9000);ball(moon,rr(90,300),Math.cos(a)*r,-1350,Math.sin(a)*r,0x747370).scale.y=.5}
 for(const id of ['lake','summit']){
   const walk=root(id,0x4177a0,0xc7ded8,0x496859);terrain(walk,{color:0x718080,height:1450});
 }
 const pg=root('panorama',0x070b13,0x132536,0x030509);
 // Batch static boxes with identical materials into instanced meshes to reduce mobile draw calls.
 for(const g of roots.values()){
  const groups=new Map();for(const o of [...g.children])if(o.isMesh&&o.geometry.type==='BoxGeometry'){let list=groups.get(o.material);if(!list)groups.set(o.material,list=[]);list.push(o)}
  for(const [m,list] of groups){if(list.length<3)continue;const im=new T.InstancedMesh(geo('BoxGeometry',1,1,1),m,list.length);const d=new T.Object3D();for(const [i,o] of list.entries()){const p=o.geometry.parameters;d.position.copy(o.position);d.quaternion.copy(o.quaternion);d.scale.set(p.width*o.scale.x,p.height*o.scale.y,p.depth*o.scale.z);d.updateMatrix();im.setMatrixAt(i,d.matrix);g.remove(o)}g.add(im)}
 }

 const sceneryController=scenery(T,roots,earths);
 detailWorlds(T,roots,earths,anim);
 let lastUpdate=-Infinity;
 return {set(id,playing=false){
   selected=id;for(const [key,g] of roots)g.visible=key===id;
   sceneryController.set(id,playing);
 },get photo(){return sceneryController.resident},setQuality(q){quality=q;sceneryController.setQuality(q)},setPanorama(image){if(!image)return;if(panorama){pg.remove(panorama);panorama.material.map.dispose();panorama.material.dispose()}const tex=new T.Texture(image);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;panorama=mesh(pg,geo('SphereGeometry',16500,64,40),new T.MeshBasicMaterial({map:tex,side:T.BackSide,depthWrite:false}));panorama.scale.x=-1},update(t){
   if(quality==='performance'&&t>=lastUpdate&&t-lastUpdate<1/24)return;
   lastUpdate=t;
   for(const [g,fn] of anim)if(g.visible)fn(t);
 },hasPanorama(){return !!panorama},roots};
}
