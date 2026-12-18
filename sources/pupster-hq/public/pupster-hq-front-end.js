(function(){
'use strict';
function ready(fn){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fn);else fn();}
function q(s,r){return(r||document).querySelector(s);}function qa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});}
function fmtDate(v,withTime){var d=v?new Date(v):null;if(!d||Number.isNaN(d.getTime()))return'';return d.toLocaleString('en-NZ',withTime===false?{dateStyle:'medium'}:{dateStyle:'medium',timeStyle:'short'});}
function showModal(el){if(!el)return;if(window.bootstrap&&bootstrap.Modal)bootstrap.Modal.getOrCreateInstance(el).show();else{el.classList.add('show');el.style.display='block';el.removeAttribute('aria-hidden');}}
function hideModal(el){if(!el)return;if(window.bootstrap&&bootstrap.Modal)bootstrap.Modal.getOrCreateInstance(el).hide();else{el.classList.remove('show');el.style.display='none';el.setAttribute('aria-hidden','true');}}
function toast(message){var el=q('#hq-toast');if(!el){el=document.createElement('div');el.id='hq-toast';el.className='hq-toast';document.body.appendChild(el);}el.textContent=message;el.classList.add('show');clearTimeout(el._timer);el._timer=setTimeout(function(){el.classList.remove('show');},1800);}
function ensureOption(select,value,label){if(!select)return;var exists=qa('option',select).some(function(o){return o.value===String(value);});if(!exists){var o=document.createElement('option');o.value=value;o.textContent=label;select.appendChild(o);}}
function populateUsers(select,includeBlank){if(!select||!window.PupsterHQData)return;select.innerHTML=includeBlank?'<option value="">Unassigned</option>':'';PupsterHQData.users().forEach(function(u){ensureOption(select,u.id||u.name,u.name);});}
function yearAndFooter(){qa('[data-hq-year]').forEach(function(el){el.textContent=new Date().getFullYear();});}

var materialGlyphs={
  clear:'×',close:'×',delete:'×',done:'✓',task_alt:'✓',approval:'✓',verified_user:'✓',person_check:'✓',paid:'✓',
  analytics:'↗',arrow_forward:'→',open_in_new:'↗',chevron_left:'‹',chevron_right:'›',expand_less:'▲',expand_more:'▼',
  apps:'▦',widgets:'▦',dashboard:'▦',backup_table:'▦',view_kanban:'▥',leaderboard:'▥',inventory_2:'▣',business:'▣',work:'▣',calendar_month:'▣',
  settings:'⚙',settings_applications:'⚙',precision_manufacturing:'⚙',refresh:'↻',restart_alt:'↻',
  assignment:'≡',assignment_add:'＋',receipt_long:'≡',request_quote:'$',payments:'$',account_balance_wallet:'$',savings:'$',
  event:'◷',event_busy:'×',event_upcoming:'◷',schedule:'◷',pending_actions:'◷',timer:'◷',
  contacts:'●',person:'●',people:'●●',groups:'●●',group:'●●',group_add:'＋',person_add:'＋',person_search:'◉',badge:'●',
  lock:'◆',lock_open:'◇',admin_panel_settings:'◆',security:'◆',warning:'!',priority_high:'!',notifications:'●',
  store:'▤',shopping_cart:'▤',account_balance:'▥',import_contacts:'▤',policy:'▤',memory:'◫',queue_play_next:'▶',login:'→',
  visibility:'◉',drive_file_rename_outline:'✎',edit:'✎',draft:'✎',add:'＋',file_upload:'↑',archive:'↓',
  grade:'★',star_outline:'☆',place:'●',language:'◎',public:'◎',folder_open:'▱',rule:'✓',redeem:'◆',school:'◇',campaign:'◉',hub:'◎',chat:'◧',update:'↻',
  code:'⌘',brush:'✦',integration_instructions:'↔',developer_mode:'◫',weekend:'▰',add_link:'＋'
};
function polishMaterialSymbols(root){qa('.material-symbols-rounded',root||document).forEach(function(el){if(el.dataset.hqSymbolReady==='1')return;var name=(el.dataset.hqIcon||el.textContent||'').trim();el.dataset.hqIcon=name;el.dataset.hqGlyph=materialGlyphs[name]||'•';el.dataset.hqSymbolReady='1';el.textContent='';el.setAttribute('aria-hidden','true');});}
function observeMaterialSymbols(){polishMaterialSymbols(document);if(!window.MutationObserver||!document.body)return;var observer=new MutationObserver(function(records){records.forEach(function(record){Array.prototype.forEach.call(record.addedNodes||[],function(node){if(node.nodeType!==1)return;if(node.matches&&node.matches('.material-symbols-rounded'))polishMaterialSymbols(node.parentNode||document);else polishMaterialSymbols(node);});});});observer.observe(document.body,{childList:true,subtree:true});}

/* Contacts */
function initContacts(){
  if(!window.PupsterHQData||!q('h5')||!qa('h5').some(function(h){return h.textContent.trim()==='Contacts';}))return;
  var add=qa('button').find(function(b){return b.textContent.trim()==='Add Contact';}),table=q('.card table');if(!add||!table)return;
  var body=q('tbody',table);body.id='hq-contacts-body';add.setAttribute('data-bs-toggle','modal');add.setAttribute('data-bs-target','#hq-contact-modal');
  document.body.insertAdjacentHTML('beforeend','<div class="modal fade hq-form-modal" id="hq-contact-modal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="hq-contact-form"><div class="modal-header"><h5 class="modal-title">Contact</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div><div class="modal-body"><input type="hidden" name="id"><div class="mb-3"><label>Organisation</label><input class="form-control" name="organization" required maxlength="160"></div><div class="mb-3"><label>Contact name</label><input class="form-control" name="name" required maxlength="160"></div><div class="row"><div class="col-md-6 mb-3"><label>Email</label><input class="form-control" name="email" type="email"></div><div class="col-md-6 mb-3"><label>Phone</label><input class="form-control" name="phone"></div></div><div class="row"><div class="col-md-6 mb-3"><label>Region</label><select class="form-select" name="region"><option>New Zealand</option><option>Australia</option><option>Europe</option><option>United States</option></select></div><div class="col-md-6 mb-3"><label>Source</label><select class="form-select" name="source"><option>Pupster HQ</option><option>Manual entry</option></select></div></div><div><label>Status</label><select class="form-select" name="status"><option>Active</option><option>Inactive</option></select></div></div><div class="modal-footer"><button class="btn btn-light mb-0" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn bg-gradient-dark mb-0" type="submit">Save contact</button></div></form></div></div>');
  var modal=q('#hq-contact-modal'),form=q('#hq-contact-form');
  function render(){var rows=PupsterHQData.contacts();body.innerHTML=rows.length?rows.map(function(r){return'<tr data-id="'+esc(r.id)+'"><td>'+esc(r.organization)+'</td><td><strong>'+esc(r.name)+'</strong></td><td>'+esc(r.email||'')+'</td><td>'+esc(r.region||'')+'</td><td>'+esc(r.source||'Pupster HQ')+'</td><td><span class="hq-badge">'+esc(r.status||'Active')+'</span></td><td><button class="hq-action-link hq-edit-contact" type="button">Edit</button><button class="hq-action-link danger hq-remove-contact" type="button">Remove</button></td></tr>';}).join(''):'<tr><td colspan="7"><div class="hq-empty"><strong>No contacts yet</strong>Add the first person or organisation you work with.</div></td></tr>';}
  add.addEventListener('click',function(){form.reset();form.elements.id.value='';q('.modal-title',modal).textContent='New contact';});
  form.addEventListener('submit',function(e){e.preventDefault();if(!form.reportValidity())return;var fd=new FormData(form),rows=PupsterHQData.contacts(),id=fd.get('id')||PupsterHQData.uid('contact'),record={id:id,organization:String(fd.get('organization')||'').trim(),name:String(fd.get('name')||'').trim(),email:String(fd.get('email')||'').trim(),phone:String(fd.get('phone')||'').trim(),region:fd.get('region'),source:fd.get('source'),status:fd.get('status'),updatedAt:PupsterHQData.nowIso()};var i=rows.findIndex(function(x){return x.id===id;});if(i>=0)record.createdAt=rows[i].createdAt,rows[i]=record;else record.createdAt=record.updatedAt,rows.push(record);PupsterHQData.write(PupsterHQData.keys.contacts,rows);hideModal(modal);render();toast('Contact saved');});
  body.addEventListener('click',function(e){var row=e.target.closest('tr[data-id]');if(!row)return;var rows=PupsterHQData.contacts(),record=rows.find(function(x){return x.id===row.dataset.id;});if(e.target.closest('.hq-edit-contact')&&record){form.elements.id.value=record.id;['organization','name','email','phone','region','source','status'].forEach(function(k){if(form.elements[k])form.elements[k].value=record[k]||'';});q('.modal-title',modal).textContent='Edit contact';showModal(modal);}if(e.target.closest('.hq-remove-contact')){PupsterHQData.write(PupsterHQData.keys.contacts,rows.filter(function(x){return x.id!==row.dataset.id;}));render();toast('Contact removed');}});
  render();window.addEventListener('pupsterhq:datachange',function(event){if(event.detail&&event.detail.key===PupsterHQData.keys.contacts)render();});
}

