/* Shared accounting calculations, used by both the server and the retained UI. */
(function(root){'use strict';
 const cents=n=>Math.round((Number(n)||0)*100+1e-8),money=n=>cents(n)/100;
 const received=p=>/^received$/i.test(p.status||'Received');
 const live=i=>!/^draft$|^cancelled$|^canceled$/i.test(i.status||'Sent');
 function totals(lines,discount=0){
  const bases=lines.map(l=>cents(Number(l.quantity)*Number(l.unitPrice))),subtotal=bases.reduce((a,b)=>a+b,0),deduction=Math.min(subtotal,Math.max(0,cents(discount)));
  const allocations=bases.map(b=>subtotal?Math.floor(deduction*b/subtotal):0);let left=deduction-allocations.reduce((a,b)=>a+b,0);
  const order=bases.map((b,i)=>({i,remainder:subtotal?deduction*b/subtotal-allocations[i]:0})).sort((a,b)=>b.remainder-a.remainder);
  for(let i=0;i<left;i++)allocations[order[i].i]++;
  const tax=bases.reduce((sum,b,i)=>sum+Math.round((b-allocations[i])*Number(lines[i].taxRate||0)/100),0);
  return {subtotal:subtotal/100,discount:deduction/100,tax:tax/100,amount:(subtotal-deduction+tax)/100};
 }
 function linked(invoice,payments){return money(payments.filter(p=>p.invoiceId===invoice.id&&received(p)).reduce((s,p)=>s+Number(p.amount||0),0));}
 function invoice(row,payments=[]){
  const t=Array.isArray(row.lineItems)&&row.lineItems.length?totals(row.lineItems,row.discount):{subtotal:money(row.amount),discount:0,tax:0,amount:money(row.amount)};
  const applied=linked(row,payments),manual=money(row.manualPaidAmount!==undefined?row.manualPaidAmount:Math.max(0,Number(row.paidAmount||(/^paid$/i.test(row.status||'')?t.amount:0))-applied));
  const paid=money(manual+applied),cancelled=/^cancelled$|^canceled$/i.test(row.status||'');let status=row.status||'Draft';
  if(!cancelled&&paid>0)status=paid>=t.amount?'Paid':'Part paid';else if(/^paid$|^part paid$/i.test(status))status='Sent';
  return {...row,...t,manualPaidAmount:manual,paidAmount:paid,balance:cancelled?0:money(Math.max(0,t.amount-paid)),status};
 }
 function summary(invoices,payments,wages,hours){
  const inv=invoices.map(i=>invoice(i,payments)),pay=payments.filter(received);
  return {invoices:inv.length,invoiceTotal:money(inv.filter(live).reduce((s,i)=>s+i.amount,0)),paidInvoices:inv.filter(i=>live(i)&&i.amount>0&&i.balance===0).length,outstanding:money(inv.filter(live).reduce((s,i)=>s+i.balance,0)),payments:payments.length,received:money(pay.reduce((s,p)=>s+Number(p.amount||0),0)+inv.reduce((s,i)=>s+i.manualPaidAmount,0)),wageRecords:wages.length,wages:money(wages.reduce((s,w)=>s+Number(w.amount||0),0)),wagesOwing:money(wages.filter(w=>!/^paid$|^cancelled$/i.test(w.status||'Owing')).reduce((s,w)=>s+Number(w.amount||0),0)),payrollHours:money(hours.filter(h=>h.hrRecordId).reduce((s,h)=>s+Number(h.hours||0),0)),staffHourRecords:hours.length,staffHours:money(hours.filter(h=>!h.hrRecordId&&!/^pending$|^rejected$/i.test(h.status||'Approved')).reduce((s,h)=>s+Number(h.hours||0),0))};
 }
 root.PupsterAccounting=Object.freeze({cents,money,received,live,totals,linked,invoice,summary});
})(globalThis);
