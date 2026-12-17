// All name and address decisions happen here, before making a search request.
import {routeSource,safeHTTPS,asAddress} from './media-sources.js?v=6.4.0';
import {normalAddress} from './search.js?v=6.4.0';

const isYouTube=host=>/^(?:(?:www|m|music)\.)?youtube\.com$/.test(host);
export function resolveInput(value,mode='web'){
  const term=String(value||'').trim();
  if(!term)throw Error('Enter a title, site or address.');
  if(mode==='video'||mode==='id')return routeSource(term,mode==='id'?'youtube':'video');
  const address=mode==='web'?normalAddress(term):term;
  const url=safeHTTPS(asAddress(address));
  if(mode==='web'&&/^youtube\/?$/i.test(term))return {kind:'type',mode:'youtube'};
  if(url&&isYouTube(url.hostname)){
    if(url.pathname==='/'&&!url.searchParams.has('v'))return {kind:'type',mode:'youtube'};
    if(url.pathname==='/results'){
      const q=url.searchParams.get('search_query')?.trim();
      return q?{kind:'find',mode:'youtube',term:q}:{kind:'type',mode:'youtube'};
    }
  }
  // A title like "Dr. No", "Dune: Part Two" or "Travel.com" remains a title.
  if(mode==='youtube'&&(!url||!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(url.hostname))){
    if(/^[a-z][\w+.-]*:\/\/|^(?:javascript|data|file|blob):|^\/\//i.test(term))throw Error('Use a YouTube link or a video title.');
    return {kind:'find',mode,term};
  }
  if(!url&&mode==='web'&&/^[^:/]+:\s+.+/.test(term)&&!/^\s*(?:javascript|data|file|blob|https?):/i.test(term))
    return {kind:'find',mode,term};
  const item=routeSource(address);
  if(item.kind==='search')return {kind:'find',mode,term};
  return item;
}

// Only explicit saves persist. Drop arbitrary URL query parameters and anchors
// so private signed URLs and playback tokens never silently become bookmarks.
const storageName='skv-saved-v1';
export function bookmark(item,title){
  if(!item?.url||!['site','youtube'].includes(item.kind))return null;
  const u=safeHTTPS(item.url);if(!u)return null;
  if(item.kind==='youtube'){
    const parsed=routeSource(u.href);if(parsed.kind!=='youtube')return null;
    return {url:'https://www.youtube.com/watch?v='+parsed.id,title:String(title||'YouTube · '+parsed.id).slice(0,145),detail:'YouTube'};
  }
  if(u.search||u.hash)return null;
  return {url:u.href,title:String(title||u.hostname+u.pathname).slice(0,145),detail:u.hostname};
}
export function saved(){
  try{
    const rows=JSON.parse(localStorage.getItem(storageName)||'[]');
    if(!Array.isArray(rows))return [];
    return rows.slice(0,60).flatMap(row=>{
      try{
        const item=bookmark(routeSource(row.url),row.title);
        return item?[item]:[];
      }catch{return []}
    });
  }catch{return []}
}
export function toggleSaved(entry){
  const list=saved(),already=list.some(x=>x.url===entry.url);
  if(!already&&list.length>=60)throw Error('Saved is full. Remove an item first.');
  localStorage.setItem(storageName,JSON.stringify(already?list.filter(x=>x.url!==entry.url):[entry,...list]));
  return !already;
}

// Top-level phone navigation. Called only after an explicit original-site choice.
export function originalURL(value,mode){
  const item=resolveInput(value,mode);
  if(item.kind==='type')return 'https://www.youtube.com/';
  if(item.kind==='find'){
    const prefix=item.mode==='youtube'?'https://www.youtube.com/results?search_query=':'https://search.brave.com/search?q=';
    return prefix+encodeURIComponent(item.term);
  }
  return item.url;
}
