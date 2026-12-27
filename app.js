'use strict';
// The screen: a metro map with a line per traveller and a stop per cost.
// kit.js supplies $, el, t, num, download, readText, start, recall and remember.
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
const onWeb = location.protocol === 'https:';
let trips = [], current = null, notice = null, before = null, canStore = true, held = []; // held: damaged trips, kept as they are

function load() {
  const all = recall('trips', []), list = Array.isArray(all) ? all : [];
  trips = list.map(Calc.clean);
  held = list.filter((_, i) => !trips[i]);
  trips = trips.filter(Boolean);
  if (held.length) notice = ['damaged'];
  current = recall('current');
}
const trip = () => trips.find((x) => x.id === current) || trips[0];
function save() {
  canStore = remember('trips', [...trips, ...held]) && remember('current', trip()?.id ?? null);
  if (!canStore) { notice = ['noStorage']; before = null; }
  render();
}
// Does something that can be undone from the message at the bottom.
function change(message, action) {
  const copy = JSON.stringify({ trips, current });
  action();
  notice = message; before = copy;
  save();
}
const say = (...message) => { notice = message; before = null; render(); };

const cash = (cents, cur = trip().cur) => (cents / 10 ** Calc.digits(cur)).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { style: 'currency', currency: cur });
const plain = (cents, cur) => (cents / 10 ** Calc.digits(cur)).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { useGrouping: false, minimumFractionDigits: Calc.digits(cur) });
const nameOf = (id, x = trip()) => x.people.find((p) => p.id === id).name;
const listText = (a) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(a);
const colour = (i) => `var(--l${i % 10})`;
const bullet = (i, marks) => { const b = el('span', { className: 'bullet', ariaHidden: 'true' }, marks[i]); b.style.setProperty('--c', colour(i)); return b; };

function whoText(cost) {
  const x = trip();
  if (cost.who === 'all') return t('everyone');
  const even = cost.who.every(([, w]) => w === cost.who[0][1] && (cost.per === 'total' || w === 1));
  return listText(cost.who.map(([p, w]) => (even || w === 1 ? nameOf(p, x) : t('shareOf', { name: nameOf(p, x), n: num(w) }))));
}

