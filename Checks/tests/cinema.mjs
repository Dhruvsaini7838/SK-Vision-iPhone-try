import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {routeSource,embedURL,fitMovie} from '../media-sources.js';
import {jarvisCommand} from '../voice.js';
const id='aqz-KE-bpKQ';
for(const address of ['youtu.be/'+id,'https://m.youtube.com/watch?v='+id,'youtube.com/live/'+id,'www.youtube.com/shorts/'+id,'music.youtube.com/watch?v='+id,'https://www.youtube-nocookie.com/embed/'+id]){
 const result=routeSource(address);
 assert.equal(result.kind,'youtube',address);
 assert.equal(result.id,id);
}
const timed=routeSource('https://youtu.be/'+id+'?t=1h2m3s&si=private');
const embed=new URL(embedURL(timed,'https://demo.example'));
assert.equal(embed.origin,'https://www.youtube.com');
assert.equal(embed.searchParams.get('start'),'3723');
assert.equal(embed.searchParams.get('origin'),'https://demo.example');
assert.equal(embed.searchParams.get('playsinline'),'1');
assert.equal(embed.searchParams.has('si'),false);
assert.equal(routeSource('youtube.com/results?search_query=test').kind,'external');
assert.equal(routeSource('https://youtube.com.fakesite.example/watch?v='+id).kind,'site');
for(const value of ['javascript:alert(1)','ftp://example.org','data:text/html,abc','http://example.org','https://a:b@example.com/','//example.com',''])assert.throws(()=>routeSource(value));
assert.equal(routeSource('drum solos','youtube').url,'https://www.youtube.com/results?search_query=drum%20solos');
assert.equal(routeSource('drum solos').kind,'search');
assert.equal(routeSource('media.example/test.MP4?signature=abc').kind,'video');
assert.equal(routeSource('https://media.example/ch.m3u8').kind,'video');
assert.equal(routeSource('media.example/stream','video').kind,'video');
assert.equal(routeSource('media.example/stream').kind,'site');
for(const [w,h,vw,vh] of [[844,327,1920,1080],[740,290,480,720],[1920,800,2048,1024]]){
 for(const zoom of [.7,.85,1]){
  const box=fitMovie(w,h,vw,vh,zoom);
  assert.ok(Math.abs(box.x+box.w/2-w/4)<.001);
  assert.ok(Math.abs(box.y+box.h/2-h/2)<.001);
  assert.ok(box.w<=w/2&&box.h<=h+.001);
  assert.ok(Math.abs(box.w/box.h-vw/vh)<.001);
 }
}
console.log('PASS: phone routing, case-sensitive YouTube IDs and time, safe schemes, stream detection and eye alignment');
for(const [phrase,cmd] of [['both eyes','bothEyes'],['single view','singleView'],['skip forward','ahead'],['skip back','back'],['open phone cinema','phoneCinema']]){
 assert.equal(jarvisCommand('Hey Jarvis '+phrase).command,cmd);
 assert.equal(jarvisCommand(phrase).command,null);
}
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const app=await read('app.js'),head=await read('headset.js'),sw=await read('sw.js');
const calibration=s=>s.match(/\.\/calibration\.js\?v=[0-9.]+/)[0];
assert.equal(calibration(app),calibration(head));
const assets=[...sw.match(/const BASE=\[(.+)\];/)[1].matchAll(/['"](.+?)['"]/g)].map(m=>m[1]);
for(const a of assets)await access(new URL('../'+a.split('?')[0],import.meta.url));
for(const a of [calibration(app),'./phone-cinema.js?v=6.4.0','./cinema.html','./cinema.css?v=6.4.0','./safari.html','./browser-video.js'])assert.ok(assets.includes(a),a);
assert.doesNotMatch(await read('browser-video.js'),/fetch\(|XMLHttpRequest|toDataURL|getImageData|localStorage|\.contentWindow/);
console.log('PASS: cinema voice aliases, matching calibration import, offline asset inventory and local helper checks');
