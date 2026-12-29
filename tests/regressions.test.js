const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const { resolveJwtSecret } = require('../server/config/env');
const { createOidcAuth } = require('../server/auth/oidc');

const ROOT = path.join(__dirname, '..');
// SQLite always runs. PostgreSQL (the production database) runs when a server is provided,
// e.g. TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
const PG_URL = process.env.TEST_DATABASE_URL;

async function createPgDatabase(t) {
  const { Client } = require('pg');
  const name = `wishlist_test_${randomBytes(6).toString('hex')}`;
  const admin = new Client({ connectionString: PG_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  t.after(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });
  const url = new URL(PG_URL);
  url.pathname = `/${name}`;
  return url.href;
}

async function createApp(t, dialect, overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wishlist-regression-'));
  // Registered first: hooks run in order, so the server stops before its database is dropped.
  let child;
  const stop = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGKILL');
      await exited;
    }
  };
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const databaseUrl = dialect === 'postgres' ? await createPgDatabase(t) : '';

  const app = { base: '', output: '' };
  app.start = async () => {
    app.output = '';
    child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
      cwd: dir,
      env: {
        PATH: process.env.PATH, NODE_ENV: 'test', WISHLIST_TEST_HOST: '127.0.0.1', PORT: '0',
        DATABASE_URL: databaseUrl, WISHLIST_DB_PATH: path.join(dir, 'test.sqlite'),
        JWT_SECRET: 'regression-secret', APP_URL: 'http://localhost:3000',
        USERS: 'owner:Owner:owner-password:🎁:owner@example.test,guest:Guest:guest-password:🎮:guest@example.test',
        ...overrides
      }
    });
    child.stdout.on('data', chunk => { app.output += chunk; });
    child.stderr.on('data', chunk => { app.output += chunk; });
    const deadline = Date.now() + 15000;
    for (;;) {
      const match = app.output.match(/running on http:\/\/localhost:(\d+)/);
      if (match) { app.base = `http://127.0.0.1:${match[1]}`; return; }
      if (child.exitCode !== null || Date.now() > deadline) throw new Error(`Server did not start: ${app.output}`);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  app.restart = async () => { await stop(); await app.start(); };
  let client = 0;
  app.request = async (method, route, { body, token, headers } = {}) => {
    client += 1;
    const response = await fetch(app.base + route, {
      method,
      headers: {
        // Loopback is a trusted proxy: a new client address per request keeps rate limits out of the way.
        'X-Forwarded-For': `203.0.${Math.floor(client / 250)}.${(client % 250) + 1}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, data, headers: response.headers };
  };
  app.login = async (slug, password) => (await app.request('POST', '/api/auth/login', { body: { slug, password } })).data.token;
  app.gift = async (token, body = { name: 'Gift' }) => (await app.request('POST', '/api/users/owner/gifts', { body, token })).data;
  await app.start();
  return app;
}

for (const dialect of ['sqlite', 'postgres']) {
  const options = { skip: dialect === 'postgres' && !PG_URL && 'TEST_DATABASE_URL is not set' };

  test(`[${dialect}] malformed input is rejected and never stops the server`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const { id } = await app.gift(token);
    const gifts = '/api/users/owner/gifts';
    const cases = [
      ['GET', `${gifts}/99999999999`],
      ['GET', `${gifts}/abc`],
      ['DELETE', `${gifts}/abc`],
      ['DELETE', `${gifts}/99999999999`],
      ['POST', `${gifts}/abc/gifted`, {}],
      ['POST', `${gifts}/${id}/reserve`, { secret_code: ['abc'] }],
      ['POST', `${gifts}/${id}/reserve`, { secret_code: 'abc', reserved_by: { a: 1 } }],
      ['PUT', `${gifts}/${id}`, { name: null }],
      ['PUT', `${gifts}/${id}`, { price_amount: 'abc' }],
      ['POST', gifts, { name: 'x', price_amount: 'abc' }],
      ['POST', gifts, { name: 'x', price_amount: [1] }],
      ['POST', gifts, { name: 'x', category_code: { a: 1 } }],
      ['PUT', '/api/categories/home', {}],
      ['POST', '/api/priorities', { code: 'x' }],
      ['PATCH', '/api/admin/users/99999999999/access', { is_admin: true }],
      ['POST', '/api/admin/invites/99999999999/revoke', {}],
      ['PUT', '/api/auth/profile', { name: 5 }],
      ['PUT', '/api/auth/profile', { email: 'not-an-email' }]
    ];
    for (const [method, route, body] of cases) {
      const { status } = await app.request(method, route, { body, token });
      assert.equal(status, 400, `${method} ${route} ${JSON.stringify(body)}`);
    }
    // PostgreSQL cannot store NUL in text; SQLite can.
    const nul = await app.request('POST', `${gifts}/${id}/reserve`, { body: { secret_code: 'abc', reserved_by: 'a\u0000b' } });
    assert.equal(nul.status, dialect === 'postgres' ? 400 : 200);
    assert.equal((await app.request('GET', '/health')).status, 200);
  });

  test(`[${dialect}] public responses hide emails, access flags and the gift giver`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const expected = ['avatar_emoji', 'id', 'name', 'slug'];
    assert.equal((await app.request('GET', '/api/users')).status, 401);
    assert.equal((await app.request('GET', '/api/users/nobody')).status, 404);
    const list = (await app.request('GET', '/api/users', { token })).data;
    assert.equal(list.length, 2);
    for (const user of list) {
      assert.deepEqual(Object.keys(user).sort(), [...expected, 'available_count', 'holidays', 'preview_images'].sort());
    }
    assert.deepEqual(Object.keys((await app.request('GET', '/api/users/owner')).data).sort(), expected);
    assert.equal((await app.request('GET', '/api/auth/me', { token })).data.email, 'owner@example.test');

    const { id } = await app.gift(token);
    const reserved = await app.request('POST', `/api/users/owner/gifts/${id}/reserve`, { body: { secret_code: 'code', reserved_by: 'Aunt' } });
    const asOwner = await app.request('GET', '/api/users/owner/gifts', { token });
    for (const gift of [reserved.data, ...asOwner.data]) {
      assert.equal(gift.status, 'reserved');
      assert.equal('reserved_by' in gift, false);
      assert.equal('secret_code' in gift, false);
    }
  });

  test(`[${dialect}] the member list counts available gifts and shows the most wanted first`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const add = async (name, priority_code, image_url) =>
      (await app.request('POST', '/api/users/owner/gifts', { body: { name, priority_code, image_url }, token })).data;
    const image = name => `https://images.example/${name}.jpg`;
    for (const name of ['a', 'b', 'c']) await add(name, 'low', image(name));
    await add('hot', 'hot', image('hot'));
    await add('no picture', 'hot');
    const taken = await add('taken', 'hot', image('taken'));
    await app.request('POST', `/api/users/owner/gifts/${taken.id}/reserve`, { body: { secret_code: 'code' } });

    const list = (await app.request('GET', '/api/users', { token })).data;
    const owner = list.find(user => user.slug === 'owner');
    assert.equal(owner.available_count, 5);
    assert.equal(owner.preview_images.length, 4);
    assert.equal(owner.preview_images[0], image('hot'));
    assert.equal(owner.preview_images.includes(image('taken')), false);
    const other = list.find(user => user.slug !== 'owner');
    assert.deepEqual([other.available_count, other.preview_images], [0, []]);
  });

  test(`[${dialect}] members manage their reservations without a code, and only they see them`, options, async t => {
    const app = await createApp(t, dialect);
    const owner = await app.login('owner', 'owner-password');
    const member = await app.login('guest', 'guest-password');
    const { id } = await app.gift(owner);
    const act = (action, token, body = {}, gift = id) =>
      app.request('POST', `/api/users/owner/gifts/${gift}/${action}`, { body, token });
    const mine = async token => (await app.request('GET', '/api/my/reservations', { token })).data;

    assert.equal((await app.request('GET', '/api/my/reservations')).status, 401);
    assert.equal((await act('reserve')).status, 400);
    assert.equal((await act('reserve', owner)).status, 400);

    const reserved = await act('reserve', member);
    assert.equal(reserved.status, 200);
    assert.equal(reserved.data.reserved_by_me, true);
    const [listed] = await mine(member);
    assert.equal(listed.id, id);
    assert.deepEqual(listed.owner, { slug: 'owner', name: 'Owner', avatar_emoji: '🎁' });
    assert.deepEqual(await mine(owner), []);

    // Neither the owner nor guests may learn who reserved the gift.
    for (const token of [owner, undefined]) {
      const [gift] = (await app.request('GET', '/api/users/owner/gifts', { token })).data;
      const single = (await app.request('GET', `/api/users/owner/gifts/${id}`, { token })).data;
      for (const view of [gift, single]) {
        assert.equal(view.status, 'reserved');
        for (const key of ['reserved_by', 'reserved_by_user_id', 'reserved_by_me', 'secret_code']) {
          assert.equal(key in view, false, key);
        }
      }
    }
    const edited = await app.request('PUT', `/api/users/owner/gifts/${id}`, { body: { name: 'New name' }, token: owner });
    assert.equal('reserved_by_user_id' in edited.data, false);

    assert.equal((await act('unreserve', undefined, { secret_code: 'guess' })).status, 403);
    assert.equal((await act('unreserve', owner)).status, 400);
    assert.equal((await act('purchased', member)).data.status, 'purchased');
    const cancelled = await act('unreserve', member);
    assert.equal(cancelled.data.status, 'available');
    assert.equal('reserved_by_me' in cancelled.data, false);
    assert.deepEqual(await mine(member), []);

    // A gift that the owner has received stays in the giver's history.
    await act('reserve', member);
    await act('gifted', owner);
    assert.equal((await mine(member))[0].status, 'gifted');
    assert.equal((await act('unreserve', member)).data.code, 'GIFT_ARCHIVED');
  });

  test(`[${dialect}] gift pictures are copied and served by the app`, options, async t => {
    const app = await createApp(t, dialect, {
      IMAGE_COPIES: 'true',
      NODE_OPTIONS: `--require "${path.join(__dirname, 'fixtures/image-stub.cjs')}"`
    });
    const token = await app.login('owner', 'owner-password');
    const list = async () => (await app.request('GET', '/api/users/owner/gifts')).data;
    const waitForCopy = async id => {
      for (let i = 0; i < 100; i++) {
        const gift = (await list()).find(item => item.id === id);
        if (gift.image_copy_url) return gift;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error('No copy was made');
    };
    const source = 'https://shop.example/lamp.jpg';
    const broken = await app.gift(token, { name: 'Broken', image_url: 'https://shop.example/missing.jpg' });
    const { id } = await app.gift(token, { name: 'Lamp', image_url: source });
    const gift = await waitForCopy(id);
    assert.equal(gift.image_url, source); // the owner still edits the original address
    assert.equal('image_hash' in gift, false);

    const picture = await fetch(app.base + gift.image_copy_url);
    assert.equal(picture.headers.get('content-type'), 'image/webp');
    assert.match(picture.headers.get('cache-control'), /immutable/);
    const { width, height, format } = await sharp(Buffer.from(await picture.arrayBuffer())).metadata();
    assert.deepEqual([width, height, format], [1000, 500, 'webp']);

    // Pictures are handled in order, so the broken one has already failed.
    assert.equal((await list()).find(item => item.id === broken.id).image_copy_url, null);
    const [owner] = (await app.request('GET', '/api/users', { token })).data;
    assert.ok(owner.preview_images.includes(gift.image_copy_url));
    for (const hash of ['0'.repeat(64), 'x', '..%2f']) {
      assert.equal((await app.request('GET', `/api/images/${hash}`)).status, 404);
    }

    await app.restart(); // removes copies that no gift uses, keeps the others
    assert.equal((await waitForCopy(id)).image_copy_url, gift.image_copy_url);
    await app.request('PUT', `/api/users/owner/gifts/${id}`, { body: { image_url: null }, token });
    await app.restart();
    let status = 200;
    for (let i = 0; i < 100 && status !== 404; i++) status = (await app.request('GET', gift.image_copy_url)).status;
    assert.equal(status, 404);
  });

  test(`[${dialect}] a deleted gift stays only with the member who reserved it`, options, async t => {
    const app = await createApp(t, dialect);
    const owner = await app.login('owner', 'owner-password');
    const member = await app.login('guest', 'guest-password');
    const gifts = '/api/users/owner/gifts';
    const mine = async () => (await app.request('GET', '/api/my/reservations', { token: member })).data;
    const dismiss = (id, token) => app.request('DELETE', `/api/my/reservations/${id}`, { token });

    const { id } = await app.gift(owner);
    await app.request('POST', `${gifts}/${id}/reserve`, { body: {}, token: member });
    assert.equal((await mine())[0].deleted, false);
    assert.equal((await dismiss(id, member)).status, 404); // not deleted: must be cancelled instead
    const plain = await app.gift(owner);
    const byGuest = await app.gift(owner);
    await app.request('POST', `${gifts}/${byGuest.id}/reserve`, { body: { secret_code: 'code' } });

    // The owner gets the same answer whether or not somebody holds the gift.
    for (const gift of [id, plain.id, byGuest.id]) {
      const deleted = await app.request('DELETE', `${gifts}/${gift}`, { token: owner });
      assert.deepEqual([deleted.status, deleted.data], [204, null]);
      assert.equal((await app.request('DELETE', `${gifts}/${gift}`, { token: owner })).status, 404);
    }
    for (const token of [owner, member, undefined]) {
      assert.deepEqual((await app.request('GET', gifts, { token })).data, []);
      assert.equal((await app.request('GET', `${gifts}/${id}`, { token })).status, 404);
    }
    assert.equal((await app.request('GET', '/health')).data.database.gifts, 0);
    assert.equal((await app.request('POST', `${gifts}/${id}/unreserve`, { body: {}, token: member })).status, 404);

    const [kept, ...rest] = await mine();
    assert.deepEqual([kept.id, kept.deleted, kept.owner.slug, rest.length], [id, true, 'owner', 0]);
    assert.equal('deleted_at' in kept, false);
    assert.equal((await dismiss(id)).status, 401);
    assert.equal((await dismiss(id, owner)).status, 404);
    assert.equal((await dismiss(id, member)).status, 204);
    assert.deepEqual(await mine(), []);
  });

  test(`[${dialect}] members add holidays that only members see`, options, async t => {
    const app = await createApp(t, dialect);
    const owner = await app.login('owner', 'owner-password');
    const guest = await app.login('guest', 'guest-password');
    const add = (body, token = owner) => app.request('POST', '/api/my/holidays', { body, token });

    assert.equal((await add({ month: 5, day: 7 })).status, 201);
    assert.equal((await app.request('POST', '/api/my/holidays', { body: { month: 5, day: 7 } })).status, 401);
    const leap = await add({ title: ' Name day ', month: 2, day: 29 });
    assert.deepEqual([leap.status, leap.data.title], [201, 'Name day']);
    const bad = [{}, { month: 2, day: 30 }, { month: 13, day: 1 }, { month: 0, day: 1 }, { month: '5', day: 1 },
      { month: 5, day: 1.5 }, { month: 5, day: 1, title: 'x'.repeat(61) }, { month: 5, day: 1, title: ['x'] }];
    for (const body of bad) assert.equal((await add(body)).status, 400, JSON.stringify(body));

    const users = (await app.request('GET', '/api/users', { token: guest })).data;
    assert.deepEqual(users.map(user => user.holidays.map(({ title, month, day }) => [title, month, day])),
      [[['Name day', 2, 29], [null, 5, 7]], []]);
    assert.equal('holidays' in (await app.request('GET', '/api/users/owner')).data, false);

    const remove = token => app.request('DELETE', `/api/my/holidays/${leap.data.id}`, { token });
    assert.equal((await remove(guest)).status, 404);
    assert.equal((await remove(owner)).status, 204);
    assert.equal((await app.request('GET', '/api/my/holidays', { token: owner })).data.length, 1);
    for (let i = 0; i < 19; i++) assert.equal((await add({ month: 1, day: 1 })).status, 201);
    assert.equal((await add({ month: 1, day: 1 })).data.code, 'TOO_MANY_HOLIDAYS');
  });

  test(`[${dialect}] members give a gift together and the owner does not learn it`, options, async t => {
    const app = await createApp(t, dialect, {
      USERS: ['owner', 'guest', 'user-b', 'user-c'].map(slug => `${slug}:${slug}:${slug}-password`).join(',')
    });
    const [owner, a, b, c] = await Promise.all(
      ['owner', 'guest', 'user-b', 'user-c'].map(slug => app.login(slug, `${slug}-password`))
    );
    const gifts = '/api/users/owner/gifts';
    const { id } = await app.gift(owner, { name: 'Bike', price_amount: 300 });
    const act = (action, token, body = {}) => app.request('POST', `${gifts}/${id}/${action}`, { body, token });
    const open = (value, token) => app.request('PUT', `${gifts}/${id}/joint`, { body: { open: value }, token });
    const see = async token => (await app.request('GET', `${gifts}/${id}`, { token })).data;
    const mine = async token => (await app.request('GET', '/api/my/reservations', { token })).data;

    await act('reserve', a);
    assert.equal((await act('join', b)).data.code, 'JOINT_CLOSED');
    assert.equal((await see(b)).joint, undefined);
    assert.equal((await open(true, b)).status, 409);
    assert.equal((await open('yes', a)).status, 400);
    assert.equal((await open(true, a)).status, 200);
    assert.deepEqual((await see(b)).joint, { open: true, joined: false, count: 1 });

    assert.equal((await act('join', undefined)).status, 401);
    assert.equal((await act('join', owner)).status, 403);
    assert.equal((await act('join', a)).status, 409); // the organizer already takes part
    await Promise.all([act('join', b), act('join', b)]);
    const joined = await act('join', c);
    assert.deepEqual(joined.data.joint.participants.map(person => [person.name, person.organizer, person.me]),
      [['guest', true, false], ['user-b', false, false], ['user-c', false, true]]);
    assert.equal(joined.data.reserved_by_me, undefined);
    assert.deepEqual((await mine(b)).map(gift => [gift.id, gift.joint.count]), [[id, 3]]);

    // The same as for any reserved gift: no field and no number tells the owner or a guest.
    const plain = await app.gift(owner, { name: 'Lamp' });
    await app.request('POST', `${gifts}/${plain.id}/reserve`, { body: { secret_code: 'code' } });
    for (const token of [owner, undefined]) {
      const list = (await app.request('GET', gifts, { token })).data;
      const [joint, ordinary] = [id, plain.id].map(key => list.find(gift => gift.id === key));
      assert.deepEqual(Object.keys(joint).sort(), Object.keys(ordinary).sort());
      assert.equal('joint' in (await see(token)), false);
    }

    assert.equal((await act('purchased', b)).status, 403); // only the organizer buys
    assert.equal((await open(false, a)).data.joint.open, false);
    assert.equal((await act('purchased', a)).data.status, 'purchased');
    assert.equal((await act('leave', c)).status, 200);
    assert.equal((await act('leave', c)).status, 409);

    // The organizer leaves: the gift stays with the others.
    const handed = await act('unreserve', a);
    assert.deepEqual([handed.data.status, handed.data.reserved_by_me], ['reserved', undefined]);
    assert.deepEqual([(await see(b)).reserved_by_me, await mine(a)], [true, []]);

    // A joint gift that the owner deletes stays until everyone has seen it.
    await open(true, b);
    await act('join', c);
    await app.request('DELETE', `${gifts}/${id}`, { token: owner });
    const dismiss = token => app.request('DELETE', `/api/my/reservations/${id}`, { token });
    assert.equal((await dismiss(a)).status, 404);
    assert.equal((await dismiss(b)).status, 204);
    assert.deepEqual((await mine(c)).map(gift => gift.deleted), [true]);
    assert.equal((await dismiss(c)).status, 204);
    assert.equal((await dismiss(c)).status, 404);
  });

  test(`[${dialect}] nobody is lost when a joint gift changes at the same moment`, options, async t => {
    const app = await createApp(t, dialect, {
      USERS: ['owner', 'guest', 'user-b', 'user-c'].map(slug => `${slug}:${slug}:${slug}-password`).join(',')
    });
    const [owner, a, b] = await Promise.all(['owner', 'guest', 'user-b'].map(slug => app.login(slug, `${slug}-password`)));
    for (let round = 0; round < 8; round++) {
      const { id } = await app.gift(owner);
      const act = (action, token, body = {}) => app.request('POST', `/api/users/owner/gifts/${id}/${action}`, { body, token });
      assert.equal((await act('reserve', a, { joint: true })).data.joint.open, true);
      const [join] = await Promise.all([act('join', b), act('unreserve', a)]);
      const gift = (await app.request('GET', `/api/users/owner/gifts/${id}`, { token: b })).data;
      assert.deepEqual([gift.status, gift.reserved_by_me], join.status === 200 ? ['reserved', true] : ['available', undefined]);
    }
    // The organizer cancels while the first participant leaves: the second one stays in the gift.
    const c = await app.login('user-c', 'user-c-password');
    for (let round = 0; round < 40; round++) {
      const { id } = await app.gift(owner);
      const act = (action, token, body = {}) => app.request('POST', `/api/users/owner/gifts/${id}/${action}`, { body, token });
      await act('reserve', a, { joint: true });
      await act('join', b);
      await act('join', c);
      const [left] = await Promise.all([
        new Promise(resolve => { setTimeout(resolve, (round % 10) / 2); }).then(() => act('leave', b)),
        act('unreserve', a)
      ]);
      const gift = (await app.request('GET', `/api/users/owner/gifts/${id}`, { token: c })).data;
      assert.equal(gift.status, 'reserved', `round ${round}`);
      assert.deepEqual([gift.joint.joined || Boolean(gift.reserved_by_me), gift.joint.count], [true, left.status === 200 ? 1 : 2]);
    }
  });

  test(`[${dialect}] a member claims a reservation made with a code`, options, async t => {
    const app = await createApp(t, dialect);
    const owner = await app.login('owner', 'owner-password');
    const member = await app.login('guest', 'guest-password');
    const { id } = await app.gift(owner);
    const act = (action, token, body) => app.request('POST', `/api/users/owner/gifts/${id}/${action}`, { body, token });

    assert.equal((await act('claim', member, { secret_code: 'code' })).data.code, 'NOT_RESERVED');
    await act('reserve', undefined, { secret_code: 'code' });
    assert.equal((await act('unreserve', member, {})).data.code, 'WRONG_SECRET_CODE');
    assert.equal((await act('claim', undefined, { secret_code: 'code' })).status, 401);
    assert.equal((await act('claim', owner, { secret_code: 'code' })).status, 403);
    assert.equal((await act('claim', member, { secret_code: 'wrong' })).data.code, 'WRONG_SECRET_CODE');
    assert.equal((await act('claim', member, { secret_code: 'code' })).data.reserved_by_me, true);
    assert.equal((await act('unreserve', member, {})).data.status, 'available');
  });

  test(`[${dialect}] only one of several simultaneous reservations wins`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    await Promise.all(Array.from({ length: 12 }, () => app.request('GET', '/api/users/owner'))); // warm up the pool
    for (let round = 0; round < 5; round++) {
      const { id } = await app.gift(token);
      const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
        app.request('POST', `/api/users/owner/gifts/${id}/reserve`, { body: { secret_code: `code-${i}` } })));
      const winners = results.flatMap((result, i) => (result.status === 200 ? [i] : []));
      assert.equal(winners.length, 1);
      assert.ok(results.every(r => r.status === 200 || r.data.code === 'ALREADY_RESERVED'));
      const cancel = await app.request('POST', `/api/users/owner/gifts/${id}/unreserve`, { body: { secret_code: `code-${winners[0]}` } });
      assert.equal(cancel.status, 200);
    }
  });

  test(`[${dialect}] reservation codes are checked and archived gifts stay archived`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const { id } = await app.gift(token);
    const act = (action, body = { secret_code: 'right-code' }) => app.request('POST', `/api/users/owner/gifts/${id}/${action}`, { body, token });

    assert.equal((await act('unreserve')).data.code, 'NOT_RESERVED');
    assert.equal((await act('reserve')).status, 200);
    assert.equal((await act('purchased', { secret_code: 'wrong-code' })).data.code, 'WRONG_SECRET_CODE');
    assert.equal((await act('purchased')).data.status, 'purchased');
    assert.equal((await act('gifted')).data.status, 'gifted');
    for (const action of ['reserve', 'unreserve', 'purchased']) {
      assert.equal((await act(action)).data.code, 'GIFT_ARCHIVED', action);
    }

    const fresh = await app.gift(token);
    await app.request('POST', `/api/users/owner/gifts/${fresh.id}/gifted`, { body: {}, token });
    const reserve = await app.request('POST', `/api/users/owner/gifts/${fresh.id}/reserve`, { body: { secret_code: 'code' } });
    assert.equal(reserve.data.code, 'GIFT_ARCHIVED');
  });

  test(`[${dialect}] the last admin cannot be demoted; reference data is admin-only`, options, async t => {
    const app = await createApp(t, dialect);
    const admin = await app.login('owner', 'owner-password');
    const guest = await app.login('guest', 'guest-password');
    const { id } = (await app.request('GET', '/api/auth/me', { token: admin })).data;
    const demote = await app.request('PATCH', `/api/admin/users/${id}/access`, { body: { is_admin: false }, token: admin });
    assert.equal(demote.status, 400);
    assert.equal(demote.data.code, 'LAST_ADMIN');

    const item = { code: 'travel', emoji: '✈️', sort_order: 9, name_ru: 'Путешествия' };
    for (const kind of ['categories', 'priorities']) {
      assert.equal((await app.request('POST', `/api/${kind}`, { body: item, token: guest })).status, 403);
      assert.equal((await app.request('POST', `/api/${kind}`, { body: item, token: admin })).data.code, 'travel');
      assert.equal((await app.request('POST', `/api/${kind}`, { body: item, token: admin })).status, 409);
      assert.equal((await app.request('PUT', `/api/${kind}/travel`, { body: item, token: guest })).status, 403);
      assert.equal((await app.request('DELETE', `/api/${kind}/travel`, { token: guest })).status, 403);
      assert.equal((await app.request('DELETE', `/api/${kind}/travel`, { token: admin })).status, 204);
    }
  });

  test(`[${dialect}] changing the password revokes other sessions but keeps the current one`, options, async t => {
    const app = await createApp(t, dialect);
    const stolen = await app.login('guest', 'guest-password');
    const token = await app.login('guest', 'guest-password');
    const change = body => app.request('POST', '/api/auth/change-password', { body, token });
    assert.equal((await change({ current_password: 'guest-password', new_password: 'abc' })).data.code, 'INVALID_PASSWORD_LENGTH');
    assert.equal((await change({ current_password: 'nope', new_password: 'new-password' })).data.code, 'WRONG_PASSWORD');
    const changed = await change({ current_password: 'guest-password', new_password: 'new-password' });
    assert.equal(changed.status, 200);
    assert.equal((await app.request('GET', '/api/auth/me', { token: stolen })).status, 401);
    assert.equal((await app.request('POST', '/api/users/guest/gifts', { body: { name: 'x' }, token: stolen })).status, 401);
    assert.equal((await app.request('GET', '/api/auth/me', { token: changed.data.token })).status, 200);
  });

  test(`[${dialect}] a restart keeps profile and access changes; tokens from before the upgrade stay valid`, options, async t => {
    const app = await createApp(t, dialect);
    const owner = await app.login('owner', 'owner-password');
    const guest = await app.login('guest', 'guest-password');
    const guestId = (await app.request('GET', '/api/auth/me', { token: guest })).data.id;
    const ownerId = (await app.request('GET', '/api/auth/me', { token: owner })).data.id;
    await app.request('PUT', '/api/auth/profile', { body: { name: 'Renamed', email: 'new@example.test', avatar_emoji: '🚀' }, token: guest });
    await app.request('PATCH', `/api/admin/users/${guestId}/access`, { body: { can_use_ai: false, is_admin: true }, token: owner });
    await app.request('PATCH', `/api/admin/users/${ownerId}/access`, { body: { is_admin: false }, token: guest });
    await app.restart();
    const me = (await app.request('GET', '/api/auth/me', { token: guest })).data;
    assert.deepEqual(
      [me.name, me.email, me.avatar_emoji, me.can_use_ai, me.is_admin],
      ['Renamed', 'new@example.test', '🚀', false, true]
    );
    assert.equal((await app.request('GET', '/api/auth/me', { token: owner })).data.is_admin, false);

    const legacy = jwt.sign({ id: guestId, slug: 'guest' }, 'regression-secret');
    assert.equal((await app.request('GET', '/api/auth/me', { token: legacy })).status, 200);
  });

  test(`[${dialect}] gifts are returned after creation, updated partially and priced as numbers`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const gift = await app.gift(token, { name: 'Lamp', description: 'Desk', price_amount: 0, price_currency: 'EUR', link: 'https://example.com/lamp' });
    assert.equal(gift.name, 'Lamp');
    assert.equal(gift.price_amount, 0);
    const update = async body => (await app.request('PUT', `/api/users/owner/gifts/${gift.id}`, { body, token })).data;
    const priced = await update({ price_amount: 12.5 });
    assert.deepEqual([priced.name, priced.description, priced.price_amount, priced.price_display], ['Lamp', 'Desk', 12.5, '12.5 €']);
    const cleared = await update({ link: null, description: '', price_amount: null, price: '5000 ₽ + доставка' });
    assert.deepEqual([cleared.link, cleared.description, cleared.price_display], [null, null, '5000 ₽ + доставка']);
    assert.equal((await update({})).name, 'Lamp');
    await update({ price_amount: 20 });
    const [listed] = (await app.request('GET', '/api/users/owner/gifts')).data;
    assert.equal(listed.price_rsd, 2340);
  });

  test(`[${dialect}] AI fills gifts in the profile language, not the interface language`, options, async t => {
    const app = await createApp(t, dialect, {
      GEMINI_API_KEY: 'stub',
      NODE_OPTIONS: `--require "${path.join(__dirname, 'fixtures/gemini-stub.cjs')}"`
    });
    const token = await app.login('owner', 'owner-password');
    const guest = await app.login('guest', 'guest-password');
    const languageFor = async locale => {
      const { data } = await app.request('POST', '/api/parse-gift', { body: { text: 'lamp', locale }, token });
      return data.description.match(/personal description in (\w+)/)[1];
    };
    const save = (body, as = token) => app.request('PUT', '/api/auth/profile', { body, token: as });

    assert.equal((await app.request('GET', '/api/auth/me', { token })).data.ai_language, null);
    assert.deepEqual([await languageFor('en'), await languageFor('sr'), await languageFor('constructor')], ['English', 'Serbian', 'Russian']);
    assert.equal((await save({ ai_language: 'sr' })).data.ai_language, 'sr');
    assert.deepEqual([await languageFor('en'), await languageFor('ru')], ['Serbian', 'Serbian']);
    assert.equal((await save({ email: 'owner@example.test' })).data.ai_language, 'sr', 'other profile edits keep it');
    assert.equal((await app.request('GET', '/api/auth/me', { token: guest })).data.ai_language, null);
    for (const bad of ['de', '', 5, ['ru'], 'constructor']) assert.equal((await save({ ai_language: bad })).status, 400);
    assert.equal((await save({ ai_language: null })).data.ai_language, null);
    assert.equal(await languageFor('en'), 'English');
  });

  test(`[${dialect}] an invite registers exactly one user and survives a restart`, options, async t => {
    const app = await createApp(t, dialect);
    const token = await app.login('owner', 'owner-password');
    const invite = await app.request('POST', '/api/admin/invites', { body: { name_hint: 'New' }, token });
    assert.equal(invite.data.status, 'active');
    const accept = body => app.request('POST', `/api/invites/${invite.data.invite_url.split('/invite/')[1]}/accept`, { body });
    assert.equal((await accept({ slug: 'owner', name: 'New', password: 'new-password' })).data.code, 'SLUG_TAKEN');
    const results = await Promise.all(['new-a', 'new-b'].map(slug => accept({ slug, name: 'New', password: 'new-password' })));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 410]);
    await app.restart();
    assert.equal((await app.request('GET', '/api/users', { token })).data.length, 3);
    assert.ok(await app.login(results.find(result => result.status === 201).data.user.slug, 'new-password'));
  });

  test(`[${dialect}] members invite friends, five at a time and without access flags`, options, async t => {
    const app = await createApp(t, dialect);
    const [owner, guest] = [await app.login('owner', 'owner-password'), await app.login('guest', 'guest-password')];
    const invite = (body = {}, token = guest) => app.request('POST', '/api/my/invites', { body, token });
    const mine = async token => (await app.request('GET', '/api/my/invites', { token })).data;
    const revoke = (id, token) => app.request('POST', `/api/my/invites/${id}/revoke`, { body: {}, token });

    assert.equal((await app.request('GET', '/api/my/invites')).status, 401);
    assert.equal((await app.request('POST', '/api/my/invites', { body: {} })).status, 401);
    assert.equal((await app.request('POST', '/api/admin/invites', { body: {}, token: guest })).status, 403);
    assert.equal((await invite({ name_hint: 'x'.repeat(101) })).status, 400);

    // Requests at the same time cannot pass the limit
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => invite({ name_hint: `Friend ${i}`, can_use_ai: true, email: 'friend@example.test' })));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 201, 201, 201, 201, 409, 409, 409]);
    assert.equal(results.find(result => result.status === 409).data.code, 'TOO_MANY_INVITES');
    const [first, second] = results.filter(result => result.status === 201).map(result => result.data);

    const list = await mine(guest);
    assert.equal(list.max_active, 5);
    assert.equal(list.invites.length, 5);
    assert.deepEqual(Object.keys(list.invites[0]).sort(), ['expires_at', 'id', 'name_hint', 'status', 'used_by_name']);
    assert.deepEqual((await mine(owner)).invites, [], 'members see only their own');

    // Access flags and an email in the request are ignored
    const accepted = await app.request('POST', `/api/invites/${first.invite_url.split('/invite/')[1]}/accept`, {
      body: { slug: 'friend', name: 'Friend', password: 'friend-password' }
    });
    assert.equal(accepted.status, 201);
    assert.deepEqual([accepted.data.user.is_admin, accepted.data.user.can_use_ai, accepted.data.user.email], [false, false, null]);
    assert.equal((await mine(guest)).invites.find(({ id }) => id === first.id).used_by_name, 'Friend');
    assert.equal((await invite()).status, 201, 'a used invite frees a place');

    assert.equal((await revoke(second.id, owner)).status, 404, 'only the one who invited, even for an admin');
    assert.equal((await revoke('abc', guest)).status, 400);
    assert.equal((await revoke(first.id, guest)).status, 400, 'a used invite cannot be revoked');
    assert.equal((await revoke(second.id, guest)).data.status, 'revoked');
    assert.equal((await app.request('GET', `/api/invites/${second.invite_url.split('/invite/')[1]}`)).status, 410);
    assert.equal((await invite()).status, 201);

    const seenByAdmin = (await app.request('GET', '/api/admin/invites', { token: owner })).data.find(({ id }) => id === first.id);
    assert.deepEqual([seenByAdmin.created_by_name, seenByAdmin.used_by_name], ['Guest', 'Friend']);
  });
}

