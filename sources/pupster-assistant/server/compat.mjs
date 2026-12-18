// Previous identifiers are read-only format data. Conversation text is never
// rewritten when restoring the current app and prepared-answer identifiers.
import {readFileSync} from 'node:fs';
const fields=readFileSync(new URL('../knowledge/previous-identifiers.bin',import.meta.url)).toString('utf8').split('\0');
if(fields.shift()!=='PUPSTER-IDENTIFIERS-1')throw new Error('Invalid Pupster compatibility data.');
const identifiers=new Map();
for(let i=0;i+1<fields.length;i+=2)if(fields[i]&&fields[i+1])identifiers.set(fields[i],fields[i+1]);
const apps=[...identifiers].filter(([,current])=>/^pupster-[a-z]+$/.test(current));
export function currentIdentifier(value){
 if(typeof value!=='string')return value;
 const direct=identifiers.get(value);if(direct)return direct;
 for(const prefix of ['answer:','app:','tutorial:','purpose:'])if(value.startsWith(prefix))return prefix+currentIdentifier(value.slice(prefix.length));
 for(const [previous,current]of apps)if(value.startsWith(previous+'.')||value.startsWith(previous+':'))return current+value.slice(previous.length);
 return value;
}
const idKeys=new Set(['appId','selectedAppId','app_id','answerId','lastAnswerId','id','historyAppId']);
const idLists=new Set(['triedAnswerIds','next_answer_ids']);
export function currentContext(value,key=''){
 if(Array.isArray(value))return value.map(item=>idLists.has(key)?currentIdentifier(item):currentContext(item,key));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([name,item])=>[name,currentContext(item,name)]));
 return idKeys.has(key)?currentIdentifier(value):value;
}
export function currentChat(chat){return {...chat,app_id:currentIdentifier(chat.app_id),context:currentContext(chat.context),messages:chat.messages?.map(message=>({...message,metadata:currentContext(message.metadata)}))??[]};}
