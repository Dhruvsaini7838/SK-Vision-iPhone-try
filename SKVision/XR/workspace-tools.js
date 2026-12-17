export function button(action,caption,attrs={}){
  const el=document.createElement('button'); el.dataset.act=action;el.textContent=caption;
  Object.assign(el.dataset,attrs);return el;
}
const engines={Wikipedia:'https://en.m.wikipedia.org/w/index.php?search=',Google:'https://www.google.com/search?q=',Brave:'https://search.brave.com/search?q=',Bing:'https://www.bing.com/search?q=',DuckDuckGo:'https://duckduckgo.com/?q='};
const home='https://en.m.wikipedia.org/wiki/Main_Page';
export function setupBrowser(panel,acts,front,edit,toast){
  const root=panel.element, frame=root.querySelector('.wf'), link=root.querySelector('.wOpen');
  link.textContent='Open externally';link.dataset.act='externalPage';
  const bar=root.querySelector('.wbar');
  const address=document.createElement('input');address.type='text';address.inputMode='url';address.placeholder='Website or search';address.setAttribute('aria-label','Address');
  const bookmarks=document.createElement('div');bookmarks.className='wlinks';
  bar.prepend(address);bar.append(button('address','Type address'),button('navigate','Go'),button('wForward','Forward'),button('wHome','Home'),button('engine','Wikipedia'),button('bookmark','Bookmark'),button('newTab','New tab'),button('nextTab','Tab 1/1'),button('closeTab','Close tab'));
  root.append(bookmarks);
  let saved=[];try{saved=JSON.parse(localStorage.getItem('skv-bookmarks'))||[]}catch{}
  const tabs=[{history:[],index:-1}];let active=0,engine='Wikipedia';
  const tab=()=>tabs[active],url=()=>tab().history[tab().index]||'';
  function sync(){
    const u=url()||home; frame.src=u;link.href=u;address.value=u;
    bar.querySelector('[data-act=nextTab]').textContent='Tab '+(active+1)+'/'+tabs.length;
    root.dispatchEvent(new Event('surfacechange'));
  }
  function open(input,reveal=true){
    let u=String(input).trim();if(!u)return;
    if(/^[a-z][\w+.-]*:/i.test(u)&&!/^https?:\/\//i.test(u))return toast('Enter an HTTP or HTTPS address');
    if(!/^https?:\/\//i.test(u))u=/^[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(u)&&! /\s/.test(u)?'https://'+u:engines[engine]+encodeURIComponent(u);
    try{u=new URL(u).href}catch{return toast('Check the address')}
    const t=tab();t.history.splice(t.index+1);t.history.push(u);t.index++;sync();if(reveal)front(panel);
  }
  function showBookmarks(){
    bookmarks.replaceChildren();
    if(!Array.isArray(saved))saved=[];
    for(const u of saved){try{const v=new URL(u);if(/^https?:$/.test(v.protocol))bookmarks.append(button('wGo','★ '+v.hostname,{u:v.href}));}catch{}}
  }
  function step(delta){const t=tab(),i=t.index+delta;if(i>=0&&i<t.history.length){t.index=i;sync()}else toast('End of tab history')}
  address.addEventListener('keydown',e=>{if(e.key==='Enter')open(address.value)});
  Object.assign(acts,{
    address:()=>edit(address,()=>open(address.value),'Website or search'),navigate:()=>open(address.value),
    externalPage:el=>{if(!el.href)return;window.open(el.href,'_blank','noopener,noreferrer')},
    wBack:()=>step(-1),wForward:()=>step(1),wReload:sync,wHome:()=>open(home),
    engine:el=>{const keys=Object.keys(engines);engine=keys[(keys.indexOf(engine)+1)%keys.length];el.textContent=engine},
    bookmark:()=>{const u=url();if(!u)return;saved=saved.includes(u)?saved.filter(b=>b!==u):[...saved,u];try{localStorage.setItem('skv-bookmarks',JSON.stringify(saved))}catch{}showBookmarks()},
    newTab:()=>{tabs.push({history:[],index:-1});active=tabs.length-1;open(home)},
    nextTab:()=>{active=(active+1)%tabs.length;sync()},
    closeTab:()=>{if(tabs.length===1){panel.element.hidden=true;return}tabs.splice(active,1);active=Math.min(active,tabs.length-1);sync()},
    webHere:()=>{if(!url())open(home);else front(panel)}
  });showBookmarks();return {open,url,address};
}

export function setupKeyboard(panel,acts,front,isVR,onText){
  const root=panel.element, output=root.querySelector('.kout');
  const buffer=document.createElement('input');Object.assign(buffer,{type:'text',placeholder:'Website, YouTube link or stock symbol',autocomplete:'off'});output.replaceChildren(buffer);
  let target=buffer,submit=null,shift=false,caps=false,symbols=false;
  const normal=['1234567890','qwertyuiop','asdfghjkl','zxcvbnm'], special=['!@#$%^&*()','[]{}<>-=+_',':;"\'~`|\\','.,?/#&%'];
  const rows=Array.from(root.querySelectorAll('.krow')).slice(0,4);
  function sync(){
    buffer.value=target.value;
    root.dataset.preview=(target.value.slice(0,target.selectionStart??target.value.length)+'▏'+target.value.slice(target.selectionEnd??target.value.length)).slice(-72);
    onText(target.value);
  }
  function keys(){
    rows.forEach((row,i)=>{
      const chars=Array.from((symbols?special:normal)[i]);
      row.replaceChildren(...chars.map(c=>{const k=shift!==caps?c.toUpperCase():c;const b=button('key',k,{k});b.className='key';return b}));
    });
    for(const [act,flag] of [['shift',shift],['caps',caps],['symbols',symbols]])root.querySelector('[data-act='+act+']').classList.toggle('sel',flag);
  }
  const tools=document.createElement('div');tools.className='krow';
  for(const [a,l] of [['shift','Shift'],['caps','Caps'],['symbols','Symbols'],['leftKey','←'],['rightKey','→'],['upKey','↑'],['downKey','↓'],['deleteKey','Delete'],['enterKey','Enter']])tools.append(button(a,l));
  root.insertBefore(tools,rows[0]);keys();
  function replace(value,kind){
    let a=target.selectionStart??target.value.length,b=target.selectionEnd??a;
    if(kind==='back'&&a===b)a=Math.max(0,a-1);
    if(kind==='delete'&&a===b)b=Math.min(target.value.length,b+1);
    if(target.maxLength>=0 && target.value.length-(b-a)+value.length>target.maxLength)return;
    target.setRangeText(value,a,b,'end');target.dispatchEvent(new Event('input',{bubbles:true}));sync();
  }
  function move(by){const i=Math.max(0,Math.min(target.value.length,(by<0?target.selectionStart:target.selectionEnd)+by));target.setSelectionRange(i,i);sync()}
  function edge(end){const i=end?target.value.length:0;target.setSelectionRange(i,i);sync()}
  const genericGo=acts.kGo;
  function enter(){if(submit){const action=submit;submit=null;panel.element.hidden=true;action()}else genericGo()}
  buffer.oninput=()=>{if(target!==buffer){target.value=buffer.value;target.setSelectionRange(buffer.selectionStart,buffer.selectionEnd)}sync()};
  buffer.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();enter()}});
  function edit(field=buffer,action=null,caption='Website, YouTube link or stock symbol'){
    target=field;submit=action;buffer.placeholder=caption;
    target.setSelectionRange(target.value.length,target.value.length);sync();front(panel,-.12);
  }
  Object.assign(acts,{kGo:enter,kb:()=>edit(),key:el=>{replace(el.dataset.k);if(shift){shift=false;keys()}},bksp:()=>replace('','back'),deleteKey:()=>replace('','delete'),
    leftKey:()=>move(-1),rightKey:()=>move(1),upKey:()=>edge(false),downKey:()=>edge(true),enterKey:enter,shift:()=>{shift=!shift;keys()},caps:()=>{caps=!caps;keys()},symbols:()=>{symbols=!symbols;keys()},
    kClear:()=>{target.value='';target.dispatchEvent(new Event('input',{bubbles:true}));sync()}
  });
  document.addEventListener('keydown',e=>{
    if(!isVR()||panel.element.hidden||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea'))return;
    if(e.key==='Enter')enter();else if(e.key==='Backspace')replace('','back');else if(e.key==='Delete')replace('','delete');else if(e.key==='ArrowLeft')move(-1);else if(e.key==='ArrowRight')move(1);else if(e.key==='ArrowUp'||e.key==='Home')edge(false);else if(e.key==='ArrowDown'||e.key==='End')edge(true);else if(e.key.length===1)replace(e.key);else return;
    e.preventDefault();
  });
  return edit;
}