test('SQLite data migrates to PostgreSQL with access flags, prices and invites', {
  skip: !PG_URL && 'TEST_DATABASE_URL is not set'
}, async t => {
  const { Pool } = require('pg');
  const { migrate } = require('../scripts/migrate-sqlite-to-pg');
  const MigrationManager = require('../server/migrations/migrationManager');
  const { SqliteAdapter, PgAdapter } = require('../server/db/adapter');
  const dir = path.join(ROOT, 'server/migrations');

  const sqliteDb = new (await require('sql.js')()).Database();
  const source = new SqliteAdapter(sqliteDb, null);
  await new MigrationManager(source, dir).migrate();
  await source.run("INSERT INTO users (id, slug, name, admin_password, email, is_admin, can_use_ai) VALUES (7, 'a', 'A', 'x', 'a@example.test', 1, 1)");
  await source.run("INSERT INTO gifts (id, name, price_amount, price_currency, reserved, user_id) VALUES (9, 'G', 12.5, 'USD', 1, 7)");
  await source.run("INSERT INTO invites (token_hash, created_by_user_id, expires_at) VALUES ('h', 7, '2030-01-01T00:00:00.000Z')");
  await source.run("UPDATE categories SET name_ru = 'Своё' WHERE code = 'home'");

  const pool = new Pool({ connectionString: await createPgDatabase(t) });
  await new MigrationManager(new PgAdapter(pool), dir).migrate();
  const client = await pool.connect();
  try {
    const counts = await migrate(client, sqliteDb);
    assert.deepEqual([counts.users, counts.gifts, counts.invites], [1, 1, 1]);
    const user = (await client.query('SELECT * FROM users')).rows[0];
    assert.deepEqual([user.id, user.email, user.is_admin, user.can_use_ai], [7, 'a@example.test', true, true]);
    const gift = (await client.query('SELECT * FROM gifts')).rows[0];
    assert.deepEqual([Number(gift.price_amount), gift.price_currency, gift.reserved], [12.5, 'USD', true]);
    assert.equal((await client.query("SELECT name_ru FROM categories WHERE code = 'home'")).rows[0].name_ru, 'Своё');
    const next = await client.query("INSERT INTO gifts (name) VALUES ('next') RETURNING id");
    assert.equal(next.rows[0].id, 10);
    assert.equal(await migrate(client, sqliteDb), null);
  } finally {
    client.release();
    await pool.end();
  }
});

