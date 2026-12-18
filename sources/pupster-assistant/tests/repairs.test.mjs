import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {SprocketEngine} from '../server/engine.mjs';
import {KnowledgeBase} from '../server/knowledge.mjs';
import {SprocketBrain} from '../server/brain.mjs';
import {startServer} from '../server/local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const knowledge = JSON.parse(readFileSync(path.join(root, 'knowledge/answers.json')));
function fixture(t, model = {installed:false}) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'sprocket-repair-'));
  t.after(() => rmSync(dataDir, {recursive:true, force:true}));
  const engine = new SprocketEngine({knowledge});
  const facts = new KnowledgeBase({root, dataDir, knowledge});
  const brain = new SprocketBrain({engine, knowledge:facts, model});
  let chat = {app_id:'auto', context:{}, messages:[]};
  return {dataDir, facts, get chat(){return chat;}, async ask(text, choiceId){
    const prepared = engine.respond({text, appId:chat.app_id, context:chat.context, choiceId});
    const reply = await brain.respond({text, chat, prepared, choiceId});
    chat = {...chat, context:reply.context, messages:[...chat.messages,{role:'user',text},{role:'assistant',text:reply.text}]};
    return reply;
  }};
}

test('an unspecified phone fault asks device type and model rather than a Pupster app', async t => {
  const f = fixture(t);
  let r = await f.ask('My cell phone will not charge.');
  assert.match(r.question, /iPhone.*Android/); assert.equal(r.context.repair.topic,'charge');
  r = await f.ask('Android', 'repair:platform:android');
  assert.match(r.question,/make and model/);
  r = await f.ask('Samsung Galaxy S20');
  assert.equal(r.mode,'repair-guide'); assert.equal(r.context.repair.model,'Samsung Galaxy S20');
  assert.equal(r.steps.length,1); assert.match(r.steps[0],/compatible charger/);
  assert.ok(r.sources[0].url.startsWith('https://'));
});

test('charging advice still works when charge is also a billing keyword', async t => {
  const f=fixture(t); const r=await f.ask('My iPhone 13 does not charge.');
  assert.equal(r.context.repair.topic,'charge'); assert.match(r.steps[0],/charger/);
  assert.doesNotMatch(r.text,/NZ\$200|authoris/);
});

test('failed checks advance once, survive context serialisation, and do not repeat', async t => {
  const f=fixture(t); const a=await f.ask('My iPhone 13 will not charge.');
  const b=await f.ask('That did not work.');
  assert.notDeepEqual(a.steps,b.steps); assert.match(b.steps[0],/inspect/);
  const c=await f.ask('It did not help','repair:next');
  assert.match(c.steps[0],/30 minutes/);
  assert.equal(c.context.repair.tried.length,2);
  assert.equal(JSON.parse(JSON.stringify(c.context)).repair.index,2);
});

test('previously attempted restarts and charger swaps are not prescribed again', async t => {
  const f=fixture(t); const r=await f.ask('My Windows Dell Latitude 5420 is slow. I have already restarted it.');
  assert.match(r.steps[0],/Task Manager/);
  const phone=fixture(t); const p=await phone.ask('My iPhone 13 will not turn on. I already tried another charger and cable.');
  assert.match(p.steps[0],/Volume Up/); assert.doesNotMatch(p.steps[0],/30 minutes/);
});

test('force restart instructions differ for iPhone 7, newer iPhone and Samsung', async t => {
  for(const [model,expected,absent] of [['iPhone 7',/Side and Volume Down/,/Volume Up/],['iPhone 13',/Volume Up/,/Home and Side/],['Samsung S20',/at least 7 seconds/,/Volume Up/]]){
    const f=fixture(t); await f.ask('My '+model+' will not turn on.');
    const r=await f.ask('That did not work.');
    assert.match(r.steps[0],expected); assert.doesNotMatch(r.steps[0],absent);
  }
});

test('unknown model never receives an invented restart button combination', async t => {
  const f=fixture(t); await f.ask('My Android phone will not turn on.');
  await f.ask('I do not know the model','repair:general');
  const r=await f.ask('It did not help','repair:next');
  assert.match(r.steps[0],/exact model/); assert.doesNotMatch(r.steps[0],/Volume Up|Volume Down/);
});

test('Windows display troubleshooting uses Windows checks without contaminating phone help', async t => {
  const f=fixture(t); const r=await f.ask('My Windows Dell Latitude 5420 has a black screen.');
  assert.equal(r.context.repair.platform,'windows');
  const next=await f.ask('That did not work.'); assert.match(next.steps[0],/Windows \+ Ctrl \+ Shift \+ B/);
  const phone=await f.ask('My iPhone 13 will not charge.');
  assert.equal(phone.context.repair.platform,'ios'); assert.match(phone.steps[0],/charger/);
});