/* Job Sheets */
function initJobSheets(){
  var form=q('#job-sheet-form');if(!form||!window.PupsterHQData)return;var contact=q('#job-contact'),assignee=q('#job-assigned-user'),apps=q('#job-apps');
  function fillOptions(){var selected=contact.value;contact.innerHTML='<option value="" disabled>Select contact</option>';PupsterHQData.contacts().forEach(function(c){ensureOption(contact,c.id,(c.organization?c.organization+' — ':'')+c.name);});if(selected)contact.value=selected;populateUsers(assignee,true);if(apps&&!apps.options.length){['Pupster HQ'].concat(PupsterHQData.satelliteApps().filter(function(app){return app.enabled!==false;}).map(function(app){return app.name;})).forEach(function(x){ensureOption(apps,x,x);});}}
  fillOptions();
  var card=form.closest('.card');if(card){card.insertAdjacentHTML('afterend','<section class="hq-panel mt-4"><div class="hq-panel-head"><div><h6>Recent job sheets</h6><p>Submitted job sheets are also shown in CRM and Analytics.</p></div></div><div class="hq-table-wrap"><table class="hq-table"><thead><tr><th>Job sheet</th><th>Contact</th><th>Service</th><th>Stage</th><th>Approval</th><th></th></tr></thead><tbody id="hq-job-list"></tbody></table></div></section>');}
  var body=q('#hq-job-list');
  function contactRecord(id){return PupsterHQData.contacts().find(function(c){return c.id===id;});}
  function selectedText(select){return select&&select.selectedOptions[0]?select.selectedOptions[0].textContent.trim():'';}
  function render(){if(!body)return;var rows=PupsterHQData.jobs().slice().reverse();body.innerHTML=rows.length?rows.map(function(r){return'<tr data-id="'+esc(r.id)+'"><td><strong>'+esc(r.subject)+'</strong></td><td>'+esc(r.contactName||'')+'</td><td>'+esc(r.categoryLabel||r.category||'')+'</td><td>'+esc(r.stage||'')+'</td><td><span class="hq-badge">'+esc(r.approvalStatus||'Awaiting approval')+'</span></td><td><button class="hq-action-link hq-view-job" type="button">View</button> <button class="hq-action-link danger hq-remove-job" type="button">Remove</button></td></tr>';}).join(''):'<tr><td colspan="6"><div class="hq-empty"><strong>No job sheets yet</strong>Complete the form above to add the first job.</div></td></tr>';}
  form.addEventListener('submit',function(e){e.preventDefault();if(!form.reportValidity())return;var c=contactRecord(contact.value),stage=selectedText(q('#job-stage')),category=selectedText(q('#job-category')),staff=selectedText(assignee);var device=q('#job-has-device')&&q('#job-has-device').checked?{type:q('#device-type')?q('#device-type').value:'',brand:q('#device-brand')?q('#device-brand').value:'',model:q('#device-model')?q('#device-model').value:'',serial:q('#device-serial')?q('#device-serial').value:''}:null;var record={id:PupsterHQData.uid('job'),subject:q('#job-subject').value.trim(),contactId:contact.value,contactName:c?c.name:'',organization:c?c.organization:'',category:q('#job-category').value,categoryLabel:category,stage:stage||q('#job-stage').value,assignedTo:assignee.value,assignedStaff:staff&&staff!=='Unassigned'?staff:'',description:q('#job-description').value.trim(),technicianNotes:q('#job-technician-notes').value.trim(),device:device,apps:apps?Array.from(apps.selectedOptions).map(function(option){return{id:option.value,name:option.textContent};}):[],parts:Array.from(form.querySelectorAll('[name^="parts["][name$="[inventory_item_id]"]')).map(function(input){var row=input.closest('tr');return{inventoryItemId:input.value,name:input.selectedOptions&&input.selectedOptions[0]?input.selectedOptions[0].textContent:input.value,quantity:Number(row.querySelector('[name$="[quantity]"]').value)};}),timeEntries:Array.from(form.querySelectorAll('[name^="time_entries["][name$="[user_id]"]')).map(function(input){var row=input.closest('tr');return{staffId:input.value,staff:input.selectedOptions&&input.selectedOptions[0]?input.selectedOptions[0].textContent:input.value,workedAt:row.querySelector('[name$="[worked_at]"]').value,minutes:Number(row.querySelector('[name$="[minutes]"]').value)};}),approvalStatus:'Awaiting approval',createdAt:PupsterHQData.nowIso(),updatedAt:PupsterHQData.nowIso()};var rows=PupsterHQData.jobs();rows.push(record);PupsterHQData.write(PupsterHQData.keys.jobs,rows);form.reset();fillOptions();render();toast('Saving job sheet…');});
  if(!q('#hq-job-detail'))document.body.insertAdjacentHTML('beforeend','<dialog id="hq-job-detail"><header><h2>Job sheet</h2><button type="button" data-close-job aria-label="Close job sheet">×</button></header><div id="hq-job-detail-body"></div></dialog>');q('[data-close-job]').addEventListener('click',function(){q('#hq-job-detail').close();});
  if(body)body.addEventListener('click',function(e){var row=e.target.closest('tr[data-id]');if(row&&e.target.closest('.hq-view-job')){var record=PupsterHQData.jobs().find(function(item){return item.id===row.dataset.id;});q('#hq-job-detail-body').innerHTML='<h3>'+esc(record.subject)+'</h3><p>'+esc(record.contactName)+' · '+esc(record.stage)+'</p><p>'+esc(record.description)+'</p><h4>Technician notes</h4><p>'+esc(record.technicianNotes||'No notes')+'</p><h4>Parts</h4><ul>'+(record.parts||[]).map(function(part){return '<li>'+esc(part.name)+' × '+esc(part.quantity)+'</li>';}).join('')+'</ul><h4>Time entries</h4><ul>'+(record.timeEntries||[]).map(function(time){return '<li>'+esc(time.staff)+' · '+esc(time.minutes)+' minutes · '+esc(fmtDate(time.workedAt))+'</li>';}).join('')+'</ul>';q('#hq-job-detail').showModal();}if(row&&e.target.closest('.hq-remove-job')){PupsterHQData.write(PupsterHQData.keys.jobs,PupsterHQData.jobs().filter(function(x){return x.id!==row.dataset.id;}));render();toast('Job sheet removed');}});
  window.addEventListener('pupsterhq:datachange',function(event){var key=event.detail&&event.detail.key;if(key===PupsterHQData.keys.contacts||key===PupsterHQData.keys.users)fillOptions();if(key===PupsterHQData.keys.jobs)render();});render();
}

/* CRM */
function initCRM(){
  var root=q('#crm-workspace');if(!root||!window.PupsterHQData)return;var body=q('#crm-records-body'),filter=q('#crm-filter-form'),taskForm=q('#crm-my-task-form'),taskBox=q('#crm-my-tasks');
  var stages=['New','Scheduled','In Progress','Awaiting approval','Completed','Closed'];stages.forEach(function(x){ensureOption(q('#crm-stage-filter'),x,x);});
  function renderMetrics(s){var map={'contacts.total':s.people.contacts,'job_sheets.open':s.work.openJobs,'pending_changes.total':s.work.awaitingApproval,'tasks.mine.open':s.work.openTasks};qa('[data-backend-value]',root).forEach(function(el){var k=el.getAttribute('data-backend-value');if(Object.prototype.hasOwnProperty.call(map,k))el.textContent=map[k];});}
  function renderRows(){var s=PupsterHQData.snapshot(),term=(q('#crm-search').value||'').trim().toLowerCase(),stageFilter=q('#crm-stage-filter').value;renderMetrics(s);var rows=[];s.records.contacts.forEach(function(c){var jobs=s.records.jobs.filter(function(j){return j.contactId===c.id;});if(!jobs.length)rows.push({contact:c,job:null});else jobs.forEach(function(j){rows.push({contact:c,job:j});});});s.records.jobs.filter(function(j){return!s.records.contacts.some(function(c){return c.id===j.contactId;});}).forEach(function(j){rows.push({contact:{organization:j.organization,name:j.contactName},job:j});});rows=rows.filter(function(x){var hay=((x.contact.organization||'')+' '+(x.contact.name||'')+' '+(x.job?x.job.subject+' '+x.job.stage:'')).toLowerCase();return(!term||hay.indexOf(term)>=0)&&(!stageFilter||(x.job&&x.job.stage===stageFilter));});body.innerHTML=rows.length?rows.map(function(x){var j=x.job;return'<tr data-job-id="'+esc(j?j.id:'')+'"><td><div class="px-2"><strong class="text-sm">'+esc(x.contact.organization||'')+'</strong><div class="text-xs text-secondary">'+esc(x.contact.name||'')+'</div></div></td><td><span class="text-sm font-weight-bold">'+esc(j?j.subject:'No job sheet')+'</span></td><td>'+(j?'<select class="form-select form-select-sm hq-crm-stage">'+stages.map(function(st){return'<option'+(st===j.stage?' selected':'')+'>'+esc(st)+'</option>';}).join('')+'</select>':'—')+'</td><td><span class="text-sm">'+esc(j&&j.assignedStaff?j.assignedStaff:'Unassigned')+'</span></td><td><span class="text-sm">'+esc(j?fmtDate(j.updatedAt||j.createdAt):'')+'</span></td><td class="text-end pe-3"><button class="hq-action-link hq-crm-view" type="button">View</button></td></tr>';}).join(''):'<tr><td colspan="6"><div class="hq-empty"><strong>No matching CRM records</strong>Contacts and job sheets will appear here together.</div></td></tr>';}
  function renderTasks(){var tasks=PupsterHQData.tasks().slice().reverse();taskBox.innerHTML=tasks.length?tasks.map(function(t){return'<div class="d-flex align-items-center justify-content-between py-2 border-bottom" data-id="'+esc(t.id)+'"><div class="me-2"><p class="text-sm font-weight-bold mb-0'+(t.completed?' text-decoration-line-through text-secondary':'')+'">'+esc(t.title)+'</p><span class="text-xs text-secondary">'+esc(t.due?fmtDate(t.due):'No due date')+'</span></div><div><button class="hq-action-link hq-complete-task" type="button">'+(t.completed?'Reopen':'Complete')+'</button><button class="hq-action-link danger hq-remove-task" type="button">Remove</button></div></div>';}).join(''):'<div class="hq-empty"><strong>No personal tasks</strong>Add a task above to track it here and in Analytics.</div>';}
  if(filter)filter.addEventListener('submit',function(e){e.preventDefault();renderRows();});q('#crm-search').addEventListener('input',renderRows);q('#crm-stage-filter').addEventListener('change',renderRows);
  body.addEventListener('change',function(e){if(!e.target.classList.contains('hq-crm-stage'))return;var row=e.target.closest('tr'),jobs=PupsterHQData.jobs(),job=jobs.find(function(x){return x.id===row.dataset.jobId;});if(job){job.stage=e.target.value;job.approvalStatus=e.target.value==='Completed'?'Approved':'Awaiting approval';job.updatedAt=PupsterHQData.nowIso();PupsterHQData.write(PupsterHQData.keys.jobs,jobs);renderRows();toast('Job stage updated');}});
  body.addEventListener('click',function(e){if(!e.target.closest('.hq-crm-view'))return;var row=e.target.closest('tr'),s=PupsterHQData.snapshot(),job=s.records.jobs.find(function(x){return x.id===row.dataset.jobId;}),contact=job?s.records.contacts.find(function(c){return c.id===job.contactId;}):null,panel=q('#crm-detail-panel');panel.hidden=false;q('[data-backend-value="detail.heading"]',panel).textContent=job?job.subject:(contact?contact.name:'Contact details');q('[data-backend-value="detail.subheading"]',panel).textContent=contact?(contact.organization+' · '+contact.name):(job?job.contactName:'');q('#crm-overview',panel).innerHTML=job?'<div class="row"><div class="col-md-6"><p class="text-xs text-secondary mb-1">Stage</p><strong>'+esc(job.stage)+'</strong></div><div class="col-md-6"><p class="text-xs text-secondary mb-1">Assigned staff</p><strong>'+esc(job.assignedStaff||'Unassigned')+'</strong></div><div class="col-12 mt-3"><p class="text-xs text-secondary mb-1">Description</p><p class="text-sm mb-0">'+esc(job.description||'No description')+'</p></div></div>':'<p class="text-sm mb-0">No job sheet has been created for this contact.</p>';q('#crm-activity',panel).innerHTML='<p class="text-sm mb-0">Last updated '+esc(job?fmtDate(job.updatedAt||job.createdAt):'')+'</p>';q('#crm-documents',panel).innerHTML='<div class="hq-empty">No documents are attached to this record.</div>';var inv=s.records.invoices.filter(function(i){return contact&&i.contactId===contact.id;});q('#crm-invoice',panel).innerHTML=inv.length?inv.map(function(i){return'<div class="d-flex justify-content-between py-2 border-bottom"><span>'+esc(i.number)+'</span><strong>'+PupsterHQData.money(i.amount)+'</strong></div>';}).join(''):'<div class="hq-empty">No invoices are linked to this contact.</div>';});
  var close=q('[data-backend-action="crm.close-detail"]',root);if(close)close.addEventListener('click',function(){q('#crm-detail-panel').hidden=true;});
  if(taskForm)taskForm.addEventListener('submit',function(e){e.preventDefault();if(!taskForm.reportValidity())return;var tasks=PupsterHQData.tasks();tasks.push({id:PupsterHQData.uid('task'),title:q('#crm-task-title').value.trim(),due:q('#crm-task-due').value,completed:false,owner:window.HQ.user.name,createdAt:PupsterHQData.nowIso()});PupsterHQData.write(PupsterHQData.keys.tasks,tasks);taskForm.reset();renderTasks();renderRows();toast('Task added');});
  taskBox.addEventListener('click',function(e){var row=e.target.closest('[data-id]');if(!row)return;var tasks=PupsterHQData.tasks(),task=tasks.find(function(x){return x.id===row.dataset.id;});if(e.target.closest('.hq-complete-task')&&task){task.completed=!task.completed;task.updatedAt=PupsterHQData.nowIso();PupsterHQData.write(PupsterHQData.keys.tasks,tasks);}if(e.target.closest('.hq-remove-task'))PupsterHQData.write(PupsterHQData.keys.tasks,tasks.filter(function(x){return x.id!==row.dataset.id;}));renderTasks();renderRows();});
  renderTasks();renderRows();
}

