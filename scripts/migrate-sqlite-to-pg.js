#!/usr/bin/env node

/**
 * Migrate data from SQLite (wishlist.db) to PostgreSQL.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/migrate-sqlite-to-pg.js [path/to/wishlist.db]
 *
 * Start the app once against PostgreSQL WITHOUT the USERS variable first, so that the
 * migrations create the schema. The script copies every column that exists on both
 * sides, preserves IDs, runs in one transaction and refuses to touch a database that
 * already has users.
 */

const fs = require('fs');
const path = require('path');

// Parents before children, because of the foreign keys.
const TABLES = [
  { name: 'categories', key: 'code', replace: true },
  { name: 'priorities', key: 'code', replace: true },
  { name: 'currency_rates', key: 'currency', replace: true },
  { name: 'users', key: 'id' },
  { name: 'gifts', key: 'id' },
  { name: 'gift_images', key: 'hash' },
  { name: 'gift_participants', key: 'gift_id' },
  { name: 'holidays', key: 'id' },
  { name: 'invites', key: 'id' }
];

function readSqliteTable(sqliteDb, table) {
  const exists = sqliteDb.exec(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${table}'`)[0];
  const result = exists && sqliteDb.exec(`SELECT * FROM ${table}`)[0];
  if (!result) return [];
  return result.values.map(values => Object.fromEntries(result.columns.map((column, i) => [column, values[i]])));
}

async function copyTable(client, sqliteDb, { name, key, replace }) {
  const rows = readSqliteTable(sqliteDb, name);
  if (rows.length === 0) return 0;

  const { rows: pgColumns } = await client.query(
    'SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
    [name]
  );
  const types = new Map(pgColumns.map(column => [column.column_name, column.data_type]));
  const columns = Object.keys(rows[0]).filter(column => types.has(column));

  // Categories and priorities are editable, so the source replaces the seeded defaults.
  if (replace) await client.query(`DELETE FROM ${name}`);

  const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
  for (const row of rows) {
    await client.query(
      `INSERT INTO ${name} (${columns.join(', ')}) VALUES (${placeholders})`,
      columns.map(column => (types.get(column) === 'boolean' ? Boolean(row[column]) : row[column]))
    );
  }
  if (key === 'id') {
    await client.query(`SELECT setval(pg_get_serial_sequence('${name}', 'id'), (SELECT MAX(id) FROM ${name}))`);
  }
  return rows.length;
}

/** Copy all tables in one transaction. Returns row counts, or null if PostgreSQL already has users. */
async function migrate(client, sqliteDb) {
  const existing = await client.query('SELECT 1 FROM users LIMIT 1');
  if (existing.rows.length > 0) return null;

  await client.query('BEGIN');
  try {
    const counts = {};
    for (const table of TABLES) counts[table.name] = await copyTable(client, sqliteDb, table);
    await client.query('COMMIT');
    return counts;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  const dbPath = process.argv[2] || path.join(__dirname, '../wishlist.db');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!fs.existsSync(dbPath)) throw new Error(`SQLite file not found: ${dbPath}`);

  const { Client } = require('pg');
  const SQL = await require('sql.js')();
  const sqliteDb = new SQL.Database(fs.readFileSync(dbPath));
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const counts = await migrate(client, sqliteDb);
    if (!counts) {
      console.log('⚠️  PostgreSQL already has users. Nothing was copied.');
      return;
    }
    for (const [table, count] of Object.entries(counts)) console.log(`   ✓ ${table}: ${count}`);
    console.log('✅ Migration complete!');
  } finally {
    await client.end();
    sqliteDb.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  });
}

module.exports = { migrate };
