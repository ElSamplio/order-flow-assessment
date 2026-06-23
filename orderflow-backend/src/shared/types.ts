export type OrderStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface OrderItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateOrderInput {
  items: OrderItem[];
}

export interface OrderQueueMessage {
  orderId: string;
  userId: string;
  userEmail: string;
  items: OrderItem[];
}

export interface OrderRow {
  id: string;
  user_id: string;
  user_email: string;
  status: OrderStatus;
  total: string;
  items: OrderItem[];
  created_at: Date;
  updated_at: Date;
}

export interface OrderStatusChangedDetail {
  orderId: string;
  userEmail: string;
  status: OrderStatus;
  total: number;
}

export interface OrderMetricsSnapshot {
  totalOrders: number;
  pendingCount: number;
  processingCount: number;
  completedCount: number;
  failedCount: number;
}

export interface CreateOrderRecord {
  orderId: string;
  userId: string;
  userEmail: string;
  total: number;
  items: OrderItem[];
}
