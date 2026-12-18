import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, mkdir, readFile, writeFile, chmod, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';

test('Local startup ignores a hosted URL, uses loopback and preserves accounts and approved records after restart', async()=>{
 const folder=await mkdtemp(resolve(tmpdir(),'pupster-local-'));
 const appRoot=resolve(import.meta.dirname,'..');
 const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
 const address=`http://127.0.0.1:${port}`,opened=resolve(folder,'opened.txt'),bin=resolve(folder,'bin');await mkdir(bin);
 const opener=resolve(bin,process.platform==='darwin'?'open':'xdg-open');
 await writeFile(opener,'#!/bin/sh\nprintf "%s\\n" "$1" > "$PUPSTER_TEST_OPEN"\n');await chmod(opener,0o755);
 const env={...process.env,PORT:String(port),HOST:'127.0.0.1',PUPSTER_HQ_DATA_DIR:resolve(folder,'data'),PUPSTER_HQ_CLOUD_URL:'https://must-not-open.invalid',PUPSTER_TEST_OPEN:opened,PATH:bin+':'+process.env.PATH};delete env.PUPSTER_PUBLIC_ORIGIN;delete env.PUPSTER_MAIL_SECRET;
 let child;
 async function start(script){child=spawn(process.execPath,[script],{cwd:appRoot,env,stdio:['ignore','ignore','pipe']});let errors='';child.stderr.on('data',b=>errors+=b);for(let i=0;i<100;i++){try{const r=await fetch(address+'/api/health');if(r.ok)return;}catch{}if(child.exitCode!==null)throw new Error('Local server stopped: '+errors);await new Promise(r=>setTimeout(r,30));}throw new Error('Local server did not start: '+errors);}
 async function stop(){if(!child||child.exitCode!==null)return;const current=child;const done=once(current,'exit');current.kill('SIGTERM');let timer;await Promise.race([done,new Promise((_,reject)=>{timer=setTimeout(()=>{current.kill('SIGKILL');reject(new Error('Local test process did not stop'));},3000);})]).finally(()=>clearTimeout(timer));child=null;}
 let admin={},staff={};
 async function request(actor,path,method='GET',body){const headers={Origin:address,'Content-Type':'application/json'};if(actor.cookie)headers.Cookie=actor.cookie;if(actor.csrf)headers['X-CSRF-Token']=actor.csrf;const response=await fetch(address+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await response.json();if(response.headers.has('Set-Cookie'))actor.cookie=response.headers.get('Set-Cookie').split(';')[0];if(data.csrf)actor.csrf=data.csrf;return{status:response.status,data};}
 try{
  await start('scripts/launch.mjs');let url;for(let i=0;i<50;i++){try{url=(await readFile(opened,'utf8')).trim();break;}catch{}await new Promise(r=>setTimeout(r,20));}assert.equal(url,address);
  assert.equal((await request(admin,'/api/auth/login','POST',{username:'admin',password:'admin'})).status,200);
  assert.equal((await request(admin,'/api/auth/password','POST',{currentPassword:'admin',newPassword:'Disposable local admin 422!',confirmPassword:'Disposable local admin 422!'})).status,200);
  assert.equal((await request(admin,'/api/users','POST',{name:'Local staff',username:'local-staff',role:'staff',password:'Temporary local staff 422!'})).status,201);
  assert.equal((await request(staff,'/api/auth/login','POST',{username:'local-staff',password:'Temporary local staff 422!'})).status,200);
  assert.equal((await request(staff,'/api/auth/password','POST',{currentPassword:'Temporary local staff 422!',newPassword:'Disposable local staff 422!',confirmPassword:'Disposable local staff 422!'})).status,200);
  const current=(await request(staff,'/api/data/contacts')).data;
  const proposal=await request(staff,'/api/data/contacts','PUT',{version:current.version,value:[{id:'local-contact',name:'Persisted local contact'}]});assert.equal(proposal.status,202);
  assert.deepEqual((await request(admin,'/api/data/contacts')).data.value,[]);
  assert.equal((await request(admin,'/api/approvals/'+proposal.data.id+'/approve','POST',{reason:'Local persistence test'})).status,200);
  await stop();await start('server/local.mjs');admin={};
  assert.equal((await request(admin,'/api/auth/login','POST',{username:'admin',password:'Disposable local admin 422!'})).status,200);
  assert.equal((await request(admin,'/api/data/contacts')).data.value[0].id,'local-contact');
  assert.equal((await request(admin,'/api/approvals/'+proposal.data.id)).data.status,'approved');
  const file=await readFile(resolve(folder,'data/workspace.sqlite'));assert.ok(file.length>0);
 }finally{await stop();await rm(folder,{recursive:true,force:true});}
});
