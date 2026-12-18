/* Pupster POS cashier workflow, adapted from the supplied modular POS front end. */
(function () {
  'use strict';
  const M = window.PupsterPOS;
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const cloneCart = items => items.map(item => ({...item}));
  let state = null, activeId = '', page = 'sale', query = '', category = '', saving = false, formSubmit = null, lastFocus = null, toastTimer;
  let lastPrinted = '', loaded = false;
  const native = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.pupster);
  const pending = new Map();
  window.PupsterNativeReply = function (reply) {
    const task = pending.get(reply.id); if (!task) return;
    pending.delete(reply.id); clearTimeout(task.timer);
    if (reply.error) task.reject(new Error(reply.error)); else task.resolve(reply.value);
  };
  function request(action, payload) {
    return new Promise((resolve, reject) => {
      const id = M.id(), timer = ['export', 'print'].includes(action) ? null : setTimeout(() => {pending.delete(id); if (action === 'write') loaded = false; reject(new Error('The app did not finish the request. Reopen Pupster POS to check the latest saved data.'));}, 20000);
      pending.set(id, {resolve, reject, timer});
      try {window.webkit.messageHandlers.pupster.postMessage({id, action, payload});}
      catch (e) {clearTimeout(timer); pending.delete(id); reject(e);}
    });
  }
  async function readData() {
    const raw = native ? await request('read', null) : localStorage.getItem('pupster-pos-v1');
    return raw == null || raw === '' ? M.create() : M.validate(typeof raw === 'string' ? JSON.parse(raw) : raw);
  }
  async function commit(next) {
    if (!loaded || saving) throw new Error('Wait for the current save to finish.');
    next = M.validate(next); next.revision = state.revision + 1;
    saving = true; document.body.classList.add('busy'); $('#save-status').textContent = 'Saving…';
    try {
      if (native) await request('write', next);
      else {
        const current = localStorage.getItem('pupster-pos-v1');
        if (current && JSON.parse(current).revision !== state.revision) throw new Error('Your data changed in another window. Reload Pupster POS before saving.');
        if (current) localStorage.setItem('pupster-pos-previous-v1', current);
        localStorage.setItem('pupster-pos-v1', JSON.stringify(next));
      }
      state = next; render();
    } finally {saving = false; document.body.classList.remove('busy'); $('#save-status').textContent = loaded ? (native ? 'Saved on this computer' : 'Saved in this browser') : 'Data not opened';}
  }
  const money = (n, currency) => new Intl.NumberFormat('en-NZ', {style: 'currency', currency: currency || state.settings.currency}).format(n / 100);
  const when = value => new Date(value).toLocaleString('en-NZ', {dateStyle: 'medium', timeStyle: 'short'});
  const current = () => state.tickets.find(t => t.id === activeId);
  const shortId = t => t.label || (t.table ? 'Table ' + t.table : 'Ticket ' + t.id.slice(-5).toUpperCase());
  function toast(message, error = false) {
    const box = $('#toast'); box.textContent = message; box.classList.toggle('error', error); box.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => {box.hidden = true;}, 5000);
  }
  function error(e) {
    const message = e && e.message ? e.message : 'That action could not be completed.';
    if (!$('#modal').hidden) {$('#form-error').textContent = message; $('#form-error').hidden = false;}
    else toast(message, true);
  }
  function openModal(title, html, onSubmit = null) {
    if ($('#modal').hidden) lastFocus = document.activeElement;
    $('#modal-title').textContent = title; $('#modal-body').innerHTML = html;
    $('#form-error').hidden = true; $('#modal').hidden = false; formSubmit = onSubmit;
    setTimeout(() => {const focus = $('#modal-body input:not([type=checkbox]), #modal-body select, #modal-body textarea, #modal-body button'); if (focus) focus.focus();}, 0);
  }
  function closeModal() {
    if (saving) return;
    $('#modal').hidden = true; $('#modal-body').innerHTML = ''; formSubmit = null;
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  }
  function empty(title, message, button = '', action = '') {
    return `<div class="empty-state"><div class="empty-symbol" aria-hidden="true">▤</div><h2>${esc(title)}</h2><p>${esc(message)}</p>${button ? `<button class="primary" data-action="${action}">${esc(button)}</button>` : ''}</div>`;
  }
  function render() {
    if (!state) return;
    const titles = {sale: 'New sale', products: 'Products', tickets: 'Open tickets', sales: 'Sales history', settings: 'Settings'};
    $('#page-title').textContent = titles[page]; $('#business-name').textContent = state.settings.businessName || 'Your point of sale';
    $('#catalog-summary').textContent = state.products.length + (state.products.length === 1 ? ' product' : ' products');
    $('#ticket-badge').textContent = state.tickets.filter(t => t.lines.length).length;
    document.querySelectorAll('[data-page]').forEach(el => el.classList.toggle('active', el.dataset.page === page));
    if (page === 'sale') renderSale();
    if (page === 'products') renderProducts();
    if (page === 'tickets') renderTickets();
    if (page === 'sales') renderSales();
    if (page === 'settings') renderSettings();
  }
  function renderSale() {
    const categories = [...new Set(state.products.map(p => p.category).filter(Boolean))].sort();
    if (category && !categories.includes(category)) category = '';
    $('#main').innerHTML = `<div class="sale-layout"><section class="catalog-panel" aria-label="Product catalogue"><div class="search-row"><input id="search" aria-label="Search products or scan a barcode" placeholder="Search products or scan a barcode…" value="${esc(query)}"><button data-page="products">Manage</button></div><div class="categorybar" aria-label="Categories"><button class="${!category ? 'active' : ''}" data-category="">All products</button>${categories.map(c => `<button data-category="${esc(c)}" class="${category === c ? 'active' : ''}">${esc(c)}</button>`).join('')}</div><div class="catalog-grid" id="catalog-grid"></div></section><section class="ticket panel" id="ticket-panel" aria-label="Current ticket"></section></div>`;
    updateProductGrid(); renderCart();
  }
  function matches(p) {
    return (!category || p.category === category) && (!query || [p.name, p.category, p.sku].some(v => v.toLowerCase().includes(query.toLowerCase())));
  }
  function updateProductGrid() {
    if (!state.products.length) {
      $('#catalog-grid').innerHTML = empty('Make it your own', 'Start by adding your first product. Your catalogue is empty and ready for your business.', '+ Add your first product', 'add-product'); return;
    }
    const products = state.products.filter(matches);
    $('#catalog-grid').innerHTML = products.length ? products.map(p => `<button class="product-card" data-action="choose-product" data-id="${esc(p.id)}"><small>${esc(p.category || 'Product')}</small><strong>${esc(p.name)}</strong><span class="price">${money(p.priceCents)}${p.options.length ? '<span class="option-marker">+ options</span>' : ''}</span></button>`).join('') : empty('No products found', 'Try another name, category or SKU.');
  }
  function renderCart() {
    const t = current(), lines = t ? t.lines : [], total = t ? M.totals(t) : {subtotal: 0, discount: 0, total: 0, tax: 0};
    const tableOptions = Array.from({length: Math.max(state.settings.tables, t ? t.table : 0)}, (_, i) => `<option value="${i + 1}" ${t && t.table === i + 1 ? 'selected' : ''}>Table ${i + 1}</option>`).join('');
    $('#ticket-panel').innerHTML = `<div class="panel-head"><div><h3>Current ticket</h3><small>${t ? esc(shortId(t)) + ' · ' + esc(t.status) : 'Ready for a new sale'}</small></div><button class="link" data-action="new-ticket">New</button></div><div class="ticket-meta"><select id="order-type" aria-label="Order type">${['Sale', 'Dine In', 'Takeaway', 'Delivery'].map(type => `<option ${t && t.type === type ? 'selected' : ''}>${type}</option>`).join('')}</select>${tableOptions ? `<select id="order-table" aria-label="Table"><option value="0">No table</option>${tableOptions}</select>` : ''}<button data-action="ticket-details">Details</button></div><div class="cart-scroll"><div class="cart-list">${lines.length ? lines.map(line => `<div class="cart-row"><div><strong>${esc(line.name)}</strong>${line.option || line.note ? `<small>${esc([line.option, line.note].filter(Boolean).join(' · '))}</small>` : ''}<small>${money(line.priceCents)} each</small></div><span class="cart-price">${money(line.priceCents * line.qty)}</span><div class="cart-controls"><button data-action="qty-down" data-id="${esc(line.id)}" aria-label="Decrease ${esc(line.name)}">−</button><span>${line.qty}</span><button data-action="qty-up" data-id="${esc(line.id)}" aria-label="Increase ${esc(line.name)}">+</button><button class="link" data-action="line-note" data-id="${esc(line.id)}">Note</button><button class="remove" data-action="remove-line" data-id="${esc(line.id)}">Remove</button></div></div>`).join('') : '<div class="empty-ticket"><b>Your ticket is empty</b>Select a product to start a sale.<br>Your changes save automatically.</div>'}</div></div>${t && t.note ? `<div class="ticket-note">${esc(t.note)}</div>` : ''}<div class="totals"><div class="total-row"><span>Subtotal</span><span>${money(total.subtotal)}</span></div>${total.discount ? `<div class="total-row"><span>Discount (${(t.discountBasisPoints / 100).toFixed(2)}%)</span><span>−${money(total.discount)}</span></div>` : ''}<div class="total-row tax"><span>${t && t.taxBasisPoints ? esc(state.settings.taxName || 'Tax') + ' included (' + (t.taxBasisPoints / 100) + '%)' : 'Tax not applied'}</span><span>${money(total.tax)}</span></div><div class="total-row grand"><span>Total</span><span>${money(total.total)}</span></div></div><div class="ticket-actions"><button data-action="hold-ticket" ${!lines.length ? 'disabled' : ''}>Hold</button><button data-action="confirm-ticket" ${!lines.length ? 'disabled' : ''}>Confirm</button><button class="primary pay" data-action="checkout" ${!lines.length ? 'disabled' : ''}>Take payment</button></div>`;
  }
  async function addProductToTicket(productId, option = '', note = '') {
    let next = state, ticketId = activeId;
    if (!current()) {const created = M.newTicket(next); next = created.state; ticketId = created.ticketId;}
    next = M.addLine(next, ticketId, productId, option, note);
    await commit(next); activeId = ticketId; renderCart();
  }
  function chooseProduct(productId) {
    const p = state.products.find(p => p.id === productId); if (!p) return;
    if (!p.options.length) return addProductToTicket(productId);
    openModal(p.name, `<form id="product-option-form"><div class="field"><label for="option">Choose an option</label><select id="option" name="option"><option value="">Standard · ${money(p.priceCents)}</option>${p.options.map(o => `<option value="${esc(o.name)}">${esc(o.name)} · ${money(p.priceCents + o.addCents)}</option>`).join('')}</select></div><div class="field"><label for="item-note">Item note</label><input id="item-note" name="note" maxlength="500" placeholder="Optional instructions"></div><div class="button-row"><button type="button" data-action="close-modal">Cancel</button><button class="primary">Add to ticket</button></div></form>`, async form => {const data = new FormData(form); await addProductToTicket(productId, data.get('option'), data.get('note').trim()); closeModal();});
  }
  function renderProducts() {
    $('#main').innerHTML = `<div class="page-tools"><input id="manage-search" aria-label="Find a product" placeholder="Find a product by name, category or SKU…" value="${esc(query)}"><button data-action="import-csv">Import CSV</button><button data-action="export-csv">Export CSV</button></div><div id="product-table"></div>`;
    updateProductTable();
  }
  function updateProductTable() {
    const products = state.products.filter(p => !query || [p.name, p.category, p.sku].some(v => v.toLowerCase().includes(query.toLowerCase())));
    $('#product-table').innerHTML = !state.products.length ? empty('Your products belong here', 'Add products one at a time or import a CSV with name, category, sku and price columns.', '+ Add product', 'add-product') : !products.length ? empty('No products found', 'Try a different search.') : `<div class="panel table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>SKU / barcode</th><th class="align-right">Price</th><th></th></tr></thead><tbody>${products.map(p => `<tr><td class="name">${esc(p.name)}${p.options.length ? '<small> · ' + p.options.length + ' options</small>' : ''}</td><td>${esc(p.category || '—')}</td><td>${esc(p.sku || '—')}</td><td class="align-right">${money(p.priceCents)}</td><td class="align-right"><button class="link" data-action="edit-product" data-id="${esc(p.id)}">Edit</button></td></tr>`).join('')}</tbody></table></div><p class="help">Editing a product changes future sales. Existing tickets and receipts keep their original prices.</p>`;
  }
  function productEditor(productId) {
    const p = productId ? state.products.find(p => p.id === productId) : null;
    const categories = [...new Set(state.products.map(p => p.category).filter(Boolean))];
    openModal(p ? 'Edit product' : 'Add product', `<form id="product-form"><div class="form-grid"><div class="full"><label for="product-name">Product name</label><input id="product-name" name="name" required maxlength="120" value="${esc(p ? p.name : '')}" autocomplete="off"></div><div><label for="product-price">Price (${esc(state.settings.currency)})</label><input id="product-price" name="price" required type="number" min="0" max="9999999.99" step="0.01" value="${p ? (p.priceCents / 100).toFixed(2) : ''}" placeholder="0.00"><span class="help">Includes tax at your configured rate.</span></div><div><label for="product-category">Category</label><input id="product-category" name="category" maxlength="80" list="category-list" value="${esc(p ? p.category : '')}" placeholder="Choose or create a category"><datalist id="category-list">${categories.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div><div class="full"><label for="product-sku">SKU / barcode</label><input id="product-sku" name="sku" maxlength="80" value="${esc(p ? p.sku : '')}" placeholder="Optional unique code"></div><div class="full"><label for="product-options">Options</label><textarea id="product-options" name="options" rows="3" placeholder="Option name | additional price">${esc(p ? p.options.map(o => o.name + ' | ' + (o.addCents / 100).toFixed(2)).join('\n') : '')}</textarea><span class="help">Optional. One choice per line: option name | additional price. Use 0.00 for no extra charge.</span></div></div><div class="button-row">${p ? `<button type="button" class="danger push-left" data-action="delete-product" data-id="${esc(p.id)}">Delete product</button>` : ''}<button type="button" data-action="close-modal">Cancel</button><button class="primary">Save product</button></div></form>`, async form => {
      const data = new FormData(form), options = String(data.get('options')).split('\n').filter(line => line.trim()).map(line => {
        const parts = line.split('|'); if (parts.length > 2 || !parts[0].trim()) throw new Error('Enter each option as: name | additional price.');
        return {name: parts[0].trim(), addCents: M.cents(parts[1] == null ? '0' : parts[1].trim())};
      });
      await commit(M.product(state, {name: data.get('name'), price: data.get('price'), category: data.get('category'), sku: data.get('sku'), options}, productId));
      closeModal(); toast(p ? 'Product updated.' : 'Product added.');
    });
  }
  function deleteProduct(productId) {
    const p = state.products.find(p => p.id === productId); if (!p) return;
    openModal('Delete product?', `<p>Remove <strong>${esc(p.name)}</strong> from your catalogue? Existing tickets and sales history will keep this item.</p><div class="button-row"><button data-action="edit-product" data-id="${esc(p.id)}">Go back</button><button class="danger" data-action="confirm-delete-product" data-id="${esc(p.id)}">Delete product</button></div>`);
  }
  function ticketDetails() {
    const t = current();
    if (!t) return toast('Add a product to start a ticket.');
    openModal('Ticket details', `<form id="ticket-details-form"><div class="field"><label for="ticket-label">Customer / ticket name</label><input id="ticket-label" name="label" maxlength="120" value="${esc(t.label)}" placeholder="Optional name or reference"></div><div class="field"><label for="ticket-note">Order / delivery notes</label><textarea id="ticket-note" name="note" maxlength="1000">${esc(t.note)}</textarea></div><div class="field"><label for="ticket-discount">Discount (%)</label><input id="ticket-discount" name="discount" type="number" min="0" max="100" step="0.01" required value="${(t.discountBasisPoints / 100).toFixed(2)}"></div><div class="button-row"><button type="button" class="danger push-left" data-action="void-ticket" data-id="${esc(t.id)}">Discard ticket</button><button type="button" data-action="close-modal">Cancel</button><button class="primary">Save details</button></div></form>`, async form => {const data = new FormData(form); await commit(M.updateTicket(state, t.id, x => {x.label = data.get('label').trim(); x.note = data.get('note').trim(); x.discountBasisPoints = M.cents(data.get('discount'));})); closeModal();});
  }
  function renderTickets() {
    const tickets = state.tickets.filter(t => t.lines.length);
    $('#main').innerHTML = tickets.length ? `<div class="page-tools"><p class="muted">Saved orders stay here until paid or discarded.</p><div class="spacer"></div><button class="primary" data-action="new-ticket">+ New sale</button></div><div class="panel table-scroll"><table><thead><tr><th>Ticket</th><th>Type</th><th>Created</th><th>Status</th><th class="align-right">Total</th><th></th></tr></thead><tbody>${tickets.map(t => `<tr><td class="name">${esc(shortId(t))}</td><td>${esc(t.type)}</td><td>${esc(when(t.createdAt))}</td><td><span class="status">${esc(t.status)}</span></td><td class="align-right">${money(M.totals(t).total)}</td><td class="align-right"><button class="link" data-action="open-ticket" data-id="${esc(t.id)}">Open ticket</button></td></tr>`).join('')}</tbody></table></div>` : empty('No open tickets', 'Hold an order or confirm it to return to it later.', 'Start a sale', 'new-ticket');
  }
  async function setOrderField(field, value) {
    const t = current(); if (!t) {renderCart(); return toast('Add a product before changing the order details.');}
    if (field === 'table' && value && state.tickets.some(x => x.id !== t.id && x.table === value && x.lines.length)) throw new Error('That table already has an open ticket. Open it from Open tickets.');
    await commit(M.updateTicket(state, t.id, x => {x[field] = value; if (field === 'table' && value) x.type = 'Dine In';}));
  }
  function checkout() {
    const t = current(); if (!t || !t.lines.length) return;
    const total = M.totals(t).total;
    openModal('Take payment', `<form id="checkout-form"><p class="muted">Amount to pay</p><div class="pay-total">${money(total)}</div><div class="field"><label for="payment-method">Payment method</label><select id="payment-method" name="method"><option>Cash</option><option>External card</option></select></div><div id="cash-fields" class="field"><label for="cash-tender">Cash received (${esc(state.settings.currency)})</label><input id="cash-tender" name="tender" type="number" min="0" step="0.01" value="${(total / 100).toFixed(2)}"><span id="cash-change" class="help">Change: ${money(0)}</span></div><div id="card-fields" hidden><div class="notice">Process the card payment on your separate terminal first. This app records the payment and does not connect to a terminal.</div><div class="field"><label for="card-reference">Terminal reference</label><input id="card-reference" name="reference" maxlength="120" placeholder="Optional approval reference"></div><label class="check"><input id="card-approved" type="checkbox">I have checked that the terminal approved this payment.</label></div><div class="button-row"><button type="button" data-action="close-modal">Cancel</button><button class="success" id="complete-sale">Complete sale</button></div></form>`, async form => {
      const data = new FormData(form), method = data.get('method');
      if (method === 'External card' && !$('#card-approved').checked) throw new Error('Check the approval on your payment terminal first.');
      const result = M.pay(state, t.id, method, data.get('tender'), data.get('reference'));
      await commit(result.state); activeId = ''; render(); showReceipt(result.sale.id); toast('Sale saved.');
    });
  }
  function receiptHTML(sale) {
    const t = sale.ticket, total = M.totals(t), currency = sale.currency;
    return `<div class="receipt-head"><img src="assets/pupster-pos.png" alt="Pupster logo"><h3>${esc(sale.businessName || 'Pupster POS')}</h3>${sale.address ? `<p>${esc(sale.address)}</p>` : ''}${sale.taxNumber ? `<p>${esc(sale.taxName || 'Tax')} number: ${esc(sale.taxNumber)}</p>` : ''}</div><div class="receipt-meta">Receipt #${sale.receipt}<br>${esc(when(sale.paidAt))}<br>${esc(t.type)}${t.label ? ' · ' + esc(t.label) : ''}${t.table ? ' · Table ' + t.table : ''}</div><div class="receipt-lines">${cloneCart(t.lines).map(l => `<div class="receipt-line"><div>${l.qty} × ${esc(l.name)}${l.option || l.note ? `<small>${esc([l.option, l.note].filter(Boolean).join(' · '))}</small>` : ''}</div><span>${money(l.priceCents * l.qty, currency)}</span></div>`).join('')}</div><div class="total-row"><span>Subtotal</span><span>${money(total.subtotal, currency)}</span></div>${total.discount ? `<div class="total-row"><span>Discount</span><span>−${money(total.discount, currency)}</span></div>` : ''}<div class="total-row"><span>${t.taxBasisPoints ? esc(sale.taxName || 'Tax') + ' included (' + t.taxBasisPoints / 100 + '%)' : 'Tax not applied'}</span><span>${money(total.tax, currency)}</span></div><div class="total-row receipt-total"><span>Total ${esc(currency)}</span><span>${money(total.total, currency)}</span></div><div class="receipt-meta">${esc(sale.method)}: ${money(sale.tenderCents, currency)}${sale.method === 'Cash' ? '<br>Change: ' + money(sale.changeCents, currency) : ''}${sale.reference ? '<br>Reference: ' + esc(sale.reference) : ''}</div>`;
  }
  function showReceipt(saleId) {
    const sale = state.sales.find(s => s.id === saleId); if (!sale) return;
    lastPrinted = receiptHTML(sale);
    openModal('Sale complete · Receipt #' + sale.receipt, lastPrinted + `<div class="button-row"><button data-action="close-modal">Close</button><button class="primary" data-action="print">Print receipt</button></div>`);
  }
  async function printHTML() {
    if (!lastPrinted) return;
    if (native) await request('print', lastPrinted);
    else {let host = $('.receipt-print'); if (!host) {host = document.createElement('section'); host.className = 'receipt-print'; document.body.appendChild(host);} host.innerHTML = lastPrinted; window.print();}
  }
  function kitchenHTML(t) {
    return `<div class="receipt-head"><img src="assets/pupster-pos.png" alt="Pupster logo"><h3>Order docket</h3><p>${esc(shortId(t))} · ${esc(t.type)}<br>${esc(when(new Date().toISOString()))}</p></div><div class="receipt-lines">${t.lines.map(l => `<div class="receipt-line"><div><strong>${l.qty} × ${esc(l.name)}</strong><small>${esc([l.option, l.note].filter(Boolean).join(' · '))}</small></div></div>`).join('')}</div>${t.note ? `<p class="notice">${esc(t.note)}</p>` : ''}`;
  }
  function renderSales() {
    const sales = state.sales.slice().reverse(), today = new Date().toDateString();
    const todaySales = sales.filter(s => new Date(s.paidAt).toDateString() === today);
    const totals = new Map(); todaySales.forEach(s => totals.set(s.currency, (totals.get(s.currency) || 0) + s.totalCents));
    $('#main').innerHTML = `<div class="summary-row"><div class="summary-card panel"><small>Today's sales</small><strong>${totals.size ? [...totals.entries()].map(([currency, total]) => money(total, currency)).join(' · ') : money(0)}</strong></div><div class="summary-card panel"><small>Today's transactions</small><strong>${todaySales.length}</strong></div><div class="summary-card panel"><small>Saved receipts</small><strong>${sales.length}</strong></div></div>${sales.length ? `<div class="panel table-scroll"><table><thead><tr><th>Receipt</th><th>Date</th><th>Payment</th><th class="align-right">Total</th><th></th></tr></thead><tbody>${sales.slice(0, 500).map(s => `<tr><td class="name">#${s.receipt}</td><td>${esc(when(s.paidAt))}</td><td>${esc(s.method)}</td><td class="align-right">${money(s.totalCents, s.currency)} ${esc(s.currency)}</td><td class="align-right"><button class="link" data-action="receipt" data-id="${esc(s.id)}">View receipt</button></td></tr>`).join('')}</tbody></table></div><p class="help">Showing the most recent ${Math.min(sales.length, 500)} receipts. Full history is included in your backup.</p>` : empty('Your sales history starts here', 'Completed sales and receipts will appear here.')}`;
  }
  function renderSettings() {
    const s = state.settings;
    $('#main').innerHTML = `<div class="settings-form"><form id="settings-form"><section class="panel settings-section"><h3>Your business</h3><p>Set the details shown on receipts. All fields start blank.</p><div class="form-grid"><div class="full"><label for="business">Business name</label><input id="business" name="businessName" maxlength="120" value="${esc(s.businessName)}"></div><div class="full"><label for="address">Business address</label><textarea id="address" name="address" maxlength="500">${esc(s.address)}</textarea></div><div><label for="currency">Currency</label><select id="currency" name="currency">${['NZD', 'AUD', 'USD', 'GBP', 'EUR', 'CAD'].map(c => `<option ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div><div><label for="tables">Number of tables</label><input id="tables" name="tables" type="number" min="0" max="100" required value="${s.tables}"><span class="help">Use 0 for retail or counter sales.</span></div></div></section><section class="panel settings-section"><h3>Tax included in prices</h3><p>Set the rate for your business. Use 0 if you do not charge tax. Existing tickets keep their original rate.</p><div class="form-grid"><div><label for="tax-name">Tax label</label><input id="tax-name" name="taxName" maxlength="20" value="${esc(s.taxName)}"></div><div><label for="tax-rate">Tax rate (%)</label><input id="tax-rate" name="taxRate" type="number" min="0" max="100" step="0.01" required value="${(s.taxBasisPoints / 100).toFixed(2)}"></div><div class="full"><label for="tax-number">Tax / GST registration number</label><input id="tax-number" name="taxNumber" maxlength="80" value="${esc(s.taxNumber)}"></div></div><div class="button-row"><button class="primary">Save settings</button></div></section></form><section class="panel settings-section"><h3>Backup and restore</h3><p>${native ? 'Products, open tickets and sales are saved in your user account, outside the app. Updating Pupster Suite keeps your data.' : 'This browser edition saves data in this browser profile. Export a backup before moving computers or clearing browser data.'}</p><button data-action="backup">Export backup</button> <button data-action="restore">Restore backup</button>${native ? ' <button data-action="show-data">Show data folder</button>' : ''}</section><section class="panel settings-section"><h3>Payments and printing</h3><p>Cash sales work locally. External card records a payment you have already approved on a separate terminal. Receipts and order dockets use your computer’s print dialog. Terminal, cash drawer and direct kitchen printer connections are not configured.</p></section></div>`;
  }
  async function saveSettings(form) {
    const data = new FormData(form), next = M.copy(state), s = next.settings;
    if (data.get('currency') !== s.currency && state.tickets.some(t => t.lines.length)) throw new Error('Finish or discard open tickets before changing currency.');
    for (const key of ['businessName', 'address', 'taxNumber', 'taxName', 'currency']) s[key] = data.get(key).trim();
    s.tables = Number(data.get('tables')); s.taxBasisPoints = M.cents(data.get('taxRate'));
    await commit(next); toast('Settings saved.');
  }
  async function saveFile(name, content, type) {
    if (native) return request('export', {name, content});
    const url = URL.createObjectURL(new Blob([content], {type})), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function pickFile(accept, callback) {
    const picker = $('#file-picker'); picker.value = ''; picker.accept = accept;
    picker.onchange = async () => {try {if (picker.files[0]) {if (picker.files[0].size > 16 * 1024 * 1024) throw new Error('Choose a file smaller than 16 MB.'); await callback(await picker.files[0].text());}} catch (e) {error(e);}};
    picker.click();
  }
  function importCSV() {
    pickFile('.csv,text/csv', text => {const result = M.importProducts(state, text); openModal('Import products', `<p>Import ${result.count} CSV rows. Matching SKUs update existing products; other rows add new products. No products will be deleted.</p><div class="button-row"><button data-action="close-modal">Cancel</button><button class="primary" id="confirm-import">Import products</button></div>`); $('#confirm-import').addEventListener('click', () => commit(result.state).then(() => {closeModal(); toast(result.count + ' product rows imported.');}).catch(error));});
  }
  function restoreBackup() {
    pickFile('.json,application/json', text => {const next = M.validate(JSON.parse(text)); openModal('Restore backup?', `<p>Replace the current data with this backup:</p><div class="notice">${next.products.length} products · ${next.tickets.length} open tickets · ${next.sales.length} saved sales</div><p>Your current data will be kept as the previous saved copy.</p><div class="button-row"><button data-action="close-modal">Cancel</button><button class="primary" id="confirm-restore">Restore backup</button></div>`); $('#confirm-restore').addEventListener('click', () => commit(next).then(() => {activeId = ''; page = 'products'; query = ''; category = ''; render(); closeModal(); toast('Backup restored.');}).catch(error));});
  }
  async function action(name, id) {
    if (!loaded && name !== 'close-modal') return;
    if (name === 'close-modal') return closeModal();
    if (name === 'add-product') return productEditor();
    if (name === 'edit-product') return productEditor(id);
    if (name === 'delete-product') return deleteProduct(id);
    if (name === 'confirm-delete-product') {await commit(M.removeProduct(state, id)); closeModal(); return toast('Product deleted.');}
    if (name === 'choose-product') return chooseProduct(id);
    if (['qty-up', 'qty-down', 'remove-line'].includes(name)) {const t = current(); if (!t) return;
      return commit(M.updateTicket(state, t.id, ticket => {const l = ticket.lines.find(l => l.id === id); if (!l) return;
        l.qty += name === 'qty-up' ? 1 : -1; if (name === 'remove-line' || l.qty <= 0) ticket.lines = ticket.lines.filter(x => x.id !== id); ticket.status = 'Draft';}));}
    if (name === 'line-note') {const t = current(), line = t && t.lines.find(l => l.id === id); if (!line) return;
      return openModal('Item note', `<form><label for="line-note">${esc(line.name)}</label><textarea id="line-note" name="note" maxlength="500">${esc(line.note)}</textarea><div class="button-row"><button type="button" data-action="close-modal">Cancel</button><button class="primary">Save note</button></div></form>`, async form => {await commit(M.updateTicket(state, t.id, x => {x.lines.find(l => l.id === id).note = new FormData(form).get('note').trim(); x.status = 'Draft';})); closeModal();});}
    if (name === 'new-ticket') {activeId = ''; page = 'sale'; query = ''; category = ''; closeModal(); render(); return;}
    if (name === 'ticket-details') return ticketDetails();
    if (name === 'void-ticket') return openModal('Discard ticket?', `<p>Discard this open ticket? Completed sales are kept in Sales history.</p><div class="button-row"><button data-action="close-modal">Keep ticket</button><button class="danger" data-action="confirm-void-ticket" data-id="${esc(id)}">Discard ticket</button></div>`);
    if (name === 'confirm-void-ticket') {const next = M.copy(state); next.tickets = next.tickets.filter(t => t.id !== id); await commit(next); if (activeId === id) activeId = ''; closeModal(); render(); return toast('Ticket discarded.');}
    if (name === 'open-ticket') {activeId = id; page = 'sale'; render(); return;}
    if (name === 'hold-ticket') {const t = current(); if (!t) return; await commit(M.updateTicket(state, t.id, x => {x.status = 'Held';})); activeId = ''; render(); return toast('Ticket held in Open tickets.');}
    if (name === 'confirm-ticket') {const t = current(); if (!t) return; await commit(M.updateTicket(state, t.id, x => {x.status = 'Confirmed';})); lastPrinted = kitchenHTML(t); openModal('Order confirmed', '<p>Your ticket has been saved. Print an order docket for your kitchen or preparation area.</p><div class="button-row"><button data-action="close-modal">Continue</button><button class="primary" data-action="print">Print order docket</button></div>'); return;}
    if (name === 'checkout') return checkout();
    if (name === 'receipt') return showReceipt(id);
    if (name === 'print') return printHTML();
    if (name === 'import-csv') return importCSV();
    if (name === 'export-csv') return saveFile('Pupster-POS-Products.csv', M.exportProducts(state), 'text/csv');
    if (name === 'backup') return saveFile('Pupster-POS-Backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(state, null, 2), 'application/json');
    if (name === 'restore') return restoreBackup();
    if (name === 'show-data' && native) return request('showData', null);
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('button'); if (!el) return;
    if (saving) {event.preventDefault(); return;}
    if (el.dataset.page) {if (!loaded) return; page = el.dataset.page; query = ''; category = ''; render();}
    if (el.dataset.category != null) {category = el.dataset.category; renderSale();}
    if (el.dataset.action) {event.preventDefault(); Promise.resolve().then(() => action(el.dataset.action, el.dataset.id)).catch(error);}
  });
  document.addEventListener('submit', event => {
    event.preventDefault(); if (saving || !loaded) return;
    if (event.target.id === 'settings-form') saveSettings(event.target).catch(error);
    else if (formSubmit) {$('#form-error').hidden = true; Promise.resolve().then(() => formSubmit(event.target)).catch(error);}
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'search') {query = event.target.value; updateProductGrid();}
    if (event.target.id === 'manage-search') {query = event.target.value; updateProductTable();}
    if (event.target.id === 'cash-tender') {try {const change = M.cents(event.target.value) - M.totals(current()).total; $('#cash-change').textContent = change < 0 ? 'Cash received is below the total.' : 'Change: ' + money(change);} catch (_) {$('#cash-change').textContent = 'Enter cash received.';}}
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'order-type') setOrderField('type', event.target.value).catch(e => {renderCart(); error(e);});
    if (event.target.id === 'order-table') setOrderField('table', Number(event.target.value)).catch(e => {renderCart(); error(e);});
    if (event.target.id === 'payment-method') {const card = event.target.value === 'External card'; $('#cash-fields').hidden = card; $('#card-fields').hidden = !card; $('#complete-sale').textContent = card ? 'Record approved payment' : 'Complete sale';}
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('#modal').hidden) {event.preventDefault(); closeModal();}
    if (event.key === 'Enter' && event.target.id === 'search') {event.preventDefault(); const sku = event.target.value.trim().toLowerCase(); const p = state.products.find(p => p.sku && p.sku.toLowerCase() === sku); if (p) Promise.resolve(chooseProduct(p.id)).then(() => {query = ''; if ($('#search')) {$('#search').value = ''; updateProductGrid();}}).catch(error);}
    if (event.key === 'Tab' && !$('#modal').hidden) {const focusable = [...$('#modal').querySelectorAll('button, input, select, textarea')].filter(el => !el.disabled && el.getClientRects().length); const first = focusable[0], last = focusable[focusable.length - 1]; if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();} else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}}
  });
  async function init() {
    try {state = await readData(); loaded = true; activeId = (state.tickets.find(t => t.status === 'Draft' && t.lines.length) || {}).id || ''; render(); $('#save-status').textContent = native ? 'Saved on this computer' : 'Saved in this browser';}
    catch (_) {loaded = false; $('#save-status').textContent = 'Data could not be opened'; $('#main').innerHTML = empty('Your data could not be opened', 'The saved data has been preserved. Restore a known Pupster POS backup or reopen the app to try again.') + '<div class="button-row"><button id="retry-open">Try again</button><button id="recover-backup" class="primary">Restore backup</button></div>'; $('#retry-open').onclick = init; $('#recover-backup').onclick = () => {pickFile('.json,application/json', async raw => {const restored = M.validate(JSON.parse(raw)); if (native) await request('recover', restored); else {const before = localStorage.getItem('pupster-pos-v1'); if (before) localStorage.setItem('pupster-pos-unreadable', before); localStorage.setItem('pupster-pos-v1', JSON.stringify(restored));} await init();});};}
  }
  init();
})();
