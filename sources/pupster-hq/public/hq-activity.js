/* Activity is estimated from interaction in a visible tab, with a five-minute idle cutoff. */
(function(){'use strict';
 if(!window.HQ_BOOT?.user||window.HQ_BOOT.user.mustChangePassword)return;
 let lastInput=Date.now(),busy=false;
 for(const event of ['pointerdown','keydown','touchstart','wheel'])document.addEventListener(event,()=>{lastInput=Date.now();},{passive:true});
 async function pulse(){if(busy||document.visibilityState!=='visible'||Date.now()-lastInput>300000)return;busy=true;try{await window.HQ_API('/api/activity/pulse',{method:'POST',body:{}});}catch{}finally{busy=false;}}
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){lastInput=Date.now();pulse();}else window.HQ_API('/api/activity/pulse',{method:'POST',body:{active:false},keepalive:true}).catch(()=>{});});
 pulse();setInterval(pulse,30000);
})();
