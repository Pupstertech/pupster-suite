import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {SprocketEngine} from '../server/engine.mjs';
import {KnowledgeBase} from '../server/knowledge.mjs';
import {SprocketBrain} from '../server/brain.mjs';
import {startServer} from '../server/local.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const knowledge=JSON.parse(readFileSync(path.join(root,'knowledge/answers.json'),'utf8'));
const engine=new SprocketEngine({knowledge});
function fixture(t){
  const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-media-'));
  t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
  return {dataDir,facts:new KnowledgeBase({root,dataDir,knowledge})};
}

test('Stream, Video and Studio have independent app identities and beginner guides',()=>{
  for(const [name,id] of [['Stream','pupster-stream'],['Video','pupster-video'],['Studio','pupster-studio']]){
    assert.equal(knowledge.apps.filter(a=>a.id===id).length,1);
    const r=engine.respond({text:'How do I use '+name+'?'});
    assert.equal(r.context.appId,id);
    assert.equal(r.answerId,'tutorial:'+id+':start');
  }
  const r=engine.respond({text:'What is Pupster Stream?'});
  assert.equal(r.answerId,'pupster-stream.001');
  assert.match(r.text,/native Mac meeting recorder/);
});
test('a record-meeting request gives actual recording steps rather than a purpose clarification',()=>{
  const r=engine.respond({text:'How do I record a meeting in Pupster Stream?'});
  assert.equal(r.answerId,'tutorial:pupster-stream:start');
  assert.match(r.steps.join(' '),/Load screens & windows/);
  assert.match(r.steps.join(' '),/Connect preview/);
  assert.match(r.steps.join(' '),/Stop & save/);
});
test('Stream audio questions use its native switches and keep Studio mixer guidance separate',t=>{
  const {facts}=fixture(t);
  const text='My voice is missing from the recording in Pupster Stream';
  const r=engine.respond({text});assert.equal(r.answerId,'pupster-stream:microphone');
  const matches=facts.search(text,{appIds:['pupster-stream'],strictApps:true,preferredId:r.answerId});
  assert.equal(matches[0].document.id,r.answerId);
  assert.ok(matches.every(m=>m.document.app_id==='pupster-stream'));
  assert.match(r.steps.join(' '),/Audio.*Microphone/);
  assert.doesNotMatch(r.steps.join(' '),/Audio Mixer|Settings > Audio|OBS/);
  const remote=engine.respond({text:'Stream records me but not the other people'});
  assert.equal(remote.answerId,'pupster-stream:computer-audio');
  assert.match(remote.steps.join(' '),/Computer audio/);
});
test('screen permission loops and locked source settings receive checked Stream instructions',()=>{
  for(const [text,id] of [
    ['Pupster Stream keeps asking for screen recording permission. What should I do?','pupster-stream:screen-permission'],
    ['Why are the source settings locked in Pupster Stream?','pupster-stream:locked-sources']]){
    const r=engine.respond({text});assert.equal(r.answerId,id);assert.match(r.steps.join(' '),/recording|record/);
  }
});
test('Stream Go Live guidance distinguishes 0.2.0 from 0.3.0 and keeps the stream key out of chat',()=>{
  const r=engine.respond({text:'How do I go live in Pupster Stream?'});
  assert.equal(r.answerId,'pupster-stream:go-live');
  assert.match(r.text,/0\.3\.0/);assert.match(r.text,/0\.2\.0/);
  assert.match(r.steps.join(' '),/separate Stream key field/);
  assert.match(r.question,/Do not paste your stream key/);
  assert.equal(engine.respond({text:'Pupster Stream Go Live does nothing'}).answerId,'pupster-stream:live-disabled');
});
test('recording, live delivery and after-save transcription remain separate in Stream',()=>{
  const r=engine.respond({text:'Can Pupster Stream record and go live at the same time?'});
  assert.equal(r.answerId,'pupster-stream:record-and-live');
  assert.match(r.text,/Go Live alone does not save/);assert.match(r.text,/Stopping one keeps the other running/);
  const live=engine.respond({text:'Does Pupster Stream transcribe while someone is speaking?'});
  assert.equal(live.answerId,'pupster-stream:live-transcription');
  assert.match(live.text,/does not provide live captions or live transcription/);
});
test('speaker labels and large-model help include their actual limits and version requirements',()=>{
  const speakers=engine.respond({text:'How do I name the speakers in a Pupster Stream transcript?'});
  assert.equal(speakers.answerId,'pupster-stream:speaker-labels');
  assert.match(speakers.text,/does not automatically know real names/);assert.match(speakers.steps.join(' '),/Save name/);
  const setup=engine.respond({text:'How do I set up transcription in Pupster Stream?'});
  assert.equal(setup.answerId,'pupster-stream:transcription-setup');
  assert.match(setup.text,/large-v3/);assert.match(setup.text,/Check which speech upgrade is installed/);
});
test('Video opens local files with its actual controls and plays Stream MP4 files',()=>{
  const r=engine.respond({text:'How do I play a video in Pupster Video?'});
  assert.equal(r.answerId,'tutorial:pupster-video:start');
  assert.match(r.steps.join(' '),/Open video/);assert.match(r.steps.join(' '),/Command\+O/);
  assert.match(r.steps.join(' '),/Meeting\.mp4/);
});
test('opening a network stream in Video does not select the Stream recording app',()=>{
  const text='How do I open a stream in Pupster Video?';
  assert.deepEqual(engine.detectApps(text).map(a=>a.id),['pupster-video']);
  const r=engine.respond({text});assert.equal(r.answerId,'pupster-video:network');
  assert.match(r.steps.join(' '),/Command\+L/);assert.match(r.text,/watching, not sending/);
  for(const generic of ['My internet stream keeps buffering','The movie has no sound','I want to stream a video']){
    assert.ok(!engine.detectApps(generic).some(a=>['pupster-stream','pupster-video'].includes(a.id)),generic);
  }
});
test('Video subtitles, speed, playlist, sound and display questions stay on their matching guides',()=>{
  for(const [text,id] of [
    ['How do subtitles work in Pupster Video?','subtitle'],
    ['How do I change playback speed in Pupster Video?','speed'],
    ['How do I use the playlist in Pupster Video?','playlist'],
    ['Why is there no sound in Pupster Video?','sound'],
    ['Why is the Pupster Video picture stuck in the corner?','display']]){
    assert.equal(engine.respond({text}).answerId,'pupster-video:'+id,text);
  }
});
test('Video does not promise unavailable upstream delay, style, effects or editing controls',()=>{
  for(const id of ['pupster-video:sync','pupster-video:subtitle-style','pupster-video:effects','pupster-video:editing']){
    const e=engine.byId.get(id);assert.match(e.answer,/does not|no equaliser/);
    assert.doesNotMatch(e.steps.join(' '),/Track Synchronisation|Preferences|equaliser|delay slider/);
  }
  assert.equal(engine.respond({text:'The lips move before the sound in Pupster Video'}).answerId,'pupster-video:sync');
});
test('Stream and Video help remains usable if the model is missing or fails',async t=>{
  const {facts}=fixture(t);
  for(const installed of [false,true]){
    const brain=new SprocketBrain({engine,knowledge:facts,model:{installed,complete:async()=>{throw Error('unavailable');}}});
    for(const text of ['How do I record a meeting in Pupster Stream?','How do I play a video in Pupster Video?']){
      const prepared=engine.respond({text}),r=await brain.respond({text,chat:{app_id:'auto',context:{},messages:[]},prepared});
      assert.equal(r.answerId,prepared.answerId);assert.deepEqual(r.steps,prepared.steps);
    }
  }
});
test('all published Stream and Video question phrasings route to their selected-app guide',()=>{
  for(const entry of knowledge.entries.filter(e=>['pupster-stream','pupster-video'].includes(e.app_id))){
    for(const text of [entry.question,...entry.alternate_questions])assert.equal(engine.respond({text,appId:entry.app_id}).answerId,entry.id,text);
  }
});
test('known upstream-menu substitutions from generated replies fall back to the actual product guide',async t=>{
  const {facts}=fixture(t);
  for(const [text,output] of [
    ['Why is my microphone silent in Pupster Stream?','Open Settings > Audio and then the Audio Mixer.'],
    ['Does Pupster Stream transcribe while someone is speaking?','Enable live captions in the Transcript panel.'],
    ['The lips move before the sound in Pupster Video','Open Tools > Track Synchronisation and adjust audio delay.'],
    ['Can I change how a video looks or sounds during playback?','Open the equaliser to change your audio.']]){
    const selected=text.includes('Stream')?'pupster-stream':'pupster-video';
    const brain=new SprocketBrain({engine,knowledge:facts,model:{installed:true,complete:async()=>output}});
    const prepared=engine.respond({text,appId:selected});
    const r=await brain.respond({text,chat:{app_id:selected,context:{},messages:[]},prepared});
    assert.equal(r.mode,'guide');assert.equal(r.text,prepared.text);assert.notEqual(r.text,output);
  }
});
test('switching Studio to Stream supplies only Stream reference documents to the model',async t=>{
  const {facts}=fixture(t);let messages;
  const brain=new SprocketBrain({engine,knowledge:facts,model:{installed:true,complete:async m=>{messages=m;return 'In Audio, enable Microphone and choose your input.';}}});
  const text='Why is my microphone silent in Pupster Stream?';
  const chat={app_id:'auto',context:{appId:'pupster-studio'},messages:[{role:'user',text:'Why is my microphone silent in Pupster Studio?'}]};
  const r=await brain.respond({text,chat,prepared:engine.respond({text,context:chat.context})});
  assert.equal(r.context.appId,'pupster-stream');assert.equal(r.mode,'local-model');
  assert.ok(r.sources.length>0&&r.sources.every(s=>s.id.startsWith('pupster-stream')||s.id==='tutorial:pupster-stream:start'));
  const factsText=messages[0].content.split('PUPSTER REFERENCE FACTS:')[1];
  assert.doesNotMatch(factsText,/\(pupster-studio,/);assert.match(messages[0].content,/do not substitute Studio\/OBS or VLC menus/);
});
test('owner notes can be added for Stream and Video without replacing chats or one another',t=>{
  const {facts,dataDir}=fixture(t);
  for(const app_id of ['pupster-stream','pupster-video'])facts.save({app_id,title:'Our '+app_id+' test note',text:'Walnut procedure applies to this app only.'},facts.custom.revision);
  const restarted=new KnowledgeBase({root,dataDir,knowledge});
  assert.equal(restarted.custom.documents.length,2);
  assert.equal(restarted.search('Walnut',{appIds:['pupster-stream'],strictApps:true})[0].document.app_id,'pupster-stream');
});
test('Stream selection, step progress and Video switching survive the actual API and restart',async t=>{
  const {dataDir}=fixture(t);const model={installed:false,status:()=>({installed:false}),close:async()=>{}};
  let app=await startServer({dataDir,model});t.after(async()=>{if(app)await app.close();});let cookie;
  const login=async()=>{const r=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});cookie=r.headers.get('set-cookie').split(';')[0];};
  const request=async(url,method='GET',body)=>{const r=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'X-Sprocket-Request':'1','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;};
  await login();const meta=await request('/api/meta');
  assert.ok(meta.apps.some(a=>a.id==='pupster-stream'));assert.ok(meta.apps.some(a=>a.id==='pupster-video'));
  assert.equal(meta.update_label,'Stream and Video help · update 6');
  let chat=(await request('/api/chats','POST',{app_id:'pupster-stream'})).chat;
  const turn=async text=>{const r=await request('/api/chats/'+chat.id+'/messages','POST',{text,revision:chat.revision,client_message_id:'media-'+chat.revision});chat=r.chat;return r.reply;};
  assert.equal((await turn('How do I record a meeting?')).answerId,'tutorial:pupster-stream:start');
  await turn('one step at a time');
  await app.close();app=await startServer({dataDir,model});await login();chat=(await request('/api/chats/'+chat.id)).chat;
  assert.equal(chat.app_id,'pupster-stream');const next=await turn('next step');assert.equal(next.steps.length,1);assert.match(next.steps[0],/Microphone/);
  chat=(await request('/api/chats/'+chat.id,'PATCH',{app_id:'pupster-video',revision:chat.revision})).chat;
  const play=await turn('How do I play a video?');assert.equal(play.context.appId,'pupster-video');assert.equal(play.answerId,'tutorial:pupster-video:start');
});
