// Optional developer check: needs Playwright + Chromium. Not required by users.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync,rmSync,readFileSync,mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/local.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const dataDir=mkdtempSync(path.join(os.tmpdir(),'sprocket-browser-'));
const screenshots=process.env.SPROCKET_QA_SCREENSHOTS;
if(screenshots)mkdirSync(screenshots,{recursive:true});
let app=await startServer({dataDir});
const browser=await chromium.launch({headless:true,executablePath:process.env.SPROCKET_CHROMIUM||undefined});
const errors=[],remote=[];
async function send(page,text){
 await page.waitForFunction(()=>document.querySelector('#message-form')?.getAttribute('aria-busy')!=='true');
 const previous=await page.locator('.message.assistant').count();
 await page.locator('#message-input').fill(text);await page.locator('#send-button').click();
 await page.waitForFunction(count=>document.querySelectorAll('.message.assistant').length===count&&document.querySelector('#save-state')?.textContent==='Saved on this computer'&&document.querySelector('#message-form')?.getAttribute('aria-busy')==='false',previous+1);
}
try{
 const context=await browser.newContext({viewport:{width:1280,height:840},acceptDownloads:true});const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(app.origin))remote.push(r.url());});
 await page.goto(app.origin+'/launch?token='+app.token);await page.waitForFunction(()=>document.querySelector('#meta-version')?.textContent==='0.2.0');
 assert.match(await page.locator('.welcome h2').textContent(),/Sprocket/);
 if(screenshots)await page.screenshot({path:path.join(screenshots,'sprocket-welcome.png')});assert.equal(await page.locator('.welcome img.sprocket-character').count(),1);
 await page.locator('[data-prompt]').first().click();await page.waitForFunction(()=>document.querySelectorAll('.message.assistant').length>0);
 assert.match(await page.locator('#messages').textContent(),/starting window|prepared|launcher/i);
 assert.ok(!/I apologise/.test(await page.locator('#messages').textContent()),'starter prompt must have a useful answer');
 await page.locator('#new-chat').click();await page.locator('#app-select').selectOption('assistant');
 await send(page,'Where will my assistant conversations be stored?');assert.match(await page.locator('#messages').textContent(),/saved automatically/);
 const activeId=await page.evaluate(async()=>{const x=await fetch('/api/chats').then(r=>r.json());return x.chats[0].id;});
 if(screenshots)await page.screenshot({path:path.join(screenshots,'sprocket-chat.png')});
 await page.locator('#settings-button').click();await page.waitForFunction(()=>document.querySelector('#settings-dialog').hasAttribute('open'));
 assert.equal(await page.locator('#meta-update').textContent(),'Stream and Video help · update 6');
 assert.match(await page.locator('#meta-path').textContent(),/sprocket-browser/);
 const backupPromise=page.waitForEvent('download');await page.locator('#backup-chats').click();const backup=await backupPromise;assert.match(backup.suggestedFilename(),/\.json$/);
 const backupPath=await backup.path();const savedBackup=JSON.parse(readFileSync(backupPath,'utf8'));assert.ok(savedBackup.chats.length>=2);
 await page.locator('#knowledge-button').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status').textContent.startsWith('Ready.'));
 await page.locator('#knowledge-app').selectOption('pupster-studio');await page.locator('#knowledge-title').fill('Walnut camera profile');await page.locator('#knowledge-text').fill('The Walnut camera profile uses the selected USB camera.');await page.locator('#knowledge-save').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status').textContent.startsWith('Saved.'));
 assert.match(await page.locator('#knowledge-list').textContent(),/Walnut camera profile/);
 const knowledgeExportPromise=page.waitForEvent('download');await page.locator('#knowledge-export').click();const knowledgeExport=await knowledgeExportPromise;assert.equal(JSON.parse(readFileSync(await knowledgeExport.path(),'utf8')).documents.length,1);
 await page.locator('.knowledge-import summary').click();await page.locator('#knowledge-import-text').fill(readFileSync(await knowledgeExport.path(),'utf8'));await page.locator('#knowledge-import-button').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status').textContent.startsWith('Imported.'));assert.equal(await page.locator('.knowledge-note').count(),1);
 await page.locator('#knowledge-close').click();

 const reportPromise=page.waitForEvent('download');await page.locator('#report-problem').click();const report=await reportPromise;assert.match(readFileSync(await report.path(),'utf8'),/Not submitted/);
 await page.locator('.history-row.active').hover();await page.locator('.history-row.active .history-actions button').first().click();await page.locator('#rename-input').fill('Saved chat about local history');await page.locator('#rename-form button[type=submit]').click();
 await page.waitForFunction(()=>document.querySelector('#conversation-title').textContent==='Saved chat about local history');
 await page.locator('#history-search').fill('local history');await page.waitForFunction(()=>document.querySelector('#chat-list').textContent.includes('Saved chat about local history'));
 await page.locator('#history-search').fill('');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#chat-list').textContent.includes('Saved chat about local history'));
 await page.getByRole('button',{name:/Saved chat about local history/}).first().click();await page.waitForFunction(()=>document.querySelector('#messages').textContent.includes('saved automatically'));assert.match(await page.locator('#messages').textContent(),/saved automatically/);
 await page.locator('#new-chat').click();await page.locator('#app-select').selectOption('auto');await send(page,'What did we discuss last time about conversations?');
 assert.ok((await page.locator('.reference-link').count())>0,'history reply should link to actual saved chats');
 // Local chat content is never rendered as executable HTML.
 await send(page,'<img src=x onerror=alert(1)>');assert.equal(await page.locator('#messages img[src=x]').count(),0);
 // Simulate an old minimum-version WebKit without native dialog or randomUUID.
 const legacy=await browser.newContext({viewport:{width:1000,height:740},acceptDownloads:true});
 await legacy.addInitScript(()=>{Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true});HTMLDialogElement.prototype.showModal=undefined;HTMLDialogElement.prototype.close=undefined;});
 const old=await legacy.newPage();old.on('pageerror',e=>errors.push(e.message));await old.goto(app.origin+'/launch?token='+app.token);
 await old.waitForFunction(()=>document.querySelector('#meta-version')?.textContent==='0.2.0');await send(old,'What is your name?');assert.match(await old.locator('#messages').textContent(),/Sprocket/);
 await old.locator('#settings-button').click();await old.waitForFunction(()=>document.querySelector('#settings-dialog').hasAttribute('open'));await old.locator('#settings-done').click();
 await old.locator('.history-row.active').hover();await old.locator('.history-row.active .history-actions button').first().click();await old.locator('#rename-input').fill('Legacy WebKit saved chat');await old.locator('#rename-form button[type=submit]').click();
 await old.waitForFunction(()=>document.querySelector('#conversation-title').textContent==='Legacy WebKit saved chat');
 await old.locator('.history-row.active').hover();await old.locator('.history-row.active .history-actions button').last().click();await old.locator('#delete-confirm').click();await old.waitForFunction(()=>!document.querySelector('#chat-list').textContent.includes('Legacy WebKit saved chat'));
 await legacy.close();
 // Stream and Video are distinct selectable apps, with persistent guide steps.
 await page.locator('#new-chat').click();await page.locator('#app-select').selectOption('pupster-stream');
 await send(page,'How do I record a meeting?');
 assert.match(await page.locator('.message.assistant').last().textContent(),/Connect preview/);
 assert.match(await page.locator('.message.assistant').last().textContent(),/Stop & save/);
 await send(page,'one step at a time');
 assert.equal(await page.locator('.message.assistant').last().locator('.answer-steps li').count(),1);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 assert.equal(await page.locator('#app-select').inputValue(),'pupster-stream');
 await send(page,'next step');assert.match(await page.locator('.message.assistant').last().textContent(),/Microphone/);
 await page.locator('#app-select').selectOption('pupster-video');
 await send(page,'How do I play a video?');
 assert.match(await page.locator('.message.assistant').last().textContent(),/Open video/);
 await send(page,'How do I open a stream in Pupster Video?');
 assert.match(await page.locator('.message.assistant').last().textContent(),/Command\+L/);
 assert.doesNotMatch(await page.locator('.message.assistant').last().textContent(),/Connect preview/);
 await page.locator('#settings-button').click();await page.locator('#knowledge-button').click();
 await page.locator('#knowledge-app').selectOption('pupster-stream');
 await page.locator('#knowledge-title').fill('Our meeting setup');
 await page.locator('#knowledge-text').fill('Check the selected USB microphone in Audio before connecting the preview.');
 await page.locator('#knowledge-save').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status')?.textContent.includes('Saved.'));
 await page.locator('#knowledge-app').selectOption('pupster-video');
 assert.equal(await page.locator('#knowledge-app').inputValue(),'pupster-video');
 await page.locator('#knowledge-close').click();
 if(screenshots)await page.screenshot({path:path.join(screenshots,'sprocket-stream-video.png')});
 // Device help uses the same saved chat, real choices and source-link UI.
 await page.locator('#new-chat').click();await send(page,'My iPhone 13 will not charge.');
 assert.equal(await page.locator('.message.assistant').last().locator('.answer-steps li').count(),1);
 assert.match(await page.locator('.message.assistant').last().textContent(),/compatible charger|Device guide/);
 await page.locator('.message.assistant').last().getByRole('button',{name:'It did not help',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 assert.match(await page.locator('.message.assistant').last().textContent(),/inspect the charging connector/);
 await page.locator('#settings-button').click();await page.locator('#knowledge-button').click();
 await page.locator('#knowledge-app').selectOption('phone-help');
 await page.locator('#knowledge-title').fill('Our phone cable checks');await page.locator('#knowledge-text').fill('Use our labelled known-good compatible cable for the first external charging check.');
 await page.locator('#knowledge-save').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status')?.textContent.includes('Saved.'));
 await page.locator('#knowledge-close').click();
 if(screenshots)await page.screenshot({path:path.join(screenshots,'sprocket-phone-help.png')});
 // Repeat the user's screenshot conversation through the real interface.
 await page.locator('#new-chat').click();await send(page,'i have a problem with my router');
 assert.match(await page.locator('.message.assistant').last().textContent(),/main problem/);
 assert.doesNotMatch(await page.locator('.message.assistant').last().textContent(),/Senior Admin|company name|problem report/);
 await send(page,'What?');assert.match(await page.locator('.message.assistant').last().textContent(),/main problem/);
 await send(page,'i have a problem with my modem');assert.match(await page.locator('.message.assistant').last().textContent(),/main problem/);
 if(screenshots){await page.locator('.message.assistant').last().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(screenshots,'sprocket-router-fix.png')});}
 await page.locator('.message.assistant').last().getByRole('button',{name:'No internet',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 assert.match(await page.locator('.message.assistant').last().textContent(),/one device or several/);
 await page.locator('.message.assistant').last().getByRole('button',{name:'Several or all devices',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 await page.locator('.message.assistant').last().getByRole('button',{name:'I do not know the model',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 assert.match(await page.locator('.message.assistant').last().textContent(),/official outage/);
 await page.locator('.message.assistant').last().getByRole('button',{name:'It did not help',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='Saved on this computer');
 assert.match(await page.locator('.message.assistant').last().textContent(),/Ethernet link/);
 await page.locator('#settings-button').click();await page.locator('#knowledge-button').click();
 await page.locator('#knowledge-app').selectOption('household-help');
 await page.locator('#knowledge-title').fill('Our household router checks');await page.locator('#knowledge-text').fill('Our household router checks use a labelled known-good Ethernet cable.');
 await page.locator('#knowledge-save').click();await page.waitForFunction(()=>document.querySelector('#knowledge-status')?.textContent.includes('Saved.'));
 await page.locator('#knowledge-close').click();
 if(screenshots)await page.screenshot({path:path.join(screenshots,'sprocket-household-help.png')});
 // Ordinary phone update requests show the actual task, then clarify feedback.
 await page.locator('#new-chat').click();await send(page,'i need help with my phone, how do  update it?');
 await page.locator('.message.assistant').last().getByRole('button',{name:'Android',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.message.assistant:last-child .answer-steps')&&document.querySelector('#message-form')?.getAttribute('aria-busy')==='false');
 assert.equal(await page.locator('.message.assistant').last().locator('.answer-steps li').count(),3);
 assert.match(await page.locator('.message.assistant').last().textContent(),/Settings.*Software update/);
 await send(page,'I do not know the model');
 for(let i=0;i<3;i++){await send(page,'It did not help');assert.match(await page.locator('.message.assistant').last().textContent(),/Which part did not work/);assert.doesNotMatch(await page.locator('.message.assistant').last().textContent(),/repair inspection|qualified repair/);}
 await page.locator('.message.assistant').last().getByRole('button',{name:'I cannot find that menu',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.message.assistant:last-child')?.textContent.includes('Which brand'));
 await page.locator('.message.assistant').last().getByRole('button',{name:'Samsung Galaxy',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.message.assistant:last-child')?.textContent.includes('Settings > Software update > Download and install'));
 if(screenshots){await page.locator('.message.assistant').last().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(screenshots,'sprocket-android-update-help.png')});}
 await context.close();
 // Reopen the actual local service with the same data directory and new session.
 await app.close();app=await startServer({dataDir});const resumed=await browser.newContext();const reopened=await resumed.newPage();await reopened.goto(app.origin+'/launch?token='+app.token);await reopened.waitForFunction(()=>document.querySelector('#meta-version')?.textContent==='0.2.0');
 const data=await reopened.evaluate(async id=>fetch('/api/chats/'+id).then(r=>r.json()),activeId);assert.equal(data.chat.title,'Saved chat about local history');assert.match(data.chat.messages[1].text,/saved automatically/);
 await resumed.close();assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 console.log('Browser workflows passed: chat/send/search/rename/reopen/history references/export/report/backup/delete, no remote requests, safe text rendering, legacy WebKit fallbacks and real service restart.');
}finally{await browser.close();await app.close();rmSync(dataDir,{recursive:true,force:true});}
