import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {assets,root} from './assets.mjs';
const {found}=await assets();let scripts=0,pages=0;const issues=[];
for(const [name,bytes]of found){const source=bytes.toString();if(name.endsWith('.js')){try{new Script(source,{filename:name});scripts++;}catch(e){issues.push(e.message);}}
 if(!name.endsWith('.html'))continue;pages++;
 assert.ok(!/Judah Atkinson|Te Manga Tuia|239 3080|227 Commerce|hostinger|hpanel/i.test(source),name+' contains old personalisation');
 const markup=source.replace(/<script\b[\s\S]*?<\/script>/gi,'');const ids=[...markup.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);const duplicates=ids.filter((id,i)=>ids.indexOf(id)!==i);if(duplicates.length)issues.push(name+': duplicate element IDs '+[...new Set(duplicates)].join(', '));
 for(const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/\bsrc=|application\/(?:json|ld\+json)/i.test(match[1]))continue;try{new Script(match[2],{filename:name+' inline'});scripts++;}catch(e){issues.push(e.message);}}
 for(const match of source.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)="([^"]+)"/gi)){const url=match[1];if(/^(https?:|data:|#|blob:)/.test(url))continue;const path=decodeURIComponent(url.split('?')[0]).replace(/^\.\//,'').replace(/^\//,'');if(path&&!found.has(path))issues.push(name+': missing local resource '+path);}
}
assert.deepEqual(issues,[]);console.log('Page checks passed:',pages,'HTML pages;',scripts,'script blocks/files; no duplicate IDs, missing direct assets or old personalisation.');