// ---------- the page ----------
function render() { // called at the start and after every change
  const x = trip();
  $('start').hidden = !!x;
  $('work').hidden = $('edit').hidden = $('share').hidden = $('tripPick').hidden = !x;
  $('toast').hidden = !notice;
  $('status').textContent = notice ? t(...notice) : '';
  $('undo').hidden = !before;
  if (!$('webText').dataset.v) $('web').hidden = true; else $('webText').textContent = t('webUpdate', { v: $('webText').dataset.v, now: TOOL.version });
  renderLegend();
  if (!x) return;
  current = x.id;
  document.title = `${x.name} | ${t('app')}`;
  $('trips').replaceChildren(...trips.map((y) => el('option', { value: y.id, selected: y === x }, y.name)), el('option', { value: '' }, t('newTripMenu')));

  const sum = Calc.sum(x), marks = Calc.initials(x.people);
  $('map').style.setProperty('--n', x.people.length);
  $('total').textContent = t('total', { sum: cash(sum.total) });
  $('zones').replaceChildren(...Calc.CATS.filter((c) => sum.cats[c] !== undefined).map((cat) => el('section', { className: 'zone' },
    el('h2', {}, el('span', { className: 'gut' }), el('span', {}, t('cat_' + cat)), el('span', { className: 'n' }, cash(sum.cats[cat]))),
    ...sum.costs.filter((c) => c.cost.cat === cat).map(({ cost, cents }) => {
      const extra = [];
      if (cost.times > 1 || cost.cur !== x.cur || cost.per === 'person') {
        const one = (cost.times > 1 ? `${cost.times} × ` : '') + cash(cost.amount, cost.cur);
        extra.push(cost.per === 'person' ? t('perPersonEach', { sum: one }) : one);
      }
      if (cost.payer) extra.push(t('paidBy', { name: nameOf(cost.payer) }));
      const row = el('button', { type: 'button', className: 'cost' }, el('span', { className: 'gut' }),
        el('span', { className: 'what' }, el('b', {}, cost.name), el('span', { className: 'sub' }, whoText(cost)), ...extra.map((e) => el('span', { className: 'sub dim' }, e))),
        el('span', { className: 'n' }, cash(cents)));
      row.dataset.who = Calc.shares(x, cost).map(([p]) => x.people.findIndex((q) => q.id === p)).join(' ');
      row.onclick = () => editCost(cost);
      return row;
    }))));
  if (!x.costs.length) $('zones').append(el('p', { className: 'empty' }, el('span', { className: 'gut' }), el('span', {}, t('empty'))));
  // The rightmost line leaves first, so that no lines cross.
  $('ends').replaceChildren(...x.people.map((p, i) => {
    const b = el('button', { type: 'button', className: 'last' }, el('span', { className: 'gut' }), bullet(i, marks), el('b', { className: 'what' }, p.name), el('span', { className: 'n' }, cash(sum.each.get(p.id))));
    b.onclick = () => showPerson(p, sum);
    return b;
  }).reverse());

  const none = !x.costs.some((c) => c.payer) && !x.payments.length;
  $('settleText').textContent = none ? t('settleNone') : [sum.transfers.length ? '' : t('settleEven'), sum.unpaid ? t('settleOpen', { sum: cash(sum.unpaid) }) : ''].join(' ').trim();
  const at = (id) => x.people.findIndex((p) => p.id === id);
  $('transfers').replaceChildren(...sum.transfers.map((m) => {
    const ride = el('span', { className: 'ride', ariaHidden: 'true' }, bullet(at(m.from), marks), el('i'), bullet(at(m.to), marks));
    ride.style.setProperty('--from', colour(at(m.from))); ride.style.setProperty('--to', colour(at(m.to)));
    const done = el('button', { type: 'button' }, t('done'));
    done.setAttribute('aria-label', `${t('done')}: ${t('pays', { from: nameOf(m.from), to: nameOf(m.to) })}`);
    done.onclick = () => change(['marked'], () => x.payments.push({ id: newId(), ...m }));
    return el('li', {}, ride, el('span', { className: 'what' }, el('span', {}, t('pays', { from: nameOf(m.from), to: nameOf(m.to) })), el('b', {}, cash(m.cents))), done);
  }));
  $('paidBox').hidden = !x.payments.length;
  $('paid').replaceChildren(...x.payments.map((m) => {
    const back = el('button', { type: 'button' }, t('undoPaid'));
    back.onclick = () => { x.payments = x.payments.filter((q) => q !== m); notice = before = null; save(); };
    return el('li', {}, el('span', { className: 'what' }, el('span', {}, t('repaidRow', { from: nameOf(m.from), to: nameOf(m.to) })), el('b', {}, cash(m.cents))), back);
  }));
  drawLines();
}

