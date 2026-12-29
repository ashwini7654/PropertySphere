#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseFlags(argv) {
  const flags = new Set(argv.slice(2));
  return {
    seed: flags.has('--seed'),
    verify: flags.has('--verify'),
  };
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function getMigrationFiles() {
  const entries = await fs.readdir(__dirname);
  return entries
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort((a, b) => a.localeCompare(b));
}

async function applyMigration(client, filename) {
  const sql = await fs.readFile(path.join(__dirname, filename), 'utf8');
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING',
      [filename],
    );
    await client.query('COMMIT');
    console.log(`[migrate] applied ${filename}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw new Error(`Failed applying ${filename}: ${error.message}`, { cause: error });
  }
}

async function runSqlFile(client, filename) {
  const sql = await fs.readFile(path.join(__dirname, filename), 'utf8');
  await client.query(sql);
  console.log(`[migrate] executed ${filename}`);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('[migrate] DATABASE_URL environment variable is required.');
    process.exitCode = 1;
    return;
  }

  const { seed, verify } = parseFlags(process.argv);
  const requiresSsl = databaseUrl.includes('sslmode=require');
  const pool = new Pool({
    connectionString: requiresSsl
      ? databaseUrl.replace(/([?&])sslmode=require(&?)/, (_m, p1, p2) => (p2 ? p1 : ''))
      : databaseUrl,
    ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  const client = await pool.connect();

  try {
    await ensureMigrationsTable(client);
    const { rows } = await client.query('SELECT filename FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.filename));

    const files = await getMigrationFiles();
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[migrate] skipping ${file} (already applied)`);
        continue;
      }
      await applyMigration(client, file);
    }

    if (seed) {
      await runSqlFile(client, 'seed.sql');
    }

    if (verify) {
      await runSqlFile(client, 'verify_constraints.sql');
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[migrate] error:', error.message);
  process.exit(1);
});
