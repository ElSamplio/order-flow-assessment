import type { ScheduledHandler } from 'aws-lambda';
import { collectAndStoreOrderMetrics } from '@shared/services/metrics.service';

export const handler: ScheduledHandler = async () => {
  const snapshot = await collectAndStoreOrderMetrics();
  console.log('Metrics snapshot stored', snapshot);
};
