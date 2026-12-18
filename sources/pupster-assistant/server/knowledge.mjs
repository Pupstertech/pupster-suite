// Pupster facts stay separate from the language model and from private chats.
import {readFileSync, existsSync, mkdirSync, writeFileSync, renameSync, copyFileSync, openSync, closeSync, unlinkSync} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {StoreError} from './store.mjs';

const STOP = new Set('a an the i me my we our you your it its this that to of for in on at by from with as is are was were be do does did how what which where when why can could should would please help tell show want need use using app application pupster have has get just also about and or'.split(' '));
const synonyms = {
  filming:'record', recording:'record', recorded:'record', capture:'record', screencast:'screen record', broadcast:'stream', broadcasting:'stream', streaming:'stream', livestream:'stream',
  mic:'microphone', voiceless:'microphone audio', silent:'audio mute sound', silence:'audio mute sound', hear:'audio sound', stuttering:'lag performance', choppy:'lag performance', freezes:'freeze performance',
  movie:'video', movies:'video', playing:'play playback', player:'play playback', captions:'subtitle', subtitles:'subtitle', caption:'subtitle', outofsync:'synchronisation',
  voice:'microphone audio', camera:'webcam', webcam:'camera', monitor:'screen', display:'screen', computer:'device', wifi:'network wireless', internet:'network',
  wired:'ethernet network', ethernet:'wired network', broadband:'internet network', router:'modem network', modem:'router network', tv:'television', ssid:'network name', buffering:'stream lag',
  cost:'price rate charge', costs:'price rate charge', pricing:'price rate charge', fees:'price rate charge', purchase:'buy shop product', buying:'buy shop product',
  remember:'history chat', previous:'history chat', save:'saved storage file', undo:'recover restore', lost:'recover missing', broken:'error troubleshooting', not:'not cannot',
};
export function tokens(text){
  const words=String(text||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]+/g)||[];
  return words.flatMap(w=>[w,...(synonyms[w]||'').split(' ')]).filter(w=>w.length>1&&!STOP.has(w));
}
function readJSON(file,fallback){if(!existsSync(file))return fallback;try{return JSON.parse(readFileSync(file,'utf8'));}catch{throw new Error('Sprocket could not read '+path.basename(file)+'. Your saved chats have not been changed.');}}
function checkedDocument(input,apps){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new StoreError('A knowledge entry is required.');
  const string=(key,max,required=true)=>{const v=input[key]??'';if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new StoreError('Check the '+key+' field.');return v.trim();};
  const app_id=string('app_id',80);if(!apps.has(app_id))throw new StoreError('Choose a listed Pupster app or service.');
  const source=string('source',500,false);
  if(source&&!/^https:\/\//i.test(source))throw new StoreError('Use a full https source link, or leave it blank.');
  if(source){try{const u=new URL(source);if(u.username||u.password)throw new Error();}catch{throw new StoreError('Check the source link.');}}
  return {id:typeof input.id==='string'&&/^custom:[a-f0-9-]{36}$/.test(input.id)?input.id:'custom:'+randomUUID(),app_id,title:string('title',160),text:string('text',20000),source,updated_at:new Date().toISOString(),kind:'owner-note'};
}
export class KnowledgeBase {
  constructor({root,dataDir,knowledge}){
    this.apps=new Set(knowledge.apps.map(a=>a.id));this.directory=path.join(dataDir,'knowledge');this.file=path.join(this.directory,'custom.json');
    this.base=knowledge.entries.filter(e=>e.runtime_enabled===true&&e.availability!=='needs-verification').map(e=>({id:e.id,app_id:e.app_id,title:e.question,text:[e.answer,...(e.steps||[]).map((s,i)=>String(i+1)+'. '+s)].join('\n'),keywords:[e.topic,...(e.alternate_questions||[])].join(' '),source:(e.evidence||[]).find(s=>/^https:\/\//.test(s))||'',kind:e.availability==='planned'?'planned':'app-guide',updated_at:e.verified_at||knowledge.created_nz,availability:e.availability}));
    this.bundled=readJSON(path.join(root,'knowledge','pupster-facts.json'),[]);
    this.custom=readJSON(this.file,{revision:0,documents:[]});
    if(!Number.isInteger(this.custom.revision)||!Array.isArray(this.custom.documents))throw new Error('The custom knowledge file is invalid. Restore its previous copy before continuing.');
    this.reindex();
  }
  reindex(){
    this.documents=[...this.base,...this.bundled,...this.custom.documents].filter(d=>d&&this.apps.has(d.app_id)&&typeof d.text==='string');
    this.frequencies=new Map();
    this.index=this.documents.map(document=>{const terms=tokens(document.title+' '+(document.keywords||'')+' '+document.text);const counts=new Map();for(const word of terms)counts.set(word,(counts.get(word)||0)+1);for(const word of counts.keys())this.frequencies.set(word,(this.frequencies.get(word)||0)+1);return {document,counts,length:terms.length,title:new Set(tokens(document.title+' '+(document.keywords||'')))};});
    this.average=Math.max(1,this.index.reduce((n,d)=>n+d.length,0)/Math.max(1,this.index.length));
  }
  search(query,{appIds=[],limit=4,preferredId=null,kind=null,strictApps=false}={}){
    const terms=[...new Set(tokens(query))];
    return this.index.filter(item=>(!kind||item.document.kind===kind)&&(!strictApps||!appIds.length||appIds.includes(item.document.app_id))).map(item=>{
      let score=0,matched=0;
      for(const word of terms){const f=item.counts.get(word)||0;if(!f)continue;matched++;const df=this.frequencies.get(word)||0;const idf=Math.log(1+(this.index.length-df+.5)/(df+.5));score+=idf*(f*2.2)/(f+1.2*(.25+.75*item.length/this.average))*(item.title.has(word)?1.7:1);}
      if(matched<1)return {document:item.document,score:0};
      score*=Math.min(1,matched/Math.max(2,terms.length))+.35;
      if(appIds.length)score*=appIds.includes(item.document.app_id)?2.4:.35;
      if(item.document.id===preferredId)score+=20;
      if(item.document.kind==='owner-note')score*=1.15;
      return {document:item.document,score};
    }).filter(x=>x.score>2).sort((a,b)=>b.score-a.score).slice(0,limit);
  }
  list(){return {revision:this.custom.revision,documents:this.custom.documents,total_documents:this.documents.length,bundled_documents:this.base.length+this.bundled.length};}
  save(document,revision){
    this.checkRevision(revision);const checked=checkedDocument(document,this.apps);const documents=this.custom.documents.filter(d=>d.id!==checked.id);documents.push(checked);
    if(documents.length>1000)throw new StoreError('The custom knowledge limit is 1,000 entries. Export and remove older entries first.');
    this.commit(documents);return this.list();
  }
  remove(id,revision){this.checkRevision(revision);if(!this.custom.documents.some(d=>d.id===id))throw new StoreError('That custom note was not found.',404);this.commit(this.custom.documents.filter(d=>d.id!==id));return this.list();}
  import(documents,revision){
    this.checkRevision(revision);if(!Array.isArray(documents)||documents.length<1||documents.length>1000)throw new StoreError('Import between 1 and 1,000 knowledge entries.');
    const checked=documents.map(d=>checkedDocument(d,this.apps));const merged=new Map(this.custom.documents.map(d=>[d.id,d]));for(const d of checked)merged.set(d.id,d);
    if(merged.size>1000)throw new StoreError('There would be more than 1,000 custom entries.');this.commit([...merged.values()]);return this.list();
  }
  checkRevision(revision){const current=readJSON(this.file,{revision:0,documents:[]});if(current.revision!==this.custom.revision){this.custom=current;this.reindex();}if(revision!==this.custom.revision)throw new StoreError('The knowledge changed in another window. Reopen it before saving.',409);}
  commit(documents){
    const next={format:'pupster-sprocket-knowledge',version:1,revision:this.custom.revision+1,documents};const data=JSON.stringify(next,null,2)+'\n';
    if(Buffer.byteLength(data)>5*1024*1024)throw new StoreError('The custom knowledge file is too large. Keep entries focused on useful facts.');
    mkdirSync(this.directory,{recursive:true,mode:0o700});
    const lock=this.file+'.lock';let descriptor;
    try{descriptor=openSync(lock,'wx',0o600);}catch(error){
      if(error.code!=='EEXIST')throw error;
      const pid=Number(readFileSync(lock,'utf8'));let stale=false;
      if(Number.isInteger(pid)&&pid>0){try{process.kill(pid,0);}catch(e){stale=e.code==='ESRCH';}}
      if(!stale)throw new StoreError('Another knowledge save is in progress. Try again in a moment.',409);
      unlinkSync(lock);descriptor=openSync(lock,'wx',0o600);
    }
    const temp=this.file+'.'+randomUUID()+'.tmp';
    try{
      writeFileSync(descriptor,String(process.pid));
      const current=readJSON(this.file,{revision:0,documents:[]});
      if(current.revision!==this.custom.revision){this.custom=current;this.reindex();throw new StoreError('The knowledge changed in another window. Reopen it before saving.',409);}
      if(existsSync(this.file)){const backups=path.join(this.directory,'backups');mkdirSync(backups,{recursive:true,mode:0o700});copyFileSync(this.file,path.join(backups,'revision-'+this.custom.revision+'-'+Date.now()+'.json'));}
      writeFileSync(temp,data,{mode:0o600});renameSync(temp,this.file);this.custom=next;this.reindex();
    }finally{closeSync(descriptor);if(existsSync(temp))unlinkSync(temp);unlinkSync(lock);}
  }
}
