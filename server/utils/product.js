const { Parser } = require('htmlparser2');

const CURRENCIES = ['EUR', 'USD', 'RSD'];
const MAX_NODES = 5000;
const MAX_NAME = 200;

const list = value => (Array.isArray(value) ? value : [value]).filter(Boolean);
const compact = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Read a price from a page: 2990, "2,990.00", "2.832,00", "16.990". */
function parseAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.replace(/[\s'’]/g, '');
  if (!/^\d[\d.,]*$/.test(text)) return null;
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  let amount;
  if (last === -1) {
    amount = Number(text);
  } else {
    const both = text.includes('.') && text.includes(',');
    const repeated = text.indexOf(text[last]) !== last;
    // One separator before exactly three digits marks thousands, as in "16.990".
    const decimal = !repeated && (both || text.length - last - 1 !== 3);
    const digits = part => part.replace(/[.,]/g, '');
    amount = Number(decimal ? `${digits(text.slice(0, last))}.${digits(text.slice(last + 1))}` : digits(text));
  }
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** A price in a currency that a gift can have. Others are left out rather than shown as wrong ones. */
function toPrice(amount, currency) {
  const code = String(currency || '').trim().toUpperCase();
  const value = parseAmount(amount);
  return value !== null && CURRENCIES.includes(code) ? { amount: value, currency: code } : null;
}

function decodeEntities(text) {
  if (!/&[#\w]+;/.test(text)) return text;
  let result = '';
  const parser = new Parser({ ontext(part) { result += part; } });
  parser.write(text);
  parser.end();
  return result;
}

function cleanName(value) {
  if (typeof value !== 'string') return null;
  return decodeEntities(value).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim() || null;
}

const hasType = (node, ...types) => list(node['@type']).some(type => types.includes(type));

/** Find the product the page is about. Lists of other products are not searched. */
function findProduct(blocks) {
  const queue = [];
  for (const block of blocks) {
    try { queue.push(JSON.parse(block)); } catch { /* shops do publish broken JSON */ }
  }
  const products = [];
  for (let i = 0; i < queue.length && i < MAX_NODES; i++) {
    const node = queue[i];
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const item of node.slice(0, MAX_NODES)) queue.push(item);
      continue;
    }
    if (hasType(node, 'Product', 'ProductGroup') && cleanName(node.name)) products.push(node);
    if (node['@graph']) queue.push(node['@graph']);
    if (node.mainEntity) queue.push(node.mainEntity);
  }
  return products.find(product => product.offers || product.hasVariant) || products[0] || null;
}

function offerPrice(offers) {
  for (const offer of list(offers)) {
    // priceSpecification also holds old, crossed out prices.
    const current = list(offer.priceSpecification).find(item => !item.priceType) || {};
    const price = toPrice(offer.price ?? offer.lowPrice ?? current.price, offer.priceCurrency ?? current.priceCurrency);
    if (price) return price;
  }
  return null;
}

function pathOf(address, base) {
  try { return new URL(address, base).pathname.replace(/\/$/, ''); } catch { return null; }
}

/** The variant the link leads to; null when the link does not tell variants apart. */
function linkedVariantPrice(variants, url) {
  const path = pathOf(url);
  const linked = variants.filter(variant => list(variant.offers).some(offer => offer.url && pathOf(offer.url, url) === path));
  return linked.length === 1 ? offerPrice(linked[0].offers) : null;
}

function productImage(product) {
  const image = list(product?.image)[0];
  const address = typeof image === 'string' ? image : image?.url || image?.contentUrl;
  return typeof address === 'string' ? address : null;
}

/** Returns a function that tells whether a part of a title is only the name of the shop. */
function shopMatcher(siteName, url) {
  const host = new URL(url).hostname.split('.');
  const brand = compact(host.at(-2));
  const names = [compact(siteName), brand, compact(host.slice(-2).join('.'))].filter(name => name.length > 1);
  return part => {
    const value = compact(part);
    const short = part.trim().split(/\s+/).length < 3;
    return !value || names.some(name => value === name
      || (value.length > 3 && name.startsWith(value))
      || (short && name === brand && value.startsWith(name)));
  };
}

/** "Garden chair - Shop" -> "Garden chair" */
function dropShop(text, isShop) {
  const parts = text.split(/(\s+[-–—]\s+)/);
  while (parts.length > 1 && isShop(parts.at(-1))) parts.splice(-2);
  return parts.join('');
}

/** Null when the title starts with the shop: such pages are entry or error pages, "Amazon.com" or "Shop | Everything for home". */
function nameFromTitle(title, isShop) {
  const part = cleanName(title)?.split(/\s*\|\s*/)[0];
  if (!part || isShop(part)) return null;
  const name = dropShop(part, isShop);
  return isShop(name) ? null : name;
}

/** Shops send links to sold out products to the section above: /chairs/lamp -> /chairs. */
function leadsToSection(url, finalUrl) {
  const from = pathOf(url);
  const to = finalUrl ? pathOf(finalUrl) : from;
  return to !== null && from !== to && from.startsWith(`${to}/`);
}

/**
 * Read a product from the data shops publish for search engines and link previews.
 * @returns {{ name: string|null, image: string|null, price: { amount: number, currency: string }|null }}
 */
function readProduct({ jsonLd, title, siteName, metaPrice, metaCurrency, url, finalUrl }) {
  const isShop = shopMatcher(siteName, url);
  const product = findProduct(jsonLd);
  const variants = list(product?.hasVariant);
  // "From 10 EUR" for a whole group is less exact than the price of the variant in the link.
  const isRange = offer => hasType(offer, 'AggregateOffer') || offer.price == null && offer.lowPrice != null;
  const price = offerPrice(list(product?.offers).filter(offer => !isRange(offer)))
    || linkedVariantPrice(variants, url)
    || offerPrice(product?.offers)
    || toPrice(metaPrice, metaCurrency)
    || offerPrice(variants[0]?.offers);
  return {
    name: product ? dropShop(cleanName(product.name), isShop)
      : leadsToSection(url, finalUrl) ? null : nameFromTitle(title, isShop),
    image: productImage(product),
    price
  };
}

/**
 * For a link, AI sees no more than the title and the description of the page, so it would make up
 * the price and the picture. They come from the page or stay empty.
 */
function keepPageFacts(gift, metadata, url) {
  return {
    ...gift,
    link: url,
    // Without a product the picture is only the logo of the shop.
    image_url: (metadata.name && metadata.image) || null,
    price: metadata.price_amount == null ? null : `${metadata.price_amount.toFixed(2)} ${metadata.price_currency}`
  };
}

module.exports = { readProduct, parseAmount, keepPageFacts };
