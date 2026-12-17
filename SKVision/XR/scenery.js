// Photograph = [local file, forward longitude, linear brightness].
// Keep one panorama resident. Switching worlds discards obsolete decode results.
export const locations={
  mountain:['alps_field',.571,1],city:['shanghai_bund',.63,.82],
  cinema:['pretville_cinema',.721,.135],beach:['salt_rock_beach_dusk',.634,.95],
  zen:['pond',.498,.9],aurora:['qwantani_night',.515,.68],
  lake:['shudu_lake',.58,.94],summit:['table_mountain_2',.643,.94]
};
export function scenery(T,roots,earths){
  const globe=new T.SphereGeometry(17400,72,40);
  const photo=new T.Mesh(globe,new T.MeshBasicMaterial({side:T.BackSide,depthWrite:false}));
  photo.scale.x=-1;photo.renderOrder=-100;
  const layers=new Map();
  let active='',resident='',loading='',generation=0,gaming=false,quality='auto';
  let earthMap=null;
  const browser=typeof Image!=='undefined';
  for(const [id,g] of roots){
    const fallback=new T.Group();fallback.name='Offline geometry';
    for(const o of [...g.children]){
      if(id==='panorama'||!o.isMesh&&!o.isGroup&&!o.isPoints)continue;
      if(o.material?.isShaderMaterial&&o.material.transparent)continue;
      if(o.geometry===globe)continue;
      if(o.geometry?.type==='SphereGeometry'&&o.geometry.parameters.radius===17000){o.renderOrder=-200;continue}
      if(o.isPoints&&id!=='aurora')continue;
      if(id==='underwater'&&o.isGroup)continue;
      if(earths.includes(o))continue;
      fallback.add(o);
    }
    g.add(fallback);layers.set(id,fallback);
  }
  const dispose=()=>{
    photo.removeFromParent();resident='';
    photo.material.map?.dispose();photo.material.map=null;
  };
  function refresh(){
    const group=layers.get(active);
    if(group)group.visible=!gaming&&(!resident||resident!==active);
  }
  function attachEarth(){
    if(!browser||earthMap)return;
    earthMap=new T.TextureLoader().load('./scenes/earth.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;
      for(const p of earths){p.material.map.dispose();p.material.map=map;p.material.needsUpdate=true}
    },undefined,()=>{earthMap=null});
  }
  function set(id,play=gaming){
    active=id;gaming=play;
    if(id==='station'||id==='moon')attachEarth();
    if(id===resident||id===loading){refresh();return}
    const ticket=++generation;loading='';dispose();refresh();
    if(!browser||!locations[id])return;
    const [file,forward,exposure]=locations[id];loading=id;
    const source=new Image();
    source.decoding='async';
    source.onload=()=>{
      if(ticket!==generation)return;
      let image=source;
      if(quality==='performance'||quality==='balanced'){
        const c=document.createElement('canvas');c.width=2048;c.height=1024;
        c.getContext('2d').drawImage(source,0,0,2048,1024);image=c;
      }
      const texture=new T.Texture(image);
      texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
      texture.wrapS=T.RepeatWrapping;
      photo.material.map=texture;photo.material.color.setScalar(exposure);
      photo.material.needsUpdate=true;photo.rotation.y=(forward-.75)*2*Math.PI;
      const g=roots.get(id);
      g.add(photo);loading='';resident=id;refresh();
    };
    source.onerror=()=>{if(ticket===generation){loading='';refresh()}};
    source.src='./scenes/'+file+'.jpg';
  }
  function setQuality(value){
    if(quality===value)return;
    quality=value;
    if(resident){dispose();set(active)}
  }
  return {set,setQuality,get resident(){return resident},get gaming(){return gaming}};
}

export function detailWorlds(T,roots,earths,anim){
  const vertex='varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  function dome(id,fragment,transparent=false){
    const g=roots.get(id);
    const mesh=new T.Mesh(new T.SphereGeometry(14500,40,28),new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:'varying vec3 v; uniform float t;\n'+fragment+'\n#include <colorspace_fragment>\n}',
      side:T.BackSide,uniforms:{t:{value:0}},transparent,depthWrite:false,
      blending:transparent?T.AdditiveBlending:T.NormalBlending
    }));
    mesh.renderOrder=transparent?1:-80;
    g.add(mesh);anim.push([g,t=>mesh.material.uniforms.t.value=t]);
  }
  dome('aurora',`
    void main(){
      vec3 d=normalize(v);
      float a=atan(d.x,-d.z);
      float h=d.y-.30-.105*sin(a*3.+.2*t)-.053*cos(9.*a-.25*t);
      float rays=.56+.23*sin(80.*a+t+h*1.8)+.10*cos(198.*a-t)+.10*sin(360.*a+2.*t);
      float veil=smoothstep(-.08,.05,h)*exp(-5.3*max(0.,h))*smoothstep(.02,.22,d.y);
      vec3 col=mix(vec3(.02,.73,.42),vec3(.31,.08,.52),smoothstep(.02,.38,h));
      gl_FragColor=vec4(col,veil*rays);`,true);
  dome('underwater',`
    void main(){
      vec3 d=normalize(v);vec2 q=d.xz/(1.28+d.y);
      vec3 sun=normalize(vec3(-.3,.55,-1.));
      float f=max(0.,dot(d,sun));
      float u=atan(d.x,-d.z)+.045*sin(4.*d.y+t*.2);
      float ray=.3+.3*sin(23.*u+t*.4)+.22*sin(56.*u-.3*t)+.11*cos(121.*u+t);
      vec3 col=mix(vec3(.001,.016,.055),vec3(.013,.4,.45),smoothstep(-.52,1.,d.y));
      col+=vec3(.26,.85,.84)*(pow(f,70.)*.77+pow(f,5.)*(.18+.16*ray));
      float rip=sin(68.*q.x+3.*sin(41.*q.y+t))+cos(72.*q.y+2.*cos(31.*q.x-t*.8));
      col+=vec3(.04,.20,.18)*pow(1.-min(1.,abs(rip)),4.)*smoothstep(.15,.65,abs(d.y));
      gl_FragColor=vec4(col,1.);`);
  const ocean=roots.get('underwater'),bubbles=new T.BufferGeometry(),pts=[];
  for(let i=1;i<720;i++){
    const a=i*2.39996,r=900+(i*317)%6500;
    pts.push(r*Math.cos(a),(i*137)%6000-3000,r*Math.sin(a));
  }
  bubbles.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  const dust=new T.Points(bubbles,new T.PointsMaterial({size:9,color:0xb5fff6,transparent:true,opacity:.55,depthWrite:false}));
  ocean.add(dust);anim.push([ocean,t=>{dust.position.y=Math.sin(t*.25)*360;dust.rotation.y=.025*t}]);
  for(const p of earths){
    const glow=new T.Mesh(new T.SphereGeometry(p.geometry.parameters.radius*1.032,56,32),new T.ShaderMaterial({
      transparent:true,side:T.BackSide,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:'varying float edge; void main(){vec4 p=modelViewMatrix*vec4(position,1.);edge=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));gl_Position=projectionMatrix*p;}',
      fragmentShader:'varying float edge;void main(){gl_FragColor=vec4(.1,.5,1.,smoothstep(0.,.19,edge)*(1.-smoothstep(.19,.38,edge))*.8);}'
    }));
    p.add(glow);
  }
}
