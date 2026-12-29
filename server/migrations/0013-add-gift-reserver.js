/**
 * Migration 0013: Add gifts.reserved_by_user_id, the member who reserved the gift.
 * NULL for guests, who manage a reservation with its secret code. It must never be
 * returned by the API: the wishlist owner would learn who gives the gift.
 */
async function up(db) {
  const columns = db.dialect === 'postgres'
    ? await db.getAll("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'gifts'")
    : await db.getAll('PRAGMA table_info(gifts)');
  if (!columns.some(column => column.name === 'reserved_by_user_id')) {
    await db.run('ALTER TABLE gifts ADD COLUMN reserved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL');
  }
}

module.exports = { up };