/* Calendar */
function initCalendar(){
  var root=q('#calendar-workspace'),form=q('#calendar-event-form');if(!root||!form||!window.PupsterHQData)return;var availForm=q('#staff-availability-form');
  function fillOptions(){var assignee=q('#calendar-event-assignee'),availabilityUser=q('#availability-user');populateUsers(assignee,true);populateUsers(availabilityUser,false);var attendee=q('#calendar-event-attendees');if(attendee){attendee.innerHTML='';PupsterHQData.users().forEach(function(u){ensureOption(attendee,'user:'+u.id,u.name+' (Staff)');});PupsterHQData.contacts().forEach(function(c){ensureOption(attendee,'contact:'+c.id,c.name+(c.organization?' — '+c.organization:''));});}var linkType=q('#calendar-event-link-type'),link=q('#calendar-event-link-id');function fillLink(){if(!linkType||!link)return;var type=linkType.value;link.innerHTML='';if(!type){link.disabled=true;ensureOption(link,'','Select a link type first');return;}link.disabled=false;if(type==='job')PupsterHQData.jobs().forEach(function(x){ensureOption(link,x.id,x.subject);});if(type==='contact')PupsterHQData.contacts().forEach(function(x){ensureOption(link,x.id,x.name);});if(type==='organization')Array.from(new Set(PupsterHQData.contacts().map(function(x){return x.organization;}).filter(Boolean))).forEach(function(x){ensureOption(link,x,x);});if(type==='task')PupsterHQData.tasks().forEach(function(x){ensureOption(link,x.id,x.title);});if(!link.options.length)ensureOption(link,'','No records available');}if(linkType&&!linkType._bound){linkType.addEventListener('change',fillLink);linkType._bound=true;}fillLink();}
  function syncFullCalendar(events){var calendar=window.pupsterCalendar;if(!calendar||typeof calendar.getEvents!=='function')return;calendar.getEvents().forEach(function(event){event.remove();});events.forEach(function(x){calendar.addEvent({id:x.id,title:x.title||'Calendar event',start:x.start||x.startAt,end:x.end||x.endAt||null,allDay:false,extendedProps:{type:x.type||'Event',location:x.location||'',approvalStatus:x.approvalStatus||'Awaiting approval',assignedName:x.assignedName||''}});});setTimeout(function(){if(calendar&&typeof calendar.updateSize==='function')calendar.updateSize();},0);}
  function render(){var s=PupsterHQData.snapshot(),events=s.records.events.slice().sort(function(a,b){return new Date(a.start||a.startAt)-new Date(b.start||b.startAt);}),upcoming=events.filter(function(x){var when=new Date(x.start||x.startAt);return !Number.isNaN(when.getTime())&&when>=new Date();}),next=q('#calendar-next-events'),timeline=q('#calendar-timeline'),avail=q('#staff-availability-list');if(next)next.innerHTML=upcoming.length?upcoming.slice(0,6).map(function(x){return'<div class="d-flex align-items-center py-2"><div class="icon icon-shape bg-gradient-dark shadow text-center me-3"><i class="material-symbols-rounded opacity-10 pt-1">event</i></div><div><strong class="d-block text-sm">'+esc(x.title)+'</strong><small class="text-secondary">'+esc(fmtDate(x.start||x.startAt))+'</small></div></div>';}).join(''):'<div class="hq-empty"><strong>No upcoming events</strong>Create an appointment, deadline, meeting or reminder.</div>';if(timeline)timeline.innerHTML=events.length?events.slice().reverse().slice(0,10).map(function(x){return'<div class="timeline-block mb-3"><span class="timeline-step bg-dark p-3"><i class="material-symbols-rounded text-white text-sm">calendar_month</i></span><div class="timeline-content pt-1"><h6 class="text-dark text-sm font-weight-bold mb-0">'+esc(x.title)+'</h6><p class="text-secondary text-xs mt-1 mb-0">'+esc(fmtDate(x.start||x.startAt))+' · '+esc(x.type||'Event')+'</p><p class="text-sm text-dark mt-2 mb-0">'+esc(x.description||'')+'</p></div></div>';}).join(''):'<div class="hq-empty"><strong>No calendar activity</strong>New and updated events will appear here.</div>';syncFullCalendar(events);if(avail){var av=s.records.availability;avail.innerHTML=av.length?av.slice().reverse().map(function(x){return'<div class="d-flex align-items-center py-2"><span class="avatar avatar-sm rounded-circle bg-gradient-dark text-white d-flex align-items-center justify-content-center me-3"><span class="text-xs font-weight-bold">'+esc((x.staffName||'S').split(/\s+/).map(function(n){return n.charAt(0);}).slice(0,2).join(''))+'</span></span><div><h6 class="text-sm mb-0">'+esc(x.staffName)+'</h6><span class="text-xs text-secondary">'+esc(x.type)+' · '+esc(fmtDate(x.start))+' – '+esc(fmtDate(x.end))+'</span></div></div>';}).join(''):'<div class="hq-empty"><strong>No availability records</strong>Add leave, sick leave or unavailable time.</div>';}}
  form.addEventListener('submit',function(e){e.preventDefault();if(!form.reportValidity())return;var ass=q('#calendar-event-assignee'),att=q('#calendar-event-attendees');var rec={id:PupsterHQData.uid('event'),title:q('#calendar-event-title').value.trim(),type:q('#calendar-event-type').value,description:q('#calendar-event-description').value.trim(),start:q('#calendar-event-start').value,end:q('#calendar-event-end').value,location:q('#calendar-event-location').value.trim(),assignedTo:ass.value,assignedName:ass.selectedOptions[0]?ass.selectedOptions[0].textContent:'',attendees:att?Array.from(att.selectedOptions).map(function(o){return{text:o.textContent,value:o.value};}):[],linkType:q('#calendar-event-link-type').value,linkId:q('#calendar-event-link-id').value,approvalStatus:'Awaiting approval',createdAt:PupsterHQData.nowIso()};var rows=PupsterHQData.events();rows.push(rec);PupsterHQData.write(PupsterHQData.keys.events,rows);form.reset();fillOptions();hideModal(q('#calendar-event-modal'));render();toast('Calendar event submitted');});
  if(availForm)availForm.addEventListener('submit',function(e){e.preventDefault();if(!availForm.reportValidity())return;var u=q('#availability-user'),rows=PupsterHQData.availability();rows.push({id:PupsterHQData.uid('availability'),staffId:u.value,staffName:u.selectedOptions[0]?u.selectedOptions[0].textContent:'',type:q('#availability-type').value,start:q('#availability-start').value,end:q('#availability-end').value,notes:q('#availability-notes').value.trim(),createdAt:PupsterHQData.nowIso()});PupsterHQData.write(PupsterHQData.keys.availability,rows);availForm.reset();fillOptions();hideModal(q('#staff-availability-modal'));render();toast('Availability saved');});
  document.addEventListener('pupster:calendar-change-requested',function(event){var detail=event.detail||{},rows=PupsterHQData.events(),record=rows.find(function(x){return String(x.id)===String(detail.eventId);});if(!record)return;record.start=detail.startAt||record.start;record.end=detail.endAt||null;record.approvalStatus='Awaiting approval';record.updatedAt=PupsterHQData.nowIso();detail.handled=true;PupsterHQData.write(PupsterHQData.keys.events,rows);render();toast(detail.action==='resize'?'Calendar event duration updated':'Calendar event moved');});
  fillOptions();render();window.addEventListener('pupsterhq:datachange',render);
}

