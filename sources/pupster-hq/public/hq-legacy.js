/* Small compatibility fixes for the retained operational pages. */
(function(){'use strict';const boot=window.HQ;if(!boot?.user)return;
 // Saving feedback is driven by the server, and profile role labels are read-only.
 document.querySelectorAll('[name=role],[name=region]').forEach(el=>{if(el.closest('#hq-profile-editor-form'))el.readOnly=true;});
 const profileName=document.getElementById('discover-profile-name');if(profileName){profileName.textContent=boot.user.name;const meta=document.querySelector('.discover-meta');if(meta){meta.textContent=boot.user.role+' · '+(boot.teams.find(t=>t.id===boot.teamId)?.region||'NZ');}const initial=document.getElementById('discover-profile-fallback');if(initial)initial.textContent=boot.user.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2);}
 const observer=new MutationObserver(()=>{document.querySelectorAll('#hq-profile-editor-form [name=role],#hq-profile-editor-form [name=region]').forEach(el=>{el.readOnly=true;el.setAttribute('aria-readonly','true');el.title='Managed by the Senior Admin';});});
 const profileModal=document.getElementById('hq-profile-editor-body');if(profileModal)observer.observe(profileModal,{childList:true,subtree:true});
 // User-facing old navigation shortcuts always resolve through server-protected routes.
 document.querySelectorAll('a[target="_blank"]').forEach(a=>{a.rel='noopener noreferrer';if(a.origin===location.origin)a.removeAttribute('target');});
 // The template contains older product-only demo selectors. Real content starts empty.
 document.querySelectorAll('iframe').forEach(frame=>{const source=frame.getAttribute('src');if(!source||source==='about:blank')frame.setAttribute('title',frame.title||'Website preview');});
 // Catch explicit data errors in a visible place instead of silently logging them.
 window.addEventListener('unhandledrejection',e=>{if(e.reason?.message)window.HQ_status('This action could not finish: '+e.reason.message,true);});
})();
