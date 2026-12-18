import {currentIdentifier} from './compat.mjs';
// Zero external dependencies. The service accepts only an authenticated loopback client.
import http from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ConversationStore, StoreError } from './store.mjs';
import { SprocketEngine } from './engine.mjs';
import { KnowledgeBase } from './knowledge.mjs';
import { LocalModel } from './model.mjs';
import { SprocketBrain } from './brain.mjs';
import { websitePreview } from './website.mjs';

export const VERSION='0.2.0';
export const BRAIN_REVISION=6;
export const UPDATE_ID='sprocket-20261018-6';
export const UPDATE_LABEL='Stream and Video help · update 6';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
export function defaultDataDirectory(){
  if(process.platform==='darwin')return path.join(os.homedir(),'Library','Application Support','Pupster','Assistant');
  if(process.platform==='win32')return path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'Pupster','Assistant');
  return path.join(process.env.XDG_DATA_HOME||path.join(os.homedir(),'.local','share'),'Pupster','Assistant');
}
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const text=(value,name,max=8000)=>{if(typeof value!=='string'||!value.trim()||value.length>max)throw new StoreError(`${name} must contain 1 to ${max} characters.`);return value.trim();};
async function body(req,limit=65536){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new StoreError('Send this request as JSON.',415);
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw new StoreError('The request is too large.',413);chunks.push(chunk);}
  let parsed;try{parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new StoreError('The request did not contain valid JSON.');}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new StoreError('A JSON object is required.');return parsed;
}

