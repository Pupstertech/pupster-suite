import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {KnowledgeBase} from '../server/knowledge.mjs';
import {SprocketBrain} from '../server/brain.mjs';
import {SprocketEngine} from '../server/engine.mjs';
import {websitePreview,checkWebsite,publicScriptText} from '../server/website.mjs';
import {startServer} from '../server/local.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const knowledge=JSON.parse(readFileSync(path.join(root,'knowledge/answers.json')));
const engine=new SprocketEngine({knowledge});
function fixture(t){const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-brain-test-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));return {dataDir,facts:new KnowledgeBase({root,dataDir,knowledge})};}

test('new app guides distinguish Studio, Video and Film and retain every original guide',t=>{
  const {facts}=fixture(t);assert.ok(facts.documents.length>=942);
  for(const [text,id] of [['My voice is missing from the recording in Pupster Studio','pupster-studio:microphone'],['The lips move before the sound in Pupster Video','pupster-video:sync']]){
    const result=facts.search(text,{appIds:engine.detectApps(text).map(a=>a.id)});assert.equal(result[0].document.id,id);
  }
  assert.equal(engine.respond({text:'What is Pupster Studio?'}).answerId,'pupster-studio.001');
  assert.equal(engine.respond({text:'What is Pupster Video?'}).answerId,'pupster-video.001');
  assert.equal(engine.respond({text:'What are Pupster security tools for?',appId:'pupster-company'}).answerId,'pupster-company:security');
});
test('notes update immediately, survive restart, export and import, and reject stale edits',t=>{
  const {facts,dataDir}=fixture(t);const note={app_id:'pupster-studio',title:'Walnut camera mode',text:'The Walnut camera profile uses the user-selected USB camera.',source:'https://pupster.co.nz/software'};
  const first=facts.save(note,0);assert.equal(first.revision,1);assert.equal(facts.search('Walnut camera')[0].document.kind,'owner-note');
  assert.throws(()=>facts.save(note,0),/another window/);
  const again=new KnowledgeBase({root,dataDir,knowledge});assert.equal(again.list().documents.length,1);
  again.save({...again.custom.documents[0],text:'Walnut uses a manually selected camera.'},1);assert.equal(again.list().documents.length,1);assert.equal(again.custom.revision,2);
  const before=again.list();assert.throws(()=>again.import([{app_id:'outside',title:'bad',text:'bad'}],2),/listed Pupster/);assert.deepEqual(again.list(),before);
  assert.throws(()=>again.save({...note,source:'javascript:alert(1)'},2),/https/);
  again.remove(again.custom.documents[0].id,2);assert.equal(again.custom.documents.length,0);
  again.import(first.documents,3);assert.equal(again.custom.documents[0].text,note.text);
});
test('unverified and disabled material never enters retrieval',t=>{
  const {dataDir}=fixture(t);const k={...knowledge,entries:[...knowledge.entries,{id:'secret-disabled',runtime_enabled:false,question:'Secret zebra',answer:'Do a forbidden zebra change.',app_id:'assistant'},{id:'secret-unverified',runtime_enabled:true,availability:'needs-verification',question:'Secret zebra',answer:'Unverified zebra instructions.',app_id:'assistant'}]};
  const facts=new KnowledgeBase({root,dataDir,knowledge:k});assert.ok(!facts.search('secret zebra').some(x=>x.document.id.startsWith('secret-')));
});
test('local generation receives facts and current history; selected app context survives',async t=>{
  const {facts}=fixture(t);let received;
  const model={installed:true,complete:async messages=>{received=messages;return 'Check the microphone meter in the Audio Mixer. Select the intended input in Settings > Audio.';}};
  const brain=new SprocketBrain({engine,knowledge:facts,model});const text='My voice is missing from the recording in Pupster Studio';
  const chat={app_id:'auto',context:{},messages:[{role:'user',text:'I am using a USB microphone.'}]};
  const reply=await brain.respond({text,chat,prepared:engine.respond({text})});assert.equal(reply.mode,'local-model');assert.equal(reply.context.appId,'pupster-studio');assert.ok(reply.sources.some(s=>s.id==='pupster-studio:microphone'));assert.ok(received.some(m=>m.content.includes('USB microphone')));assert.match(received[0].content,/reference facts/i);const one=engine.respond({text:'one step at a time',context:reply.context});assert.equal(one.steps.length,1);assert.match(one.steps[0],/microphone meter/);assert.doesNotMatch(one.steps[0],/Select/);
});
test('missing or failed model retains useful stored guidance without inventing actions',async t=>{
  const {facts}=fixture(t);const text='Why is my microphone silent in Pupster Studio?',chat={app_id:'auto',context:{},messages:[]},prepared=engine.respond({text});
  const unavailable=new SprocketBrain({engine,knowledge:facts,model:{installed:false,complete:()=>{throw new Error('must not run');}}});assert.equal((await unavailable.respond({text,chat,prepared})).text,prepared.text);
  for(const output of ['I have installed the fix on your computer.','This costs NZ$99999.','Use https://untrusted.invalid/fix','Use sudo to erase your disk.']){
    const brain=new SprocketBrain({engine,knowledge:facts,model:{installed:true,complete:async()=>output}});const answer=await brain.respond({text,chat,prepared});assert.equal(answer.mode,'guide');assert.equal(answer.text,prepared.text);
  }
});
test('choices, history and support authorisation keep their existing controlled paths',async t=>{
  const {facts}=fixture(t);let calls=0;const brain=new SprocketBrain({engine,knowledge:facts,model:{installed:true,complete:async()=>{calls++;return 'wrong';}}});
  for(const text of ['What did we discuss last time?','next step','authorise paid support'])await brain.respond({text,chat:{app_id:'auto',context:{},messages:[]},prepared:engine.respond({text})});
  assert.equal(calls,0);
});
test('website import rejects foreign hosts and redirects before reading private addresses',async()=>{
  for(const url of ['http://pupster.co.nz','https://pupster.co.nz.evil.invalid','https://pupster.co.nz@evil.invalid','https://127.0.0.1','https://pupster.co.nz:8443/','https://pupster.co.nz/contact?secret=1'])assert.throws(()=>checkWebsite(url));
  let calls=0;await assert.rejects(()=>websitePreview('https://pupster.co.nz/services',{fetcher:async()=>{calls++;return new Response(null,{status:302,headers:{location:'http://127.0.0.1/private'}});}}),/public https/);assert.equal(calls,1);
});
test('Hostinger public bundle is read as text, never executed or automatically published',async()=>{
  let calls=0;const code='window.BAD_SIDE_EFFECT = true; const site={title:"Useful Pupster service information",text:"Pupster offers cloud systems and managed IT support across New Zealand, with appointment-based services for organisations working from Kaitaia and the Far North.",answer:"Use appointments for on-site support enquiries.",price:999};';
  const result=await websitePreview('https://pupster.co.nz/services',{fetcher:async url=>{calls++;return new Response(String(url).endsWith('.js')?code:'<html><head><script type="module" src="/assets/main.js"></script></head><body><div id="root"></div></body></html>');}});
  assert.equal(calls,2);assert.equal(result.method,'public-website-bundle');assert.match(result.text,/cloud systems/);assert.doesNotMatch(result.text,/BAD_SIDE_EFFECT|999/);assert.equal(globalThis.BAD_SIDE_EFFECT,undefined);
  assert.equal(publicScriptText('const x={text:`Value ${dangerousCode()}`}'), '');
});
test('knowledge APIs require the local session and custom facts work in a saved chat after restart',async t=>{
  const {dataDir}=fixture(t);let prompts=0;const fake={installed:true,status:()=>({installed:true,state:'ready',local:true}),complete:async messages=>{prompts++;assert.match(messages[0].content,/Walnut camera profile/);return 'The Walnut camera profile uses the selected USB camera.';},close:async()=>{}};
  let app=await startServer({dataDir,model:fake});t.after(async()=>{if(app)await app.close();});
  const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});return r.headers.get('set-cookie').split(';')[0];};let cookie=await login();
  const request=async(url,method='GET',data)=>{const r=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'X-Sprocket-Request':'1','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json()};};
  assert.equal((await fetch(app.origin+'/api/knowledge')).status,401);
  const note={title:'Walnut camera profile',app_id:'pupster-studio',text:'Walnut camera profile uses the selected USB camera.'};assert.equal((await request('/api/knowledge','POST',{revision:0,document:note})).status,200);const exported=await request('/api/backup?kind=knowledge');assert.equal(exported.data.format,'pupster-sprocket-knowledge');assert.equal(exported.data.documents.length,1);assert.equal(exported.data.chats,undefined);
  const id=(await request('/api/chats','POST',{})).data.chat.id;
  const reply=await request('/api/chats/'+id+'/messages','POST',{text:'How does the Walnut camera profile work in Pupster Studio?',client_message_id:'camera-question',revision:0});assert.equal(reply.data.reply.mode,'local-model');assert.equal(prompts,1);
  const retry=await request('/api/chats/'+id+'/messages','POST',{text:'How does the Walnut camera profile work in Pupster Studio?',client_message_id:'camera-question',revision:0});assert.equal(retry.data.chat.messages.length,2);assert.equal(prompts,1);
  await app.close();app=await startServer({dataDir,model:fake});cookie=await login();
  assert.equal((await request('/api/knowledge')).data.documents.length,1);assert.equal((await request('/api/chats/'+id)).data.chat.messages[1].metadata.mode,'local-model');
});

test('a long question keeps its final technical constraint in the local model prompt',async t=>{
  const {facts}=fixture(t);let received='';const model={installed:true,complete:async messages=>{received=messages.at(-1).content;return 'Check the microphone in Settings > Audio.';}};
  const brain=new SprocketBrain({engine,knowledge:facts,model});const text='I am using Pupster Studio. '+('Please help me with this recording. '.repeat(90))+'My final constraint is that the USB microphone must remain selected.';
  const chat={app_id:'pupster-studio',context:{},messages:[]};await brain.respond({text,chat,prepared:engine.respond({text,appId:chat.app_id})});
  assert.match(received,/USB microphone must remain selected\.$/);assert.ok(received.length>2000);
});
