const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { renderPage } = require('../server/utils/page');

const frontend = path.join(__dirname, '../frontend');

test('a link preview has the full address of a picture that is in the repository', () => {
  const html = renderPage(fs.readFileSync(path.join(frontend, 'index.html'), 'utf8'), 'https://wishlist.example/');
  const [, picture] = html.match(/property="og:image" content="([^"]+)"/);
  assert.equal(picture, 'https://wishlist.example/og.png');
  assert.ok(!html.includes('__APP_URL__'));

  assert.ok(fs.existsSync(path.join(frontend, 'public/og.png')));
  // `git check-ignore` exits with 1 for a file that is not ignored
  assert.throws(
    () => execFileSync('git', ['check-ignore', '--no-index', 'frontend/public/og.png'], { cwd: path.join(frontend, '..'), stdio: 'ignore' }),
    { status: 1 }
  );
});
