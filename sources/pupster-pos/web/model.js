/* Pupster POS data model. Money is stored as integer cents. No sample catalogue. */
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.PupsterPOS = model;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const copy = value => JSON.parse(JSON.stringify(value));
  const id = () => globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const fail = message => { throw new Error(message); };
  const integer = (v, min, max, label) => {
    if (!Number.isSafeInteger(v) || v < min || v > max) fail('Invalid ' + label + '.');
    return v;
  };
  function text(value, max, label, required = false) {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('Check ' + label + '.');
    return value.trim();
  }
  function cents(value) {
    const s = String(value).trim();
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) fail('Enter a positive price with up to two decimal places.');
    const parts = s.split('.');
    return integer(Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2, '0')), 0, 999999999, 'price');
  }
  function create() {
    return {schema: 1, revision: 0, nextReceipt: 1,
      settings: {businessName: '', address: '', taxNumber: '', currency: 'NZD', taxName: 'GST', taxBasisPoints: 1500, tables: 0},
      products: [], tickets: [], sales: []};
  }
  function unique(list, label) {
    const ids = new Set();
    list.forEach(item => { text(item.id, 100, label + ' ID', true); if (ids.has(item.id)) fail('Duplicate ' + label + ' ID.'); ids.add(item.id); });
  }
  function checkLine(line) {
    text(line.id, 100, 'line ID', true); text(line.productId, 100, 'product ID', true);
    text(line.name, 120, 'line name', true); text(line.sku, 80, 'SKU');
    text(line.option, 120, 'option'); text(line.note, 500, 'item note');
    integer(line.priceCents, 0, 999999999, 'line price'); integer(line.qty, 1, 9999, 'quantity');
  }
  function checkTicket(t) {
    text(t.id, 100, 'ticket ID', true); text(t.label, 120, 'ticket label'); text(t.note, 1000, 'ticket note');
    text(t.createdAt, 50, 'ticket date', true);
    if (!['Sale', 'Dine In', 'Takeaway', 'Delivery'].includes(t.type)) fail('Invalid order type.');
    integer(t.table, 0, 100, 'table'); integer(t.discountBasisPoints, 0, 10000, 'discount');
    integer(t.taxBasisPoints, 0, 10000, 'tax rate');
    if (!['Draft', 'Held', 'Confirmed'].includes(t.status)) fail('Invalid ticket status.');
    if (!Array.isArray(t.lines) || t.lines.length > 500) fail('Invalid ticket items.');
    unique(t.lines, 'line'); t.lines.forEach(checkLine); totals(t);
  }
  function validate(input) {
    if (!input || input.schema !== 1) fail('This is not a supported Pupster POS backup.');
    integer(input.revision, 0, Number.MAX_SAFE_INTEGER, 'revision'); integer(input.nextReceipt, 1, 999999999, 'receipt number');
    const s = input.settings;
    if (!s || typeof s !== 'object') fail('Missing business settings.');
    text(s.businessName, 120, 'business name'); text(s.address, 500, 'business address'); text(s.taxNumber, 80, 'tax number'); text(s.taxName, 20, 'tax label');
    if (!['NZD', 'AUD', 'USD', 'GBP', 'EUR', 'CAD'].includes(s.currency)) fail('Unsupported currency.');
    integer(s.taxBasisPoints, 0, 10000, 'tax rate'); integer(s.tables, 0, 100, 'table count');
    for (const [key, max] of [['products', 10000], ['tickets', 1000], ['sales', 100000]]) {
      if (!Array.isArray(input[key]) || input[key].length > max) fail('Invalid ' + key + '.');
      unique(input[key], key);
    }
    const skus = new Set();
    input.products.forEach(p => {
      text(p.name, 120, 'product name', true); text(p.category, 80, 'category'); text(p.sku, 80, 'SKU');
      integer(p.priceCents, 0, 999999999, 'product price');
      if (p.sku) { const key = p.sku.toLowerCase(); if (skus.has(key)) fail('Each SKU or barcode must be unique.'); skus.add(key); }
      if (!Array.isArray(p.options) || p.options.length > 40) fail('Invalid product options.');
      const options = new Set();
      p.options.forEach(o => {text(o.name, 120, 'option name', true); integer(o.addCents, 0, 999999999 - p.priceCents, 'option price');
        if (options.has(o.name.toLowerCase())) fail('Option names must be unique.'); options.add(o.name.toLowerCase());});
    });
    input.tickets.forEach(checkTicket);
    input.sales.forEach(sale => {
      checkTicket(sale.ticket); text(sale.paidAt, 50, 'sale date', true);
      integer(sale.receipt, 1, 999999999, 'receipt number');
      if (!['Cash', 'External card'].includes(sale.method)) fail('Invalid payment method.');
      integer(sale.totalCents, 0, Number.MAX_SAFE_INTEGER, 'sale total'); integer(sale.tenderCents, sale.totalCents, Number.MAX_SAFE_INTEGER, 'cash received');
      integer(sale.changeCents, 0, Number.MAX_SAFE_INTEGER, 'change');
      if (sale.totalCents !== totals(sale.ticket).total || sale.changeCents !== sale.tenderCents - sale.totalCents) fail('Sale totals do not match.');
      text(sale.reference, 120, 'payment reference'); text(sale.businessName, 120, 'business name'); text(sale.address, 500, 'address');
      text(sale.taxNumber, 80, 'tax number'); text(sale.taxName, 20, 'tax label');
      if (!['NZD', 'AUD', 'USD', 'GBP', 'EUR', 'CAD'].includes(sale.currency)) fail('Invalid sale currency.');
    });
    const receipts = input.sales.map(s => s.receipt);
    if (new Set(receipts).size !== receipts.length || receipts.some(n => n >= input.nextReceipt)) fail('Receipt numbers do not match.');
    return copy(input);
  }
  function totals(ticket) {
    const subtotal = ticket.lines.reduce((sum, line) => sum + line.priceCents * line.qty, 0);
    integer(subtotal, 0, 10000000000, 'ticket total');
    const discount = Math.round(subtotal * ticket.discountBasisPoints / 10000);
    const total = subtotal - discount;
    const tax = Math.round(total * ticket.taxBasisPoints / (10000 + ticket.taxBasisPoints));
    return {subtotal, discount, total, tax};
  }
  function product(state, data, productId) {
    const p = {id: productId || id(), name: text(data.name, 120, 'product name', true), category: text(data.category || '', 80, 'category'),
      sku: text(data.sku || '', 80, 'SKU'), priceCents: cents(data.price), options: data.options || []};
    const next = copy(state), existing = next.products.findIndex(x => x.id === p.id);
    if (productId && existing < 0) fail('This product no longer exists.');
    if (existing >= 0) next.products[existing] = p; else next.products.push(p);
    return validate(next);
  }
  function removeProduct(state, productId) {
    const next = copy(state); next.products = next.products.filter(p => p.id !== productId); return next;
  }
  function newTicket(state, type = 'Sale', table = 0) {
    const next = copy(state);
    next.tickets = next.tickets.filter(ticket => ticket.lines.length);
    const ticket = {id: id(), createdAt: new Date().toISOString(), label: '', type, table, note: '', status: 'Draft', discountBasisPoints: 0,
      taxBasisPoints: state.settings.taxBasisPoints, lines: []};
    next.tickets.push(ticket); return {state: validate(next), ticketId: ticket.id};
  }
  function addLine(state, ticketId, productId, optionName = '', note = '') {
    const next = copy(state), t = next.tickets.find(t => t.id === ticketId), p = next.products.find(p => p.id === productId);
    if (!t || !p) fail('Choose a product and an open ticket.');
    const option = optionName ? p.options.find(o => o.name === optionName) : null;
    if (optionName && !option) fail('This product option no longer exists.');
    const line = t.lines.find(l => l.productId === p.id && l.option === optionName && l.note === note && l.priceCents === p.priceCents + (option ? option.addCents : 0));
    if (line) line.qty += 1;
    else t.lines.push({id: id(), productId: p.id, name: p.name, sku: p.sku, priceCents: p.priceCents + (option ? option.addCents : 0), qty: 1, option: optionName, note});
    t.status = 'Draft'; return validate(next);
  }
  function updateTicket(state, ticketId, edit) {
    const next = copy(state), t = next.tickets.find(t => t.id === ticketId);
    if (!t) fail('This ticket is no longer open.');
    edit(t); return validate(next);
  }
  function pay(state, ticketId, method, tender, reference = '') {
    const next = copy(state), t = next.tickets.find(t => t.id === ticketId);
    if (!t || !t.lines.length) fail('Add a product before taking payment.');
    if (!['Cash', 'External card'].includes(method)) fail('Choose a payment method.');
    const total = totals(t).total;
    const received = method === 'Cash' ? cents(tender) : total;
    if (received < total) fail('Cash received is less than the total.');
    const s = next.settings;
    const sale = {id: id(), receipt: next.nextReceipt++, paidAt: new Date().toISOString(), ticket: copy(t), method,
      totalCents: total, tenderCents: received, changeCents: received - total, reference: text(reference, 120, 'payment reference'),
      businessName: s.businessName, address: s.address, taxNumber: s.taxNumber, taxName: s.taxName, currency: s.currency};
    next.sales.push(sale); next.tickets = next.tickets.filter(t => t.id !== ticketId);
    return {state: validate(next), sale};
  }
  function exportProducts(state) {
    const rows = [['name', 'category', 'sku', 'price'], ...state.products.map(p => [p.name, p.category, p.sku, (p.priceCents / 100).toFixed(2)])];
    return rows.map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  }
  function parseCSV(input) {
    if (input.length > 2000000) fail('The CSV is too large. Import fewer than 10,000 products at once.');
    const rows = []; let row = [], field = '', quoted = false, afterQuote = false;
    input = input.replace(/^\uFEFF/, '');
    for (let i = 0; i < input.length; i++) {
      const c = input[i];
      if (quoted) {if (c === '"' && input[i + 1] === '"') {field += '"'; i++;} else if (c === '"') {quoted = false; afterQuote = true;} else field += c;}
      else if (c === '"' && !field && !afterQuote) quoted = true;
      else if (c === ',' || c === '\n' || c === '\r') {
        row.push(field); field = ''; afterQuote = false;
        if (c !== ',') {if (row.some(v => v.trim())) rows.push(row); row = []; if (c === '\r' && input[i + 1] === '\n') i++;}
      } else {if (afterQuote && c.trim()) fail('Invalid CSV quoting.'); field += c;}
    }
    if (quoted) fail('The CSV has an unclosed quote.');
    row.push(field); if (row.some(v => v.trim())) rows.push(row);
    return rows;
  }
  function importProducts(state, csv) {
    const rows = parseCSV(csv), header = (rows.shift() || []).map(v => v.trim().toLowerCase());
    if (!header.includes('name') || !header.includes('price')) fail('CSV needs name and price columns. Optional columns: category, sku.');
    let next = copy(state);
    for (const [i, row] of rows.entries()) {
      const get = key => row[header.indexOf(key)] || '';
      const sku = get('sku').trim();
      try {
        const p = {id: id(), name: text(get('name'), 120, 'product name', true), category: text(get('category'), 80, 'category'), sku: text(sku, 80, 'SKU'), priceCents: cents(get('price')), options: []};
        // A matching SKU updates its product. Products without a SKU are appended.
        const existing = sku ? next.products.find(x => x.sku.toLowerCase() === sku.toLowerCase()) : null;
        if (existing) {p.id = existing.id; p.options = existing.options; next.products[next.products.indexOf(existing)] = p;} else next.products.push(p);
      } catch (e) {fail('CSV row ' + (i + 2) + ': ' + e.message);}
    }
    return {state: validate(next), count: rows.length};
  }
  return {create, validate, cents, totals, product, removeProduct, newTicket, addLine, updateTicket, pay, exportProducts, importProducts, copy, id};
});
