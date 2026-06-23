import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import type { SQSHandler } from 'aws-lambda';
import { insertProcessingOrder, markOrderCompleted } from '@shared/repositories/orders.repository';
import type { OrderQueueMessage, OrderStatusChangedDetail } from '@shared/types';

const eventBridge = new EventBridgeClient({});

function calculateTotal(items: OrderQueueMessage['items']): number {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

async function publishStatusChange(detail: OrderStatusChangedDetail): Promise<void> {
  await eventBridge.send(
    new PutEventsCommand({
      Entries: [
        {
          EventBusName: process.env.EVENT_BUS_NAME,
          Source: 'orderflow.orders',
          DetailType: 'OrderStatusChanged',
          Detail: JSON.stringify(detail),
        },
      ],
    }),
  );
}

export const handler: SQSHandler = async (event) => {
  for (const record of event.Records) {
    const message = JSON.parse(record.body) as OrderQueueMessage;
    const total = calculateTotal(message.items);

    await insertProcessingOrder({
      orderId: message.orderId,
      userId: message.userId,
      userEmail: message.userEmail,
      total,
      items: message.items,
    });

    await publishStatusChange({
      orderId: message.orderId,
      userEmail: message.userEmail,
      status: 'PROCESSING',
      total,
    });

    await markOrderCompleted(message.orderId);

    await publishStatusChange({
      orderId: message.orderId,
      userEmail: message.userEmail,
      status: 'COMPLETED',
      total,
    });

    console.log(`Order ${message.orderId} processed successfully`);
  }
};
