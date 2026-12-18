(function(window){
  'use strict';
  var KEYS={
    contacts:'pupsterHQContactsV1',jobs:'pupsterHQJobSheetsV1',events:'pupsterHQCalendarEventsV1',availability:'pupsterHQAvailabilityV1',tasks:'pupsterHQTasksV1',kanban:'pupsterHQKanbanV1',
    staffHours:'pupsterHQStaffHoursV1',wages:'pupsterHQWagesV1',invoices:'pupsterHQInvoicesV1',payments:'pupsterHQPaymentsV1',
    hrResponses:'pupsterHrProjectResponsesV1',hrPayroll:'pupsterHQHrPayrollV1',hrCompliance:'pupsterHQHrComplianceV1',hrBenefits:'pupsterHQHrBenefitsV1',hrRecruitment:'pupsterHQHrRecruitmentV1',hrDevelopment:'pupsterHQHrDevelopmentV1',hrRelations:'pupsterHQHrRelationsV1',hrPolicies:'pupsterHQHrPoliciesV1',
    users:'pupsterHqUsersV1',projects:'pupsterHqProjectsV1',updates:'pupsterHqProjectUpdatesV1',messages:'pupsterHQMessagesV1',satelliteApps:'pupsterHQSatelliteAppsV1',profile:'pupsterHQProfileV2',profileLayout:'pupsterHQProfileLayoutV2',profileComments:'pupsterHQProfileCommentsV2',profilePhotos:'pupsterHQProfilePhotosV2',profileQualifications:'pupsterHQProfileQualificationsV2',profileFlashbox:'pupsterHQProfileFlashboxV2',profileWhiteboard:'pupsterHQProfileWhiteboardV2',profileColleagues:'pupsterHQProfileColleaguesV2',profileChecks:'pupsterHQProfileChecksV2',profileCustomBoxes:'pupsterHQProfileCustomBoxesV2',conversations:'pupsterHQConversationsV2'
  };
  function clone(v){return JSON.parse(JSON.stringify(v));}
  function read(key,fallback){try{var raw=HQStore.getItem(key);if(raw===null)return clone(fallback);var value=JSON.parse(raw);return value===null?clone(fallback):value;}catch(e){return clone(fallback);}}
  function write(key,value){try{HQStore.setItem(key,JSON.stringify(value));}catch(e){}try{window.dispatchEvent(new CustomEvent('pupsterhq:datachange',{detail:{key:key}}));}catch(e){}return value;}
  function remove(key){try{HQStore.removeItem(key);}catch(e){}try{window.dispatchEvent(new CustomEvent('pupsterhq:datachange',{detail:{key:key}}));}catch(e){}}
  function hasKey(key){try{return HQStore.getItem(key)!==null;}catch(e){return false;}}
  function arr(value,prop){if(Array.isArray(value))return value;if(value&&prop&&Array.isArray(value[prop]))return value[prop];return [];}
  function list(key,prop){return arr(read(key,prop?{}:[]),prop);}
  function num(v){var n=Number(String(v==null?'':v).replace(/[^0-9.-]/g,''));return Number.isFinite(n)?n:0;}
  function money(v){return new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD',minimumFractionDigits:2,maximumFractionDigits:2}).format(num(v));}
  function dateValue(v){var d=v?new Date(v):null;return d&&!Number.isNaN(d.getTime())?d:null;}
  function nowIso(){return new Date().toISOString();}
  function uid(prefix){return(prefix||'record')+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);}
  function contacts(){return list(KEYS.contacts);}
  function jobs(){return list(KEYS.jobs);}
  function events(){return list(KEYS.events);}
  function availability(){return list(KEYS.availability);}
  function tasks(){return list(KEYS.tasks);}
  function staffHours(){return list(KEYS.staffHours);}
  function wages(){return list(KEYS.wages);}
  function invoices(){return list(KEYS.invoices);}
  function payments(){return list(KEYS.payments);}
  function hrResponses(){return list(KEYS.hrResponses);}
  function hrRecords(module){return list(KEYS['hr'+module]);}
  function projects(){return list(KEYS.projects,'projects');}
  function updates(){return list(KEYS.updates,'updates');}
  function messages(){return list(KEYS.messages);}
  function satelliteApps(){return list(KEYS.satelliteApps);}
  function users(){return list(KEYS.users);}
  function kanban(){
    var value=read(KEYS.kanban,null);
    if(!value||!Array.isArray(value.boards))value={boards:[{id:'backlog',title:'Backlog',items:[]},{id:'in-progress',title:'In Progress',items:[]},{id:'review',title:'Review',items:[]},{id:'complete',title:'Complete',items:[]}]};
    return value;
  }
  function statusOpen(value){return!/complete|completed|closed|cancelled|canceled|paid|resolved/i.test(String(value||''));}
  function snapshot(){
    var c=contacts(),j=jobs(),e=events(),a=availability(),t=tasks(),h=staffHours(),w=wages(),inv=invoices(),pay=payments(),resp=hrResponses(),usr=users(),proj=projects(),upd=updates(),msg=messages(),sat=satelliteApps(),kb=kanban();
    var now=new Date();
    var kbItems=kb.boards.reduce(function(all,b){return all.concat(b.items||[]);},[]);
    var openJobs=j.filter(function(x){return statusOpen(x.stage||x.status);});
    var awaiting=j.filter(function(x){return/awaiting|pending/i.test(String(x.approvalStatus||x.stage||''));});
    var upcoming=e.filter(function(x){var d=dateValue(x.start||x.startAt);return d&&d>=now;});
    var openTasks=t.filter(function(x){return!x.completed&&statusOpen(x.status);});
    var accounting=window.PupsterAccounting||globalThis.PupsterAccounting;
    var financial=accounting.summary(inv,pay,w,h);
    inv=inv.map(function(i){return accounting.invoice(i,pay);});
    var responseCounts={accepted:0,declined:0,pending:0};resp.forEach(function(x){var s=String(x.status||'Pending').toLowerCase();if(s==='accepted')responseCounts.accepted++;else if(s==='declined')responseCounts.declined++;else responseCounts.pending++;});
    var hr={staff:usr.length,responses:resp.length,accepted:responseCounts.accepted,declined:responseCounts.declined,pending:responseCounts.pending,payroll:hrRecords('Payroll').length,compliance:hrRecords('Compliance').length,benefits:hrRecords('Benefits').length,recruitment:hrRecords('Recruitment').length,development:hrRecords('Development').length,relations:hrRecords('Relations').length,policies:hrRecords('Policies').length};
    var complianceAttention=hrRecords('Compliance').filter(function(x){return/action|required|expired|expiring|overdue/i.test(String(x.status));}).length;
    var relationsAttention=hrRecords('Relations').filter(function(x){return statusOpen(x.status);}).length;
    hr.attention=hr.pending+complianceAttention+relationsAttention;
    return{
      generatedAt:nowIso(),
      people:{staff:usr.length,contacts:c.length,organizations:new Set(c.map(function(x){return x.organization;}).filter(Boolean)).size},
      work:{projects:proj.length,jobs:j.length,openJobs:openJobs.length,awaitingApproval:awaiting.length,events:e.length,upcomingEvents:upcoming.length,availability:a.length,tasks:t.length,openTasks:openTasks.length,kanbanBoards:kb.boards.length,kanbanTasks:kbItems.length,completedKanbanTasks:kb.boards.filter(function(b){return/complete|done/i.test(b.title);}).reduce(function(sum,b){return sum+(b.items||[]).length;},0),updates:upd.length},
      finance:financial,
      hr:hr,
      collaboration:{updates:upd.length,messages:msg.length,unreadMessages:msg.filter(function(x){return x.unread;}).length},
      satellites:{apps:sat.length,active:sat.filter(function(x){return x.enabled!==false;}).length},

      records:{contacts:c,jobs:j,events:e,availability:a,tasks:t,staffHours:h,wages:w,invoices:inv,payments:pay,hrResponses:resp,users:usr,projects:proj,updates:upd,messages:msg,satelliteApps:sat,kanban:kb}
    };
  }
  function activity(limit){
    var s=snapshot(),items=[];
    function add(module,title,detail,at){if(dateValue(at))items.push({module:module,title:title,detail:detail,at:at});}
    s.records.contacts.forEach(function(x){add('Contacts',x.name||'Contact added',x.organization||'',x.updatedAt||x.createdAt);});
    s.records.jobs.forEach(function(x){add('Job Sheets',x.subject||'Job sheet',x.stage||'',x.updatedAt||x.createdAt);});
    s.records.events.forEach(function(x){add('Calendar',x.title||'Calendar event',x.type||'',x.updatedAt||x.createdAt||x.start);});
    s.records.tasks.forEach(function(x){add('Tasks',x.title||'Task',x.completed?'Completed':'Open',x.updatedAt||x.createdAt);});
    s.records.invoices.forEach(function(x){add('Accounting',x.number||x.client||'Invoice',money(x.amount),x.updatedAt||x.createdAt);});
    s.records.payments.forEach(function(x){add('Accounting',x.client||'Client payment',money(x.amount),x.updatedAt||x.createdAt||x.date);});
    s.records.hrResponses.forEach(function(x){add('HR',x.projectTitle||'Project response',x.status||'Pending',x.respondedAt||x.createdAt);});
    s.records.updates.forEach(function(x){add('Discover',x.projectTitle||'Project update',x.author||'',x.createdAt);});
    s.records.satelliteApps.forEach(function(x){add('Satellite Apps',x.name||'Satellite app',x.enabled===false?'Not connected':'Active',x.updatedAt||x.createdAt);});
    return items.sort(function(x,y){return dateValue(y.at)-dateValue(x.at);}).slice(0,limit||8);
  }
  window.PupsterHQData={keys:KEYS,read:read,write:write,remove:remove,uid:uid,nowIso:nowIso,num:num,money:money,snapshot:snapshot,activity:activity,contacts:contacts,jobs:jobs,events:events,availability:availability,tasks:tasks,staffHours:staffHours,wages:wages,invoices:invoices,payments:payments,users:users,projects:projects,updates:updates,messages:messages,satelliteApps:satelliteApps,kanban:kanban,hrResponses:hrResponses,hrRecords:hrRecords};
  window.addEventListener('storage',function(){try{window.dispatchEvent(new CustomEvent('pupsterhq:datachange'));}catch(e){}});
})(window);
