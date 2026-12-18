// HTTPS transport works in both the launcher and the hosted Worker. Secrets stay server-side.
export function validEmail(value){const s=String(value||'').trim().toLowerCase();return s.length<=200&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(s)?s:null;}
export const mailEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function mailCrypt(secret,value,decrypt=false){
 if(!secret||secret.length<32)throw new Error('Mail encryption is not configured.');
 const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)),{name:'AES-GCM'},false,['encrypt','decrypt']);
 if(decrypt){const [iv,data]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(atob(iv),x=>x.charCodeAt(0))},key,Uint8Array.from(atob(data),x=>x.charCodeAt(0))));}
 const iv=crypto.getRandomValues(new Uint8Array(12)),data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(value)));
 return btoa(String.fromCharCode(...iv))+'.'+btoa(String.fromCharCode(...data));
}
export async function deliverMail(config,key,payload,idempotency,transport=fetch){
 const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':idempotency},body:JSON.stringify({from:config.senderName+' <'+config.senderEmail+'>',reply_to:config.replyTo||config.senderEmail,...payload}),signal:AbortSignal.timeout(15000)});
 let result;try{result=await response.json();}catch{throw new Error('The email service returned an unreadable response.');}
 if(!response.ok||!result.id)throw new Error(response.status===401||response.status===403?'Email service rejected the connection. Check the API key and verified sender.':response.status===429?'Email service limit reached. Try again later.':'Email was not accepted by the service. Check your sender configuration.');
 return result.id;
}
export function invoiceEmail(invoice,team,config){
 const e=mailEscape,fmt=n=>new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD'}).format(Number(n)||0);
 const lines=invoice.lineItems||[{description:invoice.description||'Invoice',quantity:1,unitPrice:invoice.amount,taxRate:0}];
 const table=lines.map(l=>'<tr><td style="padding:10px;border-bottom:1px solid #ddd">'+e(l.description)+'</td><td>'+e(l.quantity)+'</td><td>'+fmt(l.unitPrice)+'</td><td>'+e(l.taxRate||0)+'%</td></tr>').join('');
 const text=[team.name,'Invoice '+invoice.number,'Bill to: '+invoice.client,invoice.billingAddress||'','Issued: '+invoice.issueDate,'Due: '+invoice.dueDate,...lines.map(l=>l.description+' | '+l.quantity+' x '+fmt(l.unitPrice)+' | GST '+(l.taxRate||0)+'%'),'Subtotal: '+fmt(invoice.subtotal),'Discount before GST: '+fmt(invoice.discount),'GST: '+fmt(invoice.tax),'Total (NZD): '+fmt(invoice.amount),'Paid: '+fmt(invoice.paidAmount),'Balance due: '+fmt(invoice.balance),invoice.paymentTerms||'',invoice.notes||''].filter(Boolean).join('\n');
 const html='<div style="font:15px Arial,sans-serif;max-width:720px;margin:auto;color:#20251e"><h2 style="background:#20251e;color:#fff;padding:24px">Pupster | '+e(team.name)+'</h2><h1>Invoice '+e(invoice.number)+'</h1><p><strong>'+e(invoice.client)+'</strong><br>'+e(invoice.billingAddress||'')+'</p><p>Issued '+e(invoice.issueDate)+' · Due '+e(invoice.dueDate)+'</p><table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>GST</th></tr></thead><tbody>'+table+'</tbody></table><p>Subtotal '+fmt(invoice.subtotal)+'<br>Discount before GST '+fmt(invoice.discount)+'<br>GST '+fmt(invoice.tax)+'<br><strong>Total '+fmt(invoice.amount)+' NZD</strong><br>Paid '+fmt(invoice.paidAmount)+'</p><h2>Balance due '+fmt(invoice.balance)+'</h2><p>'+e(invoice.paymentTerms||'')+'</p><p style="white-space:pre-wrap">'+e(invoice.notes||'')+'</p><p>Questions? Reply to '+e(config.replyTo||config.senderEmail)+'.</p></div>';
 return {to:[invoice.email],subject:'Invoice '+invoice.number+' from '+team.name,text,html};
}