/* Accounting records */
function initAccountingRecords(){
  var root=q('#hq-accounting-records');if(!root||!window.PupsterHQData)return;
  function users(select){populateUsers(select,false);}function contacts(select){select.innerHTML='<option value="">Select client</option>';PupsterHQData.contacts().forEach(function(c){ensureOption(select,c.id,(c.organization?c.organization+' — ':'')+c.name);});}
  users(q('#hq-hours-staff'));users(q('#hq-wage-staff'));contacts(q('#hq-payment-client'));
  function paymentInvoices(){var select=q('#hq-payment-invoice'),previous=select.value,client=q('#hq-payment-client').value;select.innerHTML='<option value="">Unallocated client payment</option>';PupsterHQData.snapshot().records.invoices.filter(function(i){return i.contactId===client&&window.PupsterAccounting.live(i);}).forEach(function(i){ensureOption(select,i.id,i.number+' | balance '+PupsterHQData.money(i.balance));});select.value=previous;}
  q('#hq-payment-client').addEventListener('change',paymentInvoices);paymentInvoices();
  qa('[data-account-tab]',root).forEach(function(btn){btn.addEventListener('click',function(){qa('[data-account-tab]',root).forEach(function(b){b.classList.toggle('active',b===btn);});qa('[data-account-section]',root).forEach(function(s){s.classList.toggle('active',s.dataset.accountSection===btn.dataset.accountTab);});});});
  function render(){var s=PupsterHQData.snapshot();q('#hq-hours-total').textContent=String(s.finance.staffHours.toFixed(1));q('#hq-wage-total').textContent=PupsterHQData.money(s.finance.wages);q('#hq-wage-owing').textContent=PupsterHQData.money(s.finance.wagesOwing);q('#hq-payment-total').textContent=PupsterHQData.money(s.finance.received);
    q('#hq-hours-body').innerHTML=s.records.staffHours.length?s.records.staffHours.slice().reverse().map(function(r){return'<tr data-id="'+esc(r.id)+'"><td>'+esc(r.staff)+'</td><td>'+esc(fmtDate(r.date,false))+'</td><td>'+esc(r.job||'')+'</td><td>'+esc(r.hours)+'</td><td><span class="hq-badge">'+esc(r.status||'Approved')+'</span></td><td>'+(r.hrRecordId?'<a href="/HR%20Page.html#payroll">Manage in HR</a>':'<button class="hq-action-link danger hq-remove-account" data-type="staffHours">Remove</button>')+'</td></tr>';}).join(''):'<tr><td colspan="6"><div class="hq-empty"><strong>No staff hours recorded</strong>Add approved hours to track work and wages.</div></td></tr>';
    q('#hq-wages-body').innerHTML=s.records.wages.length?s.records.wages.slice().reverse().map(function(r){return'<tr data-id="'+esc(r.id)+'"><td>'+esc(r.staff)+'</td><td>'+esc(r.period)+'</td><td>'+esc(r.hours)+'</td><td>'+PupsterHQData.money(r.amount)+'</td><td><select class="form-select form-select-sm hq-wage-status"><option>Owing</option><option>Scheduled</option><option>Paid</option></select></td><td>'+(r.hrRecordId?'<a href="/HR%20Page.html#payroll">Manage in HR</a>':'<button class="hq-action-link danger hq-remove-account" data-type="wages">Remove</button>')+'</td></tr>';}).join(''):'<tr><td colspan="6"><div class="hq-empty"><strong>No wage records</strong>Add a pay period to track wages paid and owing.</div></td></tr>';qa('#hq-wages-body tr[data-id]').forEach(function(row){var rec=s.records.wages.find(function(x){return x.id===row.dataset.id;});q('select',row).value=rec.status||'Owing';if(rec.hrRecordId){q('select',row).disabled=true;q('select',row).title='Edit this payroll record in Human resources';}});
    q('#hq-payments-body').innerHTML=s.records.payments.length?s.records.payments.slice().reverse().map(function(r){return'<tr data-id="'+esc(r.id)+'"><td>'+esc(r.client)+'</td><td>'+esc(fmtDate(r.date,false))+'</td><td>'+esc(r.reference||'')+'</td><td>'+PupsterHQData.money(r.amount)+'</td><td><select class="form-select form-select-sm hq-payment-status-change"><option>Received</option><option>Pending</option><option>Reversed</option></select></td><td><button class="hq-action-link danger hq-remove-account" data-type="payments">Remove</button></td></tr>';}).join(''):'<tr><td colspan="6"><div class="hq-empty"><strong>No client payments recorded</strong>Add payments as money is received.</div></td></tr>';
    qa('#hq-payments-body tr[data-id]').forEach(function(row){var record=s.records.payments.find(function(p){return p.id===row.dataset.id;});q('select',row).value=record.status||'Received';});
  }
  q('#hq-hours-form').addEventListener('submit',async function(e){e.preventDefault();var f=e.currentTarget;if(!f.reportValidity())return;var u=q('#hq-hours-staff'),rows=PupsterHQData.staffHours();rows.push({id:PupsterHQData.uid('hours'),staff:u.selectedOptions[0]?u.selectedOptions[0].textContent:'',staffId:u.value,date:q('#hq-hours-date').value,job:q('#hq-hours-job').value.trim(),hours:PupsterHQData.num(q('#hq-hours-value').value),status:q('#hq-hours-status').value,createdAt:PupsterHQData.nowIso()});var button=f.querySelector('[type=submit]');button.disabled=true;try{PupsterHQData.write(PupsterHQData.keys.staffHours,rows);var saved=await HQStore.whenSaved(PupsterHQData.keys.staffHours);f.reset();users(u);hideModal(q('#hq-hours-modal'));render();toast(saved&&saved.pending?'Submitted for admin approval':'Staff hours saved');}catch(error){toast(error.message);}finally{button.disabled=false;}});
  q('#hq-wage-form').addEventListener('submit',async function(e){e.preventDefault();var f=e.currentTarget;if(!f.reportValidity())return;var u=q('#hq-wage-staff'),hours=PupsterHQData.num(q('#hq-wage-hours').value),rate=PupsterHQData.num(q('#hq-wage-rate').value),amount=q('#hq-wage-amount').value===''?window.PupsterAccounting.money(hours*rate):PupsterHQData.num(q('#hq-wage-amount').value),rows=PupsterHQData.wages();rows.push({id:PupsterHQData.uid('wage'),staff:u.selectedOptions[0]?u.selectedOptions[0].textContent:'',staffId:u.value,period:q('#hq-wage-period').value.trim(),hours:hours,rate:rate,amount:amount,status:q('#hq-wage-status').value,createdAt:PupsterHQData.nowIso()});var button=f.querySelector('[type=submit]');button.disabled=true;try{PupsterHQData.write(PupsterHQData.keys.wages,rows);var saved=await HQStore.whenSaved(PupsterHQData.keys.wages);f.reset();users(u);hideModal(q('#hq-wage-modal'));render();toast(saved&&saved.pending?'Submitted for admin approval':'Wage record saved');}catch(error){toast(error.message);}finally{button.disabled=false;}});
  q('#hq-payment-form').addEventListener('submit',async function(e){e.preventDefault();var f=e.currentTarget;if(!f.reportValidity())return;var c=q('#hq-payment-client'),rows=PupsterHQData.payments();rows.push({id:PupsterHQData.uid('payment'),invoiceId:q('#hq-payment-invoice').value,contactId:c.value,client:c.selectedOptions[0]?c.selectedOptions[0].textContent:'',date:q('#hq-payment-date').value,reference:q('#hq-payment-reference').value.trim(),amount:PupsterHQData.num(q('#hq-payment-amount').value),status:q('#hq-payment-status').value,createdAt:PupsterHQData.nowIso()});var button=f.querySelector('[type=submit]');button.disabled=true;try{PupsterHQData.write(PupsterHQData.keys.payments,rows);var saved=await HQStore.whenSaved(PupsterHQData.keys.payments);f.reset();contacts(c);paymentInvoices();hideModal(q('#hq-payment-modal'));render();toast(saved&&saved.pending?'Submitted for admin approval':'Client payment saved');}catch(error){toast(error.message);}finally{button.disabled=false;}});
  root.addEventListener('change',function(e){if(e.target.classList.contains('hq-payment-status-change')){var paymentRows=PupsterHQData.payments(),payment=paymentRows.find(function(p){return p.id===e.target.closest('tr').dataset.id;});if(payment){payment.status=e.target.value;payment.updatedAt=PupsterHQData.nowIso();PupsterHQData.write(PupsterHQData.keys.payments,paymentRows);}return;}if(!e.target.classList.contains('hq-wage-status'))return;var row=e.target.closest('tr'),rows=PupsterHQData.wages(),rec=rows.find(function(x){return x.id===row.dataset.id;});if(rec){rec.status=e.target.value;rec.updatedAt=PupsterHQData.nowIso();PupsterHQData.write(PupsterHQData.keys.wages,rows);render();}});
  root.addEventListener('click',function(e){var btn=e.target.closest('.hq-remove-account');if(!btn)return;var row=btn.closest('tr'),type=btn.dataset.type,key=PupsterHQData.keys[type],getter=PupsterHQData[type];if(key&&getter){PupsterHQData.write(key,getter().filter(function(x){return x.id!==row.dataset.id;}));render();toast('Record removed');}});render();window.addEventListener('pupsterhq:datachange',function(){render();paymentInvoices();});
}

