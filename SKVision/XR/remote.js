export function destinationURL(value,mode='web'){
  const s=String(value||'').trim();
  if(mode==='youtube'&&(!s||!/^https?:\/\//i.test(s)&&!/^([\w-]+\.)+(com|be)(\/|$)/i.test(s)))return s?'https://www.youtube.com/results?search_query='+encodeURIComponent(s):'https://www.youtube.com/';
  if(!s)return 'https://www.google.com/';
  if(/^[a-z][\w+.-]*:/i.test(s)&&!/^https?:\/\//i.test(s))return null;
  try{const u=new URL(/^https?:\/\//i.test(s)?s:/^[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(s)&&! /\s/.test(s)?'https://'+s:'https://www.google.com/search?q='+encodeURIComponent(s));return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}
}
export class RemoteReceiver {
  constructor(video,state){this.video=video;this.state=state;this.peer=null;this.conn=null;this.kind=null;this.call=null;this.url='';this.generation=0}
  get connected(){return !!this.conn?.open}
  get controlled(){return this.connected&&this.kind==='browser'}
  close(){this.generation++;this.conn?.close();this.call?.close();this.peer?.destroy();this.peer=this.conn=this.call=null;this.kind=null;this.video.pause();this.video.srcObject=null}
  connect(code){
    this.close();const token=this.generation;code=String(code).replace(/[\s-]/g,'').toLowerCase();
    if(!/^[a-f0-9]{16}$/.test(code)){this.state('Enter the 16-character pairing code from your computer');return}
    if(!window.Peer){this.state('Connection helper missing');return}
    this.state('Connecting. Approve the request on your computer.');
    const sender='skvxr-'+code;const peer=this.peer=new Peer({config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
    const live=()=>this.generation===token;
    peer.on('open',()=>{if(!live())return;const c=this.conn=peer.connect(sender,{reliable:true});c.on('open',()=>{if(live())c.send({type:'hello',version:1})});
      c.on('data',d=>{if(!live()||!d||typeof d!=='object')return;if(d.type==='approved'&&['browser','cast'].includes(d.kind)){this.kind=d.kind;this.state(d.kind==='browser'?'Browser connected. Enter an address or click the live page.':'Cast connected. Start sharing on your computer.')}if(d.type==='url'){this.url=String(d.url).slice(0,2000);this.state(this.url)}if(d.type==='status')this.state(String(d.text).slice(0,160))});
      c.on('close',()=>{if(live()){this.kind=null;this.video.pause();this.video.srcObject=null;this.state('Disconnected. Pair again.')}});c.on('error',()=>{if(live())this.state('Connection failed. Pair again.')});
    });
    peer.on('call',call=>{if(!live()||call.peer!==sender||!this.conn?.open||!this.kind){call.close();return}this.call=call;call.answer();call.on('stream',stream=>{if(!live()||this.call!==call)return;this.video.srcObject=stream;this.video.play().catch(()=>{});this.state((this.kind==='browser'?'Live browser':'Live cast')+(stream.getAudioTracks().length?' • Audio available; tap Sound':' • No audio track'))});call.on('close',()=>{if(live()&&this.call===call)this.state('Stream ended. Waiting for sender or pair again.')})});
    peer.on('error',e=>{if(live())this.state('Pairing error: '+e.type+'. Check the code and network.')});
    setTimeout(()=>{if(live()&&!this.kind)this.state('Waiting for approval. Check the desktop sender and network.')},15000)
  }
  send(type,payload={}){if(!this.controlled)return false;try{this.conn.send({type,...payload});return true}catch{return false}}
}
