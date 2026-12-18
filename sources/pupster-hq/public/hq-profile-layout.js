/* Shared, DOM-free layout rules. A profile is three independently ordered columns. */
(function(root){'use strict';
 const defaults=[{id:'colleagues',column:0,span:1},{id:'comments',column:0,span:1},{id:'projects',column:0,span:1},{id:'flashbox',column:1,span:1},{id:'qualifications',column:1,span:1},{id:'about',column:1,span:1},{id:'whiteboard',column:2,span:1},{id:'photos',column:2,span:1}];
 const column=n=>Math.max(0,Math.min(2,Number.isFinite(Number(n))?Math.trunc(Number(n)):0));
 const copy=layout=>layout.map(x=>({id:x.id,column:column(x.column),span:1}));
 function normalise(stored,ids=defaults.map(x=>x.id)){
  const valid=new Set(ids),seen=new Set(),out=[];
  for(const item of Array.isArray(stored)?stored:[]){if(!item||!valid.has(item.id)||seen.has(item.id))continue;seen.add(item.id);out.push({id:item.id,column:column(item.column),span:1});}
  for(const id of ids){if(seen.has(id))continue;const base=defaults.find(x=>x.id===id);const counts=[0,1,2].map(c=>out.filter(x=>x.column===c).length);out.push({id,column:base?base.column:counts.indexOf(Math.min(...counts)),span:1});}
  return out;
 }
 function move(layout,id,toColumn,targetId='',after=false){
  const out=copy(layout),from=out.findIndex(x=>x.id===id);if(from<0)return out;
  const item=out.splice(from,1)[0];item.column=column(toColumn);
  const target=out.findIndex(x=>x.id===targetId&&x.column===item.column);
  if(target>=0)out.splice(target+(after?1:0),0,item);
  else{const indices=out.map((x,i)=>x.column===item.column?i:-1).filter(i=>i>=0);const at=indices.length?(after?indices.at(-1)+1:indices[0]):out.length;out.splice(at,0,item);}
  return out;
 }
 function swap(layout,id,targetId){const out=copy(layout),a=out.findIndex(x=>x.id===id),b=out.findIndex(x=>x.id===targetId);if(a<0||b<0||a===b)return out;const first=out[a],second=out[b];out[a]={...second,column:first.column};out[b]={...first,column:second.column};return out;}
 function step(layout,id,direction){const item=layout.find(x=>x.id===id);if(!item)return copy(layout);const peers=layout.filter(x=>x.column===item.column),index=peers.findIndex(x=>x.id===id);
  if(direction==='up'||direction==='down'){const target=peers[index+(direction==='up'?-1:1)];return target?swap(layout,id,target.id):copy(layout);}
  const destination=item.column+(direction==='left'?-1:1);if(destination<0||destination>2)return copy(layout);const target=layout.filter(x=>x.column===destination)[index];return move(layout,id,destination,target?.id||'',!target);
 }
 root.HQProfileLayout={defaults,normalise,move,swap,step};
})(typeof window==='object'?window:globalThis);
