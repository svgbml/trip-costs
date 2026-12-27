'use strict';
// Invented trip. The names of the costs follow the language on the screen.
globalThis.Example = {
  trip(lang, id) {
    const nl = lang === 'nl', w = (...ids) => ids.map((p) => [p, 1]);
    const c = (n, cat, dutch, english, amount, more = {}) => ({ id: `c${n}`, name: nl ? dutch : english, cat, amount, cur: 'EUR', rate: 1, times: 1, per: 'total', who: 'all', payer: '', ...more });
    return {
      id, name: nl ? 'Kopenhagen met de trein' : 'Copenhagen by train', cur: 'EUR',
      people: [['a', 'Noor'], ['b', 'Sem'], ['c', 'Yara'], ['d', 'Daan'], ['e', 'Lotte']].map(([i, name]) => ({ id: i, name })),
      costs: [
        c(1, 'transport', 'Treinkaartjes', 'Train tickets', 11890, { per: 'person', payer: 'a' }),
        c(2, 'transport', 'Fiets in de trein', 'Bicycle on the train', 1200, { times: 2, who: w('d'), payer: 'a' }),
        c(3, 'stay', 'Appartement', 'Apartment', 18600, { times: 3, payer: 'c' }),
        c(4, 'stay', 'Extra nacht hostel', 'Extra hostel night', 6400, { who: w('b', 'e'), payer: 'b' }),
        c(5, 'food', 'Boodschappen', 'Groceries', 64250, { cur: 'DKK', rate: 0.134, payer: 'e' }),
        c(6, 'food', 'Verjaardagsdiner', 'Birthday dinner', 21000, { who: w('a', 'b', 'c', 'd') }),
        c(7, 'fun', 'Museum', 'Museum', 14500, { cur: 'DKK', rate: 0.134, per: 'person', who: w('a', 'c', 'e') }),
        c(8, 'fun', 'Boot huren', 'Boat hire', 9500, { who: [['a', 1], ['b', 2], ['d', 2]], payer: 'd' }),
        c(9, 'other', 'Reisverzekering', 'Travel insurance', 1875, { who: w('c') }),
      ],
      payments: [],
    };
  },
};
