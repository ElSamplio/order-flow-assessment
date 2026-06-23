import { getPool } from '@shared/db';
import type { OrderMetricsSnapshot } from '@shared/types';

export async function saveMetricsSnapshot(snapshot: OrderMetricsSnapshot): Promise<void> {
  const pool = await getPool();
  await pool.query(
    `INSERT INTO order_metrics (total_orders, pending_count, processing_count, completed_count, failed_count)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      snapshot.totalOrders,
      snapshot.pendingCount,
      snapshot.processingCount,
      snapshot.completedCount,
      snapshot.failedCount,
    ],
  );
}
