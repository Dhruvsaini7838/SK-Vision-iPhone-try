// Network sources use documented public APIs. No scraping or protected-video extraction.
export function safeHTTPS(value){try{const u=new URL(String(value).trim());return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}}
export function youtubeId(value){const s=String(value||'').trim();if(/^[\w-]{11}$/.test(s))return s;const u=safeHTTPS(asAddress(s));if(!u)return null;const h=u.hostname.toLowerCase().replace(/^www\./,'');if(!['youtube.com','m.youtube.com','music.youtube.com','youtu.be','youtube-nocookie.com'].includes(h))return null;const id=h==='youtu.be'?u.pathname.split('/')[1]:u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1];return /^[\w-]{11}$/.test(id||'')?id:null}
export function peerTubeAPI(value){const u=safeHTTPS(value);if(!u)return null;const id=u.pathname.match(/^\/(?:w|videos\/(?:watch|embed))\/([a-zA-Z0-9_-]{5,64})\/?$/)?.[1];return id?u.origin+'/api/v1/videos/'+encodeURIComponent(id):null}
export function choosePeerTubeSource(data,base){const files=[...(data?.files||[]),...(data?.streamingPlaylists||[]).flatMap(p=>p.files||[])];const candidates=files.filter(f=>safeHTTPS(f.fileUrl)&&/\.mp4(?:$|\?)/i.test(f.fileUrl));candidates.sort((a,b)=>Math.abs((a.resolution?.id||720)-720)-Math.abs((b.resolution?.id||720)-720));if(candidates.length)return {url:candidates[0].fileUrl,title:String(data.name||'PeerTube video').slice(0,100)};const hls=data?.streamingPlaylists?.find(p=>safeHTTPS(p.playlistUrl));return hls?{url:hls.playlistUrl,title:String(data.name||'PeerTube video').slice(0,100),hls:true}:null}
export async function resolvePeerTube(value,fetcher=fetch){const endpoint=peerTubeAPI(value);if(!endpoint)throw Error('Enter a public PeerTube video link');const r=await fetcher(endpoint,{signal:AbortSignal.timeout?.(12000)});if(!r.ok)throw Error('PeerTube instance did not return the video');const v=choosePeerTubeSource(await r.json(),endpoint);if(!v)throw Error('No compatible public video stream found');return v}
export async function wikiSearch(value,fetcher=fetch){const q=String(value||'').trim().slice(0,200);if(!q)throw Error('Enter a topic');const p=new URLSearchParams({origin:'*',action:'query',generator:'search',gsrsearch:q,gsrlimit:'5',prop:'extracts',exintro:'1',explaintext:'1',exsentences:'15',format:'json',formatversion:'2'});const r=await fetcher('https://en.wikipedia.org/w/api.php?'+p,{signal:AbortSignal.timeout?.(12000)});if(!r.ok)throw Error('Wikipedia unavailable');const d=await r.json();return (d.query?.pages||[]).sort((a,b)=>a.index-b.index).map(a=>({title:String(a.title),text:String(a.extract||'No summary available.'),url:'https://en.wikipedia.org/wiki/'+encodeURIComponent(a.title.replaceAll(' ','_'))}))}
export function textPages(text,limit=58){let lines=[],line='';for(const word of String(text).split(/\s+/)){if((line+' '+word).trim().length>limit&&line){lines.push(line);line=word}else line=(line+' '+word).trim()}if(line)lines.push(line);const pages=[];for(let i=0;i<lines.length;i+=6)pages.push(lines.slice(i,i+6));return pages.length?pages:[['No text available']]}
export async function searchPeerTube(instance,query,fetcher=fetch){
 const u=safeHTTPS(instance);if(!u)throw Error('Enter a valid HTTPS PeerTube instance');
 const term=String(query||'').trim().slice(0,200);if(!term)throw Error('Enter a search term');
 const r=await fetcher(u.origin+'/api/v1/search/videos?'+new URLSearchParams({search:term,count:'6',nsfw:'false'}),{signal:AbortSignal.timeout?.(12000)});
 if(!r.ok)throw Error('Instance search unavailable. Choose another PeerTube instance.');
 const d=await r.json();return (d.data||[]).filter(v=>!v.nsfw).map(v=>({name:String(v.name||'Video').slice(0,80),url:peerTubeAPI(v.url)?v.url:(/^[\w-]{5,64}$/.test(v.uuid||'')?u.origin+'/videos/watch/'+v.uuid:'')})).filter(v=>v.url)
}

export function asAddress(raw) {
  const value = String(raw || '').trim();
  if (/^[^\s/:?#@]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value)) return 'https://' + value;
  return value;
}
function seconds(raw) {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(raw || '');
  return match ? Math.min(86400, (Number(match[1])||0)*3600 + (Number(match[2])||0)*60 + (Number(match[3])||0)) : 0;
}
// Parse once for the launcher, spatial keyboard, voice and standalone cinema.
export function routeSource(raw, mode = 'web') {
  const value = String(raw || '').trim();
  if (!value) throw Error('Paste a link or enter a search first.');
  const address = asAddress(value);
  const url = safeHTTPS(address);
  const id = (url || mode === 'youtube') && youtubeId(address);
  if (id) {
    const start = seconds(url?.searchParams.get('t') || url?.searchParams.get('start') || url?.hash.slice(3));
    return {kind:'youtube',id,start,url:'https://www.youtube.com/watch?v='+id+(start?'&t='+start+'s':'')};
  }
  if (url) {
    if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(url.hostname))
      return {kind:'external',url:url.href};
    const direct = mode === 'video' || /\.(mp4|m4v|webm|mov|m3u8|ogv)$/i.test(url.pathname);
    return {kind:direct?'video':'site',url:url.href};
  }
  if (/^[\w+.-]+:|^\/\/|@/.test(value) || mode === 'video') throw Error('Use an HTTPS link without a username or password.');
  return {kind:'search',url:(mode==='youtube'?'https://www.youtube.com/results?search_query=':'https://search.brave.com/search?q=')+encodeURIComponent(value)};
}
export function embedURL(source, origin) {
  const params = new URLSearchParams({playsinline:1,enablejsapi:1,origin});
  if (source.start) params.set('start',source.start);
  return 'https://www.youtube.com/embed/'+source.id+'?'+params;
}
export function fitMovie(width,height,vw,vh,scale=1) {
  const factor=Math.min(width*.48/vw,height/vh)*scale;
  const w=vw*factor,h=vh*factor;
  return {x:width/4-w/2,y:(height-h)/2,w,h};
}
