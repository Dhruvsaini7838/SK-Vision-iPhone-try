import {getKey,saveKey,searchTitles} from './search.js?v=6.4.0';
const $=selector=>document.querySelector(selector);
$('#origin').textContent=location.origin+'/*';
const state=$('#state'),input=$('#key');
state.textContent=getKey()?'Key saved on this browser.':'Using the public web index.';
$('form').onsubmit=async event=>{
  event.preventDefault();
  const key=input.value.trim();
  if(!key)return;
  const signaler=new AbortController();
  const timer=setTimeout(()=>signaler.abort(),12000);
  $('#save').disabled=$('#forget').disabled=true;
  state.textContent='Checking YouTube…';
  try{
    await searchTitles({mode:'youtube',term:'nature',key,signal:signaler.signal});
    try{
      saveKey(key);input.value='';
      state.textContent='YouTube connected. Open SK Vision and choose YouTube.';
    }catch{state.textContent='The key works but browser storage is unavailable.'}
  }catch(e){
    state.textContent=e instanceof TypeError||signaler.signal.aborted?'Could not contact Google. Check your network and retry.':e.message;
  }finally{
    clearTimeout(timer);$('#save').disabled=$('#forget').disabled=false;
  }
};
$('#forget').onclick=()=>{
  input.value='';
  try{saveKey('');state.textContent='Key removed. Using the public web index.'}
  catch{state.textContent='Cannot access browser storage. Clear this site’s data to remove the key.'}
};
