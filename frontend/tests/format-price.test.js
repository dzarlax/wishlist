import { get } from 'svelte/store';
import { expect, it } from 'vitest';
import { locale } from '../src/lib/stores/locale.js';
import { formatPrice } from '../src/lib/utils/i18n.js';

const format = (language, gift) => {
  locale.set(language);
  return get(formatPrice)(gift).replace(/\s/g, ' ');
};

it.each([
  ['ru', { price_amount: 49.9, price_currency: 'EUR' }, '49,90 €'],
  ['en', { price_amount: 1299, price_currency: 'USD' }, '$1,299'],
  ['sr', { price_amount: 5400, price_currency: 'RSD' }, '5.400 RSD'],
  ['ru', { price_amount: 0, price_currency: 'EUR' }, '0 €'],
  ['ru', { price_amount: null, price: '5000 ₽ + delivery' }, '5000 ₽ + delivery'],
  ['ru', { price_amount: 5, price_currency: '???', price_display: '5 ???' }, '5 ???'],
  ['ru', { price_amount: null, price: null }, ''],
])('formats a price in %s', (language, gift, expected) => {
  expect(format(language, gift)).toBe(expected);
});
