const sharp = require('sharp');
const publicFetch = require('./publicFetch');

// Pictures come from any site, so decode one at a time and keep nothing in memory.
sharp.concurrency(1);
sharp.cache(false);

const FORMATS = ['jpeg', 'png', 'webp', 'gif', 'heif']; // heif includes AVIF; no SVG
const MAX_SIDE = 1000;
const MAX_PIXELS = 40e6;
const MAX_ATTEMPTS = 5;
const RETRY_AFTER_MS = 60 * 60 * 1000;
const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;

/** Re-encode a downloaded picture: smaller, without metadata, and certainly a picture. */
async function toWebp(input) {
  const { format } = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
  if (!FORMATS.includes(format)) throw new Error(`Unsupported picture format: ${format}`);
  return sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .timeout({ seconds: 20 })
    .toBuffer();
}

/**
 * Makes copies of gift pictures in the background, one after another. Shops delete
 * pictures and block other sites, so gifts would lose them. A failure never affects
 * the gift: the page then shows the original address.
 */
function createImageCopies(images, { fetchImage = url => publicFetch.fetchPublicImage(url), log = console } = {}) {
  const queued = new Set();
  let queue = Promise.resolve();

  async function copy(url) {
    try {
      if (await images.hasCopy(url)) return;
      const { data } = await fetchImage(url);
      await images.saveCopy(url, await toWebp(data));
    } catch (error) {
      log.warn(`Picture copy failed (${error.code || error.message})`);
      await images.saveFailure(url);
    }
  }

  /** Resolves when this and all earlier pictures are done. */
  function add(url) {
    if (!url || queued.has(url)) return queue;
    queued.add(url);
    queue = queue
      .then(() => copy(url))
      .catch(error => log.error('Picture copy could not be saved:', error.message))
      .finally(() => queued.delete(url));
    return queue;
  }

  /** Remove copies that no gift uses and make the missing ones. */
  async function sync() {
    await images.deleteUnused();
    const missing = await images.findMissing({ maxAttempts: MAX_ATTEMPTS, retryBefore: Date.now() - RETRY_AFTER_MS });
    missing.forEach(add);
    await queue;
  }

  function start() {
    const run = () => sync().catch(error => log.error('Picture copies could not be updated:', error.message));
    setInterval(run, SYNC_INTERVAL_MS).unref();
    return run();
  }

  return { add, sync, start };
}

module.exports = { createImageCopies, toWebp };
