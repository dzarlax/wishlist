/**
 * Migration 0012: Add users.ai_language, the language AI fills gifts in.
 * NULL means "not chosen": the interface language of the request is used.
 */
async function up(db) {
  const columns = db.dialect === 'postgres'
    ? await db.getAll("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users'")
    : await db.getAll('PRAGMA table_info(users)');
  if (!columns.some(column => column.name === 'ai_language')) {
    await db.run('ALTER TABLE users ADD COLUMN ai_language TEXT');
  }
}

module.exports = { up };