test('liquid, swollen batteries and smoke stop routine charging and stay stopped on follow-up', async t => {
  for(const text of ['My iPhone 13 is wet and will not charge.','My laptop battery is swollen.','The battery is smoking.']){
    const f=fixture(t); const r=await f.ask(text); assert.equal(r.context.repair.awaiting,'hazard');
    assert.equal(r.steps.length,0); assert.match(r.text,/Stop|Disconnect/);
    if(text.includes('smoking'))assert.match(r.text,/safe place and call 111/);
    const after=await f.ask('Next step'); assert.equal(after.context.repair.awaiting,'hazard');
    assert.doesNotMatch(after.steps.join(' '),/charger|restart|power button/);
  }
});

test('negated liquid and battery symptoms do not become a damage diagnosis', async t => {
  const f=fixture(t); const r=await f.ask('My iPhone 13 will not charge. It is not wet and the battery is not swollen.');
  assert.notEqual(r.context.repair.awaiting,'hazard'); assert.equal(r.context.repair.topic,'charge');
});

test('physical parts and resets require exact-model preparation without imaginary disassembly', async t => {
  const f=fixture(t); const r=await f.ask('I want to replace the battery in my iPhone 13.');
  assert.equal(r.context.repair.topic,'hardware'); assert.match(r.steps[0],/repair manual/);
  assert.doesNotMatch(r.steps.join(' '),/pry|heat gun|screwdriver|solder/);
  const g=fixture(t); const reset=await g.ask('Factory reset my Windows Dell Latitude 5420.');
  assert.equal(reset.context.repair.topic,'reset'); assert.match(reset.text,/erase/);
  assert.doesNotMatch(reset.steps.join(' '),/click.*(?:erase|reset)|format c:/i);
});

test('repair choices are scoped to the saved turn and a return to Pupster clears repair state', async t => {
  const f=fixture(t); await f.ask('My iPhone 13 will not charge.');
  const stale=await f.ask('Android','repair:platform:android');
  assert.match(stale.text,/no longer current/);
  const r=await f.ask('What is Pupster Studio?'); assert.equal(r.context.repair,null);
  assert.equal(r.context.appId,'pupster-studio');
});

test('the local model explains a current repair step using its guide and owner notes', async t => {
  let prompt;
  const f=fixture(t,{installed:true,complete:async messages=>{prompt=messages;return 'Testing a different compatible cable helps check whether the cable is the cause.';}});
  f.facts.save({app_id:'phone-help',title:'Our cable test bench',text:'Our cable test bench uses a labelled known-good compatible cable.'},0);
  await f.ask('My iPhone 13 will not charge.'); const r=await f.ask('Why should I try that cable check?');
  assert.equal(r.mode,'local-model'); assert.match(prompt[0].content,/iPhone 13/);
  assert.match(prompt[0].content,/known-good compatible cable/); assert.equal(r.context.repair.index,0);
  assert.equal(r.repairFacts,undefined); assert.equal(r.repairExplanation,undefined);
});

test('an unchecked physical action from the model falls back to the current checked guide', async t => {
  const f=fixture(t,{installed:true,complete:async()=> 'Use a hairdryer to heat the phone and pry the charging port out.'});
  await f.ask('My iPhone 13 will not charge.');
  const r=await f.ask('Explain that in easy words.');
  assert.equal(r.mode,'repair-guide'); assert.doesNotMatch(r.text,/hairdryer|pry/);
});

test('repair context and choices survive a real local-service restart and transport retry', async t => {
  const dir=mkdtempSync(path.join(os.tmpdir(),'sprocket-repair-api-')); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const model={installed:false,status:()=>({installed:false}),close:async()=>{}};
  let app=await startServer({dataDir:dir,model}); t.after(async()=>{if(app)await app.close();});
  let cookie;
  const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});cookie=r.headers.get('set-cookie').split(';')[0];};
  await login();
  const request=async(url,method='GET',body)=>{const r=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'Content-Type':'application/json','X-Sprocket-Request':'1'},body:body===undefined?undefined:JSON.stringify(body)});const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;};
  let chat=(await request('/api/chats','POST',{})).chat;
  const a=await request('/api/chats/'+chat.id+'/messages','POST',{text:'My iPhone 13 will not charge.',revision:chat.revision,client_message_id:'repair-start'}); chat=a.chat;
  await app.close();app=await startServer({dataDir:dir,model});await login();
  chat=(await request('/api/chats/'+chat.id)).chat;assert.equal(chat.context.repair.index,0);
  const b={text:'It did not help',choice_id:'repair:next',revision:chat.revision,client_message_id:'repair-next'};
  const next=await request('/api/chats/'+chat.id+'/messages','POST',b);assert.equal(next.chat.context.repair.index,1);
  const retry=await request('/api/chats/'+chat.id+'/messages','POST',b);assert.equal(retry.chat.messages.length,4);assert.equal(retry.chat.context.repair.index,1);
  const meta=await request('/api/meta');assert.equal(meta.repair_guide_count,knowledge.repair_support.guide_count);
});
