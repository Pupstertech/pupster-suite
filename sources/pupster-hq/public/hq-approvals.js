/* A readable comparison of the current team records and a proposed change. */
(function(root){'use strict';
 const stable=value=>JSON.stringify(value&&typeof value==='object'?Array.isArray(value)?value.map(v=>JSON.parse(stable(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(stable(value[k]))])):value===undefined?null:value);
 const title=row=>String(row?.title||row?.name||row?.number||row?.subject||row?.policy||row?.staff||row?.id||'Record');
 function rows(value){if(Array.isArray(value))return value;if(value&&typeof value==='object'){for(const key of ['projects','updates','boards'])if(Array.isArray(value[key]))return value[key];}return null;}
 function compare(current,proposed){
  const before=rows(current),after=rows(proposed),changes=[];let orderChanged=false;
  if(before&&after){const key=(r,i)=>String(r?.id??'position-'+i),old=new Map(before.map((r,i)=>[key(r,i),r])),next=new Map(after.map((r,i)=>[key(r,i),r]));
   for(const [id,row]of next){if(!old.has(id))changes.push({kind:'Added',id,title:title(row),fields:Object.keys(row||{}).filter(k=>k!=='id').map(k=>({name:k,before:null,after:row[k]}))});else if(stable(old.get(id))!==stable(row)){const previous=old.get(id),fields=[...new Set([...Object.keys(previous),...Object.keys(row)])].filter(k=>stable(previous[k])!==stable(row[k])).map(k=>({name:k,before:previous[k],after:row[k]}));changes.push({kind:'Changed',id,title:title(row),fields});}}
   for(const [id,row]of old)if(!next.has(id))changes.push({kind:'Removed',id,title:title(row),fields:Object.keys(row||{}).filter(k=>k!=='id').map(k=>({name:k,before:row[k],after:null}))});
   const commonBefore=before.map(key).filter(k=>next.has(k)),commonAfter=after.map(key).filter(k=>old.has(k));orderChanged=stable(commonBefore)!==stable(commonAfter);
  }else if(stable(current)!==stable(proposed)){for(const name of [...new Set([...Object.keys(current||{}),...Object.keys(proposed||{})])])if(stable(current?.[name])!==stable(proposed?.[name]))changes.push({kind:'Changed',id:name,title:name,fields:[{name,before:current?.[name],after:proposed?.[name]}]});}
  return {changes,orderChanged,added:changes.filter(c=>c.kind==='Added').length,changed:changes.filter(c=>c.kind==='Changed').length,removed:changes.filter(c=>c.kind==='Removed').length};
 }
 root.HQApprovals=Object.freeze({compare});
})(globalThis);
