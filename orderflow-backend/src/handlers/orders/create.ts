import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { randomUUID } from 'crypto';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { getUserFromClaims } from '@shared/auth';
import { json } from '@shared/response';
import type { CreateOrderInput, OrderQueueMessage } from '@shared/types';

const sqs = new SQSClient({});

function validateInput(body: unknown): CreateOrderInput | null {
  if (!body || typeof body !== 'object') {
    return null;
  }

  const input = body as CreateOrderInput;
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return null;
  }

  for (const item of input.items) {
    if (!item.name || item.quantity <= 0 || item.unitPrice < 0) {
      return null;
    }
  }

  return input;
}

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getUserFromClaims(event);
    if (!user) {
      return json(401, { error: 'Unauthorized' });
    }

    const input = validateInput(JSON.parse(event.body ?? '{}'));
    if (!input) {
      return json(400, { error: 'Invalid order payload' });
    }

    const orderId = randomUUID();
    const message: OrderQueueMessage = {
      orderId,
      userId: user.userId,
      userEmail: user.userEmail,
      items: input.items,
    };

    await sqs.send(
      new SendMessageCommand({
        QueueUrl: process.env.ORDER_QUEUE_URL,
        MessageBody: JSON.stringify(message),
      }),
    );

    return json(202, {
      orderId,
      status: 'PENDING',
      message: 'Order accepted for processing',
    });
  } catch (error) {
    console.error('Create order failed', error);
    return json(500, { error: 'Internal server error' });
  }
}
