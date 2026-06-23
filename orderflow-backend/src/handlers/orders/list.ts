import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { isAdmin, getUserFromClaims } from '@shared/auth';
import { listAllOrders, listOrdersByUser } from '@shared/repositories/orders.repository';
import { json } from '@shared/response';

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getUserFromClaims(event);
    if (!user) {
      return json(401, { error: 'Unauthorized' });
    }

    const adminRoute = event.rawPath === '/admin/orders';
    if (adminRoute && !isAdmin(user.userEmail)) {
      return json(403, {
        error: 'Admin access required',
        hint: 'Use idToken from /auth/login; accessToken does not include email for admin checks',
      });
    }

    const orders = adminRoute ? await listAllOrders() : await listOrdersByUser(user.userId);

    return json(200, { orders });
  } catch (error) {
    console.error('List orders failed', error);
    return json(500, { error: 'Internal server error' });
  }
}