export async function startServer(options={}){
  process.umask(0o077);
  const dataDir=path.resolve(options.dataDir||process.env.PUPSTER_ASSISTANT_DATA_DIR||defaultDataDirectory());
  const knowledge=options.knowledge||JSON.parse(readFileSync(path.join(ROOT,'knowledge','answers.json'),'utf8'));
  const flows=options.flows||JSON.parse(readFileSync(path.join(ROOT,'knowledge','diagnostic-flows.json'),'utf8'));
  const token=options.token||process.env.PUPSTER_ASSISTANT_TOKEN||randomBytes(32).toString('hex');
  if(typeof token!=='string'||token.length<32||token.length>256||!/^[-a-zA-Z0-9_]+$/.test(token))throw new Error('A valid per-launch local token is required.');
  const engine=new SprocketEngine({knowledge,flows});
  const db=new ConversationStore(path.join(dataDir,'conversations.sqlite'));
  const facts=new KnowledgeBase({root:ROOT,dataDir,knowledge});
  const model=options.model||new LocalModel({dataDir});
  const brain=new SprocketBrain({engine,knowledge:facts,model});
  const appIds=new Set(['auto',...knowledge.apps.map(a=>a.id)]);
  const checkApp=input=>{const value=currentIdentifier(input);if(typeof value!=='string'||!appIds.has(value))throw new StoreError('Choose a listed Pupster app.');return value;};
  let origin='';
  const server=http.createServer(async(req,res)=>{
    const headers={
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY'
    };
    for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
    const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    const download=(name,content,type='text/plain; charset=utf-8')=>{res.writeHead(200,{'Content-Type':type,'Content-Disposition':`attachment; filename="${name}"`});res.end(content);};
    try{
      if(req.headers.host!==new URL(origin).host)throw new StoreError('This service accepts only its local app address.',403);
      const url=new URL(req.url,origin);
      if(url.pathname==='/launch'&&req.method==='GET'){
        // One-time navigation uses an HttpOnly cookie; token is removed from the URL immediately.
        if(!equal(url.searchParams.get('token'),token))throw new StoreError('The local app session could not be verified.',403);
        res.writeHead(303,{'Set-Cookie':`sprocket_session=${token}; HttpOnly; SameSite=Strict; Path=/`,'Location':'/'});res.end();return;
      }
      const cookie=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('sprocket_session='))?.slice('sprocket_session='.length);
      if(!equal(cookie,token))throw new StoreError('Open Pupster Assistant to start a local session.',401);
      if(req.headers.origin&&req.headers.origin!==origin)throw new StoreError('A different website cannot access these chats.',403);
      if(!['GET','HEAD'].includes(req.method)){
        if(req.headers['x-sprocket-request']!=='1'||req.headers.origin!==origin)throw new StoreError('This change must come from the local app.',403);
      }
      if(url.pathname==='/pupster-mark.png'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'image/png'});res.end(readFileSync(path.join(ROOT,'public','pupster-mark.png')));return;}
      if(url.pathname==='/api/health'&&req.method==='GET'){send(200,{app:'Pupster Assistant',version:VERSION});return;}
      if(url.pathname==='/api/meta'&&req.method==='GET'){
        send(200,{app:'Pupster Assistant',assistant:'Sprocket',version:VERSION,brain_revision:BRAIN_REVISION,media_revision:knowledge.media_revision||0,stream_guide_count:knowledge.media_support?.stream_guides||0,video_guide_count:knowledge.media_support?.video_guides||0,update_id:UPDATE_ID,update_label:UPDATE_LABEL,repair_revision:knowledge.repair_revision||0,repair_guide_count:knowledge.repair_support?.guide_count||0,household_revision:knowledge.household_revision||0,household_guide_count:knowledge.household_support?.guide_count||0,apps:knowledge.apps,data_path:dataDir,answer_count:knowledge.entries.filter(e=>e.runtime_enabled).length,knowledge_count:facts.documents.length,model:model.status(),local_only:true});return;
      }
      if(url.pathname==='/api/model'&&req.method==='GET'){send(200,model.status());return;}
      if(url.pathname==='/api/knowledge/export'&&req.method==='GET'){download('Sprocket-Knowledge.json',JSON.stringify({...facts.custom,format:'pupster-sprocket-knowledge',version:1},null,2),'application/json; charset=utf-8');return;}
      if(url.pathname==='/api/knowledge/import'&&req.method==='POST'){const b=await body(req,6*1024*1024);if(b.format!=='pupster-sprocket-knowledge'||b.version!==1)throw new StoreError('Choose a Sprocket knowledge export.');send(200,facts.import(b.documents,b.revision));return;}
      if(url.pathname==='/api/knowledge'){
        if(req.method==='GET'){send(200,facts.list());return;}
        if(req.method==='POST'){const b=await body(req,128*1024);send(200,facts.save(b.document,b.revision));return;}
        if(req.method==='DELETE'){const b=await body(req);send(200,facts.remove(b.id,b.revision));return;}
      }
      if(url.pathname==='/api/website-preview'&&req.method==='POST'){
        const b=await body(req);send(200,await websitePreview(b.url));return;
      }
      if(url.pathname==='/api/backup'&&req.method==='GET'){if(url.searchParams.get('kind')==='knowledge'){download('Sprocket-Knowledge.json',JSON.stringify({...facts.custom,format:'pupster-sprocket-knowledge',version:1},null,2),'application/json; charset=utf-8');}else{download('Pupster-Assistant-chats.json',JSON.stringify(db.backup(),null,2),'application/json; charset=utf-8');}return;}
      if(url.pathname==='/api/chats'){
        if(req.method==='GET'){send(200,db.list(url.searchParams.get('q')||''));return;}
        if(req.method==='POST'){const b=await body(req);send(201,{chat:db.create(checkApp(b.app_id??'auto'))});return;}
      }
      const match=url.pathname.match(/^\/api\/chats\/([^/]+)(?:\/(messages|export|report))?$/);
      if(match){
        const [,id,action]=match;
        if(!validId(id))throw new StoreError('That saved chat was not found.',404);
        if(!action&&req.method==='GET'){send(200,{chat:db.get(id)});return;}
        if(!action&&req.method==='PATCH'){
          const b=await body(req),changes={};
          if(b.title!==undefined)changes.title=text(b.title,'Chat title',100);
          if(b.app_id!==undefined)changes.app_id=checkApp(b.app_id);
          if(b.revision!==undefined){if(!Number.isInteger(b.revision)||b.revision<0)throw new StoreError('The chat revision is invalid.');changes.revision=b.revision;}
          if(!Object.hasOwn(changes,'title')&&!Object.hasOwn(changes,'app_id'))throw new StoreError('Choose a title or app to change.');
          send(200,{chat:db.update(id,changes)});return;
        }
        if(!action&&req.method==='DELETE'){send(200,db.remove(id));return;}
        if(action==='export'&&req.method==='GET'){download('Sprocket-chat-'+id.slice(0,8)+'.txt',db.exportChat(id));return;}
        if(action==='report'&&req.method==='GET'){download('Sprocket-problem-report-'+id.slice(0,8)+'.txt',db.report(id));return;}
        if(action==='messages'&&req.method==='POST'){
          const b=await body(req);const userText=text(b.text,'Message');
          const choiceId=b.choice_id===undefined?null:text(b.choice_id,'Choice',180);
          const clientId=b.client_message_id===undefined?null:text(b.client_message_id,'Message identifier',100);
          if(b.revision!==undefined&&(!Number.isInteger(b.revision)||b.revision<0))throw new StoreError('The chat revision is invalid.');
          const input=JSON.stringify({text:userText,choice_id:choiceId});
          const prior=db.priorTurn(id,clientId,input);if(prior){send(200,{chat:db.get(id),reply:prior});return;}
          const chat=db.get(id);
          let reply=engine.respond({text:userText,appId:chat.app_id,context:chat.context,choiceId,history:[]});
          if(reply.context?.historyRequested||/\b(previous|earlier|past) (chat|conversation)s?\b|\blast time\b|what did we (discuss|talk)|\bremember\b/i.test(userText)){
            reply=engine.respond({text:userText,appId:chat.app_id,context:chat.context,choiceId,history:db.history(reply.context?.historyQuery||userText,id)});
          }
          reply=await brain.respond({text:userText,chat,prepared:reply,choiceId});
          if(!reply||typeof reply.text!=='string'||!reply.context)throw new Error('The prepared-answer response was incomplete.');
          if(reply.answerId){const entry=knowledge.entries.find(e=>e.id===reply.answerId);reply.availability=entry?.availability||null;}
          const result=db.appendTurn(id,{text:userText,reply,context:reply.context,clientId,input,expectedRevision:b.revision??chat.revision});
          send(200,result);return;
        }
      }
      if(url.pathname.startsWith('/api/'))throw new StoreError('That action is not available.',404);
      if(!['GET','HEAD'].includes(req.method))throw new StoreError('That action is not available.',405);
      const asset=url.pathname==='/'?'index.html':url.pathname.slice(1);
      // Only this explicit set is served. Source, databases, tests and knowledge are private.
      if(!['index.html','app.js','style.css','sprocket.svg','sprocket.png','pupster-logo.png'].includes(asset))throw new StoreError('That file was not found.',404);
      const file=path.join(ROOT,'public',asset);const data=readFileSync(file);
      res.writeHead(200,{'Content-Type':MIME[path.extname(asset)]||'application/octet-stream','Content-Length':data.length});res.end(req.method==='HEAD'?undefined:data);
    }catch(e){
      if(res.headersSent){res.destroy();return;}
      const status=e instanceof StoreError?e.status:(e?.code==='ENOENT'?404:500);
      if(status===500)process.stderr.write('Sprocket request failed: '+String(e?.code||e?.name||'unknown')+'\n');
      send(status,{error:status===500?'The change could not be saved. Keep this chat open and try again. Your existing saved chats have not been reset.':e.message});
    }
  });
  server.requestTimeout=15000;server.headersTimeout=10000;server.timeout=180000;
  const requested=options.port??Number(process.env.PORT||0);
  if(!Number.isInteger(requested)||requested<0||requested>65535){db.close();throw new Error('Invalid local port.');}
  try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(requested,'127.0.0.1',resolve);});}catch(e){db.close();throw e;}
  origin=`http://127.0.0.1:${server.address().port}`;
  return {server,store:db,model,facts,origin,token,dataDir,port:server.address().port,close:async()=>{const closing=new Promise(resolve=>server.close(resolve));await model.close();await closing;db.close();}};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  startServer().then(app=>{
    process.stdout.write(JSON.stringify({app:'Pupster Assistant',version:VERSION,port:app.port,pid:process.pid})+'\n');
    // Development entry only; native launch supplies a token and never prints it.
    if(!process.env.PUPSTER_ASSISTANT_TOKEN)process.stderr.write('Open locally: '+app.origin+'/launch?token='+app.token+'\n');
    let closing=false;for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{if(closing)return;closing=true;app.close().finally(()=>process.exit(0));});
  }).catch(e=>{process.stderr.write('Sprocket could not start: '+String(e.message)+'\n');process.exitCode=1;});
}
