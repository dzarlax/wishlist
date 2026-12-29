/**
 * Migration 0014: Add gifts.deleted_at. A gift reserved by a member is only marked
 * as deleted, so that the giver, who may have bought it, learns about it.
 */
async function up(db) {
  const columns = db.dialect === 'postgres'
    ? await db.getAll("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'gifts'")
    : await db.getAll('PRAGMA table_info(gifts)');
  if (!columns.some(column => column.name === 'deleted_at')) {
    await db.run('ALTER TABLE gifts ADD COLUMN deleted_at TIMESTAMP');
  }
}

module.exports = { up };
