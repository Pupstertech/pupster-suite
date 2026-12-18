import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createApplication,passwordHash,keys} from '../server/app.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');sqlite.exec(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));
const db={get:async(s,a=[])=>sqlite.prepare(s).get(...a),all:async(s,a=[])=>sqlite.prepare(s).all(...a),run:async(s,a=[])=>({changes:Number(sqlite.prepare(s).run(...a).changes)}),batch:async ss=>{sqlite.exec('BEGIN');try{ss.forEach(([s,a])=>sqlite.prepare(s).run(...a));sqlite.exec('COMMIT');}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const app=createApplication(db,async file=>{try{return new Response(await readFile(new URL('../public/'+file,import.meta.url)),{headers:{'Content-Type':file.endsWith('.html')?'text/html':'text/javascript'}});}catch{return null;}});
const admin={},staff={},regional={},outsider={};
async function req(actor,path,method='GET',body,extra={}){const headers={'Content-Type':'application/json','Origin':'https://hq.test','User-Agent':'Pupster test suite',...extra};if(actor.cookie)headers.Cookie=actor.cookie;if(actor.csrf&&!Object.hasOwn(extra,'X-CSRF-Token'))headers['X-CSRF-Token']=actor.csrf;const r=await app(new Request('https://hq.test'+path,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.has('Set-Cookie'))actor.cookie=r.headers.get('Set-Cookie').split(';')[0];const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}if(data?.csrf)actor.csrf=data.csrf;return {status:r.status,data,headers:r.headers};}
const login=(actor,username,password)=>req(actor,'/api/auth/login','POST',{username,password});
const change=(actor,currentPassword,newPassword)=>req(actor,'/api/auth/password','POST',{currentPassword,newPassword,confirmPassword:newPassword});
await test('Unauthenticated pages and API cannot be bypassed',async()=>{
 assert.equal((await req({},'/api/bootstrap')).status,401);assert.equal((await req({},'/Contacts%20Page.html')).headers.get('Location'),'/login');assert.equal((await req({},'/server/app.mjs')).status,302);assert.equal((await req({},'/api/data/profile')).status,401);
 const fake=await req({cookie:'pupster_session='+'a'.repeat(64)},'/api/users');assert.equal(fake.status,401);
});
await test('Default admin/admin is real and first password change is required',async()=>{
 assert.equal((await login({},'admin','wrong')).status,401);const r=await login(admin,'admin','admin');assert.equal(r.status,200);assert.equal(r.data.redirect,'/setup');assert.match(r.headers.get('Set-Cookie'),/HttpOnly/);assert.match(r.headers.get('Set-Cookie'),/Secure/);assert.match(r.headers.get('Set-Cookie'),/SameSite=Strict/);
 assert.equal((await req(admin,'/api/bootstrap')).status,403);assert.equal((await change(admin,'admin','short')).status,422);assert.equal((await change(admin,'admin','Testing Admin Passphrase 72!')).status,200);assert.equal((await req(admin,'/api/bootstrap')).status,200);assert.equal((await login({},'admin','admin')).status,401);
 const stored=await db.get('SELECT password_hash FROM users WHERE id=?',['initial-admin']);assert.ok(!stored.password_hash.includes('Testing Admin'));assert.ok(stored.password_hash.startsWith('pbkdf2-staged-v1$'));
});
await test('CSRF, cross-site posts, invalid JSON and invalid input are rejected',async()=>{
 assert.equal((await req(admin,'/api/teams','POST',{name:'Bad'},{'X-CSRF-Token':''})).status,403);
 assert.equal((await req(admin,'/api/teams','POST',{name:'Bad'},{Origin:'https://other.test'})).status,403);
 const r=await app(new Request('https://hq.test/api/teams',{method:'POST',headers:{'Content-Type':'application/json','Cookie':admin.cookie,'X-CSRF-Token':admin.csrf},body:'{bad'}));assert.equal(r.status,400);
 assert.equal((await req(admin,'/api/users','POST',{name:'Bad',username:'<script>',password:'Long Testing Password!33',role:'senior_admin'})).status,422);
});
await test('Real users, team memberships and role restrictions',async()=>{
 for(const [a,name,role]of [[staff,'staff','staff'],[regional,'regional','regional_admin']]){const created=await req(admin,'/api/users','POST',{name,username:name,role,password:'Temporary testing pass 73!'});assert.equal(created.status,201);a.id=created.data.id;assert.equal((await login(a,name,'Temporary testing pass 73!')).status,200);assert.equal((await change(a,'Temporary testing pass 73!','Final testing '+name+' 827!')).status,200);}
 assert.equal((await req(staff,'/api/users','POST',{name:'Escalate'})).status,403);assert.equal((await req(staff,'/api/directory')).status,403);assert.equal((await req(staff,'/api/data/wages')).status,403);assert.equal((await req(staff,'/api/data/webSettings')).status,404);assert.equal((await req(regional,'/api/users','POST',{})).status,403);assert.equal((await req(staff,'/HR%20Page.html')).status,403);assert.equal((await req(staff,'/api/data/unknown')).status,404);
 const users=await req(staff,'/api/users');assert.ok(users.data.every(u=>!u.password_hash&&!('email'in u)));
});
await test('Saved operational records persist and concurrent edits conflict',async()=>{
 const c={id:'contact-a',name:'A real contact',organization:'Test organisation',email:'test@example.test'};const first=await req(admin,'/api/data/contacts','PUT',{version:0,value:[c]});assert.equal(first.status,200);assert.equal(first.data.version,1);
 const second=await req(admin,'/api/data/contacts','PUT',{version:1,value:[{...c,name:'Updated contact'}]});assert.equal(second.status,200);assert.equal(second.data.version,2);
 const stale=await req(admin,'/api/data/contacts','PUT',{version:1,value:[]});assert.equal(stale.status,409);assert.equal(stale.data.record.value[0].name,'Updated contact');
 const race=await Promise.all([req(admin,'/api/data/contacts','PUT',{version:2,value:[{...c,name:'Edit one'}]}),req(admin,'/api/data/contacts','PUT',{version:2,value:[{...c,name:'Edit two'}]})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 const boot=await req(admin,'/api/bootstrap');assert.equal(boot.data.records[keys.contacts].length,1);
 assert.equal((await req(admin,'/api/data/contacts','PUT',{version:3,value:[{id:'bad',name:'JS link',url:'javascript:alert(1)'}]})).status,422);
 assert.equal((await req(admin,'/api/data/events','PUT',{version:0,value:[{title:'Bad date',start:'yesterday'}]})).status,422);
});
await test('Staff changes need approval; self-review and stale approvals are blocked',async()=>{
 const r=await req(staff,'/api/data/tasks','PUT',{version:0,value:[{id:'t1',title:'Staff task'}]});assert.equal(r.status,202);assert.deepEqual((await req(admin,'/api/data/tasks')).data.value,[]);
 assert.equal((await req(staff,'/api/approvals/'+r.data.id+'/approve','POST',{})).status,403);assert.equal((await req(regional,'/api/approvals/'+r.data.id+'/approve','POST',{})).status,200);assert.equal((await req(admin,'/api/data/tasks')).data.value.length,1);
 const own=await req(regional,'/api/data/tasks','PUT',{version:1,value:[]});assert.equal(own.status,202);assert.equal((await req(regional,'/api/approvals/'+own.data.id+'/approve','POST',{})).status,403);
 await req(admin,'/api/data/tasks','PUT',{version:1,value:[{id:'t2',title:'New admin task'}]});assert.equal((await req(admin,'/api/approvals/'+own.data.id+'/approve','POST',{})).status,409);
});
await test('Profiles, flashbox, photos and layout are private to each account',async()=>{
 assert.equal((await req(staff,'/api/data/profile','PUT',{version:0,value:{name:'Staff Profile',about:'My own notes',role:'Senior Admin'}})).status,200);
 const own=await req(staff,'/api/data/profile');assert.equal(own.data.value.role,'Staff');assert.equal((await req(admin,'/api/data/profile')).data.value.about,'');
 assert.equal((await req(staff,'/api/data/profileFlashbox','PUT',{version:0,value:{type:'link',url:'https://example.test'}})).status,200);
 assert.equal((await req(staff,'/api/data/profileLayout','PUT',{version:0,value:[{id:'about',span:2,column:0}]})).status,200);
 assert.equal((await req(admin,'/api/data/profileLayout')).data.value.length,8);
 const page=await req(staff,'/profile');assert.equal(page.status,200);assert.ok(page.data.includes('Staff Profile'));assert.ok(!page.data.includes('Judah Atkinson'));
});
let secondTeam;
await test('Team workspaces are isolated; users cannot switch to unassigned teams',async()=>{
 const t=await req(admin,'/api/teams','POST',{name:'Second Team',region:'NZ',description:'Isolated workspace'});assert.equal(t.status,201);secondTeam=t.data.id;
 assert.equal((await req(staff,'/api/team/switch','POST',{teamId:secondTeam})).status,403);
 await req(admin,'/api/team/switch','POST',{teamId:secondTeam});assert.deepEqual((await req(admin,'/api/data/contacts')).data.value,[]);
 const other=await req(admin,'/api/users','POST',{name:'Other user',username:'outside',role:'staff',password:'Temporary outside pass 90!'});outsider.id=other.data.id;await login(outsider,'outside','Temporary outside pass 90!');await change(outsider,'Temporary outside pass 90!','Final outside testing pass 91!');
 assert.equal((await req(outsider,'/api/team/switch','POST',{teamId:'main-team'})).status,403);
 await req(admin,'/api/team/switch','POST',{teamId:'main-team'});assert.equal((await req(admin,'/api/data/contacts')).data.value.length,1);
 const members=await req(admin,'/api/teams/'+secondTeam+'/members');assert.ok(members.data.some(u=>u.id===outsider.id));
});
await test('Conversations enforce participant identity and team membership',async()=>{
 const c=await req(admin,'/api/conversations','POST',{title:'Private work',members:[staff.id]});assert.equal(c.status,201);const id=c.data.id;
 assert.equal((await req(admin,'/api/conversations/'+id+'/messages','POST',{text:'Hello team'})).status,201);const messages=await req(staff,'/api/conversations/'+id+'/messages');assert.equal(messages.data[0].author,'Senior Admin');
 assert.equal((await req(regional,'/api/conversations/'+id+'/messages')).status,404);assert.equal((await req(outsider,'/api/conversations/'+id+'/messages')).status,404);assert.equal((await req(admin,'/api/conversations','POST',{title:'Bad',members:[outsider.id]})).status,422);
});
await test('Session revocation, account pausing and logout are enforced immediately',async()=>{
 const another={};await login(another,'staff','Final testing staff 827!');const oldCookie=another.cookie;const listing=await req(staff,'/api/security');const other=listing.data.sessions.find(s=>!s.current);assert.ok(other);assert.equal((await req(staff,'/api/sessions/revoke','POST',{id:other.id})).status,200);assert.equal((await req({cookie:oldCookie},'/api/bootstrap')).status,401);
 await req(admin,'/api/users/'+staff.id,'PATCH',{status:'paused'});assert.equal((await req(staff,'/api/bootstrap')).status,401);assert.equal((await login({},'staff','Final testing staff 827!')).status,401);
 assert.equal((await req(admin,'/api/users/initial-admin','PATCH',{status:'paused'})).status,403);
 const log=await req(admin,'/api/security');assert.ok(log.data.audit.some(a=>a.action==='user_updated'));assert.ok(log.data.audit.some(a=>a.action==='login_failed'));
 await req(regional,'/api/auth/logout','POST',{});assert.equal((await req(regional,'/api/bootstrap')).status,401);
});
await test('The default username can be changed after signing in',async()=>{
 assert.equal((await req(admin,'/api/auth/username','POST',{username:'owner-admin',currentPassword:'wrong'})).status,422);
 assert.equal((await req(admin,'/api/auth/username','POST',{username:'owner-admin',currentPassword:'Testing Admin Passphrase 72!'})).status,200);
 assert.equal((await req(admin,'/api/auth/session')).data.user.username,'owner-admin');
 assert.equal((await login({},'admin','Testing Admin Passphrase 72!')).status,401);
});
await test('Login throttling blocks repeated guessing',async()=>{
 let last;for(let i=0;i<11;i++)last=await login({},'unknown-user','bad');assert.equal(last.status,429);
});
await test('All retained pages, security headers, and launcher metadata respond',async()=>{
 for(const path of ['/overview','/analytics','/team','/messages','/settings','/approvals','/profile','/projects','/discover','/jobs','/Contacts%20Page.html','/crm%20page.html','/Calendar%20Page.html','/Kanban%20page.html','/HR%20Page.html','/Sales%20Page.html','/billing%20page.html','/invoice%20page.html','/reports%20page.html','/Data%20Tables%20Page.html']){const r=await req(admin,path);assert.equal(r.status,200,path);assert.ok(r.data.includes('window.HQ_BOOT='),path);assert.ok(r.headers.get('Content-Security-Policy').includes("object-src 'none'"));assert.equal(r.headers.get('Cache-Control'),'no-store');assert.ok(!r.data.includes('Judah Atkinson'));}
 assert.equal((await req({},'/api/launcher')).data.id,'pupster-hq');
});
sqlite.close();
