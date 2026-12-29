/**
 * Migration 0017: Add joint gifts. The member who reserved the gift organizes it
 * (gifts.reserved_by_user_id); gift_participants holds the others. `gifts.joint`
 * tells whether more members may join. None of this may reach the wishlist owner.
 */
async function up(db) {
  const postgres = db.dialect === 'postgres';
  const columns = postgres
    ? await db.getAll("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'gifts'")
    : await db.getAll('PRAGMA table_info(gifts)');
  if (!columns.some(column => column.name === 'joint')) {
    await db.run(`ALTER TABLE gifts ADD COLUMN joint ${postgres ? 'BOOLEAN NOT NULL DEFAULT false' : 'INTEGER NOT NULL DEFAULT 0'}`);
  }
  await db.run(`
    CREATE TABLE IF NOT EXISTS gift_participants (
      gift_id INTEGER NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (gift_id, user_id)
    )
  `);
}

module.exports = { up };
