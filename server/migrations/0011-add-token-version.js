/**
 * Migration 0011: Add token_version so a password change can revoke issued JWTs.
 * Tokens issued before this migration carry no version and count as version 0.
 */
async function up(db) {
  const columns = db.dialect === 'postgres'
    ? await db.getAll("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users'")
    : await db.getAll('PRAGMA table_info(users)');
  if (!columns.some(column => column.name === 'token_version')) {
    await db.run('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }
}

module.exports = { up };
