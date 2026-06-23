import { getPool } from '@shared/db';
import type { CreateOrderRecord, OrderRow } from '@shared/types';

const ORDER_COLUMNS = `id, user_id, user_email, status, total, items, created_at, updated_at`;

export async function listOrdersByUser(userId: string, limit = 100): Promise<OrderRow[]> {
  const pool = await getPool();
  const result = await pool.query<OrderRow>(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );

  return result.rows;
}

export async function listAllOrders(limit = 100): Promise<OrderRow[]> {
  const pool = await getPool();
  const result = await pool.query<OrderRow>(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );

  return result.rows;
}

export async function insertProcessingOrder(record: CreateOrderRecord): Promise<void> {
  const pool = await getPool();
  await pool.query(
    `INSERT INTO orders (id, user_id, user_email, status, total, items)
     VALUES ($1, $2, $3, 'PROCESSING', $4, $5)`,
    [record.orderId, record.userId, record.userEmail, record.total, JSON.stringify(record.items)],
  );
}

export async function markOrderCompleted(orderId: string): Promise<void> {
  const pool = await getPool();
  await pool.query(
    `UPDATE orders SET status = 'COMPLETED', updated_at = NOW() WHERE id = $1`,
    [orderId],
  );
}

export async function countOrdersByStatus(): Promise<{ status: string; count: number }[]> {
  const pool = await getPool();
  const result = await pool.query<{ status: string; count: string }>(
    `SELECT status, COUNT(*)::text AS count FROM orders GROUP BY status`,
  );

  return result.rows.map((row) => ({
    status: row.status,
    count: Number(row.count),
  }));
}