/* Invoices */
function initInvoices(){
  var root=q('#hq-invoices'),form=q('#hq-invoice-form');
  if(!root||!form||!window.PupsterHQData)return;

  var modal=q('#hq-invoice-modal');
  var newButton=q('#hq-new-invoice');
  var client=q('#hq-invoice-client');
  var lineBody=q('#hq-invoice-line-items');
  var attachmentInput=q('#hq-invoice-attachments');
  var attachmentList=q('#hq-invoice-attachment-list');
  var attachmentDraft=[],attachmentUploads=0,sendRequests=new Map();
  var currency=new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD',minimumFractionDigits:2,maximumFractionDigits:2});
  var statusOptions=['Draft','Sent','Part paid','Paid','Overdue','Cancelled'];

  function money(value){return currency.format(PupsterHQData.num(value));}
  function value(selector){var el=q(selector);return el?String(el.value||'').trim():'';}
  function setValue(selector,value){var el=q(selector);if(el)el.value=value==null?'':value;}
  function today(offset){var parts=new Intl.DateTimeFormat('en-NZ',{timeZone:'Pacific/Auckland',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),day=['year','month','day'].map(function(type){return parts.find(function(p){return p.type===type;}).value;}).join('-');return new Date(Date.parse(day+'T12:00:00Z')+(offset||0)*86400000).toISOString().slice(0,10);}
  function fileSize(bytes){var n=Number(bytes)||0;if(n<1024)return n+' B';if(n<1048576)return Math.round(n/1024)+' KB';return(n/1048576).toFixed(1)+' MB';}
  function uid(prefix){return PupsterHQData.uid(prefix||'invoice-line');}

  function contactLabel(c){return(c.organization?c.organization+' — ':'')+c.name;}
  function choices(){
    var selected=client.value;
    client.innerHTML='<option value="">Select client</option>';
    PupsterHQData.contacts().forEach(function(c){ensureOption(client,c.id,contactLabel(c));});
    if(selected)client.value=selected;
  }

  function nextInvoiceNumber(){
    var max=PupsterHQData.invoices().reduce(function(current,invoice){
      var match=String(invoice.number||'').match(/(\d+)(?!.*\d)/);
      return match?Math.max(current,Number(match[1])||0):current;
    },0);
    return'INV-'+String(max+1).padStart(4,'0');
  }

  function normaliseLine(item){
    return{
      id:String(item&&item.id||uid('line')),
      description:String(item&&item.description||''),
      quantity:Math.max(0.01,PupsterHQData.num(item&&item.quantity||1)),
      unitPrice:Math.max(0,PupsterHQData.num(item&&item.unitPrice)),
      taxRate:[0,15].includes(Number(item&&item.taxRate))?Number(item.taxRate):0,
      taxLabel:String(item&&item.taxLabel||((Number(item&&item.taxRate)===15)?'GST 15%':'No tax'))
    };
  }

  function lineRecord(row){
    return normaliseLine({
      id:row.dataset.lineId,
      description:q('.hq-line-description',row).value.trim(),
      quantity:q('.hq-line-quantity',row).value,
      unitPrice:q('.hq-line-price',row).value,
      taxRate:q('.hq-line-tax',row).value,
      taxLabel:q('.hq-line-tax',row).selectedOptions[0].textContent
    });
  }

  function allLines(){return qa('tr[data-line-id]',lineBody).map(lineRecord);}

  function addLine(item){
    var line=normaliseLine(item||{});
    var row=document.createElement('tr');
    row.dataset.lineId=line.id;
    row.innerHTML='<td><input class="form-control form-control-sm hq-line-description" maxlength="240" placeholder="Product, service or work completed" required></td>'+
      '<td><input class="form-control form-control-sm hq-line-quantity" min="0.01" step="0.01" type="number"></td>'+
      '<td><input class="form-control form-control-sm hq-line-price" min="0" step="0.01" type="number"></td>'+
      '<td><select class="form-select form-select-sm hq-line-tax"><option value="0">No tax</option><option value="15">GST 15%</option><option value="0">Zero-rated</option></select></td>'+
      '<td><strong class="hq-line-total">$0.00</strong></td>'+
      '<td><button aria-label="Remove line item" class="hq-invoice-remove-line" type="button">×</button></td>';
    q('.hq-line-description',row).value=line.description;
    q('.hq-line-quantity',row).value=line.quantity;
    q('.hq-line-price',row).value=line.unitPrice;
    var tax=q('.hq-line-tax',row);
    var taxChoice=qa('option',tax).find(function(option){return Number(option.value)===line.taxRate&&option.textContent===line.taxLabel;})||qa('option',tax).find(function(option){return Number(option.value)===line.taxRate;});
    if(taxChoice)tax.value=taxChoice.value;
    lineBody.appendChild(row);
    calculate();
  }

  function calculate(){
    var lines=allLines(),totals=window.PupsterAccounting.totals(lines,PupsterHQData.num(value('#hq-invoice-discount'))),manual=Math.max(0,PupsterHQData.num(value('#hq-invoice-paid-amount'))),linked=window.PupsterAccounting.linked({id:value('#hq-invoice-id')},PupsterHQData.payments()),paid=window.PupsterAccounting.money(manual+linked),balance=window.PupsterAccounting.money(Math.max(0,totals.amount-paid));
    qa('tr[data-line-id]',lineBody).forEach(function(row){var line=lineRecord(row);q('.hq-line-total',row).textContent=money(line.quantity*line.unitPrice*(1+line.taxRate/100));});
    q('#hq-invoice-subtotal-display').textContent=money(totals.subtotal);q('#hq-invoice-tax-display').textContent=money(totals.tax);q('#hq-invoice-discount-display').textContent=money(totals.discount);q('#hq-invoice-total-display').textContent=money(totals.amount);q('#hq-invoice-paid-display').textContent=money(paid);q('#hq-invoice-balance-display').textContent=money(balance);
    return{subtotal:totals.subtotal,tax:totals.tax,discount:totals.discount,total:totals.amount,paid:paid,manual:manual,balance:balance};
  }

  function printInvoice(record){
    document.getElementById('hq-invoice-print')?.remove();var sheet=document.createElement('section');sheet.id='hq-invoice-print';sheet.innerHTML='<h2>Pupster | '+esc((window.HQ_BOOT.teams.find(function(t){return t.id===window.HQ_BOOT.teamId;})||{}).name||'')+'</h2><h1>Invoice '+esc(record.number)+'</h1><p>'+esc(record.client)+'<br>'+esc(record.billingAddress||'')+'</p><p>Issued '+esc(record.issueDate)+' | Due '+esc(record.dueDate)+'</p><table><thead><tr><th>Description</th><th>Quantity</th><th>Unit price</th><th>GST</th></tr></thead><tbody>'+(record.lineItems||[]).map(function(l){return'<tr><td>'+esc(l.description)+'</td><td>'+esc(l.quantity)+'</td><td>'+money(l.unitPrice)+'</td><td>'+esc(l.taxRate)+'%</td></tr>';}).join('')+'</tbody></table><p>Subtotal '+money(record.subtotal)+'<br>Discount before GST '+money(record.discount)+'<br>GST '+money(record.tax)+'<br>Total '+money(record.amount)+' NZD<br>Paid '+money(record.paidAmount)+'</p><h2>Balance '+money(record.balance)+'</h2><p>'+esc(record.paymentTerms||'')+'</p><p class="invoice-notes">'+esc(record.notes||'')+'</p>';document.body.append(sheet);window.HQ_print();
  }

  function renderAttachments(){
    attachmentList.innerHTML='';
    if(!attachmentDraft.length){attachmentList.innerHTML='<div class="hq-invoice-attachment-empty">No attachments selected.</div>';return;}
    attachmentDraft.forEach(function(file){
      var row=document.createElement('div');row.className='hq-invoice-attachment-row';
      row.innerHTML='<div><strong>'+(file.url?'<a href="'+esc(file.url)+'" target="_blank" rel="noopener">'+esc(file.name)+'</a>':esc(file.name))+'</strong><small>'+esc(fileSize(file.size))+'</small></div><button class="btn btn-outline-dark btn-sm mb-0" type="button">Remove</button>';
      q('button',row).addEventListener('click',function(){attachmentDraft=attachmentDraft.filter(function(item){return item.id!==file.id;});renderAttachments();});
      attachmentList.appendChild(row);
    });
  }

  function resetForm(record){
    form.reset();choices();attachmentDraft=[];lineBody.innerHTML='';
    setValue('#hq-invoice-id',record&&record.id||'');
    setValue('#hq-invoice-number',record&&record.number||nextInvoiceNumber());
    setValue('#hq-invoice-reference',record&&record.reference||record&&record.purchaseOrder||'');
    setValue('#hq-invoice-issue',record&&record.issueDate||record&&String(record.createdAt||'').slice(0,10)||today(0));
    setValue('#hq-invoice-due',record&&record.dueDate||today(7));
    setValue('#hq-invoice-status',record&&record.status||'Draft');
    setValue('#hq-invoice-client',record&&record.contactId||'');
    setValue('#hq-invoice-contact-person',record&&record.contactPerson||'');
    setValue('#hq-invoice-email',record&&record.email||'');
    setValue('#hq-invoice-address',record&&record.billingAddress||'');
    setValue('#hq-invoice-paid-amount',record&&(record.manualPaidAmount!==undefined?record.manualPaidAmount:record.paidAmount)||0);
    setValue('#hq-invoice-terms',record&&record.paymentTerms||'Payment due within 7 days');
    setValue('#hq-invoice-notes',record&&record.notes||'');
    setValue('#hq-invoice-discount',record&&record.discount||0);
    attachmentDraft=Array.isArray(record&&record.attachments)?record.attachments.map(function(file,index){return{id:String(file.id||uid('invoice-file-'+index)),name:String(file.name||'Attachment'),url:file.url||('/api/files/'+file.id),type:String(file.type||''),size:Number(file.size)||0,addedAt:file.addedAt||PupsterHQData.nowIso()};}):[];
    var lines=Array.isArray(record&&record.lineItems)&&record.lineItems.length?record.lineItems:null;
    if(!lines&&record){lines=[{description:record.description||'Invoice item',quantity:1,unitPrice:PupsterHQData.num(record.amount),taxRate:0,taxLabel:'No tax'}];}
    (lines&&lines.length?lines:[{description:'',quantity:1,unitPrice:0,taxRate:0,taxLabel:'No tax'}]).forEach(addLine);
    renderAttachments();calculate();
    q('#hq-invoice-modal-title').textContent=record?'Edit invoice':'New invoice';
  }

  function invoiceBalance(record){
    if(/cancel/i.test(String(record.status||'')))return 0;
    if(/^paid$/i.test(String(record.status||'')))return 0;
    if(record.balance!==undefined&&record.balance!==null)return Math.max(0,PupsterHQData.num(record.balance));
    return Math.max(0,PupsterHQData.num(record.amount)-PupsterHQData.num(record.paidAmount));
  }

  function render(){
    var s=PupsterHQData.snapshot();
    q('#hq-invoice-count').textContent=s.finance.invoices;
    q('#hq-invoice-total').textContent=money(s.finance.invoiceTotal);
    q('#hq-invoice-outstanding').textContent=money(s.finance.outstanding);
    q('#hq-invoice-paid').textContent=s.finance.paidInvoices;
    var body=q('#hq-invoice-body');
    body.innerHTML=s.records.invoices.length?s.records.invoices.slice().reverse().map(function(r){
      var summary=(Array.isArray(r.lineItems)&&r.lineItems.length?r.lineItems.map(function(line){return line.description;}).filter(Boolean).slice(0,2).join(', '):r.description)||'Invoice';
      var reference=r.reference?'<small>'+esc(r.reference)+'</small>':'';
      return'<tr data-id="'+esc(r.id)+'"><td><strong>'+esc(r.number||'Invoice')+'</strong>'+reference+'</td><td>'+esc(r.client||'')+'</td><td>'+esc(summary)+'</td><td><strong>'+money(r.amount)+'</strong></td><td>'+money(invoiceBalance(r))+'</td><td>'+esc(fmtDate(r.dueDate,false))+'</td><td><select class="form-select form-select-sm hq-invoice-status">'+statusOptions.map(function(option){return'<option>'+esc(option)+'</option>';}).join('')+'</select></td><td><button class="hq-action-link hq-edit-invoice" type="button">View / Edit</button><button class="hq-action-link hq-print-invoice" type="button">Print</button>'+(window.HQ_BOOT.user.roleCode==='senior_admin'?'<button class="hq-action-link hq-email-invoice" type="button">Email invoice</button>':'')+'<button class="hq-action-link danger hq-remove-invoice" type="button">Remove</button></td></tr>';
    }).join(''):'<tr><td colspan="8"><div class="hq-empty"><strong>No invoices created</strong>Create an invoice to include it in Accounting and Analytics.</div></td></tr>';
    qa('tr[data-id]',body).forEach(function(row){var rec=s.records.invoices.find(function(x){return x.id===row.dataset.id;});var select=q('select',row);if(select)select.value=rec&&rec.status||'Draft';});
  }

  newButton.addEventListener('click',function(){resetForm(null);});
  q('#hq-invoice-add-line').addEventListener('click',function(){addLine({description:'',quantity:1,unitPrice:0,taxRate:0,taxLabel:'No tax'});var rows=qa('tr[data-line-id]',lineBody);var last=rows[rows.length-1];if(last)q('.hq-line-description',last).focus();});
  lineBody.addEventListener('input',calculate);
  lineBody.addEventListener('change',calculate);
  lineBody.addEventListener('click',function(e){var button=e.target.closest('.hq-invoice-remove-line');if(!button)return;var row=button.closest('tr');if(qa('tr[data-line-id]',lineBody).length===1){q('.hq-line-description',row).value='';q('.hq-line-quantity',row).value=1;q('.hq-line-price',row).value=0;q('.hq-line-tax',row).selectedIndex=0;}else row.remove();calculate();});
  q('#hq-invoice-discount').addEventListener('input',calculate);
  q('#hq-invoice-paid-amount').addEventListener('input',calculate);

  client.addEventListener('change',function(){
    var contact=PupsterHQData.contacts().find(function(item){return item.id===client.value;});
    if(!contact)return;
    setValue('#hq-invoice-contact-person',contact.name||'');
    setValue('#hq-invoice-email',contact.email||'');
    {
      var address=[contact.address1,contact.address2,contact.city,contact.postcode].filter(Boolean).join(', ');
      setValue('#hq-invoice-address',address);
    }
  });

  attachmentInput.addEventListener('change',async function(){var files=Array.from(attachmentInput.files||[]);attachmentInput.value='';attachmentUploads++;try{for(var file of files){if(!attachmentDraft.some(function(item){return item.name===file.name&&item.size===file.size;}))attachmentDraft.push(await window.HQ_uploadFile(file,'invoice'));}renderAttachments();}catch(error){toast(error.message);}finally{attachmentUploads--;}});

  form.addEventListener('submit',async function(e){
    e.preventDefault();if(attachmentUploads){toast('Wait for the attachment upload to finish.');return;}if(!form.reportValidity())return;
    var lines=allLines();
    if(!lines.length||lines.some(function(line){return!line.description;})){toast('Add a description to every invoice line');return;}
    var totals=calculate(),rows=PupsterHQData.invoices(),id=value('#hq-invoice-id')||uid('invoice'),existing=rows.find(function(item){return item.id===id;});
    var number=value('#hq-invoice-number');
    if(rows.some(function(item){return item.id!==id&&String(item.number||'').toLowerCase()===number.toLowerCase();})){toast('That invoice number is already in use');return;}
    var contact=PupsterHQData.contacts().find(function(item){return item.id===client.value;});
    var selectedStatus=value('#hq-invoice-status')||'Draft';
    if(!/cancel/i.test(selectedStatus)){
      if(totals.total>0&&totals.balance<=0.005)selectedStatus='Paid';
      else if(totals.paid>0)selectedStatus='Part paid';
    }
    var record={
      id:id,number:number,contactId:client.value,client:contact?contactLabel(contact):client.selectedOptions[0].textContent,
      contactPerson:value('#hq-invoice-contact-person'),email:value('#hq-invoice-email'),billingAddress:value('#hq-invoice-address'),reference:value('#hq-invoice-reference'),
      issueDate:value('#hq-invoice-issue'),dueDate:value('#hq-invoice-due'),status:selectedStatus,lineItems:lines,
      description:lines.map(function(line){return line.description;}).join(', '),subtotal:totals.subtotal,tax:totals.tax,discount:totals.discount,amount:totals.total,
      manualPaidAmount:totals.manual,paidAmount:totals.paid,balance:totals.balance,paymentTerms:value('#hq-invoice-terms'),notes:value('#hq-invoice-notes'),attachments:attachmentDraft,
      createdAt:existing&&existing.createdAt||PupsterHQData.nowIso(),updatedAt:PupsterHQData.nowIso()
    };
    var index=rows.findIndex(function(item){return item.id===id;});if(index>=0)rows[index]=record;else rows.push(record);
    var saveButton=form.querySelector('[type=submit]');saveButton.disabled=true;try{PupsterHQData.write(PupsterHQData.keys.invoices,rows);var result=await HQStore.whenSaved(PupsterHQData.keys.invoices);hideModal(modal);render();toast(result&&result.pending?'Submitted for admin approval':existing?'Invoice updated':'Invoice saved');}catch(error){toast(error.message);}finally{saveButton.disabled=false;}
  });

  q('#hq-invoice-body').addEventListener('change',function(e){
    if(!e.target.classList.contains('hq-invoice-status'))return;
    var row=e.target.closest('tr'),rows=PupsterHQData.invoices(),record=rows.find(function(item){return item.id===row.dataset.id;});
    if(record){record.status=e.target.value;if(/^paid$/i.test(record.status)){record.manualPaidAmount=Math.max(0,PupsterHQData.num(record.amount)-window.PupsterAccounting.linked(record,PupsterHQData.payments()));record.paidAmount=PupsterHQData.num(record.amount);record.balance=0;}else if(/cancel/i.test(record.status)){record.balance=0;}else record.balance=Math.max(0,PupsterHQData.num(record.amount)-PupsterHQData.num(record.paidAmount));record.updatedAt=PupsterHQData.nowIso();PupsterHQData.write(PupsterHQData.keys.invoices,rows);render();}
  });

  q('#hq-invoice-body').addEventListener('click',async function(e){
    var row=e.target.closest('tr[data-id]');if(!row)return;
    var rows=PupsterHQData.invoices(),record=rows.find(function(item){return item.id===row.dataset.id;});
    if(e.target.closest('.hq-print-invoice')&&record){printInvoice(record);return;}
    var sendButton=e.target.closest('.hq-email-invoice');if(sendButton&&record){if(!record.email){toast('Add a client email to this invoice first.');return;}if(!window.confirm('Email invoice '+record.number+' to '+record.email+'?'))return;sendButton.disabled=true;if(!sendRequests.has(record.id))sendRequests.set(record.id,crypto.randomUUID());try{await HQStore.whenSaved(PupsterHQData.keys.invoices);var sent=await window.HQ_API('/api/invoices/'+encodeURIComponent(record.id)+'/email',{method:'POST',body:{requestId:sendRequests.get(record.id),version:window.HQ_revision('invoices')}});sendRequests.delete(record.id);await window.HQ_reloadAccounting();toast(sent.message||'Invoice email was already accepted.');}catch(error){if(error.status===409)sendRequests.delete(record.id);toast(error.message);}finally{sendButton.disabled=false;}return;}
    if(e.target.closest('.hq-edit-invoice')&&record){resetForm(record);showModal(modal);return;}
    if(e.target.closest('.hq-remove-invoice')&&window.confirm('Remove this invoice?')){PupsterHQData.write(PupsterHQData.keys.invoices,rows.filter(function(item){return item.id!==row.dataset.id;}));render();toast('Invoice removed');}
  });

  choices();resetForm(null);render();window.addEventListener('pupsterhq:datachange',function(event){var key=event.detail&&event.detail.key;if(key===PupsterHQData.keys.contacts||key===PupsterHQData.keys.users)choices();if(key===PupsterHQData.keys.invoices)render();});
}

function initAccountingOverview(){var root=q('#hq-accounting-overview');if(!root||!window.PupsterHQData)return;function render(){var s=PupsterHQData.snapshot();var vals={hours:s.finance.staffHours,wages:s.finance.wages,wagesOwing:s.finance.wagesOwing,received:s.finance.received,outstanding:s.finance.outstanding,invoices:s.finance.invoices};qa('[data-accounting-metric]',root).forEach(function(el){var key=el.dataset.accountingMetric,val=vals[key]||0;el.textContent=/wages|received|outstanding/.test(key)?PupsterHQData.money(val):val;});var body=q('#hq-accounting-recent'),rows=[];s.records.payments.forEach(function(x){rows.push({date:x.date||x.createdAt,type:'Client payment',name:x.client,amount:x.amount,status:x.status});});s.records.wages.forEach(function(x){rows.push({date:x.createdAt,type:'Wage',name:x.staff,amount:-x.amount,status:x.status});});s.records.invoices.forEach(function(x){rows.push({date:x.createdAt,type:'Invoice',name:x.client,amount:x.amount,status:x.status});});rows.sort(function(a,b){return new Date(b.date)-new Date(a.date);});body.innerHTML=rows.length?rows.slice(0,10).map(function(r){return'<tr><td>'+esc(fmtDate(r.date,false))+'</td><td>'+esc(r.type)+'</td><td>'+esc(r.name)+'</td><td>'+PupsterHQData.money(r.amount)+'</td><td><span class="hq-badge">'+esc(r.status||'Recorded')+'</span></td></tr>';}).join(''):'<tr><td colspan="5"><div class="hq-empty"><strong>No accounting activity</strong>Staff hours, wages, invoices and client payments will appear here.</div></td></tr>';}render();window.addEventListener('pupsterhq:datachange',render);}

/* Kanban */
function initKanban(){
  var root=q('#hq-kanban');if(!root||!window.PupsterHQData)return;var modal=q('#hq-kanban-modal'),form=q('#hq-kanban-form'),boardModal=q('#hq-board-modal'),boardForm=q('#hq-board-form');
  function boardOptions(selected){var select=q('#hq-kanban-board'),state=PupsterHQData.kanban();if(!select)return;select.innerHTML=state.boards.map(function(b){return'<option value="'+esc(b.id)+'">'+esc(b.title)+'</option>';}).join('');if(selected&&state.boards.some(function(b){return b.id===selected;}))select.value=selected;}
  function render(){var state=PupsterHQData.kanban(),grid=q('#hq-kanban-grid');grid.innerHTML=state.boards.map(function(b){return'<section class="hq-kanban-column" data-board="'+esc(b.id)+'"><div class="hq-kanban-column-head"><strong>'+esc(b.title)+'</strong><span class="hq-kanban-count">'+(b.items||[]).length+'</span></div><div class="hq-kanban-list">'+((b.items||[]).length?(b.items||[]).map(function(i){return'<article class="hq-kanban-card" draggable="true" data-item="'+esc(i.id)+'"><strong>'+esc(i.title)+'</strong><p>'+esc(i.description||'')+'</p><small>'+esc(i.assignee||'Unassigned')+'</small></article>';}).join(''):'<div class="hq-kanban-empty">No tasks in this column.</div>')+'</div><button class="hq-kanban-add" data-add-board="'+esc(b.id)+'" type="button">+ Add task</button></section>';}).join('');boardOptions(q('#hq-kanban-board')?q('#hq-kanban-board').value:'');qa('.hq-kanban-card',grid).forEach(function(card){card.addEventListener('dragstart',function(e){e.dataTransfer.setData('text/plain',card.dataset.item);});});qa('.hq-kanban-list',grid).forEach(function(list){list.addEventListener('dragover',function(e){e.preventDefault();});list.addEventListener('drop',function(e){e.preventDefault();move(e.dataTransfer.getData('text/plain'),list.closest('[data-board]').dataset.board);});});}
  function move(id,target){var state=PupsterHQData.kanban(),item=null;state.boards.forEach(function(b){var idx=(b.items||[]).findIndex(function(x){return x.id===id;});if(idx>=0)item=b.items.splice(idx,1)[0];});var board=state.boards.find(function(b){return b.id===target;});if(item&&board){board.items.push(item);PupsterHQData.write(PupsterHQData.keys.kanban,state);render();}}
  root.addEventListener('click',function(e){var add=e.target.closest('[data-add-board]'),card=e.target.closest('.hq-kanban-card');if(add){form.reset();q('#hq-kanban-id').value='';boardOptions(add.dataset.addBoard);q('#hq-kanban-modal-title').textContent='New task';showModal(modal);}if(card){var state=PupsterHQData.kanban(),item,boardId;state.boards.forEach(function(b){var x=(b.items||[]).find(function(i){return i.id===card.dataset.item;});if(x){item=x;boardId=b.id;}});if(item){q('#hq-kanban-id').value=item.id;boardOptions(boardId);q('#hq-kanban-title').value=item.title;q('#hq-kanban-assignee').value=item.assignee||'';q('#hq-kanban-description').value=item.description||'';q('#hq-kanban-modal-title').textContent='Edit task';showModal(modal);}}});
  q('#hq-add-board').addEventListener('click',function(){if(boardForm){boardForm.reset();showModal(boardModal);}});
  if(boardForm)boardForm.addEventListener('submit',function(e){e.preventDefault();if(!boardForm.reportValidity())return;var name=q('#hq-board-title').value.trim();if(!name)return;var state=PupsterHQData.kanban();state.boards.push({id:PupsterHQData.uid('board'),title:name,items:[]});PupsterHQData.write(PupsterHQData.keys.kanban,state);hideModal(boardModal);render();toast('Kanban column added');});
  form.addEventListener('submit',function(e){e.preventDefault();if(!form.reportValidity())return;var state=PupsterHQData.kanban(),id=q('#hq-kanban-id').value,oldBoard;state.boards.forEach(function(b){var idx=(b.items||[]).findIndex(function(x){return x.id===id;});if(idx>=0){oldBoard=b;}});var target=state.boards.find(function(b){return b.id===q('#hq-kanban-board').value;});var item={id:id||PupsterHQData.uid('kanban-task'),title:q('#hq-kanban-title').value.trim(),assignee:q('#hq-kanban-assignee').value.trim(),description:q('#hq-kanban-description').value.trim(),updatedAt:PupsterHQData.nowIso()};if(oldBoard){oldBoard.items=oldBoard.items.filter(function(x){return x.id!==id;});}if(target)target.items.push(item);PupsterHQData.write(PupsterHQData.keys.kanban,state);hideModal(modal);render();toast('Kanban task saved');});boardOptions();render();window.addEventListener('pupsterhq:datachange',function(event){if(event.detail&&event.detail.key===PupsterHQData.keys.kanban)render();});
}

/* New staff profile */
function initNewStaff(){}

/* HR directory and overview totals */
function initHRDirectory(){
  var root=q('#pupster-hr');if(!root||!window.PupsterHQData)return;var selected='';
  function plural(n,one,many){return n+' '+(n===1?one:many);}
  function initials(name){return String(name||'').split(/\s+/).filter(Boolean).map(function(x){return x.charAt(0);}).slice(0,2).join('').toUpperCase()||'ST';}
  function render(){var s=PupsterHQData.snapshot(),users=PupsterHQData.users();if(!users.length)return;if(!selected||!users.some(function(u){return String(u.id||u.name)===selected;}))selected=String(users[0].id||users[0].name);var articles=qa('[data-hr-view="overview"] .hr-summary-grid article',root);if(articles[0]){q('strong',articles[0]).textContent=s.hr.staff;q('small',articles[0]).textContent=plural(s.hr.staff,'active staff record','active staff records');}if(articles[1]){q('strong',articles[1]).textContent=s.hr.pending;q('small',articles[1]).textContent='Projects awaiting a decision';}if(articles[2]){q('strong',articles[2]).textContent=s.hr.payroll;q('small',articles[2]).textContent=plural(s.hr.payroll,'pay period recorded','pay periods recorded');}if(articles[3]){q('strong',articles[3]).textContent=s.hr.compliance;q('small',articles[3]).textContent=plural(s.hr.compliance,'requirement recorded','requirements recorded');}
    var offers=q('#hrOfferForm select[name="staffName"]');if(offers){var previous=offers.value;offers.innerHTML=users.map(function(u){return '<option value="'+esc(u.id)+'">'+esc(u.name)+'</option>';}).join('');if(users.some(function(u){return u.id===previous;}))offers.value=previous;}
    var attention=qa('.hr-attention-list button',root);if(attention[0])q('strong',attention[0]).textContent=plural(s.hr.payroll,'pay period','pay periods');if(attention[1])q('strong',attention[1]).textContent=plural(s.hr.compliance,'requirement','requirements');if(attention[2])q('strong',attention[2]).textContent=plural(s.hr.policies,'policy','policies');
    var list=q('[data-hr-view="staff"] .hr-panel .hr-panel-body',root);if(list){list.innerHTML=users.map(function(u){var id=String(u.id||u.name),active=id===selected;return'<button class="hr-staff-list-item'+(active?' active':'')+'" data-hq-staff-id="'+esc(id)+'" type="button"><span class="hr-large-avatar">'+esc(initials(u.name))+'</span><span><strong>'+esc(u.name)+'</strong><small>'+esc((u.role||'Staff')+' · '+(u.region||'Region not set'))+'</small></span><span class="hr-status hr-status-accepted">'+esc(u.status||'Active')+'</span></button>';}).join('');}
    var user=users.find(function(u){return String(u.id||u.name)===selected;})||users[0],cover=q('[data-hr-view="staff"] .hr-staff-cover',root);if(cover){cover.innerHTML='<span class="hr-profile-avatar">'+esc(initials(user.name))+'</span><div><h3>'+esc(user.name)+'</h3><p>'+esc(user.tagline||user.email||'Staff profile')+'</p><span>'+esc(user.role||'Staff')+'</span><span>'+esc(user.region||'Region not set')+'</span></div>';}
    var responseCounts={accepted:0,declined:0,pending:0};s.records.hrResponses.filter(function(r){return String(r.staffName||'').toLowerCase()===String(user.name||'').toLowerCase();}).forEach(function(r){var status=String(r.status||'Pending').toLowerCase();if(status==='accepted')responseCounts.accepted++;else if(status==='declined')responseCounts.declined++;else responseCounts.pending++;});var accepted=q('#hrAcceptedStaff'),declined=q('#hrDeclinedStaff'),pending=q('#hrPendingStaff');if(accepted)accepted.textContent=responseCounts.accepted;if(declined)declined.textContent=responseCounts.declined;if(pending)pending.textContent=responseCounts.pending;
  }
  root.addEventListener('click',function(e){var button=e.target.closest('[data-hq-staff-id]');if(button){selected=button.dataset.hqStaffId;render();}setTimeout(render,0);});root.addEventListener('submit',function(){setTimeout(render,0);});window.addEventListener('pupsterhq:datachange',render);render();
}

/* HR operational modules */
function initHRModules(){
  var root=q('#pupster-hr');if(!root||!window.PupsterHQData)return;
  var defs={
    Payroll:{view:'payroll',button:'New pay period',fields:[['staff','Staff member','staff'],['period','Pay period','text'],['hours','Approved hours','number'],['gross','Gross pay','number'],['deductions','Deductions','number'],['net','Net pay','number'],['status','Status','select:Owing|Scheduled|Paid']],columns:['staff','hours','gross','deductions','net','status']},
    Compliance:{view:'compliance',button:'Add requirement',fields:[['staff','Staff member','staff'],['requirement','Requirement','text'],['status','Status','select:Compliant|Expiring soon|Action required|Not configured'],['expiry','Expiry date','date'],['owner','Owner','text']],columns:['staff','requirement','status','expiry','owner']},
    Benefits:{view:'benefits',button:'Add benefit',fields:[['staff','Staff member','staff'],['benefit','Benefit','text'],['eligibility','Eligibility','text'],['startDate','Start date','date'],['status','Status','select:Active|Pending|Ended']],columns:['staff','benefit','eligibility','startDate','status']},
    Recruitment:{view:'recruitment',button:'Add candidate',fields:[['candidate','Candidate','text'],['role','Role','text'],['stage','Stage','select:Applicant|Review|Interview|Checks|Offer|Onboarding|Hired'],['owner','Owner','text']],columns:['candidate','role','stage','owner']},
    Development:{view:'development',button:'New plan',fields:[['staff','Staff member','staff'],['goal','Goal','text'],['progress','Progress','select:Not started|In progress|Complete'],['reviewDate','Review date','date'],['owner','Owner','text']],columns:['staff','goal','progress','reviewDate','owner']},
    Relations:{view:'relations',button:'Open case',fields:[['caseTitle','Case','text'],['staff','Staff member','staff'],['type','Type','text'],['owner','Owner','text'],['nextAction','Next action','date'],['status','Status','select:Open|In progress|Resolved']],columns:['caseTitle','staff','type','owner','nextAction','status']},
    Policies:{view:'policies',button:'Create policy',fields:[['policy','Policy','text'],['version','Version','text'],['owner','Owner','text'],['effectiveDate','Effective date','date'],['status','Status','select:Draft|Review|Approved|Published']],columns:['policy','version','owner','effectiveDate','status']}
  };
  document.body.insertAdjacentHTML('beforeend','<div class="modal fade hq-form-modal" id="hq-hr-record-modal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="hq-hr-record-form"><div class="modal-header"><h5 class="modal-title" id="hq-hr-record-title">HR record</h5><button class="btn-close" type="button" data-bs-dismiss="modal"></button></div><div class="modal-body" id="hq-hr-record-fields"></div><div class="modal-footer"><button class="btn btn-light mb-0" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn bg-gradient-dark mb-0" type="submit">Save record</button></div></form></div></div>');
  var modal=q('#hq-hr-record-modal'),form=q('#hq-hr-record-form'),current='',editing=null;
  function fieldHtml(f){var key=f[0],label=f[1],type=f[2];if(type==='staff')return'<div class="mb-3"><label>'+label+'</label><select class="form-select" name="'+key+'" required data-hr-staff></select></div>';if(type.indexOf('select:')===0)return'<div class="mb-3"><label>'+label+'</label><select class="form-select" name="'+key+'" required>'+type.slice(7).split('|').map(function(v){return'<option>'+esc(v)+'</option>';}).join('')+'</select></div>';return'<div class="mb-3"><label>'+label+'</label><input class="form-control" name="'+key+'" type="'+type+'"'+(type==='number'?' min="0" step="0.01"':'')+' required></div>';}
  function openModule(name,record){current=name;editing=record||null;var d=defs[name];q('#hq-hr-record-title').textContent=d.button;q('#hq-hr-record-fields').innerHTML=d.fields.map(fieldHtml).join('');qa('[data-hr-staff]',form).forEach(function(s){populateUsers(s,false);});if(record)d.fields.forEach(function(f){var input=form.elements[f[0]];if(input)input.value=f[0]==='staff'?(record.staffId||record.staff):record[f[0]]??'';});if(name==='Payroll'){form.elements.net.readOnly=true;var updateNet=function(){form.elements.net.value=window.PupsterAccounting.money(Math.max(0,Number(form.elements.gross.value)-Number(form.elements.deductions.value)));};form.elements.gross.addEventListener('input',updateNet);form.elements.deductions.addEventListener('input',updateNet);updateNet();}showModal(modal);}
  function prepareTables(){Object.keys(defs).forEach(function(name){var d=defs[name],view=q('[data-hr-view="'+d.view+'"]',root),button=qa('.hr-placeholder-action',view).find(function(b){return b.textContent.trim()===d.button;});if(button){button.classList.remove('hr-placeholder-action');button.removeAttribute('data-message');button.dataset.hqHrModule=name;button.addEventListener('click',function(){openModule(name);});}var table=q('table',view);if(!table&&name==='Recruitment'){var pipeline=q('.hr-pipeline',view);if(pipeline){pipeline.outerHTML='<div class="hr-table-wrap"><table><thead><tr><th>Candidate</th><th>Role</th><th>Stage</th><th>Owner</th><th></th></tr></thead><tbody></tbody></table></div>';table=q('table',view);}}if(table){var tbody=q('tbody',table);if(!tbody){tbody=document.createElement('tbody');table.appendChild(tbody);}tbody.dataset.hqHrBody=name;var wrap=table.closest('.hr-table-wrap');if(wrap)qa('.hr-empty-state',wrap).forEach(function(x){x.remove();});var head=q('thead tr',table);if(head&&!qa('th',head).some(function(th){return th.textContent.trim()==='Actions';})){var th=document.createElement('th');th.textContent='Actions';head.appendChild(th);}}});}
  function displayValue(key,val){if(/gross|deductions|net/.test(key))return PupsterHQData.money(val);if(/Date|expiry|nextAction/i.test(key))return fmtDate(val,false);return val==null?'':val;}
  function render(){Object.keys(defs).forEach(function(name){var d=defs[name],body=q('[data-hq-hr-body="'+name+'"]',root);if(!body)return;var rows=PupsterHQData.hrRecords(name);body.innerHTML=rows.length?rows.slice().reverse().map(function(r){return'<tr data-id="'+esc(r.id)+'">'+d.columns.map(function(k){return'<td>'+(/status|progress|stage/.test(k)?'<span class="hq-badge">'+esc(displayValue(k,r[k]))+'</span>':esc(displayValue(k,r[k])))+'</td>';}).join('')+'<td><button type="button" class="hq-action-link hq-edit-hr" data-module="'+name+'">Edit</button> <button type="button" class="hq-action-link danger hq-remove-hr" data-module="'+name+'">Remove</button></td></tr>';}).join(''):'<tr><td colspan="'+(d.columns.length+1)+'"><div class="hq-empty"><strong>No records yet</strong>Use '+esc(d.button)+' to add the first record.</div></td></tr>';});var s=PupsterHQData.snapshot();var attention=q('.hr-attention-list',root);if(attention){var strongs=qa('strong',attention);if(strongs[0])strongs[0].textContent=s.hr.payroll+' records';if(strongs[1])strongs[1].textContent=s.hr.compliance+' requirements';if(strongs[2])strongs[2].textContent=s.hr.policies+' policies';}}
  form.addEventListener('submit',async function(e){e.preventDefault();if(!current||!form.reportValidity())return;var d=defs[current],fd=new FormData(form),record={id:editing?editing.id:PupsterHQData.uid('hr-'+current.toLowerCase()),createdAt:editing?editing.createdAt:PupsterHQData.nowIso()};d.fields.forEach(function(f){record[f[0]]=fd.get(f[0]);});if(record.staff){record.staffId=record.staff;var person=PupsterHQData.users().find(function(user){return String(user.id)===String(record.staffId);});if(person)record.staff=person.name;}var rows=PupsterHQData.hrRecords(current),index=rows.findIndex(function(r){return r.id===record.id;});if(index>=0)rows[index]=record;else rows.push(record);var button=form.querySelector('[type=submit]');button.disabled=true;try{PupsterHQData.write(PupsterHQData.keys['hr'+current],rows);var saved=await HQStore.whenSaved(PupsterHQData.keys['hr'+current]);form.reset();hideModal(modal);render();toast(saved&&saved.pending?'Submitted for admin approval':'HR record saved');}catch(error){toast(error.message);}finally{button.disabled=false;}});
  root.addEventListener('click',function(e){var edit=e.target.closest('.hq-edit-hr');if(edit){var selected=PupsterHQData.hrRecords(edit.dataset.module).find(function(r){return r.id===edit.closest('tr').dataset.id;});if(selected)openModule(edit.dataset.module,selected);return;}var btn=e.target.closest('.hq-remove-hr');if(!btn)return;var name=btn.dataset.module,row=btn.closest('tr');if(!window.confirm('Remove this '+name.toLowerCase()+' record'+(name==='Payroll'?' and its linked hours and wage record':'')+'?'))return;PupsterHQData.write(PupsterHQData.keys['hr'+name],PupsterHQData.hrRecords(name).filter(function(x){return x.id!==row.dataset.id;}));render();toast('HR record removed');});prepareTables();render();window.addEventListener('pupsterhq:datachange',render);
}

/* HR reports */
function initHRReports(){
  var root=q('#hq-hr-reports');if(!root||!window.PupsterHQData)return;
  var moduleMap={Payroll:['staff','period','status'],Compliance:['staff','requirement','status'],Benefits:['staff','benefit','status'],Recruitment:['candidate','role','stage'],Development:['staff','goal','progress'],Relations:['caseTitle','staff','status'],Policies:['policy','version','status']};
  function render(){var s=PupsterHQData.snapshot();qa('[data-hr-report-metric]',root).forEach(function(el){var key=el.dataset.hrReportMetric;el.textContent=s.hr[key]||0;});q('#hq-hr-response-report').innerHTML=s.records.hrResponses.length?s.records.hrResponses.slice().reverse().map(function(r){return'<tr><td>'+esc(r.staffName)+'</td><td>'+esc(r.projectTitle)+'</td><td><span class="hq-badge">'+esc(r.status||'Pending')+'</span></td><td>'+esc(fmtDate(r.respondedAt||r.offeredAt,false))+'</td></tr>';}).join(''):'<tr><td colspan="4"><div class="hq-empty"><strong>No project responses</strong>Project offers and responses recorded in HR will appear here.</div></td></tr>';Object.keys(moduleMap).forEach(function(name){var body=q('[data-hr-report-table="'+name+'"]',root),keys=moduleMap[name],rows=PupsterHQData.hrRecords(name);body.innerHTML=rows.length?rows.slice().reverse().map(function(r){return'<tr>'+keys.map(function(k){return'<td>'+esc(r[k]||'')+'</td>';}).join('')+'</tr>';}).join(''):'<tr><td colspan="3"><div class="hq-empty">No '+esc(name.toLowerCase())+' records have been added.</div></td></tr>';});}
  render();window.addEventListener('pupsterhq:datachange',render);
}




/* Satellite applications */
function initSatelliteApps(){if(window.HQ.user.roleCode!=='senior_admin'){var section=q('#satellite-apps');if(section)section.hidden=true;return;}
  if(!window.PupsterHQData||!qa('[data-hq-satellite-list]').length)return;
  var modal=q('#hq-satellite-modal');
  if(!modal){
    document.body.insertAdjacentHTML('beforeend','<div class="hq-satellite-modal" id="hq-satellite-modal" hidden><section aria-labelledby="hq-satellite-heading" aria-modal="true" class="hq-satellite-dialog" role="dialog"><header><h2 id="hq-satellite-heading">Add satellite app</h2><button aria-label="Close" data-hq-satellite-close type="button">×</button></header><form class="hq-satellite-form" id="hq-satellite-form"><input name="id" type="hidden"><label>App name<input autocomplete="off" maxlength="80" name="name" placeholder="Satellite app name" required></label><label>HQ page or website address<input autocomplete="url" name="url" placeholder="https:// or a future HQ page"></label><label>Description<textarea maxlength="240" name="description" placeholder="What this app does" rows="3"></textarea></label><label>Status<select name="enabled"><option value="true">Active</option><option value="false">Not connected yet</option></select></label><p class="hq-satellite-note">This creates the front-end app entry now. The backend connection can be attached to the same record later.</p><div class="hq-satellite-actions"><button data-hq-satellite-close type="button">Cancel</button><button type="submit">Save app</button></div></form></section></div>');
    modal=q('#hq-satellite-modal');
  }
  var form=q('#hq-satellite-form',modal);
  function close(){modal.hidden=true;document.body.classList.remove('hq-modal-open');form.reset();}
  function open(){form.reset();modal.hidden=false;document.body.classList.add('hq-modal-open');setTimeout(function(){var input=q('[name="name"]',form);if(input)input.focus();},0);}
  function normaliseUrl(value){var url=String(value||'').trim();if(!url)return'';if(/^\.\//.test(url)||/^#/.test(url))return url;if(!/^[a-z][a-z0-9+.-]*:/i.test(url))url='https://'+url;try{return new URL(url).href;}catch(e){return'';}}
  function render(){var apps=PupsterHQData.satelliteApps?PupsterHQData.satelliteApps():PupsterHQData.read(PupsterHQData.keys.satelliteApps,[]);qa('[data-hq-satellite-list]').forEach(function(list){list.innerHTML=apps.length?apps.map(function(app){var url=String(app.url||''),connected=app.enabled!==false&&url,href=connected?url:'#';return'<li class="nav-item"><div class="hq-satellite-link-row"><a class="nav-link text-dark" data-hq-satellite-open="'+esc(app.id)+'" href="'+esc(href)+'"'+(connected?' target="_blank" rel="noopener"':'')+'><span aria-hidden="true" class="sidenav-mini-icon">◌</span><span class="sidenav-normal ms-3 ps-1">'+esc(app.name)+'</span></a><button aria-label="Remove '+esc(app.name)+'" class="hq-satellite-remove" data-hq-satellite-remove="'+esc(app.id)+'" title="Remove app" type="button">×</button></div></li>';}).join(''):'<li class="nav-item hq-satellite-empty"><span class="nav-link text-secondary">No satellite apps added</span></li>';});}
  qa('[data-hq-add-satellite]').forEach(function(button){button.addEventListener('click',function(event){event.preventDefault();event.stopPropagation();open();});});
  qa('[data-hq-satellite-close]',modal).forEach(function(button){button.addEventListener('click',close);});
  modal.addEventListener('click',function(event){if(event.target===modal)close();});
  document.addEventListener('keydown',function(event){if(event.key==='Escape'&&!modal.hidden)close();});
  form.addEventListener('submit',function(event){event.preventDefault();if(!form.reportValidity())return;var data=new FormData(form),url=normaliseUrl(data.get('url'));if(String(data.get('url')||'').trim()&&!url){toast('Enter a valid app address');return;}var apps=PupsterHQData.satelliteApps?PupsterHQData.satelliteApps():PupsterHQData.read(PupsterHQData.keys.satelliteApps,[]);apps.push({id:PupsterHQData.uid('satellite'),name:String(data.get('name')||'').trim(),url:url,description:String(data.get('description')||'').trim(),enabled:String(data.get('enabled'))==='true',createdAt:PupsterHQData.nowIso(),updatedAt:PupsterHQData.nowIso()});PupsterHQData.write(PupsterHQData.keys.satelliteApps,apps);close();render();toast('Satellite app added');});
  document.addEventListener('click',function(event){var removeButton=event.target.closest('[data-hq-satellite-remove]');if(removeButton){event.preventDefault();event.stopPropagation();var id=removeButton.dataset.hqSatelliteRemove,apps=PupsterHQData.satelliteApps?PupsterHQData.satelliteApps():PupsterHQData.read(PupsterHQData.keys.satelliteApps,[]);PupsterHQData.write(PupsterHQData.keys.satelliteApps,apps.filter(function(app){return String(app.id)!==String(id);}));render();toast('Satellite app removed');return;}var link=event.target.closest('[data-hq-satellite-open]');if(link&&link.getAttribute('href')==='#'){event.preventDefault();toast('This satellite app is ready for its backend connection');}});
  render();window.addEventListener('pupsterhq:datachange',function(event){if(!event.detail||event.detail.key===PupsterHQData.keys.satelliteApps)render();});
}

function initAuthForms(){}

function initVerificationResend(){}

/* Messages */
function initMessages(){var form=q('#message-form'),input=q('#message-input');if(!form||!input||!window.PupsterHQData||form.dataset.messagesManaged==='true')return;form.addEventListener('submit',function(){var text=input.value.trim();if(!text)return;var rows=PupsterHQData.read(PupsterHQData.keys.messages,[]);if(!Array.isArray(rows))rows=[];rows.push({id:PupsterHQData.uid('message'),text:text,direction:'outgoing',unread:false,createdAt:PupsterHQData.nowIso()});PupsterHQData.write(PupsterHQData.keys.messages,rows);});}

ready(function(){observeMaterialSymbols();yearAndFooter();initContacts();initJobSheets();initCRM();initCalendar();initAccountingRecords();initInvoices();initAccountingOverview();initKanban();initNewStaff();initHRModules();initHRDirectory();initHRReports();initSatelliteApps();initAuthForms();initVerificationResend();initMessages();});
})();
