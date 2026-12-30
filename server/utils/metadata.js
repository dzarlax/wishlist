const { Parser } = require('htmlparser2');
const { fetchPublicHtml } = require('./publicFetch');
const { readProduct } = require('./product');

// Tag values in order of preference, keyed as collected by readTags().
const SOURCES = {
  title: ['property:og:title', 'name:twitter:title', 'title'],
  description: ['property:og:description', 'name:twitter:description', 'name:description'],
  image: ['property:og:image', 'name:twitter:image', 'link:image_src'],
  url: ['property:og:url'],
  siteName: ['property:og:site_name'],
  price: ['property:product:price:amount', 'property:og:price:amount', 'name:product:price:amount'],
  currency: ['property:product:price:currency', 'property:og:price:currency', 'name:product:price:currency']
};

/** Collect the first value of every meta tag, <link rel="image_src"> and <title>, and all JSON-LD, without building a DOM. */
function readTags(html) {
  const tags = new Map();
  const add = (key, value) => { if (value && !tags.has(key)) tags.set(key, value); };
  const jsonLd = [];
  let title = null;
  let script = null;

  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === 'meta') {
        if (attributes.property) add(`property:${attributes.property}`, attributes.content);
        if (attributes.name) add(`name:${attributes.name}`, attributes.content);
      } else if (name === 'link' && attributes.rel === 'image_src') {
        add('link:image_src', attributes.href);
      } else if (name === 'title') {
        title = '';
      } else if (name === 'script' && /^application\/ld\+json\b/i.test(attributes.type || '')) {
        script = '';
      }
    },
    ontext(text) {
      if (title !== null) title += text;
      if (script !== null) script += text;
    },
    onclosetag(name) {
      if (name === 'script' && script !== null) {
        jsonLd.push(script);
        script = null;
      }
      if (name !== 'title' || title === null) return;
      add('title', title);
      title = null;
    }
  });
  parser.write(html);
  parser.end();
  return { tags, jsonLd };
}

/**
 * Extract Open Graph / meta tag metadata and product data from a URL.
 * `title` is the title of the page, `name` the product without the name of the shop,
 * or null when the page is not about a product. The price is null when its currency is not supported.
 * Returns { title, description, image, url, name, price_amount, price_currency }
 */
async function extractMetadata(url, { fetchHtml = fetchPublicHtml } = {}) {
  const { html, finalUrl } = await fetchHtml(url);
  const { tags, jsonLd } = readTags(html);
  const pick = field => SOURCES[field].map(key => tags.get(key)).find(Boolean) || null;

  const product = readProduct({
    jsonLd,
    title: pick('title'),
    siteName: pick('siteName'),
    metaPrice: pick('price'),
    metaCurrency: pick('currency'),
    url,
    finalUrl
  });

  const metadata = {
    title: pick('title'),
    description: pick('description'),
    image: pick('image') || product.image,
    url: pick('url') || url,
    name: product.name,
    price_amount: product.price?.amount ?? null,
    price_currency: product.price?.currency ?? null
  };

  // Resolve relative image URLs
  if (metadata.image && !metadata.image.startsWith('http')) {
    try {
      const baseUrl = new URL(url);
      metadata.image = new URL(metadata.image, baseUrl.origin).href;
    } catch {
      metadata.image = null;
    }
  }

  return metadata;
}

module.exports = { extractMetadata };
