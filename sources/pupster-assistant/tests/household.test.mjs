import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {SprocketEngine} from '../server/engine.mjs';
import {KnowledgeBase} from '../server/knowledge.mjs';
import {SprocketBrain} from '../server/brain.mjs';
import {startServer} from '../server/local.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const knowledge=JSON.parse(readFileSync(path.join(root,'knowledge/answers.json')));
function fixture(t,model={installed:false},seed={}){
  const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-household-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
  const engine=new SprocketEngine({knowledge}),facts=new KnowledgeBase({root,dataDir,knowledge}),brain=new SprocketBrain({engine,knowledge:facts,model});
  let chat={app_id:'auto',context:{},messages:[],...seed};
  return {facts,get chat(){return chat;},async ask(text,choiceId){const prepared=engine.respond({text,appId:chat.app_id,context:chat.context,choiceId});const reply=await brain.respond({text,chat,prepared,choiceId});chat={...chat,context:reply.context,messages:[...chat.messages,{role:'user',text},{role:'assistant',text:reply.text}]};return reply;}};
}
test('the screenshot router and modem conversation asks for the fault without calling the model',async t=>{
  let modelCalls=0;
  const f=fixture(t,{installed:true,complete:async()=>{modelCalls++;return 'Tell your Senior Admin that the modem has the wrong company name.';}});
  for(const text of ['i have a problem with my router','What?','i have a problem with my modem']){
    const r=await f.ask(text);
    assert.equal(r.mode,'repair-guide');assert.equal(r.context.appId,'household-help');
    assert.equal(r.context.repair.topic,null);assert.match(r.question,/main problem/);
    assert.doesNotMatch(r.text,/Senior Admin|company name|problem report/i);
    assert.ok(r.choices.some(c=>c.id==='repair:topic:dropouts'));
  }
  assert.equal(modelCalls,0);
  const r=await f.ask('It keeps disconnecting.');
  assert.equal(r.context.repair.topic,'dropouts');assert.match(r.question,/one device or several/);
});
test('a named router still needs a symptom before any network diagnosis',async t=>{
  const f=fixture(t);let r=await f.ask('I have a problem with my Spark Smart Modem 3.');
  assert.equal(r.context.repair.model,'Spark Smart Modem 3');assert.equal(r.context.repair.topic,null);assert.match(r.question,/main problem/);
  r=await f.ask('It will not power on');assert.equal(r.context.repair.topic,'router-power');assert.equal(r.steps.length,1);
});
test('a confused follow-up cannot be saved as the router model',async t=>{
  const f=fixture(t);await f.ask('Our home internet is not working on all our devices.');
  let r=await f.ask('What?');assert.equal(r.context.repair.model,null);assert.match(r.text,/label|model/);assert.equal(r.context.repair.awaiting,'model');
  r=await f.ask('I do not understand.');assert.equal(r.context.repair.model,null);assert.equal(r.context.repair.topic,'no-internet');
  r=await f.ask('Spark Smart Modem 3');assert.equal(r.context.repair.model,'Spark Smart Modem 3');assert.equal(r.steps.length,1);
});
test('a router question recovers from saved company-support conversation context',async t=>{
  const f=fixture(t,{installed:true,complete:async()=>{throw new Error('A household clarification must not use company facts.');}},{context:{appId:'pupster-company',lastQuestion:'i have a problem with my router',modelTurns:3,lastSteps:['Save problem report and tell your Senior Admin.'],pendingChoices:[],instructionMode:false},messages:[{role:'user',text:'i have a problem with my router'},{role:'assistant',text:'Tell your Senior Admin that your modem has the wrong company name.'}]});
  const r=await f.ask('i have a problem with my modem');assert.equal(r.mode,'repair-guide');assert.equal(r.context.appId,'household-help');assert.match(r.question,/main problem/);assert.deepEqual(r.context.lastSteps,[]);
});
test('unspecified household internet asks whether one or several devices are affected',async t=>{
  const f=fixture(t);let r=await f.ask('Our home internet is not working.');
  assert.equal(r.context.appId,'household-help');assert.match(r.question,/one device|several devices/);
  r=await f.ask('Several or all devices','repair:scope:all');assert.match(r.question,/make and model/);
  r=await f.ask('Spark Smart Modem 3');assert.equal(r.steps.length,1);assert.equal(r.context.repair.networkScope,'all');assert.match(r.steps[0],/official outage/);
});
test('an unknown network scope gets a comparison test before a router change',async t=>{
  const f=fixture(t);await f.ask('The Wi-Fi has stopped working.');const r=await f.ask('I am not sure','repair:scope:unknown');
  assert.match(r.text,/another phone or computer/);assert.doesNotMatch(r.text,/restart.*router|Reset button/);assert.equal(r.context.repair.awaiting,'network-scope');
});
test('a single failing device follows device checks without restarting the whole house',async t=>{
  const f=fixture(t);await f.ask('My router has no internet.');await f.ask('Only one device','repair:scope:one');
  const r=await f.ask('TP-Link Archer AX55');assert.equal(r.context.repair.networkScope,'one');assert.match(r.steps[0],/which device/);
  const p=await f.ask('It is my iPhone 13.');assert.equal(p.context.repair.platform,'ios');assert.equal(p.context.repair.topic,'wifi');assert.match(p.steps[0],/Settings/);
});
test('ordinary phone Wi-Fi questions keep the device-specific path',async t=>{
  const f=fixture(t);const r=await f.ask('My iPhone 13 cannot connect to the router Wi-Fi.');assert.equal(r.context.repair.kind,'phone');assert.equal(r.context.repair.platform,'ios');
});
test('a free-worded scope answer retains the network fault when identifying the phone',async t=>{
  const f=fixture(t);await f.ask('Our home internet is not working.');const r=await f.ask('Only my phone cannot connect.');
  assert.equal(r.context.repair.kind,'phone');assert.equal(r.context.repair.topic,'wifi');assert.match(r.question,/iPhone.*Android/);
});
test('all-device wording wins over a mixed list of phones and computers',async t=>{
  const f=fixture(t);const r=await f.ask('Our phones and computers all have no internet. The whole house is offline.');assert.equal(r.context.repair.kind,'home');assert.equal(r.context.repair.networkScope,'all');assert.doesNotMatch(r.question,/iPhone.*Android/);
});
test('normal router restart and factory reset are explicitly distinguished',async t=>{
  const f=fixture(t);let r=await f.ask('How do I reset my router?');assert.match(r.question,/Which do you mean/);assert.equal(r.choices.length,2);
  r=await f.ask('Normal restart','repair:topic:restart');assert.match(r.question,/model/);
  r=await f.ask('Spark Smart Modem 3');r=await f.ask('It did not help','repair:next');assert.match(r.steps[0],/normal Power or Restart/);assert.match(r.steps[0],/Do not use the pinhole/);
  const reset=fixture(t);await reset.ask('I want to factory reset our router.');r=await reset.ask('I do not know the model','repair:general');assert.match(r.text,/remove Wi-Fi/);assert.doesNotMatch(r.steps.join(' '),/hold.*(?:seconds|button)|press.*Reset/i);
});
test('router checks advance and a previous failed restart is not repeated',async t=>{
  const f=fixture(t);await f.ask('Our TP-Link Archer AX55 has no internet on all our devices. I already restarted the router.');
  await f.ask('That did not work.');await f.ask('That did not work.');const r=await f.ask('That did not work.');assert.equal(r.context.repair.awaiting,'finished');assert.match(r.text,/provider/);
});
test('fibre light interpretation requires a model and never changes the fibre connection',async t=>{
  const f=fixture(t);await f.ask('My fibre ONT has a red LOS light.');const r=await f.ask('I do not know the model','repair:general');
  assert.equal(r.context.repair.topic,'optical-signal');assert.match(r.text,/depend on the exact model/);assert.doesNotMatch(r.text,/red always|definitely|certainly/i);
  const next=await f.ask('It did not help','repair:next');assert.match(next.steps[0],/Do not unplug the thin fibre lead/);
});
test('mesh Wi-Fi is household networking while Pupster Mesh remains its own app',async t=>{
  const f=fixture(t);const r=await f.ask('My TP-Link Deco X20 mesh Wi-Fi node has a weak connection.');assert.equal(r.context.appId,'household-help');assert.equal(r.context.repair.topic,'mesh');
  const a=await f.ask('What is Pupster Mesh?');assert.equal(a.context.repair,null);assert.equal(a.context.appId,'mesh');
});
test('casting, TV input, printers and smart-home devices find their own guides',async t=>{
  for(const [question,platform,topic] of [['My phone cannot cast to the TV.','casting','casting'],['My TV says No Signal on HDMI.','tv','hdmi'],['My printer is offline.','printer','printer-offline'],['My smart plug will not connect.','smart-home','smart-connect'],['My Xbox has lag.','console','gaming-network']]){
    const f=fixture(t);await f.ask(question);const r=await f.ask('I do not know the model','repair:general');assert.equal(r.context.repair.platform,platform);assert.equal(r.context.repair.topic,topic);assert.equal(r.steps.length,1);assert.ok(r.sources.length);
  }
});
test('typing a currently offered household choice works like pressing its button',async t=>{
  const f=fixture(t);await f.ask('Our home internet is down.');let r=await f.ask('Several or all devices');assert.match(r.question,/model/);
  r=await f.ask('I do not know the model');assert.equal(r.context.repair.networkScope,'all');assert.equal(r.steps.length,1);
  r=await f.ask('It is working now');assert.equal(r.context.repair.awaiting,'closed');
});
test('household model explanations can use saved owner notes and reject unreviewed configuration',async t=>{
  let received;
  const f=fixture(t,{installed:true,complete:async messages=>{received=messages;return 'A wired Ethernet comparison avoids Wi-Fi radio interference, so a normal wired result points us towards the wireless link.';}});
  f.facts.save({app_id:'household-help',title:'Home speed comparison',text:'Our home speed comparison uses a labelled known-good blue Ethernet cable.'},0);
  await f.ask('Our TP-Link Archer AX55 internet is slow on all devices.');const r=await f.ask('Explain that in easy words.');assert.equal(r.mode,'local-model');assert.match(received[0].content,/blue Ethernet cable/);
  const bad=fixture(t,{installed:true,complete:async()=> 'Disable your firewall and enable DMZ for every device.'});await bad.ask('Our TP-Link Archer AX55 internet is slow on all devices.');const b=await bad.ask('Explain that in easy words.');assert.equal(b.mode,'repair-guide');assert.doesNotMatch(b.text,/Disable your firewall/);
});
test('an explanation mentioning Wi-Fi speeds keeps the current slow-network path',async t=>{
  const f=fixture(t,{installed:true,complete:async()=> 'A wired Ethernet test avoids the Wi-Fi radio link.'});
  await f.ask('Our TP-Link Archer AX55 home internet is slow on all our devices.');
  const r=await f.ask('Why should I compare wired and Wi-Fi speeds?');
  assert.equal(r.context.repair.topic,'slow-network');assert.equal(r.sources[0].id,'household:router:slow-network');
  const next=await f.ask('That did not work.');assert.equal(next.context.repair.topic,'slow-network');assert.equal(next.context.repair.index,1);assert.match(next.steps[0],/Compare more than one website/);
});
test('a vague network explanation falls back to the checked wired-versus-wireless facts',async t=>{
  const f=fixture(t,{installed:true,complete:async()=> 'Comparing wired and Wi-Fi speeds shows whether the network or gadget is the cause.'});
  await f.ask('Our TP-Link Archer AX55 home internet is slow on all our devices.');const r=await f.ask('Why should I compare wired and Wi-Fi speeds?');
  assert.equal(r.mode,'repair-guide');assert.match(r.text,/wired.*Wi-Fi|Wi-Fi radio/);assert.match(r.text,/coverage or interference/);assert.equal(r.context.repair.topic,'slow-network');
});
test('household routing does not invent a live outage status or request credentials',async t=>{
  const f=fixture(t);await f.ask('I want to check my broadband provider for an outage.');const r=await f.ask('I do not know the model','repair:general');assert.match(r.text,/do not have a live outage result/);assert.doesNotMatch(r.text,/outage in your area|provider is down/);
  const p=fixture(t);await p.ask('My router Wi-Fi password is being rejected.');const q=await p.ask('I do not know the model','repair:general');assert.match(q.text,/can be different/);assert.doesNotMatch(q.question||'',/send.*password|paste.*password/i);
});
test('household progress and scoped choices survive the real API and server restart',async t=>{
  const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-home-api-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
  const model={installed:false,status:()=>({installed:false}),close:async()=>{}};let app=await startServer({dataDir,model});t.after(async()=>{if(app)await app.close();});let cookie;
  const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});cookie=r.headers.get('set-cookie').split(';')[0];};await login();
  const request=async(url,method='GET',body)=>{const r=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'X-Sprocket-Request':'1','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;};
  let chat=(await request('/api/chats','POST',{})).chat;
  const turn=async(text,choice_id)=>{const r=await request('/api/chats/'+chat.id+'/messages','POST',{text,choice_id,revision:chat.revision,client_message_id:'home-'+chat.revision});chat=r.chat;return r.reply;};
  await turn('Our home internet is not working.');await turn('Several or all devices','repair:scope:all');await turn('I do not know the model','repair:general');
  await app.close();app=await startServer({dataDir,model});await login();chat=(await request('/api/chats/'+chat.id)).chat;
  assert.equal(chat.context.repair.networkScope,'all');assert.equal(chat.context.repair.index,0);
  const r=await turn('It did not help','repair:next');assert.equal(r.context.repair.index,1);assert.match(r.steps[0],/Ethernet/);
  const meta=await request('/api/meta');assert.equal(meta.household_guide_count,knowledge.household_support.guide_count);assert.equal(meta.brain_revision,6);assert.equal(meta.update_id,'sprocket-20261018-6');assert.equal(meta.update_label,'Stream and Video help · update 6');
});
