export const GAMES=[['hoop','Hoop challenge'],['orbit','Orbital explorer'],['race','Virtual racing'],['bowling','Bowling'],['drums','Drums'],['hockey','Air hockey']];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(x,y,a,b)=>Math.hypot(x-a,y-b);
export class Arcade {
  constructor(canvas,onStatus=()=>{}){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onStatus=onStatus;this.id=null;this.best={};try{this.best=JSON.parse(localStorage.getItem('skv-arcade-best')||'{}')}catch{}}
  start(id){if(!GAMES.some(g=>g[0]===id))return;this.id=id;this.t=0;this.score=0;this.lives=3;this.target={x:.5,y:.78};this.ball=null;this.pins=Array.from({length:10},(_,i)=>{let r=Math.floor((Math.sqrt(8*i+1)-1)/2);return {x:.5+(i-r*(r+1)/2-r/2)*.075,y:.22-r*.052,up:true}});this.obstacles=[];this.spawn=0;this.puck={x:.5,y:.5,vx:.16,vy:.25};this.enemy=.5;this.opponent=0;this.beat=0;this.flash=-1;this.gameOver=false;this.paused=false;this.status();this.draw()}
  status(){if(this.score>(this.best[this.id]||0)){this.best[this.id]=this.score;try{localStorage.setItem('skv-arcade-best',JSON.stringify(this.best))}catch{}}this.onStatus(this.score+' pts • Best '+(this.best[this.id]||0)+(this.gameOver?' • Finished, restart to play':'')+(this.id==='hockey'?' • Rival '+this.opponent:''))}
  move(x,y){if(!this.id||this.paused||this.gameOver)return;this.target={x:clamp(x,.04,.96),y:clamp(y,.04,.96)}}
  tone(n){try{if(!this.audio)return;const o=this.audio.createOscillator(),g=this.audio.createGain();o.frequency.value=[105,180,290,430,620][n%5];o.type=n===0?'sine':'triangle';g.gain.setValueAtTime(.17,this.audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,this.audio.currentTime+.18);o.connect(g);g.connect(this.audio.destination);o.start();o.stop(this.audio.currentTime+.2)}catch{}}
  enableAudio(){try{this.audio??=new (window.AudioContext||window.webkitAudioContext)();this.audio.resume()}catch{}}
  click(x,y){if(!this.id||this.paused||this.gameOver)return;this.move(x,y);
    if(this.id==='hoop'&&!this.ball){this.ball={x:.5,y:.86,tx:x,ty:y,t:0};this.tone(2)}
    if(this.id==='bowling'&&!this.ball){this.ball={x:clamp(x,.15,.85),y:.88,t:0};this.tone(1)}
    if(this.id==='orbit'){const a=this.orb();if(dist(x,y,a.x,a.y)<.12){this.score+=10;this.beat++;this.tone(3);this.status()}}
    if(this.id==='drums'){const pad=Math.min(3,Math.floor(x*4));this.flash=pad;this.flashAt=this.t;this.score++;if(pad===Math.floor(this.t*1.5)%4)this.score+=4;this.tone(pad);this.status()}
    if(this.id==='hockey'){let p=this.puck;if(dist(x,y,p.x,p.y)<.24){p.vx=(p.x-x)*2;p.vy=-Math.max(.36,Math.abs(p.y-y)*2);this.tone(2)}}
  }
  orb(){return {x:.5+.34*Math.sin(this.t*.72+this.beat*2.3),y:.48+.29*Math.cos(this.t*.9+this.beat*1.7)}}
  update(dt){if(!this.id||this.paused||this.gameOver)return;dt=Math.min(.05,dt);this.t+=dt;
    if(this.id==='hoop'&&this.ball){let b=this.ball;b.t+=dt*1.8;b.x=.5+(b.tx-.5)*b.t;b.y=.86+(b.ty-.86)*b.t-.18*Math.sin(b.t*Math.PI);if(b.t>=1){if(dist(b.tx,b.ty,.5,.27)<.13){this.score+=3;this.tone(3)}else this.tone(0);this.ball=null;this.status()}}
    if(this.id==='bowling'&&this.ball){let b=this.ball;b.y-=dt*.73;for(const p of this.pins)if(p.up&&dist(b.x,b.y,p.x,p.y)<.087){p.up=false;this.score++;this.status();this.tone(1)}if(b.y<.07){this.ball=null;if(!this.pins.some(p=>p.up)){this.pins.forEach(p=>p.up=true);this.score+=5;this.status()}}}
    if(this.id==='race'){this.spawn-=dt;if(this.spawn<=0){this.spawn=.64;this.obstacles.push({x:(Math.floor(Math.random()*3)+.5)/3,y:0})}for(const o of this.obstacles){o.y+=dt*(.42+Math.min(.4,this.score*.006));if(!o.hit&&dist(o.x,o.y,this.target.x,.8)<.105){o.hit=true;this.lives--;this.tone(0);if(this.lives<=0)this.gameOver=true;this.status()}}this.obstacles=this.obstacles.filter(o=>{if(o.y>1){if(!o.hit){this.score++;this.status()}return false}return true})}
    if(this.id==='hockey'){let p=this.puck;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<.035||p.x>.965){p.x=clamp(p.x,.035,.965);p.vx*=-1}this.enemy+=(p.x-this.enemy)*dt*2.2;if(p.vy<0&&dist(p.x,p.y,this.enemy,.14)<.09){p.vy=Math.abs(p.vy)*1.04;p.vx+=(p.x-this.enemy)*2;this.tone(1)}let y=clamp(this.target.y,.54,.91);if(p.vy>0&&dist(p.x,p.y,this.target.x,y)<.10){p.vy=-Math.max(.35,p.vy)*1.05;p.vx+=(p.x-this.target.x)*2;this.tone(2)}if(p.y<0||p.y>1){if(p.y<0)this.score++;else this.opponent++;this.gameOver=this.score>=7||this.opponent>=7;this.puck={x:.5,y:.5,vx:(Math.random()-.5)*.45,vy:p.y<0?.25:-.25};this.status()}}
    if(['hoop','orbit','drums'].includes(this.id)&&this.t>=60){this.gameOver=true;this.status()}
    this.draw();
  }
  draw(){const c=this.ctx,w=this.canvas.width,h=this.canvas.height;if(!this.id)return;
    const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#0b1630');g.addColorStop(1,'#163d50');c.fillStyle=g;c.fillRect(0,0,w,h);
    const line=(x,y,a,b,col='#375b78',width=3)=>{c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x*w,y*h);c.lineTo(a*w,b*h);c.stroke()};
    const box=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x*w,y*h,a*w,b*h)};
    const circle=(x,y,r,col,stroke)=>{c.beginPath();c.arc(x*w,y*h,r*h,0,Math.PI*2);c.fillStyle=col;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=4;c.stroke()}};
    const label=(s,x,y,size=28)=>{c.fillStyle='#eaf7ff';c.font='600 '+size+'px Arial, DejaVu Sans, sans-serif';c.textAlign='center';c.fillText(s,x*w,y*h)};
    if(this.id==='hoop'){box(.36,.10,.28,.19,'#cbdceb');box(.44,.16,.12,.1,'#4b6787');c.strokeStyle='#ff9f4b';c.lineWidth=8;c.beginPath();c.ellipse(.5*w,.27*h,.105*w,.045*h,0,0,7);c.stroke();for(let i=-3;i<=3;i++)line(.5+i*.03,.28,.5+i*.016,.39,'#d9e4ee');if(this.ball)circle(this.ball.x,this.ball.y,.056,'#ffad54','#6e4523');else circle(.5,.86,.064,'#ffad54','#6e4523');circle(this.target.x,this.target.y,.017,'#71f0db');label('Aim at the ring and pinch or tap to shoot',.5,.96,24)}
    if(this.id==='orbit'){for(let i=0;i<90;i++)circle(((i*83)%991)/991,((i*131)%997)/997,.002,'#c5e8ff');circle(.5,.5,.22,'#254c83','#75bdff');let a=this.orb();circle(a.x,a.y,.07,'#eec570','#fff3a5');label('Collect the moving beacon',.5,.96,24)}
    if(this.id==='race'){box(.11,0,.78,1,'#253148');for(let j=0;j<2;j++)for(let i=0;i<9;i++)line((j+1)/3,(i/9+this.t*.6)%1,(j+1)/3,(i/9+this.t*.6)%1+.05,'#a8c2d0');for(const o of this.obstacles)box(o.x-.075,o.y-.045,.15,.09,o.hit?'#555':'#ff7c62');box(clamp(this.target.x,.08,.92)-.065,.75,.13,.12,'#6ce2ea');label('Steer with your pointer • Lives '+this.lives,.5,.95,26)}
    if(this.id==='bowling'){box(.12,.04,.76,.92,'#a37043');for(let i=1;i<14;i++)line(.12+i*.76/14,.04,.12+i*.76/14,.96,'#b78b5c',2);for(const p of this.pins)if(p.up){circle(p.x,p.y,.035,'#f6f4e8','#c05056')}if(this.ball)circle(this.ball.x,this.ball.y,.062,'#283151','#95b8ed');else circle(clamp(this.target.x,.15,.85),.87,.062,'#283151','#95b8ed');label('Aim across the lane and release a pinch',.5,.97,24)}
    if(this.id==='drums'){const cols=['#bd5367','#e6a756','#3ab3aa','#7d77db'];for(let i=0;i<4;i++){const bright=(this.flash===i&&this.t-this.flashAt<.22)||Math.floor(this.t*1.5)%4===i;box(i*.25+.025,.16,.2,.67,bright?'#f4f0d0':cols[i]);circle(i*.25+.125,.47,.12,cols[i],'#19304b');label(['Kick','Snare','Tom','Chime'][i],i*.25+.125,.71,26)}label('Play any pad, match the highlighted beat for bonus',.5,.94,24)}
    if(this.id==='hockey'){line(0,.5,1,.5,'#95dce0',4);circle(.5,.5,.14,'#214b66','#8ed7ed');box(.3,0,.4,.026,'#eb9c68');box(.3,.974,.4,.026,'#70dfdf');circle(this.enemy,.14,.06,'#ff9c87');circle(this.target.x,clamp(this.target.y,.54,.91),.067,'#76e5df');circle(this.puck.x,this.puck.y,.028,'#f4f4ec');label('First to 7 • Rival '+this.opponent,.5,.96,24)}
    label(GAMES.find(g=>g[0]===this.id)[1]+'  |  '+this.score+' pts'+(['hoop','orbit','drums'].includes(this.id)?'  |  '+Math.ceil(Math.max(0,60-this.t))+'s':''),.5,.065,28);
    if(this.gameOver||this.paused){box(0,.32,1,.35,'#0a152ae8');label(this.gameOver?'Round finished':'Paused',.5,.49,48);label(this.gameOver?'Use Restart to play again':'Use Resume to continue',.5,.58,24)}
  }
}
