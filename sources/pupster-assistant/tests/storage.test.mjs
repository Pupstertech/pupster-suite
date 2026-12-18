import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,readFileSync,writeFileSync,rmSync,statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConversationStore } from '../server/store.mjs';

function fixture(t){const dir=mkdtempSync(path.join(os.tmpdir(),'sprocket-store-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return {dir,file:path.join(dir,'chats','conversations.sqlite')};}
const reply=(text='A prepared answer')=>({text,steps:['First','Second'],question:'Did that work?',choices:[],answerId:'test.1',context:{appId:'pupster-writer',lastAnswerId:'test.1',pendingChoices:[{id:'test',label:'One'}]},status:'answer'});
function turn(store,id,options={}){const response=reply();return store.appendTurn(id,{text:'My document will not save',reply:response,context:response.context,expectedRevision:0,...options});}

test('previous app identifiers reopen correctly without rewriting conversation text or raw history',t=>{
 const fields=readFileSync(new URL('../knowledge/previous-identifiers.bin',import.meta.url)).toString('utf8').split('\0');
 const index=fields.findIndex((value,i)=>i>0&&i%2===0&&value==='pupster-writer');assert.ok(index>0);
 const previous=fields[index-1];const {file}=fixture(t);const s=new ConversationStore(file);
 try{
  const chat=s.create(previous),message='My original saved wording must remain unchanged.';
  const response={...reply(message),answerId:previous+'.003'};
  s.appendTurn(chat.id,{text:message,reply:response,context:{appId:previous,lastAnswerId:previous+'.003',pendingChoices:[{id:'answer:'+previous+'.003',label:'Original label',kind:'answer',answerId:previous+'.003'}]}});
  const saved=s.get(chat.id);assert.equal(saved.app_id,'pupster-writer');assert.equal(saved.context.appId,'pupster-writer');assert.equal(saved.context.lastAnswerId,'pupster-writer.003');
  assert.equal(saved.context.pendingChoices[0].id,'answer:pupster-writer.003');assert.equal(saved.messages[0].text,message);assert.equal(saved.messages[1].text,message);
  const raw=s.db.prepare('SELECT app_id FROM chats WHERE id=?').get(chat.id);assert.equal(raw.app_id,previous);
 }finally{s.close();}
});

test('chat, reply, app context and choice state survive a real database close and reopen',t=>{
 const {file}=fixture(t);let s=new ConversationStore(file);const c=s.create();turn(s,c.id);s.close();s=new ConversationStore(file);
 try{const saved=s.get(c.id);assert.equal(saved.messages.length,2);assert.equal(saved.messages[0].role,'user');assert.equal(saved.messages[1].metadata.answerId,'test.1');assert.equal(saved.context.pendingChoices[0].id,'test');assert.equal(saved.app_id,'auto');assert.notEqual(saved.title,'New chat');}finally{s.close();}
});
test('a failed reply insert rolls back user message, title and context together',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{const c=s.create();s.db.exec("CREATE TRIGGER stop_reply BEFORE INSERT ON messages WHEN NEW.role='assistant' BEGIN SELECT RAISE(ABORT,'simulated disk failure'); END;");assert.throws(()=>turn(s,c.id));const saved=s.get(c.id);assert.equal(saved.messages.length,0);assert.equal(saved.title,'New chat');assert.deepEqual(saved.context,{});assert.equal(saved.revision,0);}finally{s.close();}
});
test('repeated transport retry with same client id stores one turn and rejects changed text',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{const c=s.create();turn(s,c.id,{clientId:'same',input:'same input'});turn(s,c.id,{clientId:'same',input:'same input'});assert.equal(s.get(c.id).messages.length,2);assert.throws(()=>turn(s,c.id,{clientId:'same',input:'different input'}),e=>e.status===409);}finally{s.close();}
});
test('stale app/title and message writes are rejected without changing saved data',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{const c=s.create();turn(s,c.id);assert.throws(()=>s.update(c.id,{title:'stale title',revision:0}),e=>e.status===409);assert.throws(()=>turn(s,c.id),e=>e.status===409);assert.equal(s.get(c.id).messages.length,2);}finally{s.close();}
});
test('search, history references, text export and reports use real saved messages',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{const c=s.create('pupster-writer');turn(s,c.id);const other=s.create();assert.equal(s.list('document').chats[0].id,c.id);assert.ok(s.list('document').matches.length);const history=s.history('previous chats about document',other.id);assert.equal(history[0].chatId,c.id);assert.match(s.exportChat(c.id),/My document will not save/);assert.match(s.report(c.id),/Not submitted/);assert.equal(s.backup().chats.length,2);s.remove(c.id);assert.equal(s.list('document').chats.length,0);assert.equal(s.history('document',other.id).length,0);}finally{s.close();}
});
test('corrupt chat storage is preserved rather than silently reset',t=>{
 const {dir}=fixture(t),file=path.join(dir,'broken.sqlite'),bytes=Buffer.from('do not destroy my damaged chat database');writeFileSync(file,bytes);assert.throws(()=>new ConversationStore(file));assert.deepEqual(readFileSync(file),bytes);
});
test('local database and data folder are private to their operating-system account',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{assert.equal(statSync(file).mode&0o777,0o600);assert.equal(statSync(path.dirname(file)).mode&0o777,0o700);}finally{s.close();}
});
test('topic lookup finds an older saved chat after more than 1200 newer messages',t=>{
 const {file}=fixture(t);const s=new ConversationStore(file);try{const old=s.create();turn(s,old.id,{text:'The unique albatross printer has a problem'});const busy=s.create();const add=s.db.prepare('INSERT INTO messages(id,chat_id,role,text,created_at,metadata,sequence) VALUES(?,?,?,?,?,?,?)');s.transaction(()=>{for(let n=1;n<=1250;n++)add.run('later-'+n,busy.id,n%2?'user':'assistant','Unrelated recent conversation',new Date().toISOString(),'{}',n);});const current=s.create();const refs=s.history('previous chats about albatross printing',current.id);assert.equal(refs[0].chatId,old.id);}finally{s.close();}
});
