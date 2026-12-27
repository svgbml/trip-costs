// node check-browser.js    (needs Playwright, which is not part of the tool)
// Uses the program the way a person does: as the downloaded file and as a website, with a pretend update for both.
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
(async () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const program = `${__dirname}/dist/${TOOL.file}`, browser = await chromium.launch(), errors = [];
  const watch = (page) => page.on('pageerror', (e) => errors.push(e.message));
  const text = (page, sel) => page.locator(sel).innerText().then((s) => s.replace(/[\u00a0\u202f]/g, ' '));

  // ---------- the downloaded file ----------
  const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const next = Buffer.from(fs.readFileSync(program, 'utf8').replace(`version: '${TOOL.version}'`, "version: '9.0.0'"));
  let latest = { version: TOOL.version, sha256: '' };
  await context.route(/^https:/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: r.request().url().endsWith('latest.json') ? JSON.stringify(latest) : next }));
  const page = await context.newPage(); watch(page);
  await page.goto(`file://${program}`);
  await page.click('#new');
  await page.fill('#tName', 'Ardennen');
  await page.fill('#people .person:nth-child(1) input', 'Noor');
  await page.press('#people .person:nth-child(1) input', 'Enter');
  await page.keyboard.type('Sem'); await page.keyboard.press('Enter');
  await page.keyboard.type('Yara');
  await page.click('#tripForm .act');
  const cost = async (name, amount, more = async () => {}) => {
    await page.click('#addCost'); await page.fill('#cName', name); await page.fill('#cAmount', amount); await more();
    await page.screenshot({ path: `${__dirname}/shots/form-${name}.png` });
    await page.click('#costForm .act');
    assert.equal(await page.locator('#costBox[open]').count(), 0, await page.locator('#preview').innerText());
  };
  const pick = (name) => page.locator('#who label', { hasText: name }).click();
  await cost('Huisje', '100', async () => { await page.selectOption('#cPayer', { label: 'Noor' }); });
  await cost('Kano', '1.200,50', async () => { await pick('Sem'); });
  await cost('Diner', '40', async () => { await pick('Noor'); await pick('Yara'); await page.locator('.check', { hasText: 'evenveel' }).click(); await page.locator('#weights input').nth(1).fill('3'); });
  await cost('Museum', '10', async () => { await page.selectOption('#cCur', 'GBP'); await page.fill('#cRate', '1,2'); await page.locator('.seg label').nth(1).click(); });
  const ends = async () => (await text(page, '#ends')).replace(/\n+/g, ' ');
  assert.equal(await ends(), 'Y Yara € 75,33 S Sem € 1.245,83 N Noor € 55,34');
  assert.equal(await text(page, '#total'), 'Totaal € 1.376,50');
  assert.match((await text(page, '#transfers')).replace(/\n+/g, ' '), /Sem betaalt Noor € 33,33 .*Yara betaalt Noor € 33,33/);
  await page.locator('#transfers button').first().click();
  assert.equal(await page.locator('#transfers li').count(), 1);
  await page.click('#undo');
  assert.equal(await page.locator('#transfers li').count(), 2);
  // a refused form says why
  await page.click('#addCost'); await page.click('#costForm .act');
  assert.match(await text(page, '#preview'), /Vul een bedrag in/);
  await page.click('#costForm .cancel');
  // someone on a cost cannot be removed; a new traveller joins the costs for everyone
  await page.click('#edit'); await page.locator('.person .x').nth(1).click();
  assert.match(await text(page, '#tripError'), /Sem staat nog bij 1/);
  await page.click('#addPerson'); await page.keyboard.type('Daan'); await page.click('#tripForm .act');
  assert.match(await ends(), /D Daan € 37,00/);
  // delete and undo, and everything is still there after a restart
  await page.locator('.cost', { hasText: 'Kano' }).click(); await page.click('#cDelete');
  assert.equal(await page.locator('.cost').count(), 3);
  await page.click('#undo');
  await page.reload();
  assert.equal(await page.locator('.cost').count(), 4);
  await page.click('#share');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#saveFile')]);
  assert.equal(file.suggestedFilename(), 'Ardennen.json');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('#saveCsv')]);
  assert.match(fs.readFileSync(await csv.path(), 'utf8'), /Kano;Vervoer;;1200,5;0;1200,5;0;0/);
  await page.click('#shareBox .act');
  await page.click('#edit'); await page.click('#clear');
  assert.ok(await page.isVisible('#start'));
  await page.setInputFiles('#files', await file.path());
  assert.equal(await page.locator('.cost').count(), 4);
  await page.setInputFiles('#files', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"id":1}') });
  assert.match(await text(page, '#status'), /geen geldige reis/);
  // 20 travellers still fit
  await page.click('#edit');
  while (await page.isEnabled('#addPerson')) { await page.click('#addPerson'); await page.keyboard.type('Reiziger met een lange naam'); }
  await page.click('#tripForm .act');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide');
  await page.screenshot({ path: `${__dirname}/shots/many.png`, fullPage: true });
  // the update replaces the own file (the save window is pretend)
  latest = { version: '9.0.0', sha256: crypto.createHash('sha256').update(next).digest('hex') };
  await page.evaluate(() => { globalThis.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (b) => { sessionStorage.size = b.byteLength; }, close: async () => {} }) }); });
  await page.click('#help'); await page.click('#updateCheck'); await page.waitForSelector('#update:not([hidden])'); await page.click('#about form .act');
  await Promise.all([page.waitForEvent('load'), page.click('#updateInstall')]);
  assert.equal(Number(await page.evaluate(() => sessionStorage.size)), next.length);
  assert.equal(await page.locator('.cost').count(), 4);

  // ---------- the website ----------
  let newer = false, down = false;
  const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json', png: 'image/png', woff2: 'font/woff2' };
  const server = http.createServer((q, a) => {
    if (down) return q.socket.destroy();
    const f = new URL(q.url, 'http://x').pathname.replace('/trip-costs/', '') || 'index.html';
    if (!/^[\w-]+\.\w+$/.test(f) || !fs.existsSync(`${__dirname}/${f}`)) { a.statusCode = 404; return a.end(); }
    a.setHeader('content-type', types[f.split('.').pop()]); a.setHeader('cache-control', 'max-age=600');
    let body = fs.readFileSync(`${__dirname}/${f}`);
    if (newer && f === 'tool.js') body = String(body).replace(/version: '.+?'/, "version: '9.0.0'");
    if (f === 'app.js') body = String(body).replace("location.protocol === 'https:'", 'true'); // the test has no certificate
    a.end(body);
  }).listen(0);
  const site = `http://localhost:${server.address().port}/trip-costs/`;
  const web = await browser.newContext({ locale: 'en-GB', permissions: ['clipboard-read', 'clipboard-write'] });
  const one = await web.newPage(); watch(one);
  await one.goto(site); await one.click('#example'); await one.click('#share'); await one.click('#copyLink');
  await one.locator('#shareState', { hasText: 'Copied' }).waitFor();
  const link = await one.evaluate(() => navigator.clipboard.readText());
  await one.click('#copyText'); await one.waitForTimeout(100);
  console.log(`${await one.evaluate(() => navigator.clipboard.readText())}\n\nlink: ${link.length} characters`);
  const other = await browser.newContext({ locale: 'en-GB' }), two = await other.newPage(); watch(two);
  await two.goto(link); await two.waitForSelector('.cost');
  assert.equal(await two.locator('.cost').count(), 9);
  assert.equal(await two.evaluate(() => location.hash), '');
  await two.locator('.cost').first().click(); await two.click('#cDelete');
  await two.evaluate((h) => { location.hash = h; }, link.split('#')[1]);
  await two.click('#sameBoth');
  assert.equal(await two.locator('#trips option').count(), 3);
  assert.equal(await two.locator('.cost').count(), 9);
  await one.evaluate(() => navigator.serviceWorker.ready);
  newer = true;
  await one.reload(); // already newest: no message
  assert.equal(await one.evaluate(() => TOOL.version), '9.0.0');
  newer = false; await one.reload(); newer = true;
  await one.evaluate(() => { asked = 0; return checkWeb(); });
  await one.waitForSelector('#web:not([hidden])');
  await Promise.all([one.waitForEvent('load'), one.click('#webInstall')]);
  assert.equal(await one.evaluate(() => TOOL.version), '9.0.0');
  down = true; await one.reload(); // offline
  assert.equal(await one.locator('.cost').count(), 9);
  await browser.close(); server.close(); server.closeAllConnections();
  assert.deepEqual(errors, []);
  console.log('Everything works.');
})().catch((e) => { console.error(e); process.exit(1); });
