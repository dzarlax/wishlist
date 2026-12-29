const { createHash } = require('node:crypto');

const hashUrl = url => createHash('sha256').update(url).digest('hex');

/** Copies of gift pictures, one per source URL. */
class GiftImageModel {
  constructor(db) {
    this.db = db;
  }

  /** The stored picture (WebP), or null. */
  async findData(hash) {
    const row = await this.db.getOne('SELECT data FROM gift_images WHERE hash = ? AND data IS NOT NULL', [hash]);
    return row ? Buffer.from(row.data) : null;
  }

  async hasCopy(url) {
    const row = await this.db.getOne('SELECT 1 AS found FROM gift_images WHERE hash = ? AND data IS NOT NULL', [hashUrl(url)]);
    return Boolean(row);
  }

  async saveCopy(url, data) {
    await this.db.run(
      `INSERT INTO gift_images (hash, url, data) VALUES (?, ?, ?)
       ON CONFLICT (hash) DO UPDATE SET data = excluded.data`,
      [hashUrl(url), url, data]
    );
  }

  async saveFailure(url, now = Date.now()) {
    await this.db.run(
      `INSERT INTO gift_images (hash, url, attempts, attempted_at) VALUES (?, ?, 1, ?)
       ON CONFLICT (hash) DO UPDATE SET attempts = gift_images.attempts + 1, attempted_at = excluded.attempted_at`,
      [hashUrl(url), url, now]
    );
  }

  /** Pictures of gifts without a copy, except those that failed too often or just now. */
  async findMissing({ maxAttempts, retryBefore }) {
    const rows = await this.db.getAll(
      `SELECT DISTINCT g.image_url AS url
       FROM gifts g LEFT JOIN gift_images i ON i.url = g.image_url
       WHERE g.image_url IS NOT NULL AND g.image_url <> ''
         AND (i.hash IS NULL OR (i.data IS NULL AND i.attempts < ? AND i.attempted_at < ?))`,
      [maxAttempts, retryBefore]
    );
    return rows.map(row => row.url);
  }

  async deleteUnused() {
    await this.db.run('DELETE FROM gift_images WHERE NOT EXISTS (SELECT 1 FROM gifts g WHERE g.image_url = gift_images.url)');
  }
}

module.exports = GiftImageModel;
