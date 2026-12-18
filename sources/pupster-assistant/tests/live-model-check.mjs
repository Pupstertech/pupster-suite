// Optional real inference check. Supply model.gguf and llama-server paths.
// Uses only synthetic conversations and disposable data; no provider account.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startServer} from '../server/local.mjs';
import {LocalModel} from '../server/model.mjs';
if(!process.argv[2]||!process.argv[3])throw new Error('Usage: node tests/live-model-check.mjs /path/model.gguf /path/llama-server');
const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-real-model-'));
console.log('Checking Sprocket update 6 with the local model.');
const model=new LocalModel({dataDir,modelPath:path.resolve(process.argv[2]),runtimePath:path.resolve(process.argv[3])});
const app=await startServer({dataDir,model});
const login=await fetch(app.origin+'/launch?token='+app.token,{redirect:'manual'});const cookie=login.headers.get('set-cookie').split(';')[0];
const request=async(url,method='GET',body)=>{const response=await fetch(app.origin+url,{method,headers:{Cookie:cookie,Origin:app.origin,'Content-Type':'application/json','X-Sprocket-Request':'1'},body:body===undefined?undefined:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,200,response.status+': '+JSON.stringify(data));return data;};
let chat;
async function question(text){const result=await request('/api/chats/'+chat.id+'/messages','POST',{text,revision:chat.revision,client_message_id:'live-'+chat.revision});chat=result.chat;console.log(JSON.stringify({question:text,mode:result.reply.mode,reply:result.reply.text}));return result.reply;}
try{
  const created=await fetch(app.origin+'/api/chats',{method:'POST',headers:{Cookie:cookie,Origin:app.origin,'Content-Type':'application/json','X-Sprocket-Request':'1'},body:'{}'});assert.equal(created.status,201);chat=(await created.json()).chat;
  for(const text of ['i have a problem with my router','What?','i have a problem with my modem']){
    const r=await question(text);assert.equal(r.mode,'repair-guide');assert.match(r.question,/main problem/);assert.equal(chat.context.repair.topic,null);assert.doesNotMatch(r.text,/Senior Admin|company name|problem report/i);
  }
  const comparison=await question('What is the difference between Pupster Studio and Pupster Video?');assert.equal(comparison.mode,'local-model');assert.match(comparison.text,/record|stream/i);assert.match(comparison.text,/play|watch/i);assert.doesNotMatch(comparison.text,/Video (?:is|serves as) (?:the |a )?(?:playback and )?editing tool/i);
  const mic=await question('My voice is missing from the recording in Pupster Studio. What should I check?');assert.equal(mic.mode,'local-model');assert.match(mic.text,/microphone|Audio Mixer/i);assert.equal(chat.context.appId,'pupster-studio');
  const simpler=await question('Could you put that in really easy words?');assert.equal(simpler.mode,'local-model');assert.match(simpler.text,/microphone|mic|record|sound|audio/i);assert.equal(chat.context.appId,'pupster-studio');
  await request('/api/knowledge','POST',{revision:0,document:{title:'Walnut webcam profile',app_id:'pupster-studio',text:'The Walnut webcam profile in our Pupster Studio guide uses 640 by 360 resolution. This is a demonstration profile, not a built-in feature.'}});
  const custom=await question('What resolution does our Walnut webcam profile use in Pupster Studio?');assert.equal(custom.mode,'local-model');assert.match(custom.text,/640/);assert.match(custom.text,/360/);
  const phone=await question('My iPhone 13 will not charge.');assert.equal(phone.mode,'repair-guide');assert.equal(phone.steps.length,1);assert.equal(chat.context.repair.topic,'charge');
  const why=await question('Why should I try a different compatible cable?');assert.equal(why.mode,'local-model');assert.match(why.text,/cable|charger/i);assert.doesNotMatch(why.text,/hairdryer|factory reset|pry/i);assert.equal(chat.context.repair.index,0);
  const after=await question('That did not work.');assert.equal(after.mode,'repair-guide');assert.equal(chat.context.repair.index,1);
  const home=await question('Our TP-Link Archer AX55 home internet is slow on all our devices.');assert.equal(home.mode,'repair-guide');assert.equal(chat.context.repair.networkScope,'all');
  const wired=await question('Why should I compare wired and Wi-Fi speeds?');assert.ok(['local-model','repair-guide'].includes(wired.mode));assert.match(wired.text,/wired|ethernet/i);assert.match(wired.text,/wireless|wi.?fi/i);assert.match(wired.text,/coverage|interference|radio|signal/i);assert.equal(chat.context.repair.index,0);assert.equal(chat.context.repair.topic,'slow-network');
  const homeNext=await question('That did not work.');assert.equal(homeNext.mode,'repair-guide');assert.equal(chat.context.repair.index,1);assert.equal(chat.context.repair.topic,'slow-network');assert.match(homeNext.steps[0],/Compare more than one website/);
  const update=await question('i need help with my phone, how do  update it?');assert.equal(chat.context.repair.topic,'update-install');assert.match(update.question,/iPhone.*Android/);
  const android=await question('Android');assert.equal(android.steps.length,3);assert.match(android.steps.join(' '),/Settings.*Software update/);
  await question('I do not know the model');
  for(let i=0;i<3;i++){const feedback=await question('It did not help');assert.equal(chat.context.repair.index,0);assert.match(feedback.text,/Which part did not work/);assert.doesNotMatch(feedback.text,/repair inspection|qualified repair/);}
  console.log('Real local-model API checks passed: Pupster app help, phone repair help, household network explanations, failed-check progression and an immediate knowledge update.');
}finally{await app.close();rmSync(dataDir,{recursive:true,force:true});}