// ---------- the lines ----------
const S = (tag, props) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };
function stops(svg, xs, y, who, marks, lane) {
  const r = Math.min(12, lane * 0.42), many = who.length > 1;
  if (many) svg.append(S('line', { x1: xs[Math.min(...who)], x2: xs[Math.max(...who)], y1: y, y2: y, class: 'join', 'stroke-width': Math.max(3, r * 0.6) }));
  for (const i of who) {
    svg.append(S('circle', { cx: xs[i], cy: y, r, class: many ? 'stop' : 'stop alone', style: `--c:${colour(i)}`, 'stroke-width': Math.max(1.5, r * 0.22) }));
    if (lane >= 22) { const tx = S('text', { x: xs[i], y, class: many ? 'mark' : 'mark alone', 'font-size': marks[i].length > 1 ? r * 0.9 : r * 1.15 }); tx.textContent = marks[i]; svg.append(tx); }
  }
}
function drawLines() {
  const x = trip(), svg = $('lines');
  if (!x || $('work').hidden) return;
  const top = $('map').getBoundingClientRect(), n = x.people.length, marks = Calc.initials(x.people);
  const gut = $('heads').firstElementChild.getBoundingClientRect(), lane = gut.width / n, width = Math.min(8, Math.max(3, lane * 0.26));
  const xs = x.people.map((_, i) => gut.left - top.left + lane * (i + 0.5));
  const mid = (e) => { const b = e.getBoundingClientRect(); return b.top - top.top + b.height / 2; };
  svg.replaceChildren();
  svg.setAttribute('width', top.width); svg.setAttribute('height', top.height);
  const y0 = mid($('heads')), right = gut.right - top.left, ends = [...$('ends').children].reverse();
  x.people.forEach((_, i) => {
    const y = mid(ends[i]), r = Math.min(14, right - xs[i]);
    svg.append(S('path', { d: `M${xs[i]} ${y0}V${y - r}Q${xs[i]} ${y} ${xs[i] + r} ${y}H${right + 14}`, class: 'line', style: `--c:${colour(i)}`, 'stroke-width': width }));
  });
  for (const row of document.querySelectorAll('.cost')) {
    const who = row.dataset.who.split(' ').map(Number), y = mid(row);
    const cover = who.length > 1 ? [...Array(n).keys()].filter((i) => !who.includes(i) && i > Math.min(...who) && i < Math.max(...who)) : [];
    stops(svg, xs, y, who, marks, lane);
    // Someone who does not take part passes over the connection without stopping.
    for (const i of cover) svg.append(S('line', { x1: xs[i], x2: xs[i], y1: y - 14, y2: y + 14, class: 'line', style: `--c:${colour(i)}`, 'stroke-width': width }));
  }
  stops(svg, xs, y0, [], marks, lane);
  x.people.forEach((_, i) => stops(svg, xs, y0, [i], marks, lane));
}
function renderLegend() {
  $('legend').replaceChildren(...[['legendAll', [0, 1, 2, 3]], ['legendSome', [0, 2]], ['legendOne', [3]]].map(([key, who]) => {
    const svg = S('svg', { width: 160, height: 72, viewBox: '0 0 160 72', 'aria-hidden': 'true' }), xs = [20, 60, 100, 140];
    const line = (i, a, b) => svg.append(S('line', { x1: xs[i], x2: xs[i], y1: a, y2: b, class: 'line', style: `--c:${colour(i)}`, 'stroke-width': 8 }));
    xs.forEach((_, i) => line(i, 0, 72));
    stops(svg, xs, 36, who, ['A', 'B', 'C', 'D'], 40);
    xs.forEach((_, i) => { if (who.length > 1 && !who.includes(i) && i < Math.max(...who)) line(i, 22, 50); });
    return el('div', {}, el('dt', {}, svg), el('dd', {}, t(key)));
  }));
}
new ResizeObserver(() => drawLines()).observe($('map'));
document.fonts.ready.then(() => drawLines());

