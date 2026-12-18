import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync,readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/local.mjs';

async function fixture(t){
 const dir=mkdtempSync(path.join(os.tmpdir(),'sprocket-api-'));
 let app=await startServer({dataDir:dir,token:'test-token-that-is-long-enough-123456789'});
 t.after(async()=>{if(app)await app.close();rmSync(dir,{recursive:true,force:true});});
 let cookie;
 const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});assert.equal(r.status,303);cookie=r.headers.get('set-cookie').split(';')[0];assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);};await login();
 const request=async(url,method='GET',body,extra={})=>{
  const headers={Cookie:cookie,'Content-Type':'application/json','X-Sprocket-Request':'1',...(method!=='GET'?{Origin:app.origin}:{}),...extra};
  const r=await fetch(app.origin+url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
  const content=r.headers.get('content-type')||'';return {status:r.status,headers:r.headers,data:content.includes('application/json')?await r.json():await r.text()};
 };
 return {get app(){return app},request,restart:async()=>{await app.close();app=await startServer({dataDir:dir,token:'new-test-token-that-is-long-enough-987654321'});await login();}};
}

test('local app rejects unauthenticated, foreign origin and untrusted writes',async t=>{
 const f=await fixture(t);
 assert.equal((await fetch(f.app.origin+'/api/chats')).status,401);
 assert.equal((await f.request('/api/chats','GET',undefined,{Origin:'https://outside.invalid'})).status,403);
 assert.equal((await f.request('/api/chats','POST',{}, {'X-Sprocket-Request':''})).status,403);
 assert.equal((await f.request('/api/chats','POST',{}, {Origin:'https://outside.invalid'})).status,403);
 assert.equal((await fetch(f.app.origin+'/launch?token=wrong',{redirect:'manual'})).status,403);
 assert.equal((await f.request('/api/chats')).data.chats.length,0);
});
test('real HTTP messages, choices, titles and search persist after server restart',async t=>{
 const f=await fixture(t);const {chat}= (await f.request('/api/chats','POST',{app_id:'assistant'})).data;
 const result=await f.request('/api/chats/'+chat.id+'/messages','POST',{text:'Where will my assistant conversations be stored?',revision:0,client_message_id:'first'});
 assert.equal(result.status,200);assert.match(result.data.reply.text,/saved automatically/);assert.equal(result.data.chat.messages.length,2);
 await f.restart();const saved=await f.request('/api/chats/'+chat.id);assert.equal(saved.data.chat.messages.length,2);assert.match(saved.data.chat.messages[1].text,/saved automatically/);
 assert.equal((await f.request('/api/chats?q=conversations')).data.chats[0].id,chat.id);
 assert.equal((await f.request('/api/chats/'+chat.id,'PATCH',{title:'Local history',revision:1})).status,200);
 assert.equal((await f.request('/api/chats/'+chat.id,'PATCH',{title:'Stale',revision:1})).status,409);
});
test('transport retries do not duplicate a saved exchange',async t=>{
 const f=await fixture(t),id=(await f.request('/api/chats','POST',{})).data.chat.id;
 const b={text:'What is your name?',client_message_id:'same-turn',revision:0};
 const first=await f.request('/api/chats/'+id+'/messages','POST',b);const retry=await f.request('/api/chats/'+id+'/messages','POST',b);
 assert.equal(retry.status,200);assert.equal(retry.data.chat.messages.length,2);assert.equal(first.data.reply.text,retry.data.reply.text);
 assert.equal((await f.request('/api/chats/'+id+'/messages','POST',{...b,text:'Changed text'})).status,409);
});
test('a previous-chat request returns actual stored references and never grants support access',async t=>{
 const f=await fixture(t);const first=(await f.request('/api/chats','POST',{app_id:'suite-help'})).data.chat;
 await f.request('/api/chats/'+first.id+'/messages','POST',{text:'Nothing prints. Where should I start?'});
 const second=(await f.request('/api/chats','POST',{app_id:'auto'})).data.chat;
 const result=await f.request('/api/chats/'+second.id+'/messages','POST',{text:'What did we discuss last time about printing?'});
 assert.equal(result.status,200);assert.ok(result.data.reply.references.some(x=>x.chatId===first.id));
 const paid=await f.request('/api/chats/'+second.id+'/messages','POST',{text:'What does Pupster IT support cost?'});
 assert.ok(paid.data.reply.text.includes('NZ$200')||paid.data.reply.choices.length>0);
 assert.equal((await f.request('/api/remote-access','POST',{})).status,404);
});
test('exports are local attachments and a report is explicitly an unsent draft',async t=>{
 const f=await fixture(t),id=(await f.request('/api/chats','POST',{app_id:'assistant'})).data.chat.id;
 await f.request('/api/chats/'+id+'/messages','POST',{text:'How do I find an old chat?'});
 const file=await f.request('/api/chats/'+id+'/export?format=txt');assert.equal(file.status,200);assert.match(file.headers.get('content-disposition'),/attachment/);assert.match(file.data,/How do I find an old chat/);
 const report=await f.request('/api/chats/'+id+'/report');assert.match(report.data,/Not submitted/);assert.match(report.data,/does not authorise paid support/);
 const backup=await f.request('/api/backup');assert.equal(backup.data.format,'pupster-assistant-chats');assert.equal(backup.data.chats.length,1);
 await f.request('/api/chats/'+id,'DELETE');assert.equal((await f.request('/api/chats/'+id)).status,404);assert.equal((await f.request('/api/backup')).data.chats.length,0);
});
test('API validates input and never serves source, chat database or arbitrary files',async t=>{
 const f=await fixture(t);assert.equal((await f.request('/api/chats','POST',{app_id:'not-an-app'})).status,400);
 const id=(await f.request('/api/chats','POST',{})).data.chat.id;
 for(const b of [{text:''},{text:'x'.repeat(8001)},{text:'test',revision:'zero'},{text:'test',choice_id:{bad:true}}])assert.equal((await f.request('/api/chats/'+id+'/messages','POST',b)).status,400);
 for(const url of ['/server/store.mjs','/knowledge/answers.json','/conversations.sqlite','/api/chats/../../server/local.mjs'])assert.equal((await f.request(url)).status,404);
 assert.equal((await f.request('/api/chats/'+id)).data.chat.messages.length,0);
 const index=await f.request('/');assert.equal(index.status,200);assert.match(index.headers.get('content-security-policy'),/connect-src 'self'/);assert.match(index.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
test('the screenshot beginner question opens Writer guidance and remains usable after restart',async t=>{
 const f=await fixture(t),id=(await f.request('/api/chats','POST',{app_id:'auto'})).data.chat.id;
 const first=await f.request('/api/chats/'+id+'/messages','POST',{text:'i dont understand how to use pupster write'});
 assert.equal(first.status,200);assert.equal(first.data.reply.answerId,'tutorial:pupster-writer:start');assert.equal(first.data.reply.status,'answer');assert.match(first.data.reply.text,/Writer/);assert.ok(first.data.reply.steps.length>=4);assert.ok(first.data.reply.choices.length>0);
 await f.restart();const saved=(await f.request('/api/chats/'+id)).data.chat;assert.equal(saved.context.appId,'pupster-writer');assert.equal(saved.messages.length,2);
 const one=await f.request('/api/chats/'+id+'/messages','POST',{text:'one step at a time'});assert.equal(one.data.reply.steps.length,1);assert.match(one.data.reply.text,/Step 1/);
 const next=await f.request('/api/chats/'+id+'/messages','POST',{text:'next step'});assert.match(next.data.reply.text,/Step 2/);assert.match(next.data.reply.steps[0],/File/);
});

test('the Film screenshot question switches from Writer in a saved automatic conversation',async t=>{
 const f=await fixture(t),id=(await f.request('/api/chats','POST',{app_id:'auto'})).data.chat.id;
 const writer=await f.request('/api/chats/'+id+'/messages','POST',{text:'i dont understand how to use pupster write'});
 assert.equal(writer.data.reply.answerId,'tutorial:pupster-writer:start');
 await f.restart();
 const film=await f.request('/api/chats/'+id+'/messages','POST',{text:'what is pupster film?'});
 assert.equal(film.status,200);assert.equal(film.data.reply.answerId,'pupster-film.001');
 assert.equal(film.data.chat.app_id,'auto');assert.equal(film.data.chat.context.appId,'pupster-film');
 assert.match(film.data.reply.text,/timeline/);assert.doesNotMatch(film.data.reply.text,/no reviewed answer|do not have|sorry/i);
 await f.restart();
 const saved=(await f.request('/api/chats/'+id)).data.chat;
 assert.equal(saved.messages.length,4);assert.equal(saved.context.appId,'pupster-film');
 assert.ok(saved.messages.some(m=>m.text==='what is pupster film?'));
 assert.ok((await f.request('/api/chats?q=timeline')).data.chats.some(c=>c.id===id));
 const next=await f.request('/api/chats/'+id+'/messages','POST',{text:'how do I use it?'});
 assert.equal(next.data.reply.answerId,'tutorial:pupster-film:start');
 const pdf=await f.request('/api/chats/'+id+'/messages','POST',{text:'what does Pupster PDF do?'});
 assert.equal(pdf.data.reply.answerId,'pupster-pdf.001');assert.equal(pdf.data.chat.context.appId,'pupster-pdf');
});

test('the interface serves the exact Pupster logo image instead of a typed letter',async t=>{
 const f=await fixture(t);
 const page=await f.request('/');assert.match(page.data,/<img[^>]+src="\/pupster-logo.png"[^>]+alt="Pupster logo"/);
 assert.doesNotMatch(page.data,/class="brand-symbol"[^>]*>p(?:<|\.)/);
 const asset=await f.request('/pupster-logo.png');assert.equal(asset.status,200);assert.match(asset.headers.get('content-type'),/^image\/png/);
 assert.ok(readFileSync(new URL('../public/pupster-logo.png',import.meta.url)).length>10000);
});

test('expanded help never changes previous chat text or turns an explanation into remote access',async t=>{
 const f=await fixture(t),id=(await f.request('/api/chats','POST',{app_id:'auto'})).data.chat.id;
 await f.request('/api/chats/'+id+'/messages','POST',{text:'What is Pupster Film?'});
 const before=(await f.request('/api/chats/'+id)).data.chat.messages.map(m=>({id:m.id,text:m.text}));
 const mesh=await f.request('/api/chats/'+id+'/messages','POST',{text:'What is Pupster Mesh?'});
 assert.equal(mesh.status,200);assert.equal(mesh.data.reply.answerId,'mesh.001');
 assert.match(mesh.data.reply.text,/planned|not (?:yet )?(?:available|implemented)|future/i);
 await f.restart();
 const after=(await f.request('/api/chats/'+id)).data.chat.messages;
 assert.deepEqual(after.slice(0,before.length).map(m=>({id:m.id,text:m.text})),before);
 for(const route of ['/api/remote-access','/api/network-access','/api/billing'])assert.equal((await f.request(route,'POST',{})).status,404);
});
