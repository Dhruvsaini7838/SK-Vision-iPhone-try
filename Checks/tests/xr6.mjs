import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createEnvironments,ENVIRONMENTS} from '../environments.js';
import {ImmersiveGames,IMMERSIVE_GAMES} from '../immersive-games.js';
import {jarvisCommand} from '../voice.js';
import {safeHTTPS,youtubeId,peerTubeAPI,choosePeerTubeSource,resolvePeerTube,wikiSearch,textPages} from '../media-sources.js';
// Exercise actual Three.js scene construction and gameplay without WebGL; canvas
// is stubbed only for procedural textures. Browser smoke test is separate.
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},beginPath(){},ellipse(){},fill(){}})})};
const scene=new T.Scene();
const env=createEnvironments(T,scene);
for(const [id] of ENVIRONMENTS){env.set(id);env.update(12.4);const visible=[...env.roots].filter(([k,g])=>g.visible).map(([k])=>k);assert.deepEqual(visible,['room','space'].includes(id)?[]:[id],id)}
let batches=0;scene.traverse(o=>{if(o.isInstancedMesh)batches++});assert.ok(batches>0);
env.setPanorama({width:2048,height:1024});assert.ok(env.hasPanorama());env.set('panorama');assert.ok(env.roots.get('panorama').visible);
console.log('PASS: 14 environment options, geometry creation, animation, batching and personal panorama');
const cam=new T.PerspectiveCamera(66,1,1,20000);let last;
const game=new ImmersiveGames(T,scene,cam,(title,status,hint)=>last={title,status,hint});
const before=scene.children.length;
for(const [id] of IMMERSIVE_GAMES){
 assert.equal(game.start(id),true);assert.ok(game.root.children.length>0);assert.ok(last.title);for(let n=0;n<100;n++)game.update(.04,{x:.5,y:.5});game.action();assert.ok(Number.isFinite(game.score));game.clear();assert.equal(scene.children.length,before);assert.equal(game.id,null)
}
game.start('hoop3d');game.aim=game.aimY=0;game.action();for(let i=0;i<45;i++)game.update(.04,{x:.5,y:.5});assert.equal(game.score,3);game.clear();
game.start('bowling3d');game.aim=0;game.action();for(let i=0;i<100;i++)game.update(.04,{x:.5,y:.5});assert.ok(game.score>0);game.clear();
game.start('mystery');for(const i of [1,3,0,2]){game.aim=i/1.5-1;game.cooldown=0;game.action()}assert.equal(game.score,100);assert.ok(game.done);game.clear();
console.log('PASS: eight 3D game scenes, update/action/disposal, basket, bowling and escape scoring');
assert.equal(jarvisCommand('Hey Jarvis open mountain lodge').query,'mountain');
assert.equal(jarvisCommand('hey jervis play neon drift').query,'neon');
assert.equal(jarvisCommand('search wikipedia for Saturn',0,Date.now(),true).command,'wikiSearch');
assert.equal(jarvisCommand('close window',0,Date.now(),true).command,'close');
assert.equal(jarvisCommand('close window').command,null);
assert.equal(jarvisCommand('Hey Jarvis pause game').command,'pauseGame');
assert.equal(jarvisCommand('Hey Jarvis automatic graphics').command,'qualityAuto');
console.log('PASS: expanded Jarvis aliases, typed and wake-required commands');
assert.equal(youtubeId('https://youtu.be/aqz-KE-bpKQ'),'aqz-KE-bpKQ');
assert.equal(youtubeId('https://evil.example/watch?v=aqz-KE-bpKQ'),null);
assert.equal(safeHTTPS('javascript:alert(1)'),null);
assert.equal(safeHTTPS('https://user:pass@example.org/video.mp4'),null);
assert.equal(peerTubeAPI('https://tube.example/w/abcdefgh'),'https://tube.example/api/v1/videos/abcdefgh');
assert.equal(peerTubeAPI('https://tube.example/'),null);
const fixture={name:'Example',files:[{fileUrl:'https://tube.example/a.mp4',resolution:{id:360}},{fileUrl:'https://tube.example/b.mp4',resolution:{id:720}}]};
assert.equal(choosePeerTubeSource(fixture).url,'https://tube.example/b.mp4');
assert.equal((await resolvePeerTube('https://tube.example/w/abcdefgh',async()=>({ok:true,json:async()=>fixture}))).title,'Example');
const results=await wikiSearch('Saturn',async url=>{assert.ok(url.includes('origin=*'));return {ok:true,json:async()=>({query:{pages:[{index:2,title:'Second',extract:'Text'},{index:1,title:'Saturn',extract:'Planet'}]}})}});
assert.equal(results[0].title,'Saturn');assert.ok(textPages('a '.repeat(500)).length>1);
console.log('PASS: secure media URL parsing, PeerTube source selection, Wikipedia API and reader pagination (mock responses)');
const {searchPeerTube}=await import('../media-sources.js');
const found=await searchPeerTube('https://tube.example','nature',async url=>{assert.ok(url.includes('/api/v1/search/videos'));return {ok:true,json:async()=>({data:[{name:'Nature',uuid:'abcd1234',nsfw:false},{name:'Adult',uuid:'abcd5678',nsfw:true}]})}});assert.equal(found.length,1);assert.ok(found[0].url.endsWith('/abcd1234'));
console.log('PASS: instance-specific PeerTube public video search and result filtering');
const {setupJarvis}=await import('../voice.js');
let rec,commands=[],states=[];
globalThis.window={SpeechRecognition:class{constructor(){rec=this}start(){this.onstart()}abort(){}}};
globalThis.document={hidden:false,addEventListener(){}};
const assistant=setupJarvis((c,v)=>commands.push([c,v]),(enabled,msg)=>states.push({enabled,msg}));
assistant.start(true);assert.equal(assistant.listening,true);
rec.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'calibrate'}}]});assert.deepEqual(commands[0],['calibrate',undefined]);assert.equal(assistant.enabled,false);
assistant.start(false);rec.onerror({error:'not-allowed'});assert.equal(assistant.enabled,false);
assert.ok(states.at(-1).msg.includes('permission blocked'));assistant.command('play neon drift');assert.deepEqual(commands.at(-1),['gameStart','neon']);
console.log('PASS: one-command completion, blocked mic recovery state and typed fallback with simulated recognition');

