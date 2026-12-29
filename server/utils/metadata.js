const { Parser } = require('htmlparser2');
const { fetchPublicHtml } = require('./publicFetch');

// Tag values in order of preference, keyed as collected by readTags().
const SOURCES = {
  title: ['property:og:title', 'name:twitter:title', 'title'],
  description: ['property:og:description', 'name:twitter:description', 'name:description'],
  image: ['property:og:image', 'name:twitter:image', 'link:image_src'],
  url: ['property:og:url']
};

/** Collect the first value of every meta tag, <link rel="image_src"> and <title>, without building a DOM. */
function readTags(html) {
  const tags = new Map();
  const add = (key, value) => { if (value && !tags.has(key)) tags.set(key, value); };
  let title = null;

  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === 'meta') {
        if (attributes.property) add(`property:${attributes.property}`, attributes.content);
        if (attributes.name) add(`name:${attributes.name}`, attributes.content);
      } else if (name === 'link' && attributes.rel === 'image_src') {
        add('link:image_src', attributes.href);
      } else if (name === 'title') {
        title = '';
      }
    },
    ontext(text) { if (title !== null) title += text; },
    onclosetag(name) {
      if (name !== 'title' || title === null) return;
      add('title', title);
      title = null;
    }
  });
  parser.write(html);
  parser.end();
  return tags;
}

/**
 * Extract Open Graph / meta tag metadata from a URL.
 * Returns { title, description, image, url }
 */
async function extractMetadata(url, { fetchHtml = fetchPublicHtml } = {}) {
  const { html } = await fetchHtml(url);
  const tags = readTags(html);
  const pick = field => SOURCES[field].map(key => tags.get(key)).find(Boolean) || null;

  const metadata = {
    title: pick('title'),
    description: pick('description'),
    image: pick('image'),
    url: pick('url') || url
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
