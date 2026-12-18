// Only a bundled, loopback llama.cpp process receives the prompt. No cloud endpoint.
import {existsSync, mkdirSync, openSync, closeSync} from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const s=net.createServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve);});const port=s.address().port;await new Promise(resolve=>s.close(resolve));return port;}
export class LocalModel {
  constructor({dataDir,modelPath,runtimePath}={}){
    this.directory=path.join(dataDir,'models');this.modelPath=modelPath||path.join(this.directory,'LFM2.5-1.2B-Instruct-Q6_K.gguf');this.runtimePath=runtimePath||path.join(this.directory,'runtime','llama-server');
    this.state='not-installed';this.error=null;this.child=null;this.starting=null;this.tail=Promise.resolve();this.stopping=false;
    this.onExit=()=>{if(this.child&&!this.child.killed)this.child.kill('SIGTERM');};process.on('exit',this.onExit);
  }
  get installed(){return existsSync(this.modelPath)&&existsSync(this.runtimePath);}
  status(){return {installed:this.installed,state:this.state==='not-installed'&&this.installed?'ready-to-load':this.state,model:'LFM2.5 1.2B · Q6',download_mb:963,local:true,error:this.error};}
  async ensure(){
    if(this.stopping)throw new Error('Sprocket is closing.');
    if(this.state==='ready'&&this.child&&this.child.exitCode===null)return;
    if(!this.installed)throw new Error('Run Install-Sprocket-Mac.command to download the local model first.');
    if(this.starting)return this.starting;
    this.starting=this.start().finally(()=>{this.starting=null;});return this.starting;
  }
  async start(){
    this.state='loading';this.error=null;
    const port=await freePort();this.origin='http://127.0.0.1:'+port;this.key=randomBytes(32).toString('hex');
    mkdirSync(this.directory,{recursive:true,mode:0o700});
    const fd=openSync(path.join(this.directory,'model.log'),'a',0o600);
    const args=['--model',this.modelPath,'--host','127.0.0.1','--port',String(port),'--alias','sprocket-local','--api-key',this.key,'--ctx-size','8192','--parallel','1','--threads',String(Math.max(1,Math.min(6,os.availableParallelism?.()||os.cpus().length))),'--n-gpu-layers',process.platform==='darwin'&&process.arch==='arm64'?'99':'0','--jinja','--no-webui','--log-disable'];
    const child=spawn(this.runtimePath,args,{cwd:path.dirname(this.runtimePath),stdio:['ignore',fd,fd],windowsHide:true});this.child=child;closeSync(fd);
    let launchError=null;child.once('error',e=>{launchError=e;});child.once('exit',()=>{if(this.child===child){this.state=this.stopping?'stopped':'unavailable';this.child=null;}});
    for(let attempt=0;attempt<240&&!this.stopping;attempt++){
      if(launchError||child.exitCode!==null||child.signalCode)break;
      try{const response=await fetch(this.origin+'/health',{headers:{Authorization:'Bearer '+this.key},redirect:'error',signal:AbortSignal.timeout(500)});if(response.ok){this.state='ready';return;}}catch{/* Wait for this exact local process to load its model. */}
      await delay(250);
    }
    child.kill('SIGTERM');this.state='unavailable';this.error='The local model could not start. Open models/model.log in the Sprocket data folder for details. Check the Mac version and available memory.';throw new Error(this.error);
  }
  complete(messages){
    const task=this.tail.catch(()=>{}).then(async()=>{
      await this.ensure();
      const response=await fetch(this.origin+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.key},redirect:'error',signal:AbortSignal.timeout(120000),body:JSON.stringify({model:'sprocket-local',messages,max_tokens:420,temperature:.1,top_p:1,top_k:50,min_p:0,repeat_penalty:1.05,chat_template_kwargs:{enable_thinking:false},stream:false})});
      if(!response.ok)throw new Error('The local model could not finish that answer.');
      const result=await response.json();const choice=result.choices?.[0];let content=choice?.message?.content;
      if(typeof content!=='string'||choice.finish_reason==='length')throw new Error('The local answer was incomplete.');
      content=content.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
      if(!content||/<\/?think>/i.test(content)||content.length>6000)throw new Error('The local answer was empty or too long.');
      return content;
    });this.tail=task;return task;
  }
  async close(){
    this.stopping=true;process.removeListener('exit',this.onExit);const child=this.child;if(!child)return;
    const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');let timer;
    await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(()=>{child.kill('SIGKILL');resolve();},2000);})]);clearTimeout(timer);this.state='stopped';
  }
}
