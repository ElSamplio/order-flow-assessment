import { readFileSync } from 'fs';
import { join } from 'path';
import { getPool } from '@shared/db';

export async function handler(): Promise<{ status: string; tables: string[] }> {
  const schemaPath = join(__dirname, 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf8');
  const pool = await getPool();

  await pool.query(schema);

  const tables = await pool.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );

  return {
    status: 'ok',
    tables: tables.rows.map((row) => row.tablename),
  };
}
