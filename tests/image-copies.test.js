const assert = require('node:assert/strict');
const test = require('node:test');
const { Readable } = require('node:stream');
const sharp = require('sharp');
const { createImageCopies, toWebp } = require('../server/utils/imageCopies');
const { fetchPublicImage } = require('../server/utils/publicFetch');
const GiftImageModel = require('../server/models/GiftImage');
const { SqliteAdapter } = require('../server/db/adapter');
const { up } = require('../server/migrations/0015-add-gift-images');

const picture = (options = {}) => sharp({ create: { width: 40, height: 20, channels: 3, background: '#0a0', ...options } });
const log = { warn() {}, error() {} };

async function createImages(urls) {
  const SQL = await require('sql.js')();
  const db = new SqliteAdapter(new SQL.Database());
  await db.run('CREATE TABLE gifts (id INTEGER PRIMARY KEY, image_url TEXT)');
  for (const url of urls) await db.run('INSERT INTO gifts (image_url) VALUES (?)', [url]);
  await up(db);
  return { db, images: new GiftImageModel(db) };
}

test('pictures become WebP without metadata and small ones are not enlarged', async () => {
  for (const format of ['jpeg', 'png', 'webp', 'gif', 'avif']) {
    const input = await picture().withExif({ IFD0: { Artist: 'someone' } }).toFormat(format).toBuffer();
    const result = await sharp(await toWebp(input)).metadata();
    assert.deepEqual([result.format, result.width, result.height, result.exif], ['webp', 40, 20, undefined], format);
  }
});

test('SVG, HTML and oversized pictures are refused', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>';
  for (const input of [svg, '<!doctype html><title>Not a picture</title>', '']) {
    await assert.rejects(toWebp(Buffer.from(input)));
  }
  await assert.rejects(toWebp(await picture({ width: 8000, height: 6000 }).png().toBuffer()), /pixel limit/);
});

test('a missing picture is retried later, but not forever', async () => {
  const { db, images } = await createImages(['https://shop.example/a', 'https://shop.example/a', null, '']);
  let calls = 0;
  const copies = createImageCopies(images, { log, fetchImage: async () => { calls++; throw new Error('gone'); } });
  await copies.sync();
  await copies.sync();
  assert.equal(calls, 1, 'not again right after a failure');
  for (let i = 0; i < 8; i++) {
    await db.run('UPDATE gift_images SET attempted_at = 0');
    await copies.sync();
  }
  assert.equal(calls, 5);
  // Saving the gift again is an explicit wish to retry.
  await copies.add('https://shop.example/a');
  assert.equal(calls, 6);
});

test('one bad picture does not stop the others, and a copy is made once', async () => {
  const { images } = await createImages(['https://shop.example/bad', 'https://shop.example/good']);
  const calls = [];
  const data = await picture().png().toBuffer();
  const copies = createImageCopies(images, { log, fetchImage: async url => {
    calls.push(url);
    return { data: url.endsWith('bad') ? Buffer.from('nonsense') : data };
  } });
  await copies.sync();
  await copies.add('https://shop.example/good');
  assert.equal(calls.length, 2);
  assert.equal(await images.hasCopy('https://shop.example/good'), true);
  assert.equal(await images.hasCopy('https://shop.example/bad'), false);
});

test('picture downloads use the safe fetch rules and check the type', async () => {
  const resolver = async () => [{ address: '93.184.215.14', family: 4 }];
  const respond = (type, status = 200, headers = {}) => async () => ({
    status, ok: status < 300, headers: new Headers({ 'content-type': type, ...headers }), body: Readable.from([Buffer.from('data')])
  });
  const load = (transport, url = 'https://shop.example/a.jpg') => fetchPublicImage(url, { resolver, transport });
  assert.equal((await load(respond('image/avif;charset=UTF-8'))).data.toString(), 'data');
  for (const type of ['text/html', 'image/svg+xml', '']) await assert.rejects(load(respond(type)), { code: 'METADATA_UPSTREAM_ERROR' });
  await assert.rejects(load(respond('image/png'), 'http://127.0.0.1/a.png'), { code: 'METADATA_URL_BLOCKED' });
  await assert.rejects(load(respond('image/png', 302, { location: 'https://192.168.0.1/a.png' })), { code: 'METADATA_URL_BLOCKED' });
});
