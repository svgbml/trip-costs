'use strict';
// The money, without a screen. Amounts are whole cents (or the smallest unit of the currency).
//
// trip = { id, name, cur, people: [{ id, name }], costs: [cost], payments: [{ id, from, to, cents }] }
// cost = { id, name, cat, amount, cur, rate, times, per, who, payer }
//   amount  in the smallest unit of cost.cur      rate   how much of the trip currency one unit of cost.cur is worth
//   times   for example 3 nights                  per    'total': amount is for everyone together, 'person': amount is per share
//   who     'all', or [[person id, shares], ...]  payer  person id, or '' while nobody has paid
const Calc = {
  MAX_PEOPLE: 20,
  CATS: ['transport', 'stay', 'food', 'fun', 'other'],
  CURS: ['EUR', 'GBP', 'USD', 'CHF', 'DKK', 'SEK', 'NOK', 'ISK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY', 'MAD', 'EGP', 'AUD', 'CAD', 'NZD', 'JPY', 'CNY', 'KRW', 'THB', 'IDR', 'VND', 'INR', 'ZAR', 'BRL', 'MXN'],
  digits: (cur) => new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits,

  // Text to cents. '1.234' and '1,234' are thousands, '12,5' and '12.50' are not. Null if it is not an amount.
  money(text, cur) {
    let s = String(text).trim().replace(/[\s\u00a0\u202f']/g, '').replace(/^[^\d.,+-]+|[^\d.,]+$/g, '');
    if (/^[+-]?[1-9]\d{0,2}([.,]\d{3})$/.test(s)) s = s.replace(/[.,]/, '');
    const n = Kit.number(s);
    if (n === null || /e/i.test(s)) return null;
    const cents = Math.round(Number(`${n}e${Calc.digits(cur)}`));
    return Number.isSafeInteger(cents) && Math.abs(cents) <= 1e11 ? cents : null;
  },
  shares: (trip, cost) => (cost.who === 'all' ? trip.people.map((p) => [p.id, 1]) : cost.who),
  // One unit of the cost (amount × times) in the trip currency.
  base(trip, cost) {
    const n = cost.amount * cost.times;
    return cost.cur === trip.cur ? n : Math.round(Number((n * cost.rate * 10 ** (Calc.digits(trip.cur) - Calc.digits(cost.cur))).toPrecision(14)));
  },
  // Divides cents so that the parts add up exactly. Leftover cents go to whoever lost most by rounding so far (carry).
  split(cents, shares, carry = new Map()) {
    const sign = Math.sign(cents), sum = shares.reduce((a, [, w]) => a + w, 0);
    const parts = shares.map(([id, w], i) => {
      const exact = Math.abs(cents) * w / sum, floor = Math.floor(exact + 1e-7);
      return { id, i, exact: exact * sign, floor, need: (exact - floor) + (carry.get(id) || 0) * sign };
    });
    let left = Math.abs(cents) - parts.reduce((a, p) => a + p.floor, 0);
    for (const p of [...parts].sort((a, b) => (Math.abs(b.need - a.need) > 1e-6 ? b.need - a.need : a.i - b.i))) if (left > 0) { p.floor++; left--; }
    return parts.map((p) => {
      const got = p.floor * sign || 0;
      carry.set(p.id, (carry.get(p.id) || 0) + p.exact - got);
      return [p.id, got];
    });
  },
  // Everything the screen shows about a trip.
  sum(trip) {
    const zero = () => new Map(trip.people.map((p) => [p.id, 0]));
    const each = zero(), balance = zero(), carry = new Map(), cats = {};
    let total = 0, unpaid = 0;
    const costs = trip.costs.map((cost) => {
      const shares = Calc.shares(trip, cost), base = Calc.base(trip, cost);
      const parts = cost.per === 'person' ? shares.map(([id, w]) => [id, Math.round(base * w)]) : Calc.split(base, shares, carry);
      const cents = parts.reduce((a, [, c]) => a + c, 0);
      for (const [id, c] of parts) { each.set(id, each.get(id) + c); if (cost.payer) balance.set(id, balance.get(id) - c); }
      if (cost.payer) balance.set(cost.payer, balance.get(cost.payer) + cents); else unpaid += cents;
      total += cents;
      cats[cost.cat] = (cats[cost.cat] || 0) + cents;
      return { cost, cents, parts };
    });
    for (const p of trip.payments) { balance.set(p.from, balance.get(p.from) + p.cents); balance.set(p.to, balance.get(p.to) - p.cents); }
    return { costs, each, balance, total, unpaid, cats, transfers: Calc.settle(balance) };
  },
  // Who pays whom: the biggest debt goes to the biggest credit first, so never more payments than people minus one.
  settle(balance) {
    const left = [...balance], out = [];
    for (;;) {
      const from = left.reduce((a, b) => (b[1] < a[1] ? b : a), ['', 0]), to = left.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
      const cents = Math.min(-from[1], to[1]);
      if (!(cents > 0)) return out;
      from[1] += cents; to[1] -= cents;
      out.push({ from: from[0], to: to[0], cents });
    }
  },
  // A person can only leave the trip if no cost or payment names them.
  uses: (trip, id) => trip.costs.filter((c) => c.payer === id || (c.who !== 'all' && c.who.some(([p]) => p === id))).length
    + trip.payments.filter((p) => p.from === id || p.to === id).length,
  // One or two letters per person, different for everyone where the names allow it.
  initials(people) {
    const up = (s, n) => [...s.trim()].slice(0, n).join('').toUpperCase();
    return people.map(({ name }, i) => {
      const same = people.filter((p) => up(p.name, 1) === up(name, 1));
      if (same.length === 1) return up(name, 1);
      const two = (s) => { const w = s.trim().split(/\s+/); return w.length > 1 ? up(w[0], 1) + up(w.at(-1), 1) : up(s, 2); };
      return same.filter((p) => two(p.name) === two(name)).length === 1 ? two(name) : up(name, 1) + (people.slice(0, i + 1).filter((p) => up(p.name, 1) === up(name, 1)).length);
    });
  },
  // Checks a trip from a file, a link or storage. Returns a clean copy, or null if something is wrong with it.
  clean(x) {
    try {
      const need = (ok) => { if (!ok) throw new Error('trip'); };
      const str = (s, max) => { need(typeof s === 'string' && s.trim() && s.length <= max); return s.trim(); };
      const id = (s) => { need(typeof s === 'string' && /^[a-z0-9]{1,20}$/.test(s)); return s; };
      const int = (n, min, max) => { need(Number.isSafeInteger(n) && n >= min && n <= max); return n; };
      const cur = (c) => { need(Calc.CURS.includes(c)); return c; };
      const list = (a, max) => { need(Array.isArray(a) && a.length <= max); return a; };
      const unique = (a) => { need(new Set(a).size === a.length); return a; };
      const people = list(x.people, Calc.MAX_PEOPLE).map((p) => ({ id: id(p.id), name: str(p.name, 40) }));
      need(people.length);
      const ids = unique(people.map((p) => p.id)), known = (p) => { need(ids.includes(p)); return p; };
      const trip = { id: id(x.id), name: str(x.name, 80), cur: cur(x.cur), people };
      trip.costs = list(x.costs, 2000).map((c) => {
        const who = c.who === 'all' ? 'all' : list(c.who, ids.length).map(([p, w]) => { need(typeof w === 'number' && w > 0 && w <= 1000); return [known(p), w]; });
        need(who.length);
        if (who !== 'all') unique(who.map(([p]) => p));
        need(typeof c.rate === 'number' && c.rate > 0 && c.rate <= 1e6 && ['total', 'person'].includes(c.per) && Calc.CATS.includes(c.cat));
        return { id: id(c.id), name: str(c.name, 80), cat: c.cat, amount: int(c.amount, -1e11, 1e11), cur: cur(c.cur), rate: c.rate, times: int(c.times, 1, 999), per: c.per, who, payer: c.payer ? known(c.payer) : '' };
      });
      trip.payments = list(x.payments, 2000).map((p) => { need(p.from !== p.to); return { id: id(p.id), from: known(p.from), to: known(p.to), cents: int(p.cents, 1, 1e13) }; });
      unique(trip.costs.map((c) => c.id)); unique(trip.payments.map((p) => p.id));
      return trip;
    } catch { return null; }
  },
  // A whole trip as text that fits in a link, and back.
  async pack(trip) {
    const zip = new Blob([JSON.stringify(trip)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    let s = '';
    for (const b of new Uint8Array(await new Response(zip).arrayBuffer())) s += String.fromCharCode(b);
    return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  },
  async unpack(text) {
    try {
      const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const parts = [];
      for (let size = 0; ;) { // stop at 2 MB, so that a crafted link cannot fill the memory
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.length) > 2e6) { reader.cancel(); return null; }
        parts.push(value);
      }
      return Calc.clean(JSON.parse(await new Blob(parts).text()));
    } catch { return null; }
  },
};
globalThis.Calc = Calc;
