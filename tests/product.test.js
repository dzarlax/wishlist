const assert = require('node:assert/strict');
const test = require('node:test');
const { extractMetadata } = require('../server/utils/metadata');
const { parseAmount, keepPageFacts } = require('../server/utils/product');

const ld = data => `<script type="application/ld+json">${typeof data === 'string' ? data : JSON.stringify(data)}</script>`;
const offer = (price, priceCurrency = 'RSD', url) => ({ '@type': 'Offer', price, priceCurrency, url });
async function read(html, url = 'https://www.shop.example/p/lamp') {
  const { name, image, price_amount: amount, price_currency: currency } = await extractMetadata(url, { fetchHtml: async () => ({ html }) });
  return { name, image, amount, currency };
}

test('price text is read in the formats shops use', () => {
  const cases = [
    [2990, 2990], ['5290', 5290], ['16990.00', 16990], ['2,990.00', 2990], ['2.832,00', 2832], ['16.990', 16990],
    ['59,00', 59], ['1.234.567', 1234567], ['4.0', 4], ['', null], ['0', null], [0, null], ['from 5', null], ['-5', null], [null, null], [{}, null]
  ];
  for (const [text, amount] of cases) assert.equal(parseAmount(text), amount, String(text));
});

test('product data gives the name, the picture and the price', async () => {
  const product = { '@type': 'Product', name: 'Lamp &amp; shade', image: [{ '@type': 'ImageObject', url: '/lamp.jpg' }], offers: offer('2,990.00') };
  const expected = { name: 'Lamp & shade', image: 'https://www.shop.example/lamp.jpg', amount: 2990, currency: 'RSD' };
  assert.deepEqual(await read('<title>Lamp | Shop</title>' + ld(product)), expected);
  assert.deepEqual(await read(ld('{broken') + ld({ '@graph': [{ '@type': 'WebPage' }, product] })), expected);
  assert.deepEqual(await read(ld([null, 5, { '@type': 'ItemPage', mainEntity: product }])), expected);
});

test('the current price wins over a crossed out one', async () => {
  const priceSpecification = [{ price: '4300', priceCurrency: 'RSD', priceType: 'https://schema.org/StrikethroughPrice' }, { price: '3010', priceCurrency: 'RSD' }];
  const page = ld({ '@type': 'Product', name: 'Tea', offers: [{ '@type': 'Offer', priceSpecification }] })
    + '<meta property="product:price:amount" content="4300"><meta property="product:price:currency" content="RSD">';
  assert.equal((await read(page)).amount, 3010);
});

test('the price belongs to the variant in the link', async () => {
  const variant = (name, price, url) => ({ '@type': 'Product', name, offers: offer(price, 'RSD', url) });
  const group = urls => ld({ '@type': 'ProductGroup', name: 'Towel', hasVariant: [variant('Red', 799, urls[0]), variant('Blue', 1499, urls[1])] });
  const meta = '<meta property="og:price:amount" content="999"><meta property="og:price:currency" content="RSD">';
  assert.equal((await read(group(['/p/red', '/p/lamp']) + meta)).amount, 1499);
  assert.equal((await read(group(['/p/lamp?v=1', '/p/lamp?v=2']) + meta)).amount, 999);
  assert.equal((await read(group(['/p/lamp?v=1', '/p/lamp?v=2']))).amount, 799);
  const priced = offers => ld({
    '@type': 'ProductGroup', name: 'Towel', offers,
    hasVariant: [variant('Red', 10, '/p/red'), variant('Blue', 20, '/p/lamp')]
  });
  assert.equal((await read(priced({ '@type': 'AggregateOffer', lowPrice: 10, priceCurrency: 'EUR' }))).amount, 20, 'not the lowest price of the group');
  assert.equal((await read(priced(offer(25)))).amount, 25, 'an exact price of the page');
});

test('an unsupported currency gives no price', async () => {
  assert.deepEqual(await read(ld({ '@type': 'Product', name: 'Set', offers: offer('4.0', 'GBP') })), { name: 'Set', image: null, amount: null, currency: null });
});

test('other products listed on the page are ignored', async () => {
  const list = { '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', item: { '@type': 'Product', name: 'Other', offers: offer(5) } }] };
  assert.deepEqual(await read('<title>Lamps | Shop</title>' + ld(list)), { name: 'Lamps', image: null, amount: null, currency: null });
});

test('the name of the shop is not a gift', async () => {
  const cases = [
    ['Lamp – Shop', 'Lamp'], ['Shop | Everything for home', null], ['Lamp - Black | Ideas | Shop.example', 'Lamp - Black'], ['Lamp - shop', 'Lamp'],
    ['Shop.example', null], ['Shop Srbija | shop online Srbija', null], ['Shop Srbija', null], ['Shop classic wooden lamp', 'Shop classic wooden lamp']
  ];
  for (const [title, name] of cases) assert.equal((await read(`<title>${title}</title>`)).name, name, title);
  assert.equal((await read('<meta property="og:site_name" content="Nice Things"><title>Lamp | Nice Things</title>')).name, 'Lamp');
});

test('a sold out product that leads to its section gives no name', async () => {
  const name = async finalUrl => (await extractMetadata('https://shop.example/chairs/camping/red', {
    fetchHtml: async () => ({ html: '<title>Camping chairs | Shop</title>', finalUrl })
  })).name;
  assert.equal(await name('https://shop.example/chairs/camping'), null);
  assert.equal(await name('https://shop.example/'), null);
  assert.equal(await name('https://shop.example/chairs/camping/red-2'), 'Camping chairs');
  assert.equal(await name('https://shop.example/chairs/camping/red/'), 'Camping chairs');
});

test('the shop is also removed from the name in product data', async () => {
  assert.equal((await read(ld({ '@type': 'Product', name: 'Lamp - Black - Shop' }))).name, 'Lamp - Black');
  assert.equal((await read(ld({ '@type': 'Product', name: 'Shop' }))).name, 'Shop');
});

test('deep or huge product data does not stop the server', async () => {
  assert.equal((await read(ld('['.repeat(200000) + ']'.repeat(200000)))).name, null);
  assert.equal((await read(ld(Array(100000).fill({ '@type': 'Thing' })))).name, null);
});

test('AI does not replace the price, picture and link of the page', () => {
  const gift = { name: 'Lamp', price: '50 €', image_url: 'https://guess.example/x.jpg', link: null };
  const url = 'https://shop.example/p';
  assert.deepEqual(keepPageFacts(gift, { name: 'Lamp', image: 'https://shop.example/l.jpg', price_amount: 1.234, price_currency: 'EUR' }, url),
    { name: 'Lamp', price: '1.23 EUR', image_url: 'https://shop.example/l.jpg', link: url });
  const unknown = { name: 'Lamp', price: null, image_url: null, link: url };
  assert.deepEqual(keepPageFacts(gift, {}, url), unknown, 'the shop refused to answer');
  assert.deepEqual(keepPageFacts(gift, { name: null, image: 'https://shop.example/logo.png', price_amount: null }, url), unknown);
});
