import {currentChat,currentContext,currentIdentifier} from './compat.mjs';
// Local, per-computer conversation storage. No network or cloud provider is used.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export class StoreError extends Error {
  constructor(message, status=400) { super(message); this.status=status; }
}
const timestamp=()=>new Date().toISOString();
const json=value=>JSON.stringify(value ?? {});
const decode=(value,fallback)=>{try{return JSON.parse(value);}catch{return fallback;}};

export class ConversationStore {
  constructor(path) {
    this.path=path;
    if (path!==':memory:') { mkdirSync(dirname(path),{recursive:true,mode:0o700}); chmodSync(dirname(path),0o700); }
    // A broken file is deliberately not deleted or replaced with an empty database.
    this.db=new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    const version=Number(this.db.prepare('PRAGMA user_version').get().user_version);
    if(version>1){this.db.close();throw new StoreError('This chat database belongs to a newer Sprocket version. Keep the file and install the matching app.',500);}
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS chats (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, app_id TEXT NOT NULL DEFAULT 'auto',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, context TEXT NOT NULL DEFAULT '{}',
        revision INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('user','assistant')), text TEXT NOT NULL,
        created_at TEXT NOT NULL, metadata TEXT NOT NULL DEFAULT '{}', sequence INTEGER NOT NULL,
        UNIQUE(chat_id, sequence)
      );
      CREATE TABLE IF NOT EXISTS turns (
        chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL, input TEXT NOT NULL, reply TEXT NOT NULL,
        PRIMARY KEY(chat_id, client_id)
      );
      CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id,sequence);
      PRAGMA user_version=1;`);
    this.privateFiles();
  }
  privateFiles(){if(this.path!==':memory:')for(const p of [this.path,this.path+'-wal',this.path+'-shm'])if(existsSync(p))chmodSync(p,0o600);}
  transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');this.privateFiles();return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
  create(appId='auto') {
    const id=randomUUID(),now=timestamp();
    this.db.prepare('INSERT INTO chats(id,title,app_id,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,'New chat',appId,now,now);
    return this.get(id);
  }
  get(id) {
    const chat=this.db.prepare('SELECT * FROM chats WHERE id=?').get(id);
    if(!chat)throw new StoreError('That saved chat was not found.',404);
    const messages=this.db.prepare('SELECT * FROM messages WHERE chat_id=? ORDER BY sequence').all(id).map(m=>({...m,metadata:decode(m.metadata,{})}));
    return currentChat({...chat,context:decode(chat.context,{}),messages});
  }
  list(query='') {
    const q=query.trim().slice(0,160);
    const chats=this.db.prepare(`SELECT c.id,c.title,c.app_id,c.updated_at,c.created_at,c.revision,
      (SELECT COUNT(*) FROM messages WHERE chat_id=c.id) AS message_count
      FROM chats c WHERE ?='' OR instr(lower(c.title),lower(?))>0 OR EXISTS (
        SELECT 1 FROM messages m WHERE m.chat_id=c.id AND instr(lower(m.text),lower(?))>0)
      ORDER BY c.updated_at DESC, c.rowid DESC LIMIT 250`).all(q,q,q);
    const matches=q?this.db.prepare(`SELECT m.id AS message_id,m.chat_id,c.title,substr(m.text,1,320) AS excerpt
      FROM messages m JOIN chats c ON c.id=m.chat_id WHERE instr(lower(m.text),lower(?))>0
      ORDER BY c.updated_at DESC,m.sequence DESC LIMIT 30`).all(q):[];
    return {chats:chats.map(chat=>({...chat,app_id:currentIdentifier(chat.app_id)})),matches};
  }
  update(id,{title,app_id:appId,revision}={}) {
    return this.transaction(()=>{
      const chat=this.get(id);
      if(revision!==undefined&&revision!==chat.revision)throw new StoreError('This chat changed in another window. Reload it before making another change.',409);
      const nextContext=appId!==undefined?{appId,selectedAppId:appId}:chat.context;
      this.db.prepare('UPDATE chats SET title=?,app_id=?,context=?,updated_at=?,revision=revision+1 WHERE id=?').run(title??chat.title,appId??chat.app_id,json(nextContext),timestamp(),id);
      return this.get(id);
    });
  }
  remove(id){return this.transaction(()=>{this.get(id);this.db.prepare('DELETE FROM chats WHERE id=?').run(id);return {ok:true};});}
  priorTurn(id,clientId,input){
    if(!clientId)return null;
    const turn=this.db.prepare('SELECT input,reply FROM turns WHERE chat_id=? AND client_id=?').get(id,clientId);
    if(!turn)return null;
    if(turn.input!==input)throw new StoreError('This message identifier was already used for different text.',409);
    return currentContext(decode(turn.reply,null));
  }
  appendTurn(id,{text,reply,context,clientId=null,input='',expectedRevision}) {
    return this.transaction(()=>{
      const chat=this.get(id);
      const prior=this.priorTurn(id,clientId,input);
      if(prior)return {chat,reply:prior};
      if(expectedRevision!==undefined&&chat.revision!==expectedRevision)throw new StoreError('This chat changed in another window. Reload it and try again.',409);
      const now=timestamp();
      const seq=Number(this.db.prepare('SELECT COALESCE(MAX(sequence),0) AS n FROM messages WHERE chat_id=?').get(id).n);
      const add=this.db.prepare('INSERT INTO messages(id,chat_id,role,text,created_at,metadata,sequence) VALUES(?,?,?,?,?,?,?)');
      add.run(randomUUID(),id,'user',text,now,'{}',seq+1);
      add.run(randomUUID(),id,'assistant',reply.text,now,json(reply),seq+2);
      const title=chat.title==='New chat'?text.replace(/\s+/g,' ').slice(0,70):chat.title;
      // Inferred app context must not silently turn the user's All apps choice
      // into a permanent app filter. The engine persists its inference in context.
      this.db.prepare('UPDATE chats SET title=?,context=?,updated_at=?,revision=revision+1 WHERE id=?').run(title,json(context),now,id);
      if(clientId)this.db.prepare('INSERT INTO turns(chat_id,client_id,input,reply) VALUES(?,?,?,?)').run(id,clientId,input,json(reply));
      return {chat:this.get(id),reply};
    });
  }
  history(query,currentChatId) {
    // Only explicit memory requests reach this method. Treat saved text as quoted history.
    const ignored=new Set('what did we i you talk discuss discussed about before previous earlier last time chat chats conversation conversations remember recall please show me my our the a an and in on do can tell said say have had it was were help with problem same'.split(' '));
    const terms=String(query).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.filter(x=>x.length>2&&!ignored.has(x)).map(x=>x.length>6&&x.endsWith('ing')?x.slice(0,-3):x.length>5&&x.endsWith('s')?x.slice(0,-1):x).slice(0,8)||[];
    // Search the full saved history BEFORE limiting results; an old relevant
    // conversation must remain referencable after hundreds of newer messages.
    const score=terms.length?terms.map(()=>'(CASE WHEN instr(lower(m.text),?)>0 OR instr(lower(c.title),?)>0 THEN 1 ELSE 0 END)').join('+'):'1';
    const parameters=terms.flatMap(term=>[term,term]);
    const rows=this.db.prepare(`SELECT m.id AS messageId,m.chat_id AS chatId,c.title,m.text,c.updated_at,m.sequence,(${score}) AS relevance
      FROM messages m JOIN chats c ON c.id=m.chat_id WHERE c.id<>? AND (${score})>0
      ORDER BY relevance DESC,c.updated_at DESC,c.rowid DESC,m.sequence DESC LIMIT 1200`).all(...parameters,currentChatId,...parameters);
    const scored=rows.map(r=>({...r,score:terms.reduce((n,t)=>n+(r.text.toLowerCase().includes(t)||r.title.toLowerCase().includes(t)?1:0),0)})).filter(r=>!terms.length||r.score>0);
    scored.sort((a,b)=>b.score-a.score||b.updated_at.localeCompare(a.updated_at)||b.sequence-a.sequence);
    const seen=new Set();return scored.filter(r=>{const key=r.chatId;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,6).map(({chatId,messageId,title,text})=>({chatId,messageId,title,excerpt:text.slice(0,420)}));
  }
  exportChat(id){
    const c=this.get(id);return `Pupster Assistant | Sprocket\n${c.title}\nSaved on this computer\nCreated: ${c.created_at}\nUpdated: ${c.updated_at}\n\n`+c.messages.map(m=>{
      const meta=m.metadata;let s=`${m.role==='user'?'You':'Sprocket'} (${m.created_at})\n${m.text}`;
      if(meta.steps?.length)s+='\n'+meta.steps.map((x,i)=>`${i+1}. ${x}`).join('\n');
      if(meta.question)s+='\n'+meta.question;
      if(meta.references?.length)s+='\nSaved-chat references:\n'+meta.references.map(r=>`${r.title}: ${r.excerpt}`).join('\n');
      return s;
    }).join('\n\n');
  }
  report(id){const c=this.get(id);return `LOCAL PROBLEM REPORT DRAFT\nPupster Assistant | Sprocket\n\nNot submitted. Give this file to your company’s Senior Admin.\nThis draft does not authorise paid support or remote access.\nOnly Senior Admin can request Pupster support at NZ$200 per hour.\nReview the transcript for passwords and private information before sharing.\n\nApp: ${c.app_id}\nIssue / expected result: [complete this]\nExact error: [complete this]\nBusiness impact: [complete this]\nSteps already tried: [review the conversation below]\n\n${this.exportChat(id)}`;}
  backup(){return {format:'pupster-assistant-chats',version:1,exported_at:timestamp(),chats:this.db.prepare('SELECT id FROM chats ORDER BY created_at').all().map(c=>this.get(c.id))};}
  close(){this.db.close();}
}