// ---------- a cost ----------
let editing = null, weights = {};
const per = () => $('costForm').elements.per.value;
function editCost(cost) {
  const x = trip();
  editing = cost;
  const c = cost || { name: '', cat: x.costs.at(-1)?.cat || 'transport', cur: x.cur, rate: 1, times: 1, per: 'total', who: 'all', payer: '' };
  $('costTitle').textContent = t(cost ? 'editCost' : 'addCost');
  $('cName').value = c.name;
  $('cAmount').value = cost ? plain(c.amount, c.cur) : '';
  $('cCur').replaceChildren(...Calc.CURS.map((k) => el('option', { value: k, selected: k === c.cur }, k)));
  $('cTimes').value = c.times;
  $('cRate').value = c.cur === x.cur ? '' : num(c.rate, 8);
  $('costForm').elements.per.value = c.per;
  $('cCat').replaceChildren(...Calc.CATS.map((k) => el('option', { value: k, selected: k === c.cat }, t('cat_' + k))));
  $('cPayer').replaceChildren(el('option', { value: '' }, t('nobody')), ...x.people.map((p) => el('option', { value: p.id, selected: p.id === c.payer }, p.name)));
  const chip = (value, label, on) => el('label', {}, el('input', { type: 'checkbox', value, checked: on }), el('span', {}, label));
  $('who').replaceChildren(chip('all', t('everyone'), c.who === 'all'), ...x.people.map((p) => chip(p.id, p.name, c.who !== 'all' && c.who.some(([q]) => q === p.id))));
  weights = Object.fromEntries((c.who === 'all' ? [] : c.who).map(([p, w]) => [p, num(w)]));
  $('uneven').checked = c.who !== 'all' && c.who.some(([, w]) => w !== (c.per === 'person' ? 1 : c.who[0][1]));
  $('cDelete').hidden = !cost;
  showCur(); showWeights(); preview();
  $('costBox').showModal();
  if (!cost) $('cName').focus();
}
const boxes = () => [...$('who').querySelectorAll('input')];
const picked = () => { const [all, ...rest] = boxes(); return rest.filter((b) => all.checked || b.checked).map((b) => b.value); };
function showCur() {
  $('rateBox').hidden = $('cCur').value === trip().cur;
  $('rateLabel').textContent = t('rate', { from: $('cCur').value, to: trip().cur });
}
function showWeights() {
  $('weights').hidden = !$('uneven').checked;
  $('weights').replaceChildren(...picked().map((p) => {
    const input = el('input', { type: 'text', inputMode: 'decimal', value: weights[p] ?? '1' });
    input.oninput = () => { weights[p] = input.value; };
    return el('label', {}, el('span', {}, t('weight', { name: nameOf(p) })), input);
  }));
}
// The cost as it is now on the form, or the name of the text that says what is missing.
function readCost() {
  const x = trip(), cur = $('cCur').value, amount = Calc.money($('cAmount').value, cur), times = Number($('cTimes').value), ids = picked();
  if (!amount) return 'needAmount';
  if (!Number.isInteger(times) || times < 1 || times > 999) return 'needTimes';
  const rate = cur === x.cur ? 1 : Kit.number($('cRate').value);
  if (!(rate > 0 && rate <= 1e6)) return 'needRate';
  if (!ids.length) return 'needWho';
  let who = boxes()[0].checked ? 'all' : ids.map((p) => [p, 1]);
  if ($('uneven').checked) {
    who = ids.map((p) => [p, Kit.number(weights[p] ?? '1')]);
    if (!who.every(([, w]) => w > 0 && w <= 1000)) return 'needWeight';
  }
  return { id: editing?.id || newId(), name: $('cName').value.trim(), cat: $('cCat').value, amount, cur, rate, times, per: per(), who, payer: $('cPayer').value };
}
function preview(strict = false) {
  const c = readCost(), x = trip(), show = (text, warn) => { $('preview').textContent = text; $('preview').className = warn ? 'warn' : ''; };
  if (typeof c === 'string') { show(strict || (c !== 'needAmount' && c !== 'needRate') || (c === 'needAmount' && $('cAmount').value.trim()) ? t(c) : '', true); return null; }
  if (strict && !c.name) { show(t('needName'), true); return null; }
  const { cents, parts } = Calc.sum({ ...x, costs: [c], payments: [] }).costs[0], total = cash(cents);
  const even = parts.every(([, p]) => Math.abs(p - parts[0][1]) <= 1);
  if (parts.length === 1) show(t('previewOne', { name: nameOf(parts[0][0]), total }));
  else if (even) show(t('previewSame', { total, each: cash(Math.round(cents / parts.length)) }));
  else show(t('previewList', { total, list: listText(parts.map(([p, v]) => `${nameOf(p)} ${cash(v)}`)) }));
  return c;
}
$('who').onchange = (e) => {
  const [all, ...rest] = boxes();
  if (e.target === all) rest.forEach((b) => { b.checked = false; });
  else all.checked = false;
  showWeights();
};
$('uneven').onchange = showWeights;
$('cCur').onchange = () => { // propose the rate that was used last for this currency
  const last = trip().costs.findLast((c) => c.cur === $('cCur').value);
  $('cRate').value = last && last.cur !== trip().cur ? num(last.rate, 8) : '';
  showCur();
};
$('costForm').addEventListener('input', () => preview());
$('costForm').addEventListener('change', () => preview());
$('costForm').onsubmit = (e) => {
  e.preventDefault();
  const c = preview(true), x = trip();
  if (!c) return;
  if (editing) x.costs[x.costs.findIndex((k) => k.id === c.id)] = c; else x.costs.push(c);
  notice = before = null;
  $('costBox').close();
  save();
};
$('cDelete').onclick = () => {
  const x = trip(), { id, name } = editing;
  $('costBox').close();
  change(['deleted', { name }], () => { x.costs = x.costs.filter((c) => c.id !== id); });
};
$('toEach').onclick = () => $('eachTitle').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
$('addCost').onclick = () => editCost(null);