test('the app host passes CORS without ALLOWED_ORIGINS, other origins do not', async t => {
  const app = await createApp(t, 'sqlite');
  const get = origin => app.request('GET', '/api/users/owner', { headers: { Origin: origin } });
  assert.equal((await get(app.base)).status, 200);
  assert.equal((await get('https://evil.example')).status, 403);

  const behindProxy = await createApp(t, 'sqlite', { NODE_ENV: 'production', APP_URL: 'https://wishlist.example' });
  const proxied = origin => behindProxy.request('GET', '/api/users/owner', { headers: { Origin: origin } });
  assert.equal((await proxied('https://wishlist.example')).status, 200);
  assert.equal((await proxied('https://evil.example')).status, 403);
});

test('publicly known JWT secrets are replaced outside development and test', () => {
  for (const known of [undefined, '', ' ', 'wishlist-dev-secret-change-me', 'replace_with_a_long_random_secret']) {
    for (const env of [undefined, 'production']) {
      const first = resolveJwtSecret(known, env);
      assert.equal(first.ephemeral, true);
      assert.notEqual(first.secret, known);
      assert.notEqual(first.secret, resolveJwtSecret(known, env).secret);
    }
  }
  assert.deepEqual(resolveJwtSecret('my-own-secret', 'production'), { secret: 'my-own-secret', ephemeral: false });
});

test('a full SSO flow store evicts old flows instead of refusing new logins', async () => {
  let counter = 0;
  const oidc = createOidcAuth({
    settings: { oidcIssuer: 'https://idp.example.test', appUrl: 'https://app.example.test', oidcClientId: 'id', oidcClientSecret: 'secret' },
    userModel: {}, generateToken() {}, logger: { warn() {} },
    clientLoader: async () => ({
      discovery: async () => ({}), ClientSecretPost() {}, randomState: () => `s${counter++}`, randomNonce: () => 'n',
      randomPKCECodeVerifier: () => 'v', calculatePKCECodeChallenge: async () => 'c',
      buildAuthorizationUrl: () => new URL('https://idp.example.test/authorize')
    })
  });
  await oidc.initialize();
  let location;
  const res = { setHeader() {}, redirect(url) { location = url; } };
  for (let i = 0; i < 1005; i++) await oidc.redirect({}, res);
  assert.equal(location, 'https://idp.example.test/authorize');
  assert.equal(oidc.pendingFlowCount(), 1000);
});
