import {validEmail,mailEscape,mailCrypt,deliverMail,invoiceEmail} from './mail.mjs';
import '../public/hq-accounting.js';
// Shared HTTP application for the launcher (SQLite) and private cloud preview (D1).
const encoder = new TextEncoder();
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const roleNames = {senior_admin:'Senior Admin',regional_admin:'Regional Admin',staff:'Staff'};
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const unhex = s => new Uint8Array(s.match(/../g).map(x=>parseInt(x,16)));
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const equal = (a,b) => { let n=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return n===0; };
// Six individually supported PBKDF2 stages, with independent labelled salts.
// Every password costs 600,000 SHA-256 iterations on both supported runtimes.
export async function passwordHash(password, salt = token()) {
 let bytes=encoder.encode(password);
 for(let i=0;i<6;i++) {const key=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits']);bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt+':'+i),iterations:100000,hash:'SHA-256'},key,256));}
 return 'pbkdf2-staged-v1$'+salt+'$'+hex(bytes);
}
async function passwordOK(password, hash) { const parts=String(hash).split('$');return parts.length===3&&equal(await passwordHash(password,parts[1]),hash); }
class HttpError extends Error { constructor(status,message,extra={}){super(message);this.status=status;this.extra=extra;} }
const fail=(status,message,extra)=>{throw new HttpError(status,message,extra);};
const clean = (v,max=250) => String(v??'').trim().slice(0,max);
function required(v,label,max=250) {const t=clean(v,max);if(!t)fail(422,label+' is required.');return t;}
function newPassword(v) {if(typeof v!=='string'||v.length<12||v.length>128)fail(422,'Use a password with 12 to 128 characters.');if(/^(admin|password|123456789012|changeme)/i.test(v))fail(422,'Choose a less predictable password.');return v;}
const json = (value,status=200,headers={}) => new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers}});
const redirect = path => new Response(null,{status:302,headers:{Location:path}});
function publicUser(u,privateFields=false){return {id:u.id,username:u.username,name:u.name,role:roleNames[u.role],roleCode:u.role,status:u.status,accountStatus:u.must_change?'Password change required':'Active',mustChangePassword:!!u.must_change,...(privateFields?{email:u.email}:{})};}
export const domains = ['contacts','jobs','events','availability','tasks','kanban','staffHours','wages','invoices','payments','hrResponses','hrPayroll','hrCompliance','hrBenefits','hrRecruitment','hrDevelopment','hrRelations','hrPolicies','projects','updates','satelliteApps','projectTheme'];
export const personal = ['profile','profileLayout','profileComments','profilePhotos','profileQualifications','profileFlashbox','profileWhiteboard','profileColleagues','profileCustomBoxes','profileChecks'];
const finance = ['staffHours','wages','invoices','payments',...domains.filter(n=>n.startsWith('hr'))];
const seniorOnly = ['satelliteApps'];
const keyNames={contacts:'pupsterHQContactsV1',jobs:'pupsterHQJobSheetsV1',events:'pupsterHQCalendarEventsV1',availability:'pupsterHQAvailabilityV1',tasks:'pupsterHQTasksV1',kanban:'pupsterHQKanbanV1',staffHours:'pupsterHQStaffHoursV1',wages:'pupsterHQWagesV1',invoices:'pupsterHQInvoicesV1',payments:'pupsterHQPaymentsV1',hrResponses:'pupsterHrProjectResponsesV1',users:'pupsterHqUsersV1',projects:'pupsterHqProjectsV1',updates:'pupsterHqProjectUpdatesV1',satelliteApps:'pupsterHQSatelliteAppsV1',projectTheme:'pupsterHqThemeV1'};
for(const p of personal)keyNames[p]='pupsterHQ'+p[0].toUpperCase()+p.slice(1)+'V2';
for(const p of domains.filter(x=>x.startsWith('hr')&&x!=='hrResponses'))keyNames[p]='pupsterHQH'+p.slice(1)+'V1';
export const keys=keyNames;
function initial(name) {
 if(name==='kanban')return {boards:['Backlog','In Progress','Review','Complete'].map((title,i)=>({id:'column-'+i,title,items:[]}))};
 if(name==='projects')return {projects:[]};if(name==='updates')return {updates:[]};
 if(['profile','profileFlashbox','profileChecks','projectTheme'].includes(name))return {};
 if(name==='profileWhiteboard')return '';return [];
}
function canRead(user,name) {return !((user.role!=='senior_admin'&&seniorOnly.includes(name))||(user.role==='staff'&&finance.includes(name)));}
function validateData(name,value) {
 if(!domains.includes(name)&&!personal.includes(name))fail(404,'Unknown data area.');
 if(encoder.encode(JSON.stringify(value)).length>1800000)fail(413,'This area contains too much data. Use file attachments or reduce its size.');
 const def=initial(name);if(Array.isArray(def)&&!Array.isArray(value))fail(422,'Expected a list of records.');
 if(def&&typeof def==='object'&&!Array.isArray(def)&&(value===null||typeof value!=='object'||Array.isArray(value)))fail(422,'Expected a record object.');
 if(typeof def==='string'&&typeof value!=='string')fail(422,'Expected text.');
 if(name==='kanban'&&(!Array.isArray(value.boards)||value.boards.some(b=>!b||typeof b.id!=='string'||!b.title||!Array.isArray(b.items))))fail(422,'Each Kanban column needs an ID, title and task list.');
 if(name==='projects'&&!Array.isArray(value.projects))fail(422,'Expected a projects list.');
 if(name==='updates'&&!Array.isArray(value.updates))fail(422,'Expected an updates list.');
 // Reject dangerous object keys and executable URL protocols at every nesting level.
 function scan(v,depth=0){if(depth>30)fail(422,'Record nesting is too deep.');if(typeof v==='string'&&/^\s*(javascript|vbscript|file):/i.test(v))fail(422,'That link type is not allowed.');if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v)){if(['__proto__','constructor','prototype','password','password_hash'].includes(k))fail(422,'Unsupported field.');scan(x,depth+1);}}}
 scan(value);
 if(Array.isArray(value)&&value.length>5000)fail(422,'This area supports up to 5,000 records.');
 const rows=Array.isArray(value)?value:name==='projects'?value.projects:null;
 if(rows){const seen=new Set();for(const r of rows){if(!r||typeof r!=='object'||Array.isArray(r))fail(422,'Each record must be an object.');if(r.id){if(seen.has(r.id))fail(422,'Duplicate record ID.');seen.add(r.id);}}}
 if(name==='profileLayout'&&value.some(r=>!r.id||!Number.isInteger(r.column)||r.column<0||r.column>2))fail(422,'A profile module needs a column from 1 to 3.');
 if(name==='profileChecks'&&Object.values(value).some(v=>typeof v!=='boolean'))fail(422,'Checklist values must be true or false.');
 if(name==='jobs'){for(const row of value){for(const part of row.parts||[])if(!part.name||!Number.isFinite(Number(part.quantity))||Number(part.quantity)<=0)fail(422,'Each part needs a name and a positive quantity.');for(const time of row.timeEntries||[])if(!time.staffId||Number.isNaN(Date.parse(time.workedAt))||!Number.isFinite(Number(time.minutes))||Number(time.minutes)<=0)fail(422,'Each time entry needs a staff member, date and positive minutes.');}}
 if(name==='contacts'&&value.some(r=>!clean(r.name)))fail(422,'A contact needs a name.');
 if((name==='events'||name==='availability')&&value.some(r=>(name==='events'&&!clean(r.title))||Number.isNaN(Date.parse(r.start||r.startAt))||(r.end&&Date.parse(r.end)<Date.parse(r.start||r.startAt))))fail(422,'An event needs a title and valid start/end dates.');
 for(const r of rows||[]){for(const field of ['amount','hours','rate','price','quantity','unitPrice','paidAmount','manualPaidAmount','balance','subtotal','tax','discount','gross','deductions','net','minutes'])if(r[field]!==undefined&&(!Number.isFinite(Number(r[field]))||Number(r[field])<0))fail(422,field+' must be a positive number or zero.');}
}
export const defaultProfileLayout = [{id:'colleagues',column:0,span:1},{id:'comments',column:0,span:1},{id:'projects',column:0,span:1},{id:'flashbox',column:1,span:1},{id:'qualifications',column:1,span:1},{id:'about',column:1,span:1},{id:'whiteboard',column:2,span:1},{id:'photos',column:2,span:1}];
function profileInserts(user,region='NZ'){
 const profile={name:user.name,role:roleNames[user.role],region,tagline:'',about:'',profileImage:'',coverImage:'/pupster-cover.svg',headerBg:'#20251e',headerText:'#ffffff',accent:'#111111',pageBg:'#f4f4f4'};
 return [['profile',profile],['profileLayout',defaultProfileLayout],['profileChecks',{}]].map(([name,value])=>['INSERT OR IGNORE INTO records(scope,name,value,version) VALUES (?,?,?,0)',['user:'+user.id,name,JSON.stringify(value)]]);
}
async function ensureProfile(db,user,region='NZ'){const existing=await db.all('SELECT name FROM records WHERE scope=? AND name IN (?,?,?)',['user:'+user.id,'profile','profileLayout','profileChecks']);const statements=profileInserts(user,region).filter((_,i)=>!existing.some(row=>row.name===['profile','profileLayout','profileChecks'][i]));if(statements.length)await db.batch(statements);}
export async function seed(db) {
 if(await db.get('SELECT id FROM users LIMIT 1'))return;
 const hash=await passwordHash('admin');
 await db.batch([
 ['INSERT OR IGNORE INTO users (id,username,email,name,password_hash,role,status,must_change,created_at) VALUES (?,?,?,?,?,?,?,?,?)',['initial-admin','admin','','Senior Admin',hash,'senior_admin','active',1,now()]],
 ['INSERT OR IGNORE INTO teams (id,name,region,description,created_at) VALUES (?,?,?,?,?)',['main-team','Main Team','NZ','Your first team workspace.',now()]],
 ['INSERT OR IGNORE INTO memberships (user_id,team_id) VALUES (?,?)',['initial-admin','main-team']]
 ]);
}
async function readRecord(db,scope,name) {const r=await db.get('SELECT value,version FROM records WHERE scope=? AND name=?',[scope,name]);return r?{value:JSON.parse(r.value),version:r.version}:{value:initial(name),version:0};}
// The decision, shared records and audit entry commit or roll back together.
function reviewStatements(review){
 if(!review)return {before:[],after:[]};const guard=uuid();
 return {before:[['INSERT INTO record_guards(id,ok) SELECT ?,CASE WHEN EXISTS (SELECT 1 FROM approvals WHERE id=? AND team_id=? AND status=? AND user_id<>?) THEN 1 ELSE 0 END',[guard,review.id,review.teamId,'pending',review.userId]]],after:[['UPDATE approvals SET status=?,reviewed_by=? WHERE id=? AND status=?',[review.status,review.userId,review.id,'pending']],['INSERT INTO approval_reviews(approval_id,reviewer_id,decision,reason,reviewed_at) VALUES (?,?,?,?,?)',[review.id,review.userId,review.status,review.reason||'',now()]],['INSERT INTO audit(id,user_id,team_id,action,detail,created_at) VALUES (?,?,?,?,?,?)',[uuid(),review.userId,review.teamId,review.status==='approved'?'change_approve':'change_deny',review.name,now()]],['DELETE FROM record_guards WHERE id=?',[guard]]]};
}
async function reviewBatch(db,statements){try{await db.batch(statements);}catch(error){if(/CHECK constraint|record_guards|UNIQUE constraint failed: approval_reviews/i.test(error.message))fail(409,'This request changed or was already reviewed. Refresh the approvals list.');throw error;}}
async function writePlainRecord(db,scope,name,value,version,review=null) {
 if(name==='jobs'||name==='events')value=value.map(row=>({...row,approvalStatus:'Approved'}));
 if(review){const guard=uuid(),decision=reviewStatements(review);await reviewBatch(db,[...decision.before,['INSERT INTO record_guards(id,ok) SELECT ?,CASE WHEN COALESCE((SELECT version FROM records WHERE scope=? AND name=?),0)=? THEN 1 ELSE 0 END',[guard,scope,name,version]],['INSERT INTO records(scope,name,value,version) VALUES (?,?,?,1) ON CONFLICT(scope,name) DO UPDATE SET value=excluded.value,version=records.version+1',[scope,name,JSON.stringify(value)]],...decision.after,['DELETE FROM record_guards WHERE id=?',[guard]]]);return{value,version:version+1};}
 // One conditional statement: concurrent edits cannot silently overwrite each other.
 const result=await db.run('INSERT INTO records(scope,name,value,version) SELECT ?,?,?,1 WHERE ?=0 OR EXISTS (SELECT 1 FROM records WHERE scope=? AND name=? AND version=?) ON CONFLICT(scope,name) DO UPDATE SET value=excluded.value,version=records.version+1 WHERE records.version=?',[scope,name,JSON.stringify(value),version,scope,name,version,version]);
 if(!result.changes)fail(409,'This area changed in another window. Reload and try again.',{record:await readRecord(db,scope,name)});
 return {value,version:version+1};
}
const accounting=globalThis.PupsterAccounting;
export function nzDay(timestamp=Date.now()){const parts=new Intl.DateTimeFormat('en-NZ',{timeZone:'Pacific/Auckland',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('-');}
export function nzMidnight(day){const wanted=Date.parse(day+'T00:00:00Z');if(!Number.isFinite(wanted)||new Date(wanted).toISOString().slice(0,10)!==day)fail(422,'Choose valid dates.');let result=wanted;for(let i=0;i<3;i++){const zone=new Intl.DateTimeFormat('en-NZ',{timeZone:'Pacific/Auckland',timeZoneName:'shortOffset'}).formatToParts(new Date(result)).find(p=>p.type==='timeZoneName').value,m=zone.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);const offset=m?(Number(m[2])*60+Number(m[3]||0))*60000*(m[1]==='+'?1:-1):0;result=wanted-offset;}return result;}
async function financialRecord(db,scope,name){const r=await readRecord(db,scope,name);if(name==='invoices'){const payments=(await readRecord(db,scope,'payments')).value;r.value=r.value.map(i=>accounting.invoice(i,payments));}return r;}
async function writeRecord(db,scope,name,value,version,dryRun=false,review=null){
 if(!['invoices','payments','hrPayroll','staffHours','wages'].includes(name))return writePlainRecord(db,scope,name,value,version,review);
 const relatedNames=['invoices','payments'].includes(name)?['invoices','payments']:['hrPayroll','staffHours','wages'];
 const snapshots=Object.fromEntries(await Promise.all(relatedNames.map(async n=>[n,await readRecord(db,scope,n)])));
 if(snapshots[name].version!==version)fail(409,'Accounting changed in another window. Reload and try again.',{record:await financialRecord(db,scope,name)});
 const inputs=Object.fromEntries(relatedNames.map(n=>[n,n===name?value:snapshots[n].value]));const changes={[name]:value};
 const dated=(v,label)=>{if(v!==undefined&&v!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v))fail(422,label+' needs a valid date.');};
 if(name==='invoices'||name==='payments'){
  const numbers=new Set(),ids=new Set(inputs.invoices.map(i=>i.id));
  for(const p of inputs.payments){if(!p.id||!Number.isFinite(Number(p.amount))||Number(p.amount)<=0)fail(422,'A payment needs an ID and a positive amount.');if(!['Received','Pending','Reversed'].includes(p.status||'Received'))fail(422,'Select a valid payment status.');dated(p.date,'Payment');if(p.invoiceId&&!ids.has(p.invoiceId))fail(422,'A payment refers to a missing invoice. Remove its payment link first.');}
  inputs.invoices=inputs.invoices.map(row=>{
   if(!row.id||!clean(row.number))fail(422,'Each invoice needs an ID and invoice number.');const number=clean(row.number).toLowerCase();if(numbers.has(number))fail(422,'Invoice numbers must be unique in this team.');numbers.add(number);
   if(row.email&&!validEmail(row.email))fail(422,'The invoice email address is invalid.');dated(row.issueDate,'Invoice issue date');dated(row.dueDate,'Invoice due date');if(row.issueDate&&row.dueDate&&row.dueDate<row.issueDate)fail(422,'Invoice due date must be on or after its issue date.');
   if(row.status&&!['Draft','Sent','Part paid','Paid','Overdue','Cancelled'].includes(row.status))fail(422,'Select a valid invoice status.');
   if(Array.isArray(row.lineItems)){if(!row.lineItems.length||row.lineItems.length>200)fail(422,'An invoice needs 1 to 200 line items.');for(const l of row.lineItems)if(!clean(l.description)||!Number.isFinite(Number(l.quantity))||Number(l.quantity)<=0||Number(l.quantity)>1000000||!Number.isFinite(Number(l.unitPrice))||Number(l.unitPrice)<0||Number(l.unitPrice)>1000000000||![0,15].includes(Number(l.taxRate||0)))fail(422,'Check each invoice line description, quantity, price and GST rate.');}
   if(row.discount!==undefined&&(!Number.isFinite(Number(row.discount))||Number(row.discount)<0))fail(422,'Invoice discount must be zero or positive.');
   let next=accounting.invoice(row,inputs.payments);if(name==='invoices'&&row.status==='Paid'&&next.paidAmount<next.amount)next=accounting.invoice({...row,manualPaidAmount:accounting.money(next.amount-accounting.linked(row,inputs.payments))},inputs.payments);
   if(Number(row.discount||0)>next.subtotal)fail(422,'Discount cannot exceed the subtotal before GST.');if(!Number.isSafeInteger(accounting.cents(next.amount))||next.amount>1000000000000)fail(422,'Invoice total exceeds the supported amount.');if(next.paidAmount>next.amount+0.001)fail(422,'Payments cannot exceed the invoice total.');if(next.status==='Cancelled'&&next.paidAmount>0)fail(422,'Reverse or remove the invoice payments before cancelling it.');
   for(const p of inputs.payments.filter(p=>p.invoiceId===row.id)){if(p.contactId&&row.contactId&&p.contactId!==row.contactId)fail(422,'The payment client does not match the invoice.');if(accounting.received(p)&&!accounting.live(row))fail(422,'Only an issued invoice can receive a payment.');}
   return next;
  });
  if(name==='invoices')changes.invoices=inputs.invoices;
 }
 if(name==='hrPayroll'){
  changes.hrPayroll=value.map(r=>{if(!r.id||!r.staff||!['Owing','Scheduled','Paid'].includes(r.status||'Owing')||Number(r.deductions||0)>Number(r.gross||0))fail(422,'Payroll needs a staff member and deductions no greater than gross pay.');return {...r,hours:Number(r.hours||0),gross:accounting.money(r.gross),deductions:accounting.money(r.deductions),net:accounting.money(Number(r.gross||0)-Number(r.deductions||0))};});
  const previous=new Set(snapshots.hrPayroll.value.map(r=>r.id));
  const date=nzDay();
  changes.staffHours=inputs.staffHours.filter(r=>!r.hrRecordId||!previous.has(r.hrRecordId)).concat(changes.hrPayroll.map(r=>({id:'hr-hours-'+r.id,hrRecordId:r.id,staffId:r.staffId,staff:r.staff,date:Number.isFinite(Date.parse(r.createdAt))?nzDay(Date.parse(r.createdAt)):date,job:'Payroll period '+r.period,hours:r.hours,status:'Approved',source:'HR',createdAt:r.createdAt||now()})));
  changes.wages=inputs.wages.filter(r=>!r.hrRecordId||!previous.has(r.hrRecordId)).concat(changes.hrPayroll.map(r=>({id:'hr-wage-'+r.id,hrRecordId:r.id,staffId:r.staffId,staff:r.staff,period:r.period,hours:r.hours,amount:r.net,status:r.status||'Owing',source:'HR',createdAt:r.createdAt||now()})));
 }
 if(name==='staffHours'||name==='wages'){
  for(const row of value){if(!row.id)fail(422,'Accounting records need IDs.');if(name==='staffHours'){dated(row.date,'Staff hours');if(Number(row.hours)<=0)fail(422,'Staff hours must be greater than zero.');}if(name==='wages'&&!['Owing','Scheduled','Paid'].includes(row.status||'Owing'))fail(422,'Select a valid wage status.');}
  const oldLinked=snapshots[name].value.filter(r=>r.hrRecordId),newLinked=value.filter(r=>r.hrRecordId);if(JSON.stringify(oldLinked)!==JSON.stringify(newLinked))fail(422,'Edit payroll-linked hours and wages in Human resources so all records stay together.');
 }
 for(const [n,v]of Object.entries(changes))validateData(n,v);
 if(dryRun)return;
 const guard=uuid(),decision=reviewStatements(review),statements=[...decision.before];
 for(const [n,r]of Object.entries(snapshots))statements.push(['INSERT INTO record_guards(id,ok) SELECT ?,CASE WHEN COALESCE((SELECT version FROM records WHERE scope=? AND name=?),0)=? THEN 1 ELSE 0 END',[guard+'-'+n,scope,n,r.version]]);
 for(const [n,v]of Object.entries(changes))statements.push(['INSERT INTO records(scope,name,value,version) VALUES (?,?,?,1) ON CONFLICT(scope,name) DO UPDATE SET value=excluded.value,version=records.version+1',[scope,n,JSON.stringify(v)]]);
 for(const n of relatedNames)statements.push(['DELETE FROM record_guards WHERE id=?',[guard+'-'+n]]);
 statements.push(...decision.after);
 try{await db.batch(statements);}catch(error){if(/CHECK constraint|record_guards/i.test(error.message))fail(409,'Accounting changed in another window. Reload and try again.',{record:await financialRecord(db,scope,name)});throw error;}
 const saved=await financialRecord(db,scope,name);saved.related={};for(const n of Object.keys(changes).filter(n=>n!==name))saved.related[n]=await financialRecord(db,scope,n);return saved;
}
const aliases={
 'sign in page.html':'/login','sign up page.html':'/team','reset page.html':'/recover','Unlock page.html':'/login','two step verification page.html':'/settings#security',
 'index.html':'/overview','Analytics Page.html':'/analytics','Stats Page.html':'/overview','Widgets page.html':'/overview','charts page.html':'/overview','general projects page.html':'/overview',
 'Settings Page (bring to user).html':'/settings','security page.html':'/settings#security','profile page.html':'/profile','Pupster HQ Profile.html':'/profile',
 'Pupster HQ Messages.html':'/messages','messages page.html':'/messages','Build a profile page.html':'/team','build a profile 2 page.html':'/team','build a profile 3 page.html':'/team',
 'all projects page.html':'/projects','new project page.html':'/jobs','Discover Page.html':'/discover','order page.html':'/overview','order details page.html':'/overview','referral page.html':'/overview'
};
const legacy={'/analytics':'Analytics Page.html','/jobs':'new project page.html','/profile':'Pupster HQ Profile.html','/projects':'all projects page.html','/discover':'Discover Page.html'};
const pageRoles={'HR Page.html':'regional','reports page.html':'regional','Sales Page.html':'regional','billing page.html':'regional','invoice page.html':'regional'};
export function createApplication(db,getAsset,options={}) {
 const audit=async (u,team,action,detail='')=>db.run('INSERT INTO audit(id,user_id,team_id,action,detail,created_at) VALUES (?,?,?,?,?,?)',[uuid(),u?.id||null,team||null,action,clean(detail,1000),now()]);
 const mailConfig=async()=>{const row=await db.get('SELECT value FROM app_settings WHERE id=?',['outgoing-email']);return row?JSON.parse(row.value):null;};
 const mailStatus=config=>({configured:!!config?.encryptedKey,encryptionReady:!!options.mailSecret&&options.mailSecret.length>=32,senderName:config?.senderName||'Pupster',senderEmail:config?.senderEmail||'',replyTo:config?.replyTo||'',originManaged:!!options.publicOrigin,publicOrigin:options.publicOrigin||config?.publicOrigin||'',testedAt:config?.testedAt||null,provider:'resend'});
 async function sendMail(payload,id,config){config ||= await mailConfig();if(!config?.encryptedKey)fail(503,'Set up outgoing email in Settings first.');let key;try{key=await mailCrypt(options.mailSecret,config.encryptedKey,true);}catch{fail(503,'Outgoing email could not be unlocked. Reconnect it in Settings.');}try{return await deliverMail(config,key,payload,id,options.mailFetch||fetch);}catch(error){fail(502,error.message);}}
 const teamsFor=async u=>u.role==='senior_admin'?db.all('SELECT * FROM teams ORDER BY name'):db.all('SELECT t.* FROM teams t JOIN memberships m ON m.team_id=t.id WHERE m.user_id=? ORDER BY t.name',[u.id]);
 const staffFor=async team=>db.all('SELECT u.* FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.team_id=? ORDER BY u.name',[team]);
 let ready;
 async function bootstrap(user,session){
  const region=(await db.get('SELECT region FROM teams WHERE id=?',[session.team_id])).region;await ensureProfile(db,user,region);
  const userScope='user:'+user.id,teamScope='team:'+session.team_id,stored=await db.all('SELECT scope,name,value,version FROM records WHERE scope=? OR scope=?',[userScope,teamScope]),records={},revisions={};
  for(const name of [...domains,...personal]){if(!canRead(user,name))continue;const scope=personal.includes(name)?userScope:teamScope,row=stored.find(r=>r.scope===scope&&r.name===name);records[keys[name]]=row?JSON.parse(row.value):initial(name);revisions[keys[name]]=row?row.version:0;}
  if(records[keys.invoices])records[keys.invoices]=records[keys.invoices].map(i=>accounting.invoice(i,records[keys.payments]||[]));
  const staff=(await staffFor(session.team_id)).filter(u=>u.status==='active').map(u=>publicUser(u,user.role!=='staff'));records[keys.users]=staff;return {user:publicUser(user,true),teamId:session.team_id,teams:await teamsFor(user),csrf:session.csrf,records,revisions,keys};
 }
 return async function handle(request) {
 let user,session;const url=new URL(request.url);let pathname;const nonce=token();
 try {
  pathname=decodeURIComponent(url.pathname);if(pathname.includes('..')||pathname.includes('\\')||pathname.includes('\0'))fail(400,'Invalid path.');
  if(request.method==='GET'&&(/\.(?:js|css|png|jpg|jpeg|svg|woff2?|gif)$/.test(pathname)||/\/css2?$/.test(pathname)))return finish(await getAsset(pathname.slice(1))||new Response('Not found',{status:404}));
  // D1 schema is migrated by deployment; only account seeding happens here.
  ready ||= seed(db).catch(e=>{ready=null;throw e;});await ready;
  if(request.method==='OPTIONS')return finish(new Response(null,{status:405}));
  if(pathname==='/api/health')return finish(json({status:'ok',app:'Pupster HQ',version:'1.3.0'}));
  if(pathname==='/api/launcher')return finish(json({id:'pupster-hq',name:'Pupster HQ',version:'1.3.0',entry:'/',health:'/api/health',requiresAuthentication:true}));
  const mutating=!['GET','HEAD'].includes(request.method);
  if(mutating){const origin=request.headers.get('Origin');if(origin&&origin!==url.origin)fail(403,'This request came from a different site.');if(request.headers.get('Sec-Fetch-Site')==='cross-site')fail(403,'Cross-site request blocked.');if(!request.headers.get('Content-Type')?.includes('application/json'))fail(415,'Send JSON data.');}
  let body;
  async function input(){if(body!==undefined)return body;if(Number(request.headers.get('Content-Length')||0)>9*1024*1024)fail(413,'Request too large.');const text=await request.text();if(text.length>9*1024*1024)fail(413,'Request too large.');try{body=JSON.parse(text);}catch{fail(400,'Invalid JSON.');}if(!body||typeof body!=='object'||Array.isArray(body))fail(422,'Expected a JSON object.');return body;}
  const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)pupster_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(cookie){session=await db.get('SELECT * FROM sessions WHERE token_hash=? AND expires>? AND last_seen>?',[await sha(cookie),Date.now(),Date.now()-30*60*1000]);if(session){user=await db.get("SELECT * FROM users WHERE id=? AND status='active'",[session.user_id]);if(!user)session=null;}}
  function requireUser(){if(!user||!session)fail(401,'Please sign in.');}
  function senior(){requireUser();if(user.role!=='senior_admin')fail(403,'Only a Senior Admin can do this.');}
  function csrf(){requireUser();if(!equal(request.headers.get('X-CSRF-Token')||'',session.csrf))fail(403,'Session check failed. Reload this page.');}
  const sessionCookie=(value,age=0)=>`pupster_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url.protocol==='https:'?'; Secure':''}`;
  if(['/recover','/verify-email'].includes(pathname)&&request.method==='GET')return finish(await html('workspace.html',{}));
  if(pathname==='/api/auth/request-reset'&&request.method==='POST'){
   const b=await input(),identifier=clean(b.identifier,200).toLowerCase(),ip=await sha(request.headers.get('CF-Connecting-IP')||request.headers.get('X-Local-IP')||'local');
   const recent=await db.get('SELECT count(*) AS n FROM mail_requests WHERE at>? AND (identifier=? OR ip_hash=?)',[Date.now()-15*60*1000,identifier,ip]);
   const reply=()=>finish(json({ok:true,message:'If a matching account has a verified recovery email, a reset link will be sent. Check your inbox or contact your Senior Admin.'}));
   if(recent.n>=5)return reply();await db.run('INSERT INTO mail_requests(id,identifier,ip_hash,at) VALUES (?,?,?,?)',[uuid(),identifier,ip,Date.now()]);await db.run('DELETE FROM mail_requests WHERE at<?',[Date.now()-86400000]);
   const target=await db.get("SELECT u.* FROM users u JOIN account_emails e ON e.user_id=u.id AND e.email=u.email WHERE (u.username=? COLLATE NOCASE OR e.email=? COLLATE NOCASE) AND u.status='active'",[identifier,identifier]),config=await mailConfig();
   if(target&&config?.encryptedKey){const raw=token(),hash=await sha(raw),origin=options.publicOrigin||config.publicOrigin;await db.run('INSERT INTO email_tokens(token_hash,purpose,user_id,email,password_hash,expires,created_at) VALUES (?,?,?,?,?,?,?)',[hash,'reset',target.id,target.email,target.password_hash,Date.now()+30*60000,Date.now()]);const link=origin+'/recover#token='+raw;try{await sendMail({to:[target.email],subject:'Reset your Pupster HQ password',text:'Open '+link+' to reset your password. This link expires in 30 minutes. If you did not request it, ignore this email.',html:'<h2>Pupster HQ</h2><p><a href="'+mailEscape(link)+'">Reset your password</a></p><p>This link expires in 30 minutes. Ignore this email if you did not request it.</p>'},'reset-'+hash,config);await audit(target,null,'password_reset_requested');}catch{await db.run('DELETE FROM email_tokens WHERE token_hash=?',[hash]);await audit(target,null,'password_reset_email_failed');}}
   return reply();
  }
  if(['/api/auth/complete-reset','/api/auth/verify-email'].includes(pathname)&&request.method==='POST'){
   const b=await input(),raw=String(b.token||'');if(!/^[a-f0-9]{64}$/.test(raw))fail(422,'This link is invalid or has expired.');const hash=await sha(raw),purpose=pathname.endsWith('complete-reset')?'reset':'verify';
   const row=await db.get("SELECT t.*,u.status,u.password_hash AS current_hash FROM email_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.purpose=? AND t.consumed=0 AND t.expires>?",[hash,purpose,Date.now()]);if(!row||row.status!=='active'||row.password_hash!==row.current_hash)fail(422,'This link is invalid or has expired.');
   const guard=uuid(),statements=[['INSERT INTO record_guards(id,ok) SELECT ?,CASE WHEN EXISTS (SELECT 1 FROM email_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.consumed=0 AND t.expires>? AND u.password_hash=t.password_hash AND u.status=?) THEN 1 ELSE 0 END',[guard,hash,Date.now(),'active']]];
   if(purpose==='reset'){const password=newPassword(b.newPassword);if(password!==b.confirmPassword)fail(422,'The new passwords do not match.');statements.push(['UPDATE users SET password_hash=?,must_change=0 WHERE id=?',[await passwordHash(password),row.user_id]],['DELETE FROM sessions WHERE user_id=?',[row.user_id]],['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE user_id=? AND ended_at IS NULL',[Date.now(),row.user_id]],['UPDATE email_tokens SET consumed=1 WHERE user_id=?',[row.user_id]]);}else{
    const existing=await db.get('SELECT user_id FROM account_emails WHERE email=? COLLATE NOCASE AND user_id<>?',[row.email,row.user_id]);if(existing)fail(409,'This email address is already linked to another account.');
    statements.push(['INSERT INTO account_emails(user_id,email,verified_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at',[row.user_id,row.email,now()]],['UPDATE users SET email=? WHERE id=?',[row.email,row.user_id]],['UPDATE email_tokens SET consumed=1 WHERE user_id=?',[row.user_id]]);
   }
   statements.push(['DELETE FROM record_guards WHERE id=?',[guard]]);try{await db.batch(statements);}catch(error){if(/CHECK constraint|record_guards/i.test(error.message))fail(422,'This link was already used. Request a new link.');throw error;}await audit({id:row.user_id},null,purpose==='reset'?'password_reset_completed':'recovery_email_verified');return finish(json({ok:true},200,purpose==='reset'?{'Set-Cookie':sessionCookie('')}:{}));
  }
  if(pathname==='/api/auth/login'&&request.method==='POST'){
   const b=await input();if(typeof b.password!=='string'||b.password.length>128)fail(401,'Username or password is incorrect.');const identifier=required(b.username||b.email,'Username',120).toLowerCase();const ipHash=await sha(request.headers.get('CF-Connecting-IP')||request.headers.get('X-Local-IP')||'local');
   const failures=await db.get('SELECT count(*) AS n FROM attempts WHERE success=0 AND at>? AND (identifier=? OR ip_hash=?)',[Date.now()-15*60*1000,identifier,ipHash]);if(failures.n>=10)fail(429,'Too many attempts. Try again in 15 minutes.');
   const u=await db.get('SELECT * FROM users WHERE username=? COLLATE NOCASE',[identifier]);
   const dummy='pbkdf2-staged-v1$'+('0'.repeat(64))+'$'+('0'.repeat(64));
   const valid=await passwordOK(String(b.password||''),u?.password_hash||dummy);
   await db.run('INSERT INTO attempts(id,identifier,ip_hash,at,success) VALUES (?,?,?,?,?)',[uuid(),identifier,ipHash,Date.now(),valid&&u?.status==='active'?1:0]);
   await db.run('DELETE FROM attempts WHERE at<?',[Date.now()-86400000]);
   if(!valid||u.status!=='active'){await audit(u,null,'login_failed');fail(401,'Username or password is incorrect.');}
   const teams=await teamsFor(u);if(!teams.length)fail(403,'Your account has no team. Contact your Senior Admin.');
   const raw=token(),hash=await sha(raw),csrfToken=token();const age=b.remember?7*86400:12*3600;
   const statements=[['DELETE FROM sessions WHERE user_id=? AND (expires<? OR last_seen<?)',[u.id,Date.now(),Date.now()-30*60*1000]]];
   if(cookie){const prior=await sha(cookie);statements.push(['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE session_hash=? AND ended_at IS NULL',[Date.now(),prior]],['DELETE FROM sessions WHERE token_hash=?',[prior]]);}
   statements.push(['INSERT INTO sessions(token_hash,user_id,csrf,team_id,created_at,last_seen,expires,device) VALUES (?,?,?,?,?,?,?,?)',[hash,u.id,csrfToken,teams[0].id,now(),Date.now(),Date.now()+age*1000,clean(request.headers.get('User-Agent'),220)]]);
   statements.push(['INSERT INTO login_history(id,session_hash,user_id,team_id,started_at,last_seen,expires) VALUES (?,?,?,?,?,?,?)',[uuid(),hash,u.id,teams[0].id,Date.now(),Date.now(),Date.now()+age*1000]]);await db.batch(statements);await audit(u,teams[0].id,'login_success');return finish(json({user:publicUser(u,true),csrf:csrfToken,redirect:u.must_change?'/setup':'/overview'},200,{'Set-Cookie':sessionCookie(raw,age)}));
  }
  if(pathname==='/login'&&request.method==='GET'){if(user)return finish(redirect(user.must_change?'/setup':'/overview'));return finish(await html('workspace.html',{setupAvailable:!!await db.get("SELECT id FROM users WHERE username='admin' AND must_change=1")}));}
  if(pathname.startsWith('/assets/')||/^\/(pupster-(logo|favicon)\.png|hq-.*\.(js|css)|pupster-cover\.svg)$/.test(pathname))return finish(await getAsset(pathname.slice(1))||new Response('Not found',{status:404}));
  if(!user||!session){if(pathname.startsWith('/api/'))fail(401,'Please sign in.');return finish(redirect('/login'));}
  if(mutating)csrf();
  // Membership is checked on every request, including existing sessions after a change.
  if(user.role!=='senior_admin'&&!await db.get('SELECT user_id FROM memberships WHERE user_id=? AND team_id=?',[user.id,session.team_id]))fail(403,'You no longer have access to this team. Sign in again.');
  if(!user.must_change&&(mutating||!pathname.startsWith('/api/'))){await db.batch([['UPDATE sessions SET last_seen=? WHERE token_hash=?',[Date.now(),session.token_hash]],['INSERT INTO login_history(id,session_hash,user_id,team_id,started_at,last_seen,expires) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM login_history WHERE session_hash=? AND team_id=? AND ended_at IS NULL)',[uuid(),session.token_hash,user.id,session.team_id,Date.parse(session.created_at),Date.now(),session.expires,session.token_hash,session.team_id]],['UPDATE login_history SET last_seen=? WHERE session_hash=? AND ended_at IS NULL',[Date.now(),session.token_hash]]]);}
  if(pathname==='/api/auth/session')return finish(json({user:publicUser(user,true),csrf:session.csrf,teamId:session.team_id}));
  if(pathname==='/api/auth/logout'&&request.method==='POST'){await db.batch([['UPDATE login_history SET ended_at=? WHERE session_hash=? AND ended_at IS NULL',[Date.now(),session.token_hash]],['DELETE FROM sessions WHERE token_hash=?',[session.token_hash]]]);await audit(user,session.team_id,'logout');return finish(json({ok:true},200,{'Set-Cookie':sessionCookie('')}));}
  if(pathname==='/api/auth/password'&&request.method==='POST'){
   const b=await input();if(!await passwordOK(String(b.currentPassword||''),user.password_hash))fail(422,'Current password is incorrect.');const password=newPassword(b.newPassword);if(b.confirmPassword!==password)fail(422,'The new passwords do not match.');if(await passwordOK(password,user.password_hash))fail(422,'Choose a different password.');
   const newHash=await passwordHash(password),raw=token(),newSessionHash=await sha(raw),newCSRF=token();
   await db.batch([['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE user_id=? AND session_hash<>? AND ended_at IS NULL',[Date.now(),user.id,session.token_hash]],['UPDATE login_history SET session_hash=?,last_seen=?,expires=? WHERE session_hash=? AND ended_at IS NULL',[newSessionHash,Date.now(),Date.now()+12*3600000,session.token_hash]],['UPDATE users SET password_hash=?,must_change=0 WHERE id=?',[newHash,user.id]],['DELETE FROM sessions WHERE user_id=?',[user.id]],['INSERT INTO sessions(token_hash,user_id,csrf,team_id,created_at,last_seen,expires,device) VALUES (?,?,?,?,?,?,?,?)',[newSessionHash,user.id,newCSRF,session.team_id,now(),Date.now(),Date.now()+12*3600000,session.device]]]);await audit(user,session.team_id,'password_changed');return finish(json({ok:true,csrf:newCSRF},200,{'Set-Cookie':sessionCookie(raw,12*3600)}));
  }
  if(user.must_change){if(pathname==='/setup')return finish(await html('workspace.html',{user:publicUser(user,true),csrf:session.csrf}));if(pathname.startsWith('/api/'))fail(403,'Change the temporary password to continue.',{mustChangePassword:true});return finish(redirect('/setup'));}
  if(pathname==='/')return finish(redirect('/overview'));
  if(pathname==='/security')return finish(redirect('/settings#security'));
  if(pathname.startsWith('/website')||pathname.startsWith('/Pupster Web'))fail(410,'Website has been removed from Pupster HQ.');
  if(aliases[pathname.slice(1)])return finish(redirect(aliases[pathname.slice(1)]));
  if(pathname==='/api/auth/username'&&request.method==='POST'){
   const b=await input(),username=required(b.username,'Username',60).toLowerCase();if(!/^[a-z0-9][a-z0-9._-]{2,59}$/.test(username))fail(422,'Use 3 to 60 letters, numbers, dots, dashes or underscores.');if(!await passwordOK(String(b.currentPassword||''),user.password_hash))fail(422,'Current password is incorrect.');const existing=await db.get('SELECT id FROM users WHERE username=? COLLATE NOCASE',[username]);if(existing&&existing.id!==user.id)fail(409,'This username is already in use.');
   await db.batch([['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE user_id=? AND session_hash<>? AND ended_at IS NULL',[Date.now(),user.id,session.token_hash]],['UPDATE users SET username=? WHERE id=?',[username,user.id]],['DELETE FROM sessions WHERE user_id=? AND token_hash<>?',[user.id,session.token_hash]]]);await audit(user,session.team_id,'username_changed');return finish(json({ok:true,username}));
  }
  if(pathname==='/api/account/email'&&request.method==='GET'){const verified=await db.get('SELECT email,verified_at FROM account_emails WHERE user_id=? AND email=? COLLATE NOCASE',[user.id,user.email]);return finish(json({email:user.email,verified:!!verified,mailConfigured:!!(await mailConfig())?.encryptedKey}));}
  if(pathname==='/api/account/email'&&request.method==='POST'){
   const b=await input(),email=validEmail(b.email);if(!email)fail(422,'Enter a valid email address.');if(!await passwordOK(String(b.currentPassword||''),user.password_hash))fail(422,'Current password is incorrect.');
   const recent=await db.get('SELECT count(*) AS n FROM email_tokens WHERE user_id=? AND purpose=? AND created_at>?',[user.id,'verify',Date.now()-15*60000]);if(recent.n>=5)fail(429,'Too many verification requests. Try again in 15 minutes.');
   const config=await mailConfig();if(!config?.encryptedKey)fail(503,'Your Senior Admin needs to set up outgoing email first.');const existing=await db.get('SELECT user_id FROM account_emails WHERE email=? AND user_id<>?',[email,user.id]);if(existing)fail(409,'This email address is already linked to another account.');
   const raw=token(),hash=await sha(raw),link=(options.publicOrigin||config.publicOrigin)+'/verify-email#token='+raw;await db.run('INSERT INTO email_tokens(token_hash,purpose,user_id,email,password_hash,expires,created_at) VALUES (?,?,?,?,?,?,?)',[hash,'verify',user.id,email,user.password_hash,Date.now()+30*60000,Date.now()]);
   try{await sendMail({to:[email],subject:'Verify your Pupster HQ recovery email',text:'Open '+link+' to link this email to your Pupster HQ account. This link expires in 30 minutes.',html:'<h2>Pupster HQ</h2><p><a href="'+mailEscape(link)+'">Verify your recovery email</a></p><p>This link expires in 30 minutes.</p>'},'verify-'+hash,config);}catch(error){await db.run('DELETE FROM email_tokens WHERE token_hash=?',[hash]);throw error;}await audit(user,null,'recovery_email_verification_sent');return finish(json({ok:true,message:'Verification sent. Your current recovery email stays in place until you verify the new address.'}));
  }
  if(pathname==='/api/settings/email'&&request.method==='GET'){senior();return finish(json(mailStatus(await mailConfig())));}
  if(pathname==='/api/settings/email'&&['PUT','DELETE'].includes(request.method)){
   senior();const b=await input();if(!await passwordOK(String(b.currentPassword||''),user.password_hash))fail(422,'Current password is incorrect.');
   if(request.method==='DELETE'){await db.run('DELETE FROM app_settings WHERE id=?',['outgoing-email']);await audit(user,null,'outgoing_email_disconnected');return finish(json({ok:true}));}
   if(!options.mailSecret||options.mailSecret.length<32)fail(503,'Server email encryption is unavailable.');const previous=await mailConfig(),senderEmail=validEmail(b.senderEmail),replyTo=validEmail(b.replyTo||b.senderEmail),senderName=required(b.senderName||'Pupster','Sender name',80);if(!senderEmail||!replyTo)fail(422,'Enter valid sender and reply email addresses.');if(/[<>\r\n]/.test(senderName))fail(422,'Use a plain sender name.');
   let origin;try{const originURL=new URL(options.publicOrigin||b.publicOrigin);if(originURL.protocol!=='https:'&&!(originURL.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(originURL.hostname)))throw new Error();if(originURL.username||originURL.password||originURL.pathname!=='/'||originURL.search||originURL.hash)throw new Error();origin=originURL.origin;}catch{fail(422,'Enter the HTTPS app address, or its localhost address for launcher use.');}
   const apiKey=clean(b.apiKey,500);if(apiKey&&!/^re_[A-Za-z0-9_\-]{8,}$/.test(apiKey))fail(422,'Enter a Resend API key.');if(!apiKey&&!previous?.encryptedKey)fail(422,'An email service key is required.');
   const config={provider:'resend',senderName,senderEmail,replyTo,publicOrigin:origin,encryptedKey:apiKey?await mailCrypt(options.mailSecret,apiKey):previous.encryptedKey,testedAt:null};await db.run('INSERT INTO app_settings(id,value) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',['outgoing-email',JSON.stringify(config)]);await audit(user,null,'outgoing_email_configured');return finish(json(mailStatus(config)));
  }
  if(pathname==='/api/settings/email/test'&&request.method==='POST'){
   senior();const email=await db.get('SELECT email FROM account_emails WHERE user_id=? AND email=?',[user.id,user.email]);if(!email)fail(422,'Verify your own recovery email before sending a connection test.');const config=await mailConfig();await sendMail({to:[email.email],subject:'Pupster HQ email connection test',text:'Your Pupster HQ outgoing email service accepted this test message.'},'test-'+uuid(),config);config.testedAt=now();await db.run('UPDATE app_settings SET value=? WHERE id=?',[JSON.stringify(config),'outgoing-email']);await audit(user,null,'outgoing_email_test_accepted');return finish(json({ok:true,message:'The service accepted the test email. Check your inbox to confirm delivery.'}));
  }
  const invoiceSend=pathname.match(/^\/api\/invoices\/([A-Za-z0-9_-]+)\/email$/);
  if(invoiceSend&&request.method==='POST'){
   senior();const b=await input();if(!/^[a-zA-Z0-9-]{16,100}$/.test(String(b.requestId||'')))fail(422,'A send request ID is required.');const scope='team:'+session.team_id,record=await financialRecord(db,scope,'invoices'),invoice=record.value.find(i=>i.id===invoiceSend[1]);if(!invoice)fail(404,'Invoice not found.');const priorDelivery=await db.get('SELECT * FROM email_deliveries WHERE id=?',[session.team_id+':'+b.requestId]);if(priorDelivery&&priorDelivery.invoice_id!==invoice.id)fail(409,'This send request belongs to another invoice.');if(priorDelivery?.status==='sent')return finish(json({ok:true,alreadySent:true,providerId:priorDelivery.provider_id}));if(b.version!==record.version)fail(409,'Invoice records changed. Reload before sending.');if(!validEmail(invoice.email))fail(422,'Add a valid client email to this invoice.');if(invoice.status==='Cancelled')fail(422,'A cancelled invoice cannot be emailed.');if(!invoice.issueDate||!invoice.dueDate||!invoice.client||invoice.amount<=0)fail(422,'Complete the invoice dates, client and line items before sending.');
   const config=await mailConfig();if(!config?.encryptedKey)fail(503,'Set up outgoing email in Settings first.');const team=await db.get('SELECT * FROM teams WHERE id=?',[session.team_id]),payload={message:invoiceEmail(invoice,team,config),files:(invoice.attachments||[]).map(item=>item.id),version:record.version};
   if(payload.files.length>5)fail(413,'Email supports up to five invoice attachments totalling 5 MB.');

   const id=session.team_id+':'+b.requestId;await db.run('INSERT OR IGNORE INTO email_deliveries(id,team_id,user_id,invoice_id,recipient,payload,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',[id,session.team_id,user.id,invoice.id,invoice.email,JSON.stringify(payload),'queued',Date.now(),Date.now()]);const delivery=await db.get('SELECT * FROM email_deliveries WHERE id=?',[id]);if(delivery.invoice_id!==invoice.id||delivery.recipient!==invoice.email)fail(409,'This send request belongs to a different invoice or recipient.');if(delivery.status==='sent')return finish(json({ok:true,alreadySent:true,providerId:delivery.provider_id}));if(JSON.parse(delivery.payload).version!==record.version)fail(409,'This send request contains an earlier invoice version. Start a new send request.');if(Date.now()-delivery.created_at>23*3600000)fail(409,'This send request expired. Start a new send request.');
   const lock=await db.run("UPDATE email_deliveries SET status='sending',updated_at=? WHERE id=? AND (status IN ('queued','failed') OR (status='sending' AND updated_at<?))",[Date.now(),id,Date.now()-30000]);if(!lock.changes)fail(409,'This invoice email is already being sent.');
   let providerId;try{const snapshot=JSON.parse(delivery.payload),message=snapshot.message,attachments=[];let totalSize=0;for(const fileId of snapshot.files){const file=await db.get('SELECT * FROM files WHERE id=? AND scope=? AND kind=?',[fileId,scope,'invoice']);if(!file)fail(422,'An invoice attachment is missing. Edit the invoice to remove or replace it.');totalSize+=file.size;if(totalSize>5*1048576)fail(413,'Email attachments cannot exceed 5 MB.');attachments.push({filename:file.name,content:file.data});}if(attachments.length)message.attachments=attachments;providerId=await sendMail(message,'invoice-'+await sha(id),config);}catch(error){await db.run("UPDATE email_deliveries SET status='failed',updated_at=? WHERE id=?",[Date.now(),id]);throw error;}
   await db.run("UPDATE email_deliveries SET status='sent',provider_id=?,updated_at=? WHERE id=?",[providerId,Date.now(),id]);await audit(user,session.team_id,'invoice_email_accepted',invoice.number);
   // Sending a draft issues it. A concurrent edit is preserved and reported for refresh.
   let markedSent=false;if(invoice.status==='Draft'){const latest=await readRecord(db,scope,'invoices');if(latest.version===record.version){try{await writeRecord(db,scope,'invoices',latest.value.map(i=>i.id===invoice.id?{...i,status:'Sent',emailedAt:now()}:i),latest.version);markedSent=true;}catch{markedSent=false;}}}
   return finish(json({ok:true,providerId,markedSent,message:'The email service accepted the invoice. Delivery is subject to the recipient mailbox.'}));
  }
  if(pathname==='/api/activity/pulse'&&request.method==='POST'){
   const timestamp=Date.now(),day=nzDay(timestamp),b=await input();
   if(b.active===false){await db.run('UPDATE activity_days SET seconds=seconds+CASE WHEN ?-last_ping BETWEEN 0 AND 90000 THEN MIN(60,(?-last_ping)/1000.0) ELSE 0 END,last_ping=0,last_seen=? WHERE user_id=? AND team_id=? AND day=?',[timestamp,timestamp,timestamp,user.id,session.team_id,day]);return finish(json({ok:true,day}));}
   await db.run('INSERT INTO activity_days(user_id,team_id,day,seconds,last_ping,first_seen,last_seen) VALUES (?,?,?,0,?,?,?) ON CONFLICT(user_id,team_id,day) DO UPDATE SET seconds=activity_days.seconds+CASE WHEN excluded.last_ping-activity_days.last_ping BETWEEN 0 AND 90000 THEN MIN(60,(excluded.last_ping-activity_days.last_ping)/1000.0) ELSE 0 END,last_ping=MAX(activity_days.last_ping,excluded.last_ping),last_seen=MAX(activity_days.last_seen,excluded.last_seen)',[user.id,session.team_id,day,timestamp,timestamp,timestamp]);
   return finish(json({ok:true,day}));
  }
  if(pathname==='/api/activity'&&request.method==='GET'){
   const end=url.searchParams.get('to')||nzDay(),start=url.searchParams.get('from')||nzDay(Date.now()-6*86400000);if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end||Date.parse(end)-Date.parse(start)>366*86400000)fail(422,'Choose a date range of up to one year.');
   const startMs=nzMidnight(start),endMs=nzMidnight(new Date(Date.parse(end+'T00:00:00Z')+86400000).toISOString().slice(0,10));
   const own=user.role==='staff',members=(await staffFor(session.team_id)).filter(u=>!own||u.id===user.id),activity=await db.all('SELECT * FROM activity_days WHERE team_id=? AND day>=? AND day<=?'+(own?' AND user_id=?':''),[session.team_id,start,end,...(own?[user.id]:[])]),history=await db.all('SELECT * FROM login_history WHERE team_id=? AND started_at<? AND COALESCE(ended_at,MIN(last_seen+1800000,expires))>?'+(own?' AND user_id=?':''),[session.team_id,endMs,startMs,...(own?[user.id]:[])]);
   return finish(json({from:start,to:end,timezone:'Pacific/Auckland',people:members.map(u=>{const rows=activity.filter(a=>a.user_id===u.id),logins=history.filter(h=>h.user_id===u.id),intervals=logins.map(h=>[Math.max(startMs,h.started_at),Math.min(endMs,h.ended_at??Math.min(h.last_seen+1800000,h.expires),Date.now())]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]),merged=[];for(const pair of intervals){if(merged.length&&pair[0]<=merged[merged.length-1][1])merged[merged.length-1][1]=Math.max(merged[merged.length-1][1],pair[1]);else merged.push([...pair]);}return{id:u.id,name:u.name,role:roleNames[u.role],activeSeconds:rows.reduce((s,r)=>s+r.seconds,0),signedInSeconds:merged.reduce((s,[a,b])=>s+(b-a)/1000,0),logins:logins.filter(h=>h.started_at>=startMs&&h.started_at<endMs).length,lastSeen:Math.max(0,...rows.map(r=>r.last_seen)),days:rows};})}));
  }
  if(pathname==='/api/bootstrap')return finish(json(await bootstrap(user,session)));
  if(pathname==='/api/teams'&&request.method==='GET')return finish(json(await teamsFor(user)));
  if(pathname==='/api/teams'&&request.method==='POST'){
   senior();const b=await input(),id=uuid();await db.batch([['INSERT INTO teams(id,name,region,description,created_at) VALUES (?,?,?,?,?)',[id,required(b.name,'Team name',80),clean(b.region||'NZ',12),clean(b.description,1000),now()]],['INSERT INTO memberships(user_id,team_id) VALUES (?,?)',[user.id,id]]]);await audit(user,id,'team_created',b.name);return finish(json({id},201));
  }
  if(pathname==='/api/team/switch'&&request.method==='POST'){const b=await input(),teams=await teamsFor(user);if(!teams.some(t=>t.id===b.teamId))fail(403,'You cannot open this team.');await db.batch([['UPDATE login_history SET ended_at=? WHERE session_hash=? AND ended_at IS NULL',[Date.now(),session.token_hash]],['INSERT INTO login_history(id,session_hash,user_id,team_id,started_at,last_seen,expires) VALUES (?,?,?,?,?,?,?)',[uuid(),session.token_hash,user.id,b.teamId,Date.now(),Date.now(),session.expires]],['UPDATE sessions SET team_id=? WHERE token_hash=?',[b.teamId,session.token_hash]]]);return finish(json({ok:true}));}
  if(pathname==='/api/users'&&request.method==='GET'){const list=await staffFor(session.team_id);return finish(json(list.map(u=>publicUser(u,user.role!=='staff'))));}
  if(pathname==='/api/users'&&request.method==='POST'){
   senior();const b=await input(),id=uuid(),username=required(b.username,'Username',60).toLowerCase();if(!/^[a-z0-9][a-z0-9._-]{2,59}$/.test(username))fail(422,'Use 3 to 60 letters, numbers, dots, dashes or underscores for the username.');
   if(!['staff','regional_admin'].includes(b.role))fail(422,'Select Staff or Regional Admin.');if(await db.get('SELECT id FROM users WHERE username=?',[username]))fail(409,'This username is already in use.');
   const password=newPassword(b.password);const displayName=required(b.name,'Name',120),region=(await db.get('SELECT region FROM teams WHERE id=?',[session.team_id])).region;await db.batch([['INSERT INTO users(id,username,email,name,password_hash,role,status,must_change,created_at) VALUES (?,?,?,?,?,?,?,?,?)',[id,username,b.email?validEmail(b.email)||fail(422,'Enter a valid email address.'):'' ,displayName,await passwordHash(password),b.role,'active',1,now()]],['INSERT INTO memberships(user_id,team_id) VALUES (?,?)',[id,session.team_id]],...profileInserts({id,name:displayName,role:b.role},region)]);await audit(user,session.team_id,'user_created',username);return finish(json({id},201));
  }
  const userMatch=pathname.match(/^\/api\/users\/([^/]+)$/);
  if(userMatch&&request.method==='PATCH'){
   senior();const b=await input(),target=await db.get('SELECT * FROM users WHERE id=?',[userMatch[1]]);if(!target)fail(404,'User not found.');if(target.role==='senior_admin')fail(403,'The Senior Admin account cannot be paused or reassigned.');
   if(b.status!==undefined&&!['active','paused'].includes(b.status))fail(422,'Invalid account status.');if(b.role!==undefined&&!['staff','regional_admin'].includes(b.role))fail(422,'Invalid role.');
   const statements=[['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE user_id=? AND ended_at IS NULL',[Date.now(),target.id]],['UPDATE users SET name=?,role=?,status=? WHERE id=?',[b.name?required(b.name,'Name',120):target.name,b.role||target.role,b.status||target.status,target.id]],['DELETE FROM sessions WHERE user_id=?',[target.id]]];
   if(b.password){statements.push(['UPDATE users SET password_hash=?,must_change=1 WHERE id=?',[await passwordHash(newPassword(b.password)),target.id]]);}
   await db.batch(statements);await audit(user,session.team_id,'user_updated',target.username);return finish(json({ok:true}));
  }
  const teamMatch=pathname.match(/^\/api\/teams\/([^/]+)$/);
  if(teamMatch&&request.method==='PATCH'){senior();const b=await input();if(!await db.get('SELECT id FROM teams WHERE id=?',[teamMatch[1]]))fail(404,'Team not found.');await db.run('UPDATE teams SET name=?,region=?,description=? WHERE id=?',[required(b.name,'Team name',80),clean(b.region||'NZ',12),clean(b.description,1000),teamMatch[1]]);await audit(user,teamMatch[1],'team_updated',b.name);return finish(json({ok:true}));}
  const memberMatch=pathname.match(/^\/api\/teams\/([^/]+)\/members$/);
  if(memberMatch&&request.method==='GET'){senior();return finish(json((await staffFor(memberMatch[1])).map(u=>publicUser(u,true))));}
  if(memberMatch&&request.method==='PUT'){
   senior();const b=await input();if(!await db.get('SELECT id FROM teams WHERE id=?',[memberMatch[1]]))fail(404,'Team not found.');
   if(!Array.isArray(b.userIds)||b.userIds.length>1000||b.userIds.some(x=>typeof x!=='string'))fail(422,'Select valid members.');const all=await db.all('SELECT id FROM users');if(b.userIds.some(id=>!all.some(u=>u.id===id)))fail(422,'A selected user does not exist.');
   const ids=[...new Set([...b.userIds,user.id])];await db.batch([['DELETE FROM memberships WHERE team_id=?',[memberMatch[1]]],...ids.map(id=>['INSERT INTO memberships(user_id,team_id) VALUES (?,?)',[id,memberMatch[1]]]),['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE team_id=? AND user_id NOT IN (SELECT user_id FROM memberships WHERE team_id=?) AND ended_at IS NULL',[Date.now(),memberMatch[1],memberMatch[1]]],['DELETE FROM sessions WHERE team_id=? AND user_id NOT IN (SELECT user_id FROM memberships WHERE team_id=?)',[memberMatch[1],memberMatch[1]]]]);await audit(user,memberMatch[1],'team_members_updated');return finish(json({ok:true}));
  }
  if(pathname==='/api/directory'){senior();return finish(json((await db.all('SELECT * FROM users ORDER BY name')).map(u=>publicUser(u,true))));}
  const dataMatch=pathname.match(/^\/api\/data\/([A-Za-z]+)$/);
  if(dataMatch){const name=dataMatch[1];if(!domains.includes(name)&&!personal.includes(name))fail(404,'Unknown area.');if(!canRead(user,name))fail(403,'You do not have access to this area.');const scope=personal.includes(name)?'user:'+user.id:'team:'+session.team_id;
   if(request.method==='GET'){if(personal.includes(name))await ensureProfile(db,user,(await db.get('SELECT region FROM teams WHERE id=?',[session.team_id])).region);return finish(json(await financialRecord(db,scope,name)));}
   if(request.method==='PUT'){
    const b=await input();if(!Number.isInteger(b.version)||b.version<0)fail(422,'A valid record version is required.');if(name==='profileLayout'&&Array.isArray(b.value))b.value=b.value.map(row=>({...row,span:1}));validateData(name,b.value);
    if(name==='profile'){b.value.name=required(b.value.name||user.name,'Display name',120);b.value.role=roleNames[user.role];b.value.region=(await db.get('SELECT region FROM teams WHERE id=?',[session.team_id])).region;}
    const current=await readRecord(db,scope,name);if(current.version!==b.version)fail(409,'This area changed in another window. Reload and try again.',{record:current});
    if(!personal.includes(name)&&user.role!=='senior_admin'){
     if(['invoices','payments','hrPayroll','staffHours','wages'].includes(name))await writeRecord(db,scope,name,b.value,b.version,true);
     const id=uuid();await db.run('INSERT INTO approvals(id,team_id,user_id,name,value,base_version,status,created_at) VALUES (?,?,?,?,?,?,?,?)',[id,session.team_id,user.id,name,JSON.stringify(b.value),b.version,'pending',now()]);await audit(user,session.team_id,'change_submitted',name);return finish(json({pending:true,id,record:current},202));
    }
    const saved=await writeRecord(db,scope,name,b.value,b.version);if(name==='profile')await db.run('UPDATE users SET name=? WHERE id=?',[b.value.name,user.id]);await audit(user,session.team_id,'saved',name);return finish(json(saved));
   }
  }
  if(pathname==='/api/approvals'&&request.method==='GET'){
   const own=user.role==='staff',args=[session.team_id,...(own?[user.id]:[])],where='a.team_id=?'+(own?' AND a.user_id=?':''),limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||50)),offset=Math.max(0,Math.min(50000,Number(url.searchParams.get('offset'))||0));if(!Number.isInteger(limit)||!Number.isInteger(offset))fail(422,'Choose a valid approvals page.');
   const count=await db.get('SELECT count(*) AS total,SUM(CASE WHEN a.status=\'pending\' THEN 1 ELSE 0 END) AS pending FROM approvals a WHERE '+where,args);
   const rows=await db.all('SELECT a.id,a.team_id,a.user_id,a.name,a.base_version,a.status,a.created_at,u.name AS submitter,COALESCE(r.version,0) AS current_version,v.reason,v.reviewed_at,reviewer.name AS reviewer FROM approvals a JOIN users u ON u.id=a.user_id LEFT JOIN records r ON r.scope=(\'team:\'||a.team_id) AND r.name=a.name LEFT JOIN approval_reviews v ON v.approval_id=a.id LEFT JOIN users reviewer ON reviewer.id=COALESCE(v.reviewer_id,a.reviewed_by) WHERE '+where+' ORDER BY CASE WHEN a.status=\'pending\' THEN 0 ELSE 1 END,a.created_at DESC,a.id DESC LIMIT ? OFFSET ?',[...args,limit,offset]);
   return finish(json({items:rows.map(a=>({...a,stale:a.status==='pending'&&a.current_version!==a.base_version})),total:count.total,pending:count.pending||0,limit,offset}));
  }
  const approvalDetail=pathname.match(/^\/api\/approvals\/([^/]+)$/);
  if(approvalDetail&&request.method==='GET'){
   const a=await db.get('SELECT * FROM approvals WHERE id=? AND team_id=?'+(user.role==='staff'?' AND user_id=?':''),[approvalDetail[1],session.team_id,...(user.role==='staff'?[user.id]:[])]);if(!a||!canRead(user,a.name))fail(404,'Change request not found.');const current=await financialRecord(db,'team:'+session.team_id,a.name);return finish(json({id:a.id,name:a.name,proposed:JSON.parse(a.value),current:current.value,baseVersion:a.base_version,currentVersion:current.version,stale:a.status==='pending'&&a.base_version!==current.version,status:a.status}));
  }
  const approvalMatch=pathname.match(/^\/api\/approvals\/([^/]+)\/(approve|deny)$/);
  if(approvalMatch&&request.method==='POST'){
   if(user.role==='staff')fail(403,'An admin must review this change.');const a=await db.get('SELECT * FROM approvals WHERE id=? AND team_id=?',[approvalMatch[1],session.team_id]);if(!a)fail(404,'Change not found.');if(a.user_id===user.id)fail(403,'Another admin must review your change.');if(a.status!=='pending')fail(409,'This change has already been reviewed.');if(!canRead(user,a.name))fail(403,'You cannot review this area.');
   const b=await input(),review={id:a.id,teamId:session.team_id,userId:user.id,name:a.name,status:approvalMatch[2]==='approve'?'approved':'denied',reason:clean(b.reason,1000)};
   if(review.status==='approved'){validateData(a.name,JSON.parse(a.value));await writeRecord(db,'team:'+session.team_id,a.name,JSON.parse(a.value),a.base_version,false,review);}else{const statements=reviewStatements(review);await reviewBatch(db,[...statements.before,...statements.after]);}
   return finish(json({ok:true,status:review.status}));
  }
  if(pathname==='/api/conversations'&&request.method==='GET')return finish(json(await db.all('SELECT c.* FROM conversations c JOIN participants p ON p.conversation_id=c.id WHERE c.team_id=? AND p.user_id=? ORDER BY c.created_at DESC',[session.team_id,user.id])));
  if(pathname==='/api/conversations'&&request.method==='POST'){
   const b=await input();if(!Array.isArray(b.members)||!b.members.length)fail(422,'Choose at least one team member.');const staff=await staffFor(session.team_id);if(b.members.some(id=>!staff.some(u=>u.id===id&&u.status==='active')))fail(422,'Choose active members of this team.');const id=uuid(),members=[...new Set([...b.members,user.id])];await db.batch([['INSERT INTO conversations(id,team_id,title,created_at) VALUES (?,?,?,?)',[id,session.team_id,required(b.title,'Conversation title',100),now()]],...members.map(uid=>['INSERT INTO participants(conversation_id,user_id) VALUES (?,?)',[id,uid]])]);return finish(json({id},201));
  }
  const messagesMatch=pathname.match(/^\/api\/conversations\/([^/]+)\/messages$/);
  if(messagesMatch){const c=await db.get('SELECT c.id FROM conversations c JOIN participants p ON p.conversation_id=c.id WHERE c.id=? AND c.team_id=? AND p.user_id=?',[messagesMatch[1],session.team_id,user.id]);if(!c)fail(404,'Conversation not found.');
   if(request.method==='GET')return finish(json(await db.all('SELECT m.id,m.text,m.user_id,m.created_at,u.name AS author FROM messages m JOIN users u ON u.id=m.user_id WHERE m.conversation_id=? ORDER BY m.created_at LIMIT 1000',[c.id])));
   if(request.method==='POST'){const b=await input(),id=uuid();await db.run('INSERT INTO messages(id,conversation_id,user_id,text,created_at) VALUES (?,?,?,?,?)',[id,c.id,user.id,required(b.text,'Message',5000),now()]);return finish(json({id},201));}
  }
  if(pathname==='/api/security'&&request.method==='GET'){
   const sessions=await db.all('SELECT token_hash,user_id,created_at,last_seen,expires,device FROM sessions WHERE user_id=? AND expires>? AND last_seen>? ORDER BY last_seen DESC',[user.id,Date.now(),Date.now()-30*60*1000]);
   return finish(json({sessions:sessions.map(s=>({id:s.token_hash,current:s.token_hash===session.token_hash,createdAt:s.created_at,lastSeen:s.last_seen,device:s.device})),audit:user.role==='senior_admin'?await db.all('SELECT a.*,u.name AS actor FROM audit a LEFT JOIN users u ON u.id=a.user_id WHERE a.team_id=? OR a.team_id IS NULL ORDER BY a.created_at DESC LIMIT 100',[session.team_id]):await db.all('SELECT * FROM audit WHERE user_id=? ORDER BY created_at DESC LIMIT 50',[user.id])}));
  }
  if(pathname==='/api/sessions/revoke'&&request.method==='POST'){const b=await input();if(b.id===session.token_hash)fail(422,'Use Sign out for this session.');await db.batch([['UPDATE login_history SET ended_at=MIN(?,last_seen+1800000,expires) WHERE session_hash=? AND user_id=? AND ended_at IS NULL',[Date.now(),clean(b.id,64),user.id]],['DELETE FROM sessions WHERE token_hash=? AND user_id=?',[clean(b.id,64),user.id]]]);await audit(user,session.team_id,'session_revoked');return finish(json({ok:true}));}
  if(pathname==='/api/files'&&request.method==='POST'){
   const b=await input(),kind=clean(b.kind,20);if(!['profile','project','invoice'].includes(kind))fail(422,'Choose a file area.');if(kind==='invoice'&&user.role==='staff')fail(403,'You do not have access to invoice files.');
   if(typeof b.data!=='string'||b.data.length>1400000||b.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(b.data))fail(422,'Invalid file data or file too large.');let raw;try{raw=atob(b.data);}catch{fail(422,'Invalid file data.');}if(!raw.length||raw.length>1048576)fail(413,'Choose a file up to 1 MB.');
   const name=required(b.name,'File name',160).replace(/[\x00-\x1f\x7f/\\]/g,'_'),safeTypes=['image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain','text/csv','audio/mpeg','audio/wav','audio/ogg','video/mp4','video/webm'],mime=safeTypes.includes(b.type)?b.type:'application/octet-stream';
   if(kind==='profile'&&mime==='application/octet-stream')fail(422,'Choose a supported image, audio or video file.');const id=uuid(),scope=kind==='profile'?'user:'+user.id:'team:'+session.team_id;
   await db.run('INSERT INTO files(id,scope,kind,owner_id,name,mime,size,data,created_at) VALUES (?,?,?,?,?,?,?,?,?)',[id,scope,kind,user.id,name,mime,raw.length,b.data,now()]);return finish(json({id,url:'/api/files/'+id,name,type:mime,size:raw.length},201));
  }
  const fileMatch=pathname.match(/^\/api\/files\/([A-Za-z0-9-]+)$/);
  if(fileMatch&&request.method==='GET'){
   const file=await db.get('SELECT * FROM files WHERE id=?',[fileMatch[1]]);if(!file||!(file.scope==='user:'+user.id||file.scope==='team:'+session.team_id))fail(404,'File not found.');if(file.kind==='invoice'&&user.role==='staff')fail(403,'You do not have access to invoice files.');
   const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0)),inline=/^(image\/(png|jpeg|webp|gif)|audio\/|video\/)/.test(file.mime),encoded=encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
   return finish(new Response(bytes,{headers:{'Content-Type':file.mime,'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encoded,'Content-Length':String(bytes.length)}}));
  }

  if(pathname.startsWith('/api/'))fail(404,'API route not found.');
  if(!['GET','HEAD'].includes(request.method))fail(405,'Method not allowed.');
  const file=legacy[pathname]||pathname.slice(1);const gate=pageRoles[file];if((gate==='senior'&&user.role!=='senior_admin')||(gate==='regional'&&user.role==='staff'))fail(403,'You do not have access to this page.');
  if(['/overview','/team','/messages','/settings','/approvals','/setup'].includes(pathname))return finish(await html('workspace.html',await bootstrap(user,session)));
  if(file.endsWith('.html'))return finish(await html(file,await bootstrap(user,session)));
  return finish(await getAsset(file)||new Response('Not found',{status:404}));
 } catch(error) {
  if(!(error instanceof HttpError)){console.error('Pupster HQ request failed:',error?.message);return finish(json({error:'The request could not be completed. Try again.'},500));}
  if(pathname?.startsWith('/api/'))return finish(json({error:error.message,...error.extra},error.status));
  return finish(new Response(`<!doctype html><meta charset="utf-8"><title>Pupster HQ</title><main style="font:16px system-ui;max-width:640px;margin:12vh auto;padding:24px"><h1>Pupster HQ</h1><p>${error.message}</p><a href="/overview">Return to workspace</a></main>`,{status:error.status,headers:{'Content-Type':'text/html; charset=utf-8'}}));
 }
 async function html(file,boot){const asset=await getAsset(file);if(!asset)return new Response('Not found',{status:404});let source=await asset.text();const jsonBoot=JSON.stringify(boot).replace(/</g,'\\u003c');source=source.replace(/<head([^>]*)>/i,`<head$1><script nonce="${nonce}">window.HQ_BOOT=${jsonBoot};</script><script src="/hq-bootstrap.js"></script><script src="/hq-accounting.js"></script><script defer src="/hq-activity.js"></script><link rel="stylesheet" href="/hq-shell.css">`);source=source.replace(/<script(?![^>]*\bnonce=)/gi,`<script nonce="${nonce}"`);source=source.replace(/\s+on[a-z]+="[^"]*"/gi,'');return new Response(source,{headers:{'Content-Type':'text/html; charset=utf-8'}});}
 function finish(response){const h=new Headers(response.headers);h.set('X-Content-Type-Options','nosniff');h.set('X-Frame-Options','SAMEORIGIN');h.set('Referrer-Policy','same-origin');h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');h.set('Cache-Control','no-store');h.set('Content-Security-Policy',`default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob: https:; frame-src https:; object-src 'none'; base-uri 'self'; form-action 'self'`);if(url.protocol==='https:')h.set('Strict-Transport-Security','max-age=31536000');return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers:h});}
 };
}
