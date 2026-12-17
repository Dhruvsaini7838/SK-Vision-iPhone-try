import {searchTitles,shortcuts,getKey} from './search.js?v=6.4.0';

function label(text){
  const escaped={'amp':'&','lt':'<','gt':'>','quot':'"','apos':"'",'#39':"'",'#x27':"'"};
  return String(text||'').replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g,(_,k)=>escaped[k]);
}
export function createResults(root,{onPick,onNew,onExit,onExternal,onRead,onSaved}){
  const view=document.createElement('section');
  view.className='sr-view';view.hidden=true;root.append(view);
  let state=null,controller=null,serial=0;
  const size=3;
  function cancel(){
    ++serial;controller?.abort();controller=null;
  }
  function clear(){cancel();view.hidden=true;view.textContent='';state=null}
  function hide(){view.hidden=true}
  function back(){if(state){view.hidden=false;render()}}
  function pick(n){
    if(!state||view.hidden||state.loading)return false;
    if(!Number.isInteger(n)||n<0||n>=size)return false;
    const item=state.rows[state.page*size+n];
    if(!item)return false;
    state.selected=state.page*size+n;onPick(item.url,state.dual,label(item.title));return true;
  }
  function step(delta){
    if(!state||view.hidden||state.loading)return false;
    const page=state.page+delta;
    if(page<0)return false;
    if(page*size>=state.rows.length){
      if(delta>0&&state.next){request(state.next);return true}
      return false;
    }
    state.page=page;render();return true;
  }
  function element(tag,cls,text){
    const el=document.createElement(tag);el.className=cls;
    if(text!=null)el.textContent=text;return el;
  }
  function render(){
    if(!state||view.hidden)return;
    const {term,mode,dual,rows,page,loading,note,next,provider}=state;
    view.textContent='';
    view.classList.toggle('sr-split',dual);
    for(let eye=0;eye<(dual?2:1);eye++){
      const panel=element('div','sr-eye');
      const top=element('div','sr-top'),list=element('div','sr-list'),bar=element('div','sr-actions');
      const button=(name,action,disabled=false)=>{
        const b=element('button','',name);b.type='button';b.disabled=disabled;b.onclick=action;return b;
      };
      const brand=element('span','sr-brand',provider);
      top.append(brand,element('strong','',term));
      if(!state.static)top.append(button('Edit',()=>onNew(mode,term)));
      top.append(button('Exit',onExit));
      if(loading)list.append(element('p','sr-note','Searching…'));
      else{
        rows.slice(page*size,page*size+size).forEach((hit,i)=>{
          const b=button('',()=>pick(i));b.className='sr-hit';
          const number=element('b','sr-number',i+1);
          b.append(number);
          if(hit.image){
            const image=element('img','');image.alt='';image.referrerPolicy='no-referrer';
            image.src=hit.image;image.onerror=()=>image.remove();b.append(image);
          }
          const copy=element('span','sr-copy');
          copy.append(element('strong','',label(hit.title)),element('small','',label(hit.detail)));
          b.append(copy);list.append(b);
        });
        if(!rows.length||note){
          list.append(element('p','sr-note',note||'No matches. Try a different search.'));
        }
      }
      if(state.static){
        bar.append(button('YouTube',()=>onNew('youtube')),button('Browser',()=>onNew('web')));
      }else{
        bar.append(button('New',()=>onNew(mode)),button('Saved',()=>onSaved(dual)));
      }
      if(rows.length>size||next){
        bar.append(button('Prev',()=>step(-1),loading||page===0),
          element('span','sr-counter',String(page+1)),button('Next',()=>step(1),loading||(!next&&(page+1)*size>=rows.length)));
      }
      if(!loading&&!rows.length&&!state.static&&!state.invalid){
        bar.append(button('Retry',()=>request('')));
        
      }
      if(!state.static&&!loading&&(!dual||!rows.length)){
        const b=button('Original',()=>{try{onExternal(term,mode)}catch{onNew(mode,term)}});
        b.title='Leave VR and open on phone';bar.append(b);
      }
      panel.append(top,list,bar);view.append(panel);
    }
  }
  async function request(token=''){
    cancel();
    const id=serial,s=state;
    const key=s.mode==='youtube'?getKey():'';
    const local=s.mode==='web'?shortcuts(s.term):[];
    const abort=new AbortController();controller=abort;
    const timeout=setTimeout(()=>abort.abort(),10000);
    s.loading=true;s.note='';render();
    try{
      const data=await searchTitles({...s,token,key,signal:abort.signal});
      if(id!==serial)return;
      const previous=token?s.rows:local;
      const urls=new Set(previous.map(row=>new URL(row.url).href));
      const hits=data.hits.filter(row=>!urls.has(new URL(row.url).href));
      if(token&&hits.length)s.page=Math.floor(previous.length/size);
      s.rows=[...previous,...hits];s.provider=data.provider;s.next=data.next;
      if(!token&&s.first&&s.rows.length&&s.mode==='youtube'&&key){
        s.loading=false;pick(0);return;
      }
      if(!s.rows.length&&s.mode==='youtube')s.note=key?'No matching videos available for embedding. Try a shorter title.':'No video links found. For full title search, enable YouTube in Search setup once.';
      if(!s.rows.length&&s.mode==='web')s.note='No sites found. Try a domain such as example.org.';
    }catch(e){
      if(id!==serial)return;
      if(!token)s.rows=local;
      s.note=abort.signal.aborted?'Search timed out. Retry.':
        e instanceof TypeError?'Search service unreachable. Check your connection.':e.message;
      if(!key&&s.mode==='youtube')s.note+=' For YouTube title search, open Search setup.';
    }finally{
      clearTimeout(timeout);
      if(id===serial){s.loading=false;controller=null;render()}
    }
  }
  function search(term,mode,dual,first=false){
    clear();state={term,mode,dual,first,page:0,rows:[],next:'',provider:mode==='youtube'&&getKey()?'YouTube':'Mwmbl'};
    view.hidden=false;return request();
  }
  function showList(rows,dual,page=0){
    clear();state={term:'Saved',provider:'On this device',static:true,mode:'web',dual,rows,
      page:Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1)),note:rows.length?'':'Select Save on a video or website to find it here.'};
    view.hidden=false;render();
  }
  function message(term,mode,dual,note){
    clear();state={term,mode,dual,page:0,rows:[],note,invalid:true,provider:mode==='youtube'?'YouTube':'Browser',static:false};
    view.hidden=false;render();
  }
  function advance(){
    if(!state||!view.hidden||state.selected==null||state.selected+1>=state.rows.length)return false;
    const n=state.selected+1;state.page=Math.floor(n/size);view.hidden=false;return pick(n%size);
  }
  function command(id,arg){
    if(view.hidden||!state)return false;
    if(id==='result')return pick(Number(arg)-1);
    if(id==='nextPage'||id==='prevPage')return step(id==='nextPage'?1:-1);
    if(id==='editSearch'&&!state.static){onNew(state.mode,state.term);return true}
    if(id==='newSearch'){onNew(state.mode);return true}
    return false;
  }
  return {search,clear,hide,back,command,showList,message,advance,
    get list(){return !!state?.static},get page(){return state?.page||0},
    get canAdvance(){return state?.selected!=null&&state.selected+1<state.rows.length},
    get term(){return state?.term},get exists(){return !!state},get visible(){return !view.hidden},
    get mode(){return state?.mode},get dual(){return !view.hidden&&state?.dual}};
}
