import type { OrderMetricsSnapshot, OrderStatus } from '@shared/types';
import { saveMetricsSnapshot } from '@shared/repositories/metrics.repository';
import { countOrdersByStatus } from '@shared/repositories/orders.repository';

function buildSnapshot(counts: { status: string; count: number }[]): OrderMetricsSnapshot {
  const snapshot: OrderMetricsSnapshot = {
    totalOrders: 0,
    pendingCount: 0,
    processingCount: 0,
    completedCount: 0,
    failedCount: 0,
  };

  for (const row of counts) {
    snapshot.totalOrders += row.count;

    switch (row.status as OrderStatus) {
      case 'PENDING':
        snapshot.pendingCount = row.count;
        break;
      case 'PROCESSING':
        snapshot.processingCount = row.count;
        break;
      case 'COMPLETED':
        snapshot.completedCount = row.count;
        break;
      case 'FAILED':
        snapshot.failedCount = row.count;
        break;
    }
  }

  return snapshot;
}

export async function collectAndStoreOrderMetrics(): Promise<OrderMetricsSnapshot> {
  const counts = await countOrdersByStatus();
  const snapshot = buildSnapshot(counts);
  await saveMetricsSnapshot(snapshot);
  return snapshot;
}
