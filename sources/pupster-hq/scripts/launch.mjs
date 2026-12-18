// Open an existing Pupster HQ process or start one for this launcher session.
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<13)){console.error('Pupster HQ needs Node.js 22.13 or newer.');process.exit(1);}
const root=resolve(import.meta.dirname,'..'),port=Number(process.env.PORT||4387),address=`http://127.0.0.1:${port}`;
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be a number from 1 to 65535.');
let child;
function open(){const platform=process.platform;const program=platform==='darwin'?'open':platform==='win32'?'cmd':'xdg-open';const args=platform==='win32'?['/c','start','',address]:[address];const opener=spawn(program,args,{stdio:'ignore',detached:true});opener.on('error',()=>console.log(`Open ${address} in your browser.`));opener.unref();console.log(`Pupster HQ: ${address}`);}
async function healthy(){try{const r=await fetch(address+'/api/health',{signal:AbortSignal.timeout(1500)});return r.ok&&(await r.json()).app==='Pupster HQ';}catch{return false;}}
if(await healthy()){open();}else{
 child=spawn(process.execPath,['server/local.mjs'],{cwd:root,stdio:'inherit',env:{...process.env,HOST:'127.0.0.1'}});child.on('error',e=>{console.error(e.message);process.exitCode=1;});child.on('exit',code=>{if(code)process.exitCode=code;});
 let started=false;for(let attempt=0;attempt<50;attempt++){if(await healthy()){started=true;break;}await new Promise(r=>setTimeout(r,150));if(child.exitCode!==null)break;}
 if(!started){console.error('Pupster HQ did not start. Check the message above.');child.kill();process.exitCode=1;}else open();
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child?.kill(signal));
}
