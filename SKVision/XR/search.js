// Search only returns references. Playback always uses the original provider.
import {safeHTTPS,youtubeId} from './media-sources.js?v=6.4.0';

const storageKey='skv-personal-youtube-key';
export function getKey(){
  try{return localStorage.getItem(storageKey)||''}catch{return ''}
}
export function saveKey(key){
  if(key)localStorage.setItem(storageKey,key.trim());
  else localStorage.removeItem(storageKey);
}
export function normalAddress(value){
  return String(value).trim().replace(/\s+dot\s+/gi,'.').replace(/\s+slash\s+/gi,'/');
}
const sites={
  'youtube':'youtube.com','wikipedia':'en.wikipedia.org','github':'github.com',
  'bbc':'www.bbc.co.uk','bbc news':'www.bbc.co.uk/news','google':'www.google.com',
  'amazon':'www.amazon.co.uk','netflix':'www.netflix.com','spotify':'open.spotify.com',
  'reddit':'www.reddit.com','apple':'www.apple.com','nasa':'www.nasa.gov',
  'internet archive':'archive.org','archive':'archive.org','brave':'search.brave.com',
  'openstreetmap':'www.openstreetmap.org','maps':'www.openstreetmap.org',
  'imdb':'www.imdb.com','ted':'www.ted.com','vimeo':'vimeo.com','bing':'www.bing.com'
};
export function shortcuts(q){
  const name=q.trim().toLowerCase();
  if(!Object.prototype.hasOwnProperty.call(sites,name))return [];
  return [{title:q,url:'https://'+sites[name],detail:'Site shortcut'}];
}
const plain=value=>Array.isArray(value)?value.map(v=>typeof v==='string'?v:v?.value||v?.text||'').join(''):String(value||'');
export function webResults(data,onlyVideo=false){
  if(!Array.isArray(data?.results))throw Error('Search returned no readable list.');
  const hits=[],seen=new Set();
  for(const row of data.results){
    const u=safeHTTPS(row?.url||row?.link);
    if(!u)continue;
    const id=youtubeId(u.href);
    if(onlyVideo&&!id)continue;
    const url=id?'https://www.youtube.com/watch?v='+id:u.href;
    if(seen.has(url))continue;
    seen.add(url);
    hits.push({url,title:plain(row.title).trim()||u.hostname,detail:u.hostname});
  }
  return hits;
}
export async function searchTitles({term,mode,key='',token='',signal},request=fetch){
  const q=term.trim().slice(0,180);
  if(!q)throw Error('Enter a search.');
  const yt=mode==='youtube';
  if(yt&&key){
    const params=new URLSearchParams({part:'snippet',type:'video',q,videoEmbeddable:'true',
      videoSyndicated:'true',maxResults:'12',safeSearch:'moderate',key});
    if(token)params.set('pageToken',token);
    const r=await request('https://www.googleapis.com/youtube/v3/search?'+params,
      {signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin',cache:'no-store'});
    const data=await r.json();
    if(!r.ok||data?.error){
      const reason=data?.error?.errors?.[0]?.reason||'';
      throw Error(/quota|limit/i.test(reason)||r.status===429?'YouTube search limit reached. Try again later.':
        'Check the YouTube key, API access and allowed website in Search setup.');
    }
    const hits=[];
    for(const row of data.items||[]){
      const id=row?.id?.videoId;
      if(typeof id!=='string'||!/^[-_a-zA-Z0-9]{11}$/.test(id)||!row.snippet?.title)continue;
      const img=safeHTTPS(row.snippet.thumbnails?.default?.url);
      hits.push({title:row.snippet.title,detail:row.snippet.channelTitle||'YouTube',
        image:img?.hostname==='i.ytimg.com'?img.href:null,url:'https://www.youtube.com/watch?v='+id});
    }
    return {hits,provider:'YouTube',next:data.nextPageToken||''};
  }
  // Public web index. Only actual links to individual videos can become video results.
  const params=new URLSearchParams({q:yt?q+' youtube':q});
  const r=await request('https://api.mwmbl.org/api/v2/search/?'+params,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Web index unavailable. Try again later or enter a domain.');
  return {hits:webResults(await r.json(),yt),provider:yt?'Mwmbl · video links':'Mwmbl',next:''};
}
