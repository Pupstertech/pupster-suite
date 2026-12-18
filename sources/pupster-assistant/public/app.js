/* Sprocket's interface talks only to its local companion service. The service
   acknowledges every change before this interface calls the conversation saved. */
'use strict';
const $ = (id) => document.getElementById(id);
const state = { meta:null, chats:[], chat:null, busy:false, saving:false, searchSequence:0, renameId:null, renameRevision:null, deleteId:null, selectedApp:'auto', pendingTurn:null };
// WebKit on older supported Macs does not always expose native modal dialogs.
const dialogStates=new Map();
function dialogElement(value){return typeof value==='string'?$(value):value;}
function dialogFocusable(dialog){return [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter(node=>!node.hidden&&node.getClientRects().length);}
function finishDialog(dialog){
  const entry=dialogStates.get(dialog);if(!entry)return;
  entry.backdrop?.remove();dialog.classList.remove('fallback-dialog');dialog.removeAttribute('aria-modal');
  if(entry.fallback){dialog.removeAttribute('open');const shell=document.querySelector('.app-shell');if(entry.appAriaHidden===null)shell.removeAttribute('aria-hidden');else shell.setAttribute('aria-hidden',entry.appAriaHidden);}
  dialogStates.delete(dialog);
  if(entry.previousFocus?.isConnected)entry.previousFocus.focus();
}
function showDialog(value){
  const dialog=dialogElement(value);if(dialog.hasAttribute('open'))return;
  const entry={previousFocus:document.activeElement,fallback:false,backdrop:null,appAriaHidden:null};dialogStates.set(dialog,entry);
  if(typeof dialog.showModal==='function'&&typeof dialog.close==='function'){
    try{dialog.showModal();return;}catch{/* Fall back if this WebKit cannot open a native modal. */}
  }
  entry.fallback=true;entry.backdrop=el('div','dialog-fallback-backdrop');entry.backdrop.setAttribute('aria-hidden','true');document.body.append(entry.backdrop);
  dialog.classList.add('fallback-dialog');dialog.setAttribute('open','');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  const shell=document.querySelector('.app-shell');entry.appAriaHidden=shell.getAttribute('aria-hidden');shell.setAttribute('aria-hidden','true');
  const focusTarget=dialogFocusable(dialog)[0];if(focusTarget)focusTarget.focus();else{dialog.tabIndex=-1;dialog.focus();}
}
function closeDialog(value){const dialog=dialogElement(value);const entry=dialogStates.get(dialog);if(entry?.fallback){finishDialog(dialog);dialog.dispatchEvent(new Event('close'));}else if(typeof dialog.close==='function')dialog.close();else finishDialog(dialog);}
function newTurnId(){
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=[...bytes].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
const icons = {
  edit:['M12 20H4v-8','m14 4 6 6','m8 16 3-1 10-10-3-3L8 12z'],
  trash:['M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7'],
};
function el(tag, cls, text) { const node=document.createElement(tag); if(cls)node.className=cls; if(text!==undefined)node.textContent=String(text); return node; }
function icon(name) { const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true'); for(const d of icons[name]||[]){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);}return svg; }
function robotAvatar() { const wrap=el('div','message-avatar');wrap.setAttribute('aria-hidden','true');const image=el('img','sprocket-character');image.src='/sprocket.png';image.alt='';wrap.append(image);return wrap; }

async function api(path, options={}) { let response;try{response=await fetch(path,{...options,credentials:'same-origin',headers:{'X-Sprocket-Request':'1',...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});}catch{throw new Error('I couldn’t reach Sprocket on this computer. Check that the app is still running, then try again.');} let data;try{data=await response.json();}catch{throw new Error('Sprocket could not read that response. Please try again.');} if(!response.ok)throw new Error(typeof data.error==='string'?data.error:(data.error?.message||'That change could not be saved. Please try again.'));return data; }
function setSaveState(kind, label){const target=$('save-state');target.className=kind||'';target.replaceChildren(el('span','status-dot'),document.createTextNode(label));}
function clearError(){ $('error-banner').hidden=true;$('error-banner').textContent=''; }
function showError(error){$('error-banner').textContent=error?.message||String(error);$('error-banner').hidden=false;}
function setBusy(busy){state.busy=busy;$('send-button').disabled=busy;$('app-select').disabled=busy;$('new-chat').disabled=busy;document.querySelectorAll('.choice-button').forEach(button=>button.disabled=busy);$('message-form').setAttribute('aria-busy',String(busy));}
function shortDate(value){if(!value)return 'Saved chat';const date=new Date(value);if(Number.isNaN(date.getTime()))return 'Saved chat';const today=new Date();if(date.toDateString()===today.toDateString())return 'Today';const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);if(date.toDateString()===yesterday.toDateString())return 'Yesterday';return date.toLocaleDateString('en-NZ',{day:'numeric',month:'short',...(date.getFullYear()!==today.getFullYear()?{year:'numeric'}:{})});}
function timeLabel(value){const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleTimeString('en-NZ',{hour:'numeric',minute:'2-digit'});}
function refreshButtons(){const has=!!state.chat; $('export-chat').disabled=!has||state.busy;$('report-problem').disabled=!has||state.busy;}
function renderChatList(chats,matches=[]){const list=$('chat-list');list.replaceChildren();$('chat-count').textContent=String(chats.length);for(const chat of chats){const row=el('div','history-row'+(state.chat?.id===chat.id?' active':''));const open=el('button','history-open');open.type='button';open.append(el('strong','',chat.title||'New chat'),el('span','',shortDate(chat.updated_at)+' · '+(chat.message_count||0)+' messages'));open.addEventListener('click',()=>openChat(chat.id));row.append(open);const actions=el('div','history-actions');const rename=el('button','icon-button');rename.type='button';rename.title='Rename chat';rename.setAttribute('aria-label','Rename '+(chat.title||'chat'));rename.append(icon('edit'));rename.addEventListener('click',()=>openRename(chat));const remove=el('button','icon-button');remove.type='button';remove.title='Delete chat';remove.setAttribute('aria-label','Delete '+(chat.title||'chat'));remove.append(icon('trash'));remove.addEventListener('click',()=>openDelete(chat));actions.append(rename,remove);row.append(actions);list.append(row);}const matchList=$('search-matches');matchList.replaceChildren();if($('history-search').value.trim()&&matches.length){matchList.append(el('p','search-match-heading','Matching messages'));for(const match of matches){const button=el('button','search-match');button.type='button';button.append(el('strong','',match.title||'Saved chat'),el('span','',match.excerpt||''));button.addEventListener('click',()=>openChat(match.chat_id,match.message_id));matchList.append(button);}}$('history-empty').hidden=chats.length>0||matches.length>0;$('history-empty').textContent=$('history-search').value.trim()?'No saved chats match your search.':'Your conversations will appear here.';}
async function loadChats(){const sequence=++state.searchSequence;const query=$('history-search').value.trim();const result=await api('/api/chats?q='+encodeURIComponent(query));if(sequence!==state.searchSequence)return;state.chats=result.chats||[];renderChatList(state.chats,result.matches||[]);}
function closeSidebar(){ $('sidebar').classList.remove('visible');$('menu-toggle').setAttribute('aria-expanded','false'); }
async function openChat(id,messageId){if(state.busy)return;clearError();setBusy(true);refreshButtons();setSaveState('saving','Opening saved chat…');try{const result=await api('/api/chats/'+encodeURIComponent(id));state.chat=result.chat;state.selectedApp=state.chat.app_id||'auto';$('app-select').value=state.selectedApp;renderConversation();renderChatList(state.chats);setSaveState('','Saved on this computer');closeSidebar();if(messageId){requestAnimationFrame(()=>{const target=document.getElementById('message-'+messageId);if(target){target.scrollIntoView({block:'center'});target.classList.add('highlight-message');}});}else scrollToEnd();}catch(error){showError(error);setSaveState('error','Saved chat could not be opened');}finally{setBusy(false);refreshButtons();}}
async function createChat(){const result=await api('/api/chats',{method:'POST',body:JSON.stringify({app_id:state.selectedApp})});state.chat=result.chat;return state.chat;}
async function newChat(){if(state.busy)return;state.pendingTurn=null;setBusy(true);clearError();setSaveState('saving','Creating chat…');try{await createChat();renderConversation();await loadChats();setSaveState('','Saved on this computer');closeSidebar();$('message-input').focus();}catch(error){showError(error);setSaveState('error','Chat could not be saved');}finally{setBusy(false);refreshButtons();}}
function renderMessage(message){const item=el('article','message '+(message.role==='user'?'user':'assistant'));item.id='message-'+message.id;item.setAttribute('aria-label',message.role==='user'?'Your message':'Sprocket’s answer');if(message.role!=='user')item.append(robotAvatar());const content=el('div','message-content');const label=el('div','message-label',message.role==='user'?'You':'Sprocket');if(message.created_at){const time=el('time','',timeLabel(message.created_at));time.dateTime=message.created_at;label.append(time);}content.append(label);if(message.text)content.append(el('div','message-text',message.text));const metadata=message.metadata||{};if(Array.isArray(metadata.steps)&&metadata.steps.length){const steps=el('ol','answer-steps');for(const step of metadata.steps)steps.append(el('li','',typeof step==='string'?step:(step.text||step.label||'')));content.append(steps);}if(metadata.question)content.append(el('div','followup-question',metadata.question));if(Array.isArray(metadata.choices)&&metadata.choices.length){const choices=el('div','choice-list');for(const choice of metadata.choices){const button=el('button','choice-button',choice.label);button.type='button';button.disabled=state.busy;button.addEventListener('click',()=>sendMessage(choice.label,choice.id));choices.append(button);}content.append(choices);}if(message.role!=='user'&&(metadata.status||metadata.availability)){const needs=String(metadata.status||'').toLowerCase();const detail=needs.includes('clarif')||needs.includes('detail')||needs.includes('unmatched')||needs.includes('unknown')||needs.includes('fallback');const availability=metadata.availability;const badge=metadata.mode==='repair-guide'?'Device guide':metadata.mode==='local-model'?'Local AI · Pupster knowledge':availability==='planned'?'Planned feature · Information only':availability==='needs-verification'?'Feature needs checking':availability==='verified-source'?'App guide':detail?'Needs more detail':'Prepared answer';content.append(el('span','answer-badge'+(availability==='planned'||availability==='needs-verification'?' planned-badge':''),badge));}if(metadata.warning||metadata.availability==='planned'||metadata.availability==='needs-verification'){const warning=typeof metadata.warning==='string'?metadata.warning:metadata.availability==='planned'?'This describes a planned feature. It may not be available in your installed app.':metadata.availability==='needs-verification'?'This feature has not yet been confirmed for your installed app.':'';if(warning)content.append(el('p','availability-note',warning));}if(metadata.model_note)content.append(el('p','model-note',metadata.model_note));if(Array.isArray(metadata.sources)&&metadata.sources.length){const panel=el('details','answer-sources');panel.append(el('summary','','Pupster guides used'));for(const source of metadata.sources){let link;try{const url=new URL(source.url);if(url.protocol==='https:'){link=el('a','',source.title);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';}}catch{}const row=el('div','source-row');row.append(link||el('span','',source.title));if(source.updated_at)row.append(el('small','',' · '+String(source.updated_at).slice(0,10)));panel.append(row);}content.append(panel);}if(Array.isArray(metadata.references)&&metadata.references.length){const panel=el('aside','reference-panel');panel.setAttribute('aria-label','References from your saved chats');panel.append(el('p','reference-heading','FROM YOUR SAVED CHATS'));for(const reference of metadata.references){const button=el('button','reference-link');button.type='button';button.append(el('strong','',reference.title||'Previous chat'),el('span','',reference.excerpt||''));button.addEventListener('click',()=>openChat(reference.chatId||reference.chat_id,reference.messageId||reference.message_id));panel.append(button);}content.append(panel);}item.append(content);return item;}
function renderConversation(){const messages=state.chat?.messages||[];$('welcome').hidden=messages.length>0;$('messages').replaceChildren(...messages.map(renderMessage));$('conversation-title').textContent=messages.length?(state.chat.title||'New chat'):'A little help, whenever you need it.';refreshButtons();}
function scrollToEnd(){requestAnimationFrame(()=>{$('conversation').scrollTop=$('conversation').scrollHeight;});}
function typingMessage(){const item=el('div','message assistant');item.id='typing-message';item.setAttribute('aria-label','Sprocket is finding an answer');item.append(robotAvatar());const content=el('div','message-content');content.append(el('div','message-label','Sprocket'));const typing=el('div','typing');typing.append(el('span'),el('span'),el('span'));content.append(typing);item.append(content);return item;}
async function sendMessage(text,choiceId){
  const value=String(text??$('message-input').value).trim();
  if(!value||state.busy)return;
  if(value.length>8000){showError(new Error('Please keep each message under 8,000 characters. You can send a longer question in a few messages.'));return;}
  clearError();$('report-notice').hidden=true;setBusy(true);refreshButtons();setSaveState('saving','Saving your conversation…');
  let draft;
  try{
    if(!state.chat)await createChat();
    // A retry reuses the original request identity. The local service can return
    // an already-saved turn when its earlier acknowledgement was interrupted.
    if(!state.pendingTurn||state.pendingTurn.chatId!==state.chat.id||state.pendingTurn.text!==value||(choiceId!==undefined&&state.pendingTurn.choiceId!==choiceId)){
      state.pendingTurn={chatId:state.chat.id,text:value,choiceId,id:newTurnId()};
    }
    const turn=state.pendingTurn;
    $('message-input').value='';resizeComposer();$('welcome').hidden=true;
    document.getElementById('message-pending')?.remove();
    draft=renderMessage({id:'pending',role:'user',text:value,created_at:new Date().toISOString()});
    $('messages').append(draft,typingMessage());scrollToEnd();
    const result=await api('/api/chats/'+encodeURIComponent(state.chat.id)+'/messages',{method:'POST',body:JSON.stringify({text:value,revision:state.chat.revision,client_message_id:turn.id,...(turn.choiceId?{choice_id:turn.choiceId}:{})})});
    state.chat=result.chat;state.pendingTurn=null;renderConversation();setSaveState('','Saved on this computer');scrollToEnd();
    try{await loadChats();}catch(error){showError(new Error('Your conversation is saved, but the chat list could not refresh. Reopen the app to refresh it.'));}
  }catch(error){
    document.getElementById('typing-message')?.remove();
    if(draft){draft.classList.add('unsaved');draft.querySelector('.message-content').append(el('div','unsaved-label','Not confirmed as saved. Your message is ready below to try again.'));}
    $('message-input').value=value;resizeComposer();showError(error);setSaveState('error','Last message not confirmed as saved');
  }finally{setBusy(false);refreshButtons();$('message-input').focus();}
}
function resizeComposer(){const input=$('message-input');input.style.height='auto';input.style.height=Math.min(input.scrollHeight,140)+'px';}
function openRename(chat){if(state.busy)return;state.renameId=chat.id;state.renameRevision=state.chat?.id===chat.id?state.chat.revision:chat.revision;$('rename-input').value=chat.title||'New chat';showDialog('rename-dialog');$('rename-input').select();}
function openDelete(chat){if(state.busy)return;state.deleteId=chat.id;$('delete-description').textContent='“'+(chat.title||'New chat')+'” will be removed from this computer. This cannot be undone.';showDialog('delete-dialog');$('delete-cancel').focus();}
async function renameChat(event){event.preventDefault();const title=$('rename-input').value.trim();if(!title||!state.renameId)return;const id=state.renameId;closeDialog('rename-dialog');setBusy(true);refreshButtons();setSaveState('saving','Saving chat title…');try{const result=await api('/api/chats/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({title,revision:state.renameRevision})});if(state.chat?.id===id){state.chat=result.chat;renderConversation();}await loadChats();setSaveState('','Saved on this computer');}catch(error){showError(error);setSaveState('error','Title could not be saved');}finally{setBusy(false);refreshButtons();}}
async function deleteChat(){if(!state.deleteId)return;const id=state.deleteId;closeDialog('delete-dialog');setBusy(true);refreshButtons();try{await api('/api/chats/'+encodeURIComponent(id),{method:'DELETE'});if(state.chat?.id===id){state.chat=null;renderConversation();setSaveState('','Saved on this computer');}await loadChats();}catch(error){showError(error);}finally{setBusy(false);refreshButtons();}}
function download(kind){
  if(state.busy||(!state.chat&&kind!=='backup'))return;
  clearError();
  const url=kind==='backup'?'/api/backup':'/api/chats/'+encodeURIComponent(state.chat.id)+(kind==='report'?'/report':'/export?format=txt');
  // A same-origin attachment lets both a browser and the Mac app's native
  // download handler save the file. Do not replace it with a blob navigation.
  const anchor=el('a');anchor.href=url;
  anchor.download=kind==='backup'?'Sprocket-Chat-Backup.json':kind==='report'?'Sprocket-Problem-Report.txt':'Sprocket-Chat.txt';
  document.body.append(anchor);anchor.click();anchor.remove();
  if(kind==='report')$('report-notice').hidden=false;
}
async function changeApp(){if(state.busy)return;const previous=state.selectedApp;state.selectedApp=$('app-select').value;if(!state.chat)return;setBusy(true);refreshButtons();setSaveState('saving','Saving app selection…');try{const result=await api('/api/chats/'+encodeURIComponent(state.chat.id),{method:'PATCH',body:JSON.stringify({app_id:state.selectedApp,revision:state.chat.revision})});state.chat=result.chat;setSaveState('','Saved on this computer');}catch(error){state.selectedApp=previous;$('app-select').value=previous;showError(error);setSaveState('error','App selection could not be saved');}finally{setBusy(false);refreshButtons();}}
function fillMeta(meta){state.meta=meta;$('meta-version').textContent=meta.version||'Unknown';$('meta-update').textContent=meta.update_label||'Update information unavailable';$('meta-answers').textContent=Number(meta.answer_count||0).toLocaleString('en-NZ');$('meta-model').textContent=meta.model?.installed?'Installed on this computer':'Not installed · guides available';$('meta-path').textContent=meta.data_path||'Storage location unavailable';const select=$('app-select');select.replaceChildren(el('option','','All apps and devices'));select.firstElementChild.value='auto';for(const app of meta.apps||[]){if(app.id==='auto')continue;const option=el('option','',app.name);option.value=app.id;select.append(option);}select.value=state.selectedApp;}
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.addEventListener('close',()=>finishDialog(dialog));
  dialog.querySelectorAll('form[method="dialog"]').forEach(form=>form.addEventListener('submit',event=>{if(dialogStates.get(dialog)?.fallback){event.preventDefault();closeDialog(dialog);}}));
});
document.addEventListener('keydown',event=>{
  const current=[...dialogStates].find(([,entry])=>entry.fallback);if(!current)return;
  const dialog=current[0];
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeDialog(dialog);return;}
  if(event.key==='Tab'){
    const focusable=dialogFocusable(dialog);if(!focusable.length){event.preventDefault();dialog.focus();return;}
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
  }
},true);
$('new-chat').addEventListener('click',newChat);
$('message-form').addEventListener('submit',event=>{event.preventDefault();sendMessage();});
$('message-input').addEventListener('input',()=>{resizeComposer();if(state.pendingTurn&&$('message-input').value.trim()!==state.pendingTurn.text)state.pendingTurn=null;});
$('message-input').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();sendMessage();}});
document.querySelectorAll('[data-prompt]').forEach(button=>button.addEventListener('click',()=>sendMessage(button.dataset.prompt)));
let searchTimer;$('history-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>loadChats().catch(showError),220);});
$('settings-button').addEventListener('click',()=>showDialog('settings-dialog'));
$('settings-done').addEventListener('click',()=>closeDialog('settings-dialog'));
$('backup-chats').addEventListener('click',()=>download('backup'));
$('rename-form').addEventListener('submit',renameChat);
$('rename-cancel').addEventListener('click',()=>closeDialog('rename-dialog'));
$('delete-cancel').addEventListener('click',()=>closeDialog('delete-dialog'));
$('delete-confirm').addEventListener('click',deleteChat);
$('export-chat').addEventListener('click',()=>download('chat'));
$('report-problem').addEventListener('click',()=>download('report'));
$('app-select').addEventListener('change',changeApp);
$('menu-toggle').addEventListener('click',()=>{const visible=$('sidebar').classList.toggle('visible');$('menu-toggle').setAttribute('aria-expanded',String(visible));});
document.addEventListener('click',event=>{if(window.innerWidth<=760&&!$('sidebar').contains(event.target)&&!$('menu-toggle').contains(event.target))closeSidebar();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeSidebar();});
async function start(){setSaveState('saving','Opening local chat history…');const results=await Promise.allSettled([api('/api/meta'),loadChats()]);if(results[0].status==='fulfilled')fillMeta(results[0].value);else showError(results[0].reason);if(results[1].status==='rejected')showError(results[1].reason);if(results.every(result=>result.status==='fulfilled'))setSaveState('','Saved on this computer');else setSaveState('error','Local service unavailable');resizeComposer();}
start();

// Knowledge updates are acknowledged before being called saved.
let knowledgeState={revision:0,documents:[]},editingNote=null,knowledgeBusy=false;
function noteStatus(message,error=false){$('knowledge-status').textContent=message;$('knowledge-status').classList.toggle('error',error);}
function knowledgeLock(value){knowledgeBusy=value;for(const node of $('knowledge-dialog').querySelectorAll('button,input,textarea,select'))node.disabled=value;}
function renderKnowledge(result){knowledgeState=result;const list=$('knowledge-list');list.replaceChildren();for(const document of result.documents){const button=el('button','knowledge-note');button.type='button';button.append(el('strong','',document.title),el('span','',document.app_id+' · '+document.updated_at.slice(0,10)));button.addEventListener('click',()=>{editingNote=document.id;$('knowledge-app').value=document.app_id;$('knowledge-title').value=document.title;$('knowledge-text').value=document.text;$('knowledge-source').value=document.source||'';noteStatus('Editing this note. Changes apply when you save.');$('knowledge-title').focus();});list.append(button);}if(!result.documents.length)list.append(el('p','backup-note','No custom notes yet. The bundled Pupster guides are already available.'));}
function clearKnowledgeNote(){editingNote=null;$('knowledge-form').reset();$('knowledge-app').value='pupster-company';}
async function openKnowledge(){closeDialog('settings-dialog');showDialog('knowledge-dialog');knowledgeLock(true);noteStatus('Opening knowledge…');try{const select=$('knowledge-app');select.replaceChildren();for(const app of state.meta?.apps||[]){const option=el('option','',app.name);option.value=app.id;select.append(option);}clearKnowledgeNote();renderKnowledge(await api('/api/knowledge'));noteStatus('Ready. Changes are saved on this computer.');}catch(error){noteStatus(error.message,true);}finally{knowledgeLock(false);}}
$('knowledge-button').addEventListener('click',openKnowledge);
$('knowledge-close').addEventListener('click',()=>closeDialog('knowledge-dialog'));
$('knowledge-new').addEventListener('click',()=>{clearKnowledgeNote();noteStatus('New knowledge note.');});
$('knowledge-form').addEventListener('submit',async event=>{event.preventDefault();if(knowledgeBusy)return;knowledgeLock(true);noteStatus('Saving knowledge…');try{const document={...(editingNote?{id:editingNote}:{}),app_id:$('knowledge-app').value,title:$('knowledge-title').value,text:$('knowledge-text').value,source:$('knowledge-source').value};renderKnowledge(await api('/api/knowledge',{method:'POST',body:JSON.stringify({document,revision:knowledgeState.revision})}));clearKnowledgeNote();noteStatus('Saved. Sprocket can use this knowledge now.');}catch(error){noteStatus(error.message,true);}finally{knowledgeLock(false);}});
$('website-preview').addEventListener('click',async()=>{if(knowledgeBusy)return;knowledgeLock(true);noteStatus('Reading public Pupster website text…');try{const result=await api('/api/website-preview',{method:'POST',body:JSON.stringify({url:$('website-url').value})});editingNote=null;$('knowledge-app').value='pupster-company';$('knowledge-title').value='Pupster website update '+result.fetched_at.slice(0,10);$('knowledge-text').value=result.text;$('knowledge-source').value=result.url;noteStatus(result.notice+' It has not been saved yet.');}catch(error){noteStatus(error.message,true);}finally{knowledgeLock(false);}});
$('knowledge-export').addEventListener('click',()=>{const anchor=el('a');anchor.href='/api/backup?kind=knowledge';anchor.download='Sprocket-Knowledge.json';document.body.append(anchor);anchor.click();anchor.remove();});
$('knowledge-import-button').addEventListener('click',async()=>{if(knowledgeBusy)return;knowledgeLock(true);noteStatus('Importing knowledge…');try{const raw=$('knowledge-import-text').value;if(new TextEncoder().encode(raw).length>5*1024*1024)throw new Error('Keep one knowledge import below 5 MB.');const data=JSON.parse(raw);renderKnowledge(await api('/api/knowledge/import',{method:'POST',body:JSON.stringify({...data,revision:knowledgeState.revision})}));clearKnowledgeNote();$('knowledge-import-text').value='';noteStatus('Imported. Sprocket can use these notes now.');}catch(error){noteStatus(error.message||'The pasted knowledge could not be read.',true);}finally{knowledgeLock(false);}});