// ---------- a trip and its travellers ----------
let draft = null; // the trip that the form changes; a new one is not in the list yet
function editTrip(x) {
  draft = x ? { ...x, people: x.people.map((p) => ({ ...p })) } : { id: newId(), name: '', cur: 'EUR', people: [{ id: newId(), name: '' }, { id: newId(), name: '' }], costs: [], payments: [] };
  $('tripTitle').textContent = t(x ? 'edit' : 'newTrip');
  $('tName').value = draft.name;
  $('tCur').replaceChildren(...Calc.CURS.map((k) => el('option', { value: k, selected: k === draft.cur }, k)));
  $('tCur').disabled = draft.costs.length > 0;
  $('curLocked').hidden = !draft.costs.length;
  $('tripError').textContent = '';
  $('clear').hidden = !x;
  showPeople();
  $('tripBox').showModal();
  if (!x) $('tName').focus();
}
function showPeople(focus = -1) {
  $('people').replaceChildren(...draft.people.map((p, i) => {
    const input = el('input', { type: 'text', value: p.name, maxLength: 40, autocomplete: 'off', placeholder: t('personName', { n: i + 1 }), ariaLabel: t('personName', { n: i + 1 }) });
    input.oninput = () => { p.name = input.value; };
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (i === draft.people.length - 1) addPerson(); else $('people').querySelectorAll('input')[i + 1].focus(); } };
    const label = t('remove', { name: p.name || t('personName', { n: i + 1 }) });
    const x = el('button', { type: 'button', className: 'x', ariaLabel: label, title: label }, '×');
    x.onclick = () => {
      const n = Calc.uses(draft, p.id);
      $('tripError').textContent = n ? t('inUse', { name: trip().people.find((q) => q.id === p.id).name, n }) : '';
      if (!n) { draft.people.splice(i, 1); showPeople(Math.min(i, draft.people.length - 1)); }
    };
    const dot = el('span', { className: 'bullet', ariaHidden: 'true' }); dot.style.setProperty('--c', colour(i));
    return el('div', { className: 'person' }, dot, input, x);
  }));
  $('addPerson').disabled = draft.people.length >= Calc.MAX_PEOPLE;
  if (focus >= 0) $('people').querySelectorAll('input')[focus]?.focus();
}
function addPerson() {
  if (draft.people.length >= Calc.MAX_PEOPLE) return;
  draft.people.push({ id: newId(), name: '' });
  showPeople(draft.people.length - 1);
}
$('addPerson').onclick = addPerson;
$('tripForm').onsubmit = (e) => {
  e.preventDefault();
  const fail = (...m) => { $('tripError').textContent = t(...m); };
  draft.name = $('tName').value.trim();
  draft.cur = $('tCur').value;
  if (!draft.name) return fail('needTripName');
  const gone = draft.people.filter((p) => !p.name.trim()), stuck = gone.find((p) => Calc.uses(draft, p.id)); // empty rows are left out
  if (stuck) return fail('inUse', { name: nameOf(stuck.id), n: Calc.uses(draft, stuck.id) });
  draft.people = draft.people.filter((p) => !gone.includes(p)).map((p) => ({ ...p, name: p.name.trim() }));
  if (!draft.people.length) { showPeople(); return fail('needPeople'); }
  const at = trips.findIndex((x) => x.id === draft.id);
  if (at < 0) trips.push(draft); else trips[at] = draft;
  current = draft.id;
  notice = before = null;
  $('tripBox').close();
  save();
};
$('new').onclick = () => editTrip(null);
$('edit').onclick = () => editTrip(trip());
$('trips').onchange = () => { const id = $('trips').value; if (id) { current = id; notice = before = null; save(); } else { render(); editTrip(null); } };
$('example').onclick = () => { const x = Example.trip(lang, newId()); trips.push(x); current = x.id; save(); };

function showPerson(p, sum) {
  const rows = sum.costs.flatMap(({ cost, parts }) => parts.filter(([id]) => id === p.id).map(([, c]) => el('tr', {}, el('th', { scope: 'row' }, cost.name), el('td', { className: 'n' }, cash(c)))));
  $('personTitle').textContent = p.name;
  $('personRows').replaceChildren(...(rows.length ? [...rows, el('tr', { className: 'sum' }, el('th', { scope: 'row' }, t('personTotal')), el('td', { className: 'n' }, cash(sum.each.get(p.id))))] : [el('tr', {}, el('td', {}, t('noCosts', { name: p.name })))]));
  $('personBox').showModal();
}

