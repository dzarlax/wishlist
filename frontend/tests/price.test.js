import { expect, it } from 'vitest';
import { parsePrice } from '../src/lib/utils/price.js';

it.each([
  ['1 299,00 €', 1299, 'EUR'],
  ['1\u00a0299,00 €', 1299, 'EUR'],
  ['1.299,00 €', 1299, 'EUR'],
  ['1299,00 €', 1299, 'EUR'],
  ['$1,299.00', 1299, 'USD'],
  ['$3,999', 3999, 'USD'],
  ['18.990 RSD', 18990, 'RSD'],
  ['1.234.567 RSD', 1234567, 'RSD'],
  ['26.40$', 26.4, 'USD'],
  ['12,5 EUR', 12.5, 'EUR'],
  ['5000 дин.', 5000, 'RSD'],
  ['100-200 €', 100, 'EUR'],
  ['92', 92, 'EUR'],
  ['0 €', 0, 'EUR'],
])('parses %s', (text, amount, currency) => {
  expect(parsePrice(text)).toEqual({ amount, currency });
});

it.each([null, undefined, '', 'free', '5000 ₽', '£20', 'CHF 100', 'A$20'])(
  'does not guess for %s',
  (text) => expect(parsePrice(text)).toBeNull()
);
