// Fetch public Pupster text only. Never execute a remote script or send chats.
import {StoreError} from './store.mjs';
const hosts=new Set(['pupster.co.nz','www.pupster.co.nz']);
export function checkWebsite(value){
  let url;try{url=new URL(value||'https://pupster.co.nz/services');}catch{throw new StoreError('Enter a full Pupster website link.');}
  if(url.protocol!=='https:'||!hosts.has(url.hostname)||url.username||url.password||url.port||url.search)throw new StoreError('Use a public https page on pupster.co.nz, without a query string.');
  url.hash='';return url;
}
async function fetchText(url,fetcher){
  for(let n=0;n<4;n++){
    const response=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'Pupster-Sprocket-Knowledge/1.0','Accept':'text/html,application/javascript,text/javascript'}});
    if(response.status>=300&&response.status<400){url=checkWebsite(new URL(response.headers.get('location'),url).href);continue;}
    if(!response.ok)throw new StoreError('The website could not be read just now. The existing knowledge is unchanged.',502);
    const chunks=[];let bytes=0;
    for await(const chunk of response.body){bytes+=chunk.length;if(bytes>3*1024*1024)throw new StoreError('That website page is too large to import.');chunks.push(chunk);}
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new StoreError('The website redirected too many times.');
}
function entities(s){return s.replace(/&(?:amp|quot|apos|lt|gt|nbsp);/g,x=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '})[x]).replace(/&#(\d+);/g,(_,n)=>{const c=Number(n);return c>0&&c<=0x10ffff?String.fromCodePoint(c):'';});}
export function htmlText(s){return entities(s.replace(/<(script|style|nav|footer|head)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')).trim();}
function literal(s){
  if(s.includes('${'))return null;
  if(s[0]==='"'){try{return JSON.parse(s);}catch{return null;}}
  // Read string escapes, never eval the source or interpolate a template.
  return s.slice(1,-1).replace(/\\u([0-9a-fA-F]{4})/g,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/\\([nrt\\'"`])/g,(_,c)=>({n:' ',r:' ',t:' '}[c]||c));
}
export function publicScriptText(source){
  const lines=[],seen=new Set();
  const pattern=/\b(title|lead|blurb|text|answer|more|simple|tagline|email|hours|addressLine1|addressLine2|serviceArea|serviceAreaNote)\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g;
  for(const match of source.matchAll(pattern)){
    const raw=literal(match[2]);if(typeof raw!=='string')continue;const text=raw.replace(/\s+/g,' ').trim();
    if(text.length<8||text.length>2500||/[{}]|=>|function\s*\(|document\.|window\./.test(text)||seen.has(text))continue;
    seen.add(text);lines.push(text);if(lines.join('\n\n').length>18000)break;
  }
  return lines.join('\n\n').slice(0,18000);
}
export async function websitePreview(value,{fetcher=fetch}={}){
  const url=checkWebsite(value),html=await fetchText(url,fetcher);let text=htmlText(html),method='page';
  if(text.length<160){
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
    const script=scripts.map(src=>new URL(src,url)).find(u=>hosts.has(u.hostname)&&u.protocol==='https:'&&u.pathname.startsWith('/assets/')&&u.pathname.endsWith('.js'));
    if(script){text=publicScriptText(await fetchText(checkWebsite(script.href),fetcher));method='public-website-bundle';}
  }
  if(text.length<160)throw new StoreError('This page did not provide readable text. Paste the page text into a knowledge note instead. The existing knowledge is unchanged.',422);
  return {url:url.href,text:text.slice(0,18000),fetched_at:new Date().toISOString(),method,notice:method==='public-website-bundle'?'This site loads its text with JavaScript. The preview can contain text from several public pages. Review and edit it before saving.':'Review and edit this public page text before saving it as knowledge.'};
}
