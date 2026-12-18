'use strict';
// Dev-only: PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE may point to local installs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const M = require('../web/model.js');
const url = pathToFileURL(path.resolve(__dirname, '../web/index.html')).href;
const screenshotDir = process.env.PUPSTER_POS_TEST_IMAGES;
const launch = {headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']};
if (process.env.CHROMIUM_EXECUTABLE) launch.executablePath = process.env.CHROMIUM_EXECUTABLE;

(async () => {
  const browser = await chromium.launch(launch);
  const errors = [], context = await browser.newContext({viewport: {width: 1440, height: 1000}});
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  async function saved(p = page) { await p.waitForFunction(() => !document.body.classList.contains('busy')); }
  async function add(p, name, price, options = '') {
    await p.locator('.topbar [data-action="add-product"]').click();
    await p.getByLabel('Product name', {exact: true}).fill(name);
    await p.getByLabel(/^Price/).fill(price);
    await p.getByLabel('Category', {exact: true}).fill('Equipment');
    await p.getByLabel('SKU / barcode', {exact: true}).fill('TEST-1');
    await p.getByLabel('Options', {exact: true}).fill(options);
    await p.getByRole('button', {name: 'Save product', exact: true}).click();
  }
  try {
    await page.goto(url); await page.getByText('Make it your own', {exact: true}).waitFor();
    assert.equal(await page.locator('.product-card').count(), 0);
    assert.equal(await page.locator('img[alt="Pupster logo"]').evaluate(img => img.complete && img.naturalWidth > 0), true);
    if (screenshotDir) await page.screenshot({path: path.join(screenshotDir, 'empty.png')});
    await add(page, 'Test item', '11.50', 'Extra | 2.00');
    await page.locator('.product-card').waitFor(); await saved();
    await page.locator('.product-card').click();
    await page.getByRole('button', {name: 'Add to ticket', exact: true}).click();
    await page.locator('.cart-row').waitFor(); await saved();
    await page.getByRole('button', {name: 'Increase Test item', exact: true}).click(); await saved();
    assert.match(await page.locator('.grand').innerText(), /23\.00/);
    await page.getByRole('button', {name: 'Details', exact: true}).click();
    await page.getByLabel('Customer / ticket name').fill('Test ticket');
    await page.getByLabel('Discount (%)', {exact: true}).fill('10');
    await page.getByRole('button', {name: 'Save details', exact: true}).click(); await saved();
    assert.match(await page.locator('.grand').innerText(), /20\.70/);
    assert.match(await page.locator('.total-row.tax').innerText(), /2\.70/);
    await page.getByRole('button', {name: 'Hold', exact: true}).click(); await saved();
    await page.locator('[data-page="tickets"]').click();
    await page.getByRole('button', {name: 'Open ticket', exact: true}).click();
    assert.match(await page.locator('#ticket-panel').innerText(), /Test ticket/);
    await page.getByRole('button', {name: 'Take payment', exact: true}).click();
    await page.getByLabel(/^Cash received/).fill('30.00');
    assert.match(await page.locator('#cash-change').innerText(), /9\.30/);
    await page.getByRole('button', {name: 'Complete sale', exact: true}).click();
    await page.getByText('Sale complete · Receipt #1', {exact: true}).waitFor(); await saved();
    assert.match(await page.locator('#modal-body').innerText(), /Change:.*9\.30/);
    await page.getByRole('button', {name: 'Close', exact: true}).click();
    await page.reload(); await page.getByText('Test item', {exact: true}).waitFor();
    await page.locator('[data-page="products"]').first().click();
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.getByLabel(/^Price/).fill('25.00');
    await page.getByRole('button', {name: 'Save product', exact: true}).click(); await saved();
    await page.locator('[data-page="sales"]').click();
    await page.getByRole('button', {name: 'View receipt', exact: true}).click();
    assert.match(await page.locator('.receipt-lines').innerText(), /23\.00/);
    await page.getByRole('button', {name: 'Close', exact: true}).click();
    await page.locator('[data-page="products"]').first().click();
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.getByRole('button', {name: 'Delete product', exact: true}).click();
    await page.getByRole('button', {name: 'Delete product', exact: true}).click(); await saved();
    await page.getByText('Your products belong here', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Import CSV', exact: true}).click();
    await page.locator('#file-picker').setInputFiles({name: 'products.csv', mimeType: 'text/csv', buffer: Buffer.from('name,category,sku,price\nImported item,General,IMPORT-1,5.75\n')});
    await page.locator('#confirm-import').click(); await saved();
    await page.getByText('Imported item', {exact: true}).waitFor();
    await page.locator('[data-page="sale"]').click(); await page.locator('.product-card').click(); await saved();
    await page.getByRole('button', {name: 'Take payment', exact: true}).click();
    await page.getByLabel('Payment method').selectOption('External card');
    await page.getByRole('button', {name: 'Record approved payment', exact: true}).click();
    await page.getByText('Check the approval on your payment terminal first.', {exact: true}).waitFor();
    await page.getByLabel('I have checked that the terminal approved this payment.').check();
    await page.getByRole('button', {name: 'Record approved payment', exact: true}).click();
    await page.getByText('Sale complete · Receipt #2', {exact: true}).waitFor(); await saved();
    await page.getByRole('button', {name: 'Close', exact: true}).click();
    await page.locator('[data-page="settings"]').click();
    await page.getByLabel('Business name', {exact: true}).fill('Test business');
    await page.getByLabel('Number of tables', {exact: true}).fill('4');
    await page.getByLabel('Tax rate (%)', {exact: true}).fill('0');
    await page.getByRole('button', {name: 'Save settings', exact: true}).click(); await saved();
    await page.reload(); await page.locator('[data-page="settings"]').click();
    assert.equal(await page.getByLabel('Business name', {exact: true}).inputValue(), 'Test business');
    await page.locator('[data-page="sale"]').click();
    for (const width of [1440, 820, 390]) {await page.setViewportSize({width, height: 1000}); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Layout overflows at ' + width);}
    console.log('PASS: catalogue CRUD, options, ticket persistence, discount/tax/change, receipt history, CSV import, card approval, settings and responsive layout.');

    // Exercise the native-host acknowledgement contract, including a failed disk write.
    const disk = fs.mkdtempSync(path.join(os.tmpdir(), 'pupster-pos-ui-'));
    const dataPath = path.join(disk, 'data.json'); let failWrites = true;
    const nativeContext = await browser.newContext({viewport: {width: 1440, height: 1000}}), p = await nativeContext.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.exposeFunction('nativeTestCall', async message => {
      try {
        if (message.action === 'read') return {id: message.id, value: fs.existsSync(dataPath) ? fs.readFileSync(dataPath, 'utf8') : null};
        if (message.action === 'write') {
          if (failWrites) throw new Error('Disk write failed for test.');
          const current = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : M.create();
          assert.equal(message.payload.revision, current.revision + 1);
          fs.writeFileSync(dataPath, JSON.stringify(M.validate(message.payload)));
          return {id: message.id, value: true};
        }
        return {id: message.id, value: true};
      } catch (e) {return {id: message.id, error: e.message};}
    });
    await p.addInitScript(() => {window.webkit = {messageHandlers: {pupster: {postMessage: message => {window.nativeTestCall(message).then(reply => window.PupsterNativeReply(reply));}}}};});
    await p.goto(url); await p.getByText('Make it your own', {exact: true}).waitFor();
    await add(p, '<img src=x onerror=alert(1)>', '5.00');
    await p.getByText('Disk write failed for test.', {exact: true}).waitFor();
    assert.equal(await p.locator('.product-card').count(), 0); assert.equal(fs.existsSync(dataPath), false);
    failWrites = false; await p.getByRole('button', {name: 'Save product', exact: true}).click();
    await p.locator('.product-card').waitFor(); await saved(p);
    assert.equal(await p.locator('.product-card img').count(), 0);
    await p.reload(); await p.locator('.product-card').waitFor();
    assert.equal(JSON.parse(fs.readFileSync(dataPath)).products.length, 1);
    assert.equal(await p.locator('#save-status').innerText(), 'Saved on this computer');
    fs.rmSync(disk, {recursive: true});
    console.log('PASS: native acknowledgement contract, failed save preserves catalogue, retry succeeds, file-backed reload and escaped product names.');
    assert.deepEqual(errors, []);
  } finally {await browser.close();}
})().catch(e => {console.error(e); process.exitCode = 1;});
