'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../web/model.js');

function fixture() {
  let state = M.product(M.create(), {name: 'Test item', price: '11.50', category: 'Test category', sku: 'SKU-1', options: [{name: 'Extra', addCents: 200}]});
  const productId = state.products[0].id;
  const created = M.newTicket(state); state = M.addLine(created.state, created.ticketId, productId);
  return {state, productId, ticketId: created.ticketId};
}

test('first run has no products, sales, staff, tables or restaurant details', () => {
  const state = M.create();
  assert.deepEqual(state.products, []); assert.deepEqual(state.tickets, []); assert.deepEqual(state.sales, []);
  assert.equal(state.settings.tables, 0); assert.equal(state.settings.businessName, ''); assert.equal(state.settings.address, '');
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(state))), state);
});

test('prices reject invalid fractions and arithmetic uses exact cents', () => {
  assert.equal(M.cents('0.10'), 10); assert.equal(M.cents('11.5'), 1150);
  for (const price of ['-1', '2.345', 'NaN', 'Infinity', '', '1e2']) assert.throws(() => M.cents(price));
  let {state, productId, ticketId} = fixture();
  state = M.addLine(state, ticketId, productId); state = M.addLine(state, ticketId, productId);
  assert.deepEqual(M.totals(state.tickets[0]), {subtotal: 3450, discount: 0, total: 3450, tax: 450});
});

test('product edits and deletion preserve existing ticket prices and paid receipts', () => {
  let {state, productId, ticketId} = fixture();
  state = M.product(state, {name: 'Renamed item', price: '20.00', category: 'Different', sku: 'SKU-1'}, productId);
  assert.equal(state.tickets[0].lines[0].priceCents, 1150); assert.equal(state.tickets[0].lines[0].name, 'Test item');
  state = M.removeProduct(state, productId);
  const result = M.pay(state, ticketId, 'Cash', '20.00');
  assert.equal(result.sale.totalCents, 1150); assert.equal(result.sale.changeCents, 850);
  assert.equal(result.state.products.length, 0); assert.equal(result.state.tickets.length, 0);
  assert.deepEqual(M.validate(result.state), result.state);
});

test('duplicate SKUs are rejected without changing original data', () => {
  const {state} = fixture(), original = JSON.stringify(state);
  assert.throws(() => M.product(state, {name: 'Other', price: '1', sku: 'sku-1'}), /unique/);
  assert.equal(JSON.stringify(state), original);
});

test('options change the selected line price and distinct notes stay separate', () => {
  let {state, productId, ticketId} = fixture();
  state = M.addLine(state, ticketId, productId, 'Extra', 'One');
  state = M.addLine(state, ticketId, productId, 'Extra', 'Two');
  assert.equal(state.tickets[0].lines.length, 3);
  assert.equal(state.tickets[0].lines[1].priceCents, 1350);
  assert.throws(() => M.addLine(state, ticketId, productId, 'Missing'));
});

test('discount, included tax, tender and receipt sequence stay consistent', () => {
  let {state, ticketId} = fixture();
  state = M.updateTicket(state, ticketId, t => {t.discountBasisPoints = 1000;});
  assert.deepEqual(M.totals(state.tickets[0]), {subtotal: 1150, discount: 115, total: 1035, tax: 135});
  assert.throws(() => M.pay(state, ticketId, 'Cash', '10.00'), /less than/);
  const result = M.pay(state, ticketId, 'Cash', '20.00');
  assert.equal(result.sale.changeCents, 965); assert.equal(result.sale.receipt, 1); assert.equal(result.state.nextReceipt, 2);
  assert.throws(() => M.pay(result.state, ticketId, 'Cash', '20.00'));
});

test('completed sales retain currency and business details across later settings changes', () => {
  let {state, ticketId} = fixture(); state.settings.businessName = 'Test business';
  const result = M.pay(state, ticketId, 'External card', '', 'APPROVAL-TEST');
  result.state.settings.currency = 'AUD'; result.state.settings.businessName = 'Updated';
  assert.equal(result.state.sales[0].currency, 'NZD'); assert.equal(result.state.sales[0].businessName, 'Test business');
  assert.equal(result.state.sales[0].reference, 'APPROVAL-TEST');
});

test('CSV import handles quotes and newlines and updates matching SKUs', () => {
  const {state} = fixture();
  const imported = M.importProducts(state, 'name,category,sku,price\r\n"Name, with comma",General,SKU-1,15.99\r\n"A ""quoted""\nname",Other,,0.10\r\n');
  assert.equal(imported.count, 2); assert.equal(imported.state.products.length, 2);
  assert.equal(imported.state.products[0].name, 'Name, with comma'); assert.equal(imported.state.products[0].priceCents, 1599);
  assert.equal(imported.state.products[1].name, 'A "quoted"\nname');
  const exported = M.exportProducts(imported.state);
  assert.deepEqual(M.importProducts(M.create(), exported).state.products.map(p => p.name), imported.state.products.map(p => p.name));
});

test('invalid CSV is atomic and malformed or tampered backups cannot replace data', () => {
  const {state, ticketId} = fixture(), original = JSON.stringify(state);
  assert.throws(() => M.importProducts(state, 'name,price\nGood,2.00\nBad,three'));
  assert.equal(JSON.stringify(state), original);
  assert.throws(() => M.validate({products: []}));
  const saleState = M.pay(state, ticketId, 'Cash', '20.00').state;
  saleState.sales[0].totalCents++;
  assert.throws(() => M.validate(saleState), /totals/);
});

test('quantity, discount and unreasonable backup values are bounded', () => {
  const {state, ticketId} = fixture();
  assert.throws(() => M.updateTicket(state, ticketId, t => {t.lines[0].qty = 0;}));
  assert.throws(() => M.updateTicket(state, ticketId, t => {t.discountBasisPoints = 10001;}));
  const malformed = M.copy(state); malformed.settings.tables = 1000;
  assert.throws(() => M.validate(malformed));
});
