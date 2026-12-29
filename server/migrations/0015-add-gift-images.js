/**
 * Migration 0015: Add gift_images, the app's own copies of gift pictures.
 * `hash` is the SHA-256 of the source URL. `data` is NULL while no copy could be made.
 */
async function up(db) {
  await db.run(`
    CREATE TABLE IF NOT EXISTS gift_images (
      hash TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      data ${db.dialect === 'postgres' ? 'BYTEA' : 'BLOB'},
      attempts INTEGER NOT NULL DEFAULT 0,
      attempted_at BIGINT NOT NULL DEFAULT 0
    )
  `);
}

module.exports = { up };
