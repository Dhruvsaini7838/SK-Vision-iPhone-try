// Shared approved, single-receiver WebRTC sender for cast and local desktop browser.
export function sender({kind,onCommand,onPair,onExit,state}){
  let code=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');
  document.querySelector('#code').textContent=code;
  const peer=new Peer('skvxr-'+code,{config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
  let pending=null,connection=null,call=null,stream=null,shareTimer=0;
  const approve=document.querySelector('#approve'),reject=document.querySelector('#reject');
  const setPending=c=>{pending=c;approve.disabled=reject.disabled=!c};
  function send(type,data={}){if(connection?.open)connection.send({type,...data})}
  function share(s){stream=s;clearTimeout(shareTimer);if(!connection?.open||!stream)return;call?.close();const target=connection,source=stream;shareTimer=setTimeout(()=>{if(connection===target&&target.open&&stream===source)call=peer.call(target.peer,source)},300)}
  peer.on('open',()=>state('Ready. Enter the pairing code on your phone.'));
  peer.on('error',e=>state('Connection error: '+e.type));
  peer.on('connection',c=>{
    if(connection||pending){c.on('open',()=>c.close());return}
    c.on('data',d=>{if(d?.type==='hello'&&d.version===1&&!connection&&!pending){setPending(c);state('A phone is requesting access. Approve only your own device.')}else if(c===connection&&kind==='browser')onCommand(d,send)});
    c.on('close',()=>{if(c===pending)setPending(null);if(c===connection){connection=null;call?.close();call=null;state('Phone disconnected. Reload for a new pairing code.');onExit?.()}});
  });
  approve.onclick=()=>{if(!pending)return;connection=pending;setPending(null);send('approved',{kind});state('Phone approved.');onPair?.(send);if(stream)share(stream)};
  reject.onclick=()=>{pending?.close();setPending(null);state('Request declined.')};
  document.querySelector('#disconnect').onclick=()=>{stream?.getTracks().forEach(t=>t.stop());connection?.close();pending?.close();peer.destroy();onExit?.();state('Disconnected. Reload to create a new code.')};
  window.addEventListener('pagehide',()=>{stream?.getTracks().forEach(t=>t.stop());peer.destroy();onExit?.()});
  return {share,send};
}