// ---------- sharing ----------
function overview() {
  const x = trip(), sum = Calc.sum(x);
  const lines = [x.name, t('total', { sum: cash(sum.total) }), '', ...x.people.map((p) => `${p.name}: ${cash(sum.each.get(p.id))}`)];
  if (sum.transfers.length) lines.push('', `${t('settle')}:`, ...sum.transfers.map((m) => `${t('pays', { from: nameOf(m.from), to: nameOf(m.to) })} ${cash(m.cents)}`));
  return lines.join('\n');
}
async function copy(make) {
  try { await navigator.clipboard.writeText(await make()); $('shareState').textContent = t('copied'); } catch { $('shareState').textContent = t('copyFail'); }
}
const fileName = () => `${trip().name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || t('app')}.json`;
$('share').onclick = () => { $('shareState').textContent = ''; $('copyLink').hidden = !onWeb; $('shareBox').showModal(); };
$('copyText').onclick = () => copy(overview);
$('copyLink').onclick = () => copy(async () => `${location.origin}${location.pathname}#${await Calc.pack(trip())}`);
$('saveFile').onclick = () => { download(fileName(), JSON.stringify(trip(), null, 1), 'application/json'); $('shareState').textContent = t('saved'); };
$('saveCsv').onclick = () => {
  const x = trip(), sum = Calc.sum(x), v = (c) => c / 10 ** Calc.digits(x.cur);
  download(t('outCsv'), Kit.toCsv([[t('csvWhat'), t('csvKind'), t('csvPayer'), `${t('csvTotal')} (${x.cur})`, ...x.people.map((p) => p.name)],
    ...sum.costs.map(({ cost, cents, parts }) => [cost.name, t('cat_' + cost.cat), cost.payer ? nameOf(cost.payer) : '', v(cents), ...x.people.map((p) => v(parts.find(([id]) => id === p.id)?.[1] || 0))]),
    [t('csvTotal'), '', '', v(sum.total), ...x.people.map((p) => v(sum.each.get(p.id)))]], lang));
  $('shareState').textContent = t('saved');
};
function receive(x) {
  if (!x) return say('badTrip');
  const add = (y) => { trips.push(y); current = y.id; notice = ['opened', { name: y.name }]; before = null; save(); };
  const at = trips.findIndex((y) => y.id === x.id);
  if (at < 0) return add(x);
  if (JSON.stringify(trips[at]) === JSON.stringify(x)) { current = x.id; notice = before = null; return save(); }
  $('sameTitle').textContent = t('sameTitle', { name: trips[at].name });
  $('sameBoth').onclick = () => { $('sameBox').close(); add({ ...x, id: newId(), name: t('copyOf', { name: x.name }).slice(0, 80) }); };
  $('sameReplace').onclick = () => { $('sameBox').close(); change(['opened', { name: x.name }], () => { trips[at] = x; current = x.id; }); };
  $('sameBox').showModal();
}
async function openFile(file) {
  let x = null;
  try { if (file.size < 5e6) x = Calc.clean(JSON.parse(await readText(file))); } catch { /* not a trip */ }
  receive(x);
}
async function openLink() {
  const text = location.hash.slice(1);
  if (!text) return;
  history.replaceState(null, '', location.pathname + location.search);
  receive(await Calc.unpack(text));
}
// Not onFiles from the kit: that blocks internet, and here no private files are opened.
$('files').onchange = (e) => { const [file] = e.target.files; e.target.value = ''; if (file) openFile(file); };
addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); $('hint').hidden = false; } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('hint').hidden = true; });
addEventListener('drop', (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); $('hint').hidden = true; if (!document.querySelector('dialog[open]')) openFile(e.dataTransfer.files[0]); });

// ---------- the website: install on a phone, work offline, update ----------
let asked = 0;
async function checkWeb() {
  if (Date.now() - asked < 36e5) return;
  asked = Date.now();
  try {
    const v = (await (await fetch('tool.js', { cache: 'no-store' })).text()).match(/version: '(\d+\.\d+\.\d+)'/)?.[1];
    if (v && Kit.isNewer(v, TOOL.version)) { $('webText').dataset.v = v; $('web').hidden = false; render(); }
  } catch { asked = 0; } // offline
}
if (onWeb) {
  document.head.append(el('link', { rel: 'manifest', href: 'manifest.json' }), el('link', { rel: 'apple-touch-icon', href: 'icon-180.png' }));
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  checkWeb();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkWeb(); });
}
$('webInstall').onclick = () => location.reload(); // sw.js always asks the website for the newest files first

// ---------- start ----------
$('undo').onclick = () => { ({ trips, current } = JSON.parse(before)); notice = before = null; save(); };
document.querySelectorAll('.cancel').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
addEventListener('storage', (e) => { if (e.key === `${TOOL.id}:trips` && !document.querySelector('dialog[open]')) { load(); render(); } }); // changed in another tab
addEventListener('hashchange', openLink);
load();
start();
$('clear').onclick = () => { // the kit reloads the page here; this tool deletes the open trip
  const x = trip();
  $('tripBox').close();
  change(['deleted', { name: x.name }], () => { trips = trips.filter((y) => y !== x); });
};
openLink();
