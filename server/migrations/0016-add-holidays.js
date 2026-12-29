/**
 * Migration 0016: Add holidays, the yearly dates a member wants others to remember.
 * `title` is NULL for a birthday, which the interface translates.
 */
async function up(db) {
  const idType = db.dialect === 'postgres' ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  await db.run(`
    CREATE TABLE IF NOT EXISTS holidays (
      id ${idType},
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT,
      month INTEGER NOT NULL,
      day INTEGER NOT NULL
    )
  `);
  await db.run('CREATE INDEX IF NOT EXISTS idx_holidays_user ON holidays (user_id)');
}

module.exports = { up };
