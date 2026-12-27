// node --test    (only invented data)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'calc', 'example', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

// ---------- trip costs ----------

const person = (id, name = id) => ({ id, name });
const cost = (id, more) => ({ id, name: id, cat: 'other', amount: 1000, cur: 'EUR', rate: 1, times: 1, per: 'total', who: 'all', payer: '', ...more });
const trip = (costs, payments = []) => ({ id: 't', name: 'T', cur: 'EUR', people: ['a', 'b', 'c'].map((p) => person(p)), costs, payments });
const each = (t) => [...Calc.sum(t).each.values()];

test('a cost for everyone, some people or one person', () => {
  assert.deepEqual(each(trip([cost('x', { amount: 3000 })])), [1000, 1000, 1000]);
  assert.deepEqual(each(trip([cost('x', { who: [['a', 1], ['c', 1]] })])), [500, 0, 500]);
  assert.deepEqual(each(trip([cost('x', { who: [['b', 1]] })])), [0, 1000, 0]);
  assert.deepEqual(each(trip([cost('x', { amount: 2500, times: 4, who: [['a', 1], ['b', 3]] })])), [2500, 7500, 0]);
  assert.deepEqual(each(trip([cost('x', { per: 'person', times: 2, who: [['a', 1], ['b', 1]] })])), [2000, 2000, 0]);
});
test('leftover cents: parts always add up and take turns', () => {
  const s = Calc.sum(trip([1, 2, 3].map((n) => cost(`x${n}`, { amount: 1000 }))));
  assert.deepEqual(s.costs.map((c) => c.parts.map((p) => p[1])), [[334, 333, 333], [333, 334, 333], [333, 333, 334]]);
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const cents = rnd(200000) - 50000, shares = Array.from({ length: 1 + rnd(8) }, (_, k) => [k, (1 + rnd(12)) / 4]);
    const parts = Calc.split(cents, shares), sum = shares.reduce((a, s2) => a + s2[1], 0);
    assert.equal(parts.reduce((a, p) => a + p[1], 0), cents);
    parts.forEach(([, c], k) => assert.ok(Math.abs(c - cents * shares[k][1] / sum) < 1));
  }
});
test('many shared costs keep equal people within a few cents', () => {
  const e = each(trip(Array.from({ length: 200 }, (_, i) => cost(`x${i}`, { amount: 1000 + i * 7 }))));
  assert.ok(Math.max(...e) - Math.min(...e) <= 1);
});
test('foreign currency, also without cents', () => {
  assert.equal(Calc.base(trip([]), cost('x', { amount: 14500, cur: 'DKK', rate: 0.134 })), 1943);
  assert.equal(Calc.base(trip([]), cost('x', { amount: 5000, cur: 'JPY', rate: 0.0061 })), 3050);
});
test('who pays whom', () => {
  const t = trip([cost('x', { amount: 9000, payer: 'a' }), cost('y', { amount: 3000, payer: 'b' }), cost('z', { amount: 99999 })]);
  assert.deepEqual(Calc.sum(t).transfers, [{ from: 'c', to: 'a', cents: 4000 }, { from: 'b', to: 'a', cents: 1000 }]);
  assert.equal(Calc.sum(t).unpaid, 99999);
  t.payments = [{ id: 'p', from: 'c', to: 'a', cents: 4000 }, { id: 'q', from: 'b', to: 'a', cents: 1000 }];
  assert.deepEqual(Calc.sum(t).transfers, []);
});
test('typed amounts', () => {
  assert.deepEqual(['12,5', '12.50', '1.234', '1,234', '1.234,56', '€ 80', '80 €', '-20', '0,125', 'x', '', '1e5'].map((s) => Calc.money(s, 'EUR')),
    [1250, 1250, 123400, 123400, 123456, 8000, 8000, -2000, 13, null, null, null]);
  assert.equal(Calc.money('1.005,00', 'JPY'), 1005);
});
test('initials stay different', () => {
  assert.deepEqual(Calc.initials(['Noor', 'Sem', 'Sara', 'Daan V', 'Daan B', 'Eva', 'Eva'].map((n) => person(n, n))), ['N', 'SE', 'SA', 'DV', 'DB', 'E1', 'E2']);
});
test('a shared trip survives the link, and a broken one is refused', async () => {
  const ex = Example.trip('nl', 'x1');
  assert.deepEqual(Calc.clean(ex), ex);
  assert.deepEqual(await Calc.unpack(await Calc.pack(ex)), ex);
  assert.equal(await Calc.unpack('abc'), null);
  for (const break_ of [(t) => { t.costs[0].payer = 'zz'; }, (t) => { t.costs[1].who = []; }, (t) => { t.costs[1].who = [['d', 1], ['d', 1]]; }, (t) => { t.people = []; }, (t) => { t.cur = 'XXX'; }, (t) => { t.costs[0].amount = 1.5; }, (t) => { t.costs[0].id = t.costs[1].id; }, (t) => { t.payments = [{ id: 'p', from: 'a', to: 'a', cents: 5 }]; }]) {
    const t = structuredClone(ex); break_(t);
    assert.equal(Calc.clean(t), null, String(break_));
  }
  assert.equal(Calc.uses(ex, 'd'), 3);
});

// ---------- the same in every tool: keep these ----------

test('tables: separators, quotes and numbers', () => {
  assert.deepEqual(Kit.parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(Kit.parseCsv('a,b\n1,\n'), [['a', 'b'], ['1', '']]);
  assert.deepEqual(['12,4', '1.234,5', '1,234.5', '1.234.567', '-0.5', '1e-3', 'A1', '', '1,2,3'].map(Kit.number), [12.4, 1234.5, 1234.5, 1234567, -0.5, 0.001, null, null, null]);
  assert.equal(Kit.toCsv([['a;b', 1.5, '=1+1', '-3', null]], 'nl'), `\uFEFF"a;b";1,5;'=1+1;-3;\r\n`);
  assert.ok(Kit.isNewer('1.10.0', '1.9.3') && !Kit.isNewer('1.0.0', '1.0.0') && !Kit.isNewer('0.9.9', '1.0.0'));
});

test('Dutch and English have the same texts, and every text that is used exists', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const T of [TEXT, KIT_TEXT]) {
    assert.deepEqual(Object.keys(T.nl).sort(), Object.keys(T.en).sort());
    for (const k of Object.keys(T.nl)) {
      assert.deepEqual(gaps(T.nl[k]), gaps(T.en[k]), k);
      assert.equal(Array.isArray(T.nl[k]) && T.nl[k].length, Array.isArray(T.en[k]) && T.en[k].length, k);
    }
  }
  const source = read('index.html') + read('app.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
