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
function fixture(t,seed={}){
  const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-updates-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
  const engine=new SprocketEngine({knowledge}),facts=new KnowledgeBase({root,dataDir,knowledge});
  const brain=new SprocketBrain({engine,knowledge:facts,model:{installed:true,complete:async()=>{throw new Error('Checked update procedures do not need generated menus.');}}});
  let chat={app_id:'auto',context:{},messages:[],...seed};
  return {get chat(){return chat;},async ask(text,choiceId){const prepared=engine.respond({text,appId:chat.app_id,context:chat.context,choiceId});const r=await brain.respond({text,chat,prepared,choiceId});chat={...chat,context:r.context,messages:[...chat.messages,{role:'user',text},{role:'assistant',text:r.text}]};return r;}};
}
test('the reported Android update conversation gives instructions and never counts failed repair checks',async t=>{
  const f=fixture(t);let r=await f.ask('i need help with my phone, how do  update it?');assert.equal(r.context.repair.topic,'update-install');assert.match(r.question,/iPhone.*Android/);
  r=await f.ask('Android','repair:platform:android');assert.equal(r.steps.length,3);assert.match(r.steps.join(' '),/Settings.*Software update/);assert.doesNotMatch(r.question,/model/);
  r=await f.ask('I do not know the model');assert.match(r.steps.join(' '),/Settings/);
  for(let i=0;i<4;i++){r=await f.ask('It did not help');assert.equal(r.context.repair.index,0);assert.equal(r.context.repair.awaiting,'update-clarify');assert.match(r.question,/screen/);assert.doesNotMatch(r.text,/inspection|qualified repair|basic checks have not solved|Check [123] of/);assert.ok(r.choices.some(c=>c.id==='repair:update:menu'));}
});
test('routine update instructions do not require a serial number, exact model or assumed error',async t=>{
  const f=fixture(t);const r=await f.ask('How can I update my Android phone?');assert.equal(r.steps.length,3);assert.equal(r.context.repair.model,null);assert.doesNotMatch(r.text,/exact error|fault|failing/);assert.ok(r.sources[0].url.includes('7680439'));
});
test('known Galaxy and Pixel models get their own update menu paths',async t=>{
  for(const [device,pathPattern,absent] of [['Samsung Galaxy S20',/Settings > Software update > Download and install/,/Settings > System > Software updates/],['Google Pixel 7',/Settings > System > Software updates/,/Settings > Software update > Download and install/]]){
    const f=fixture(t);const r=await f.ask('How do I update my '+device+'?');assert.equal(r.context.repair.topic,'update-install');assert.match(r.steps[1],pathPattern);assert.doesNotMatch(r.steps[1],absent);
  }
});
test('update requests, missing-menu questions and reported failures have different intents',async t=>{
  for(const [question,topic] of [['How do I upgrade Android on my phone?','update-install'],['I cannot find the software update menu on my Android phone.','update-install'],['I cannot see Software update on my Android phone.','update-install'],['My Android update keeps failing.','update'],['I have trouble updating my Android phone.','update'],['My iPhone update will not install.','update'],['How do I update the apps on my Android phone?','update-apps'],['The app update on my Android phone is failing.','update-apps-error']]){
    const f=fixture(t);const r=await f.ask(question);assert.equal(r.context.repair.topic,topic,question);
  }
});
test('app updates use the store rather than a system software update',async t=>{
  for(const [device,store] of [['Android phone',/Google Play Store/],['iPhone',/App Store/],['iPad',/App Store/]]){
    const f=fixture(t);const r=await f.ask('How do I update apps on my '+device+'?');assert.equal(r.steps.length,3);assert.match(r.steps.join(' '),store);assert.doesNotMatch(r.steps.join(' '),/General > Software Update|System > Software updates/);
  }
});
test('a reported update failure asks for the actual screen before proposing a fix',async t=>{
  const f=fixture(t);let r=await f.ask('My Android software update is failing.');assert.equal(r.steps.length,0);assert.match(r.question,/exact error/);assert.doesNotMatch(r.question,/make and model/);
  r=await f.ask('Not enough storage','repair:update:space');assert.equal(r.context.repair.updateIssue,'space');assert.match(r.question,/free space/);assert.doesNotMatch(r.text,/erase|factory reset|repair inspection/i);
  const g=fixture(t);await g.ask('How do I update my Android phone?');r=await g.ask("I don't have enough storage for the update.");assert.equal(r.context.repair.updateIssue,'space');assert.match(r.question,/free space/);assert.doesNotMatch(r.question,/brand/);
});
test('a missing Android menu asks for the brand and then shows the matching path',async t=>{
  const f=fixture(t);await f.ask('How do I update my Android phone?');let r=await f.ask('I cannot find that menu','repair:update:menu');assert.equal(r.context.repair.topic,'update-install');assert.match(r.question,/brand/);
  r=await f.ask('Samsung Galaxy','repair:update:brand:samsung');assert.match(r.text,/Settings > Software update > Download and install/);assert.doesNotMatch(r.text,/exact error|physical repair/);
});
test('up to date is an offered-update status rather than an installation fault',async t=>{
  const f=fixture(t);await f.ask('How do I update my Android phone?');const r=await f.ask('It says up to date','repair:update:current');assert.match(r.text,/no update is being offered/);assert.match(r.text,/older device/);assert.doesNotMatch(r.text,/failed|broken|inspection|guaranteed/i);
});
test('old saved how-to chats recover from the previous failed-update checklist',async t=>{
  const f=fixture(t,{context:{appId:'phone-help',repair:{kind:'phone',platform:'android',model:'Model not known',topic:'update',index:3,tried:['repair:phone:update:conditions'],awaiting:'finished'},pendingChoices:[]},messages:[{role:'user',text:'i need help with my phone, how do update it?'},{role:'assistant',text:'Record the exact error before changing anything.'},{role:'user',text:'It did not help'}]});
  const r=await f.ask('It did not help');assert.equal(r.context.repair.topic,'update-install');assert.equal(r.context.repair.index,0);assert.equal(r.steps.length,3);assert.match(r.steps.join(' '),/Settings/);assert.doesNotMatch(r.text,/inspection|exact error/);
});
test('an old next-check button recovers the how-to request without advancing a nonexistent fault',async t=>{
  const f=fixture(t,{context:{repair:{kind:'phone',platform:'android',model:'Model not known',topic:'update',index:1,awaiting:'result'},pendingChoices:[{id:'repair:next',label:'It did not help',kind:'repair'}]},messages:[{role:'user',text:'How do I update my phone?'},{role:'assistant',text:'Record the exact error.'}]});
  const r=await f.ask('It did not help','repair:next');assert.equal(r.context.repair.topic,'update-install');assert.equal(r.steps.length,3);assert.equal(r.context.repair.index,0);
});
test('a completed update closes the task without claiming Sprocket performed it',async t=>{
  const f=fixture(t);await f.ask('How do I update my Android phone?');const r=await f.ask('The update is complete','repair:update:done');assert.equal(r.context.repair.awaiting,'closed');assert.doesNotMatch(r.text,/I (?:have )?updated/);
});
test('Windows and Mac routine updates also skip the hardware-model gate',async t=>{
  for(const [device,expected] of [['Windows computer',/Windows Update/],['Mac',/Software Update/]]){
    const f=fixture(t);const r=await f.ask('How do I update my '+device+'?');assert.equal(r.steps.length,3);assert.match(r.steps.join(' '),expected);assert.doesNotMatch(r.question,/model|error/);
  }
});
test('damage and post-update startup faults retain their existing safety and fault paths',async t=>{
  const f=fixture(t);const danger=await f.ask('How do I update my iPhone 13? Its battery is swollen.');assert.equal(danger.context.repair.awaiting,'hazard');assert.equal(danger.steps.length,0);
  const g=fixture(t);const fault=await g.ask('After the update my iPhone 13 will not turn on.');assert.equal(fault.context.repair.topic,'no-power');
});
test('update choices and intent survive a real API restart and duplicate-message retry',async t=>{
  const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-update-api-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
  const model={installed:false,status:()=>({installed:false}),close:async()=>{}};let app=await startServer({dataDir,model});t.after(async()=>{if(app)await app.close();});let cookie;
  const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});cookie=r.headers.get('set-cookie').split(';')[0];};await login();
  const request=async(url,method='GET',body)=>{const r=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'X-Sprocket-Request':'1','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;};
  let chat=(await request('/api/chats','POST',{})).chat;chat=(await request('/api/chats/'+chat.id+'/messages','POST',{text:'How do I update my Android phone?',revision:chat.revision,client_message_id:'update-start'})).chat;
  await app.close();app=await startServer({dataDir,model});await login();chat=(await request('/api/chats/'+chat.id)).chat;assert.equal(chat.context.repair.topic,'update-install');
  const body={text:'I cannot find that menu',choice_id:'repair:update:menu',revision:chat.revision,client_message_id:'update-menu'};
  const next=await request('/api/chats/'+chat.id+'/messages','POST',body);assert.match(next.reply.question,/brand/);const retry=await request('/api/chats/'+chat.id+'/messages','POST',body);assert.equal(retry.chat.messages.length,next.chat.messages.length);assert.equal(retry.chat.context.repair.topic,'update-install');
});