// Project scene coordinates to both narrow and wide phone eyes before aiming.
for(const aspect of [.95,1.22]){
 cam.aspect=aspect;cam.rotation.y=.46;cam.updateMatrixWorld();cam.updateProjectionMatrix();
 const pointer=p=>{game.root.updateMatrixWorld();const v=p.clone().applyMatrix4(game.root.matrixWorld).project(cam);return {x:(1+v.x)/2,y:(1-v.y)/2}};
 game.start('hoop3d');game.aimFromCamera(pointer(game.hoop.position));assert.equal(game.aim,0);assert.equal(game.aimY,0);
 game.action();for(let i=0;i<50;i++)game.update(.04);assert.equal(game.score,3);
 game.start('mystery');
 for(const i of [1,3,0,2]){
   game.aimFromCamera(pointer(game.crystals[i].position));assert.equal(game.focus,i);
   game.cooldown=0;game.action();
 }
 assert.ok(game.done);assert.equal(game.score,100);
 game.start('bowling3d');game.aimFromCamera(pointer(new T.Vector3(0,-1190,-9000)));game.action();
 for(let i=0;i<80;i++)game.update(.04);assert.equal(game.score,100);assert.equal(game.round,2);
 game.start('hockey3d');game.puck.position.set(980,-1060,-5650);game.vz=-1400;game.update(.03);
 assert.ok(game.vz>0);assert.equal(game.score,0);game.puck.position.set(0,-1060,-5650);game.vz=-1200;game.update(.03);assert.equal(game.score,1);
 game.clear();
}
console.log('PASS: projected aim across different eye sizes, crystal selection, strike and hockey rails/goals');
