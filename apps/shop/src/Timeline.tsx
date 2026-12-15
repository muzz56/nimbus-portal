import { Check } from 'lucide-react';
import type { Order, OrderStatus } from './queries';

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });

const LABEL: Record<OrderStatus, string> = {
  PLACED: 'Order placed',
  PROCESSING: 'Preparing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  READY_FOR_PICKUP: 'Ready for pickup',
  COMPLETED: 'Complete',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

/** The statuses an order moves through, by how it reaches the customer. */
export function expectedStatuses(order: Pick<Order, 'type' | 'delivery'>): OrderStatus[] {
  if (order.type === 'ADD_ON' || order.delivery?.method === 'NONE') return ['PLACED', 'COMPLETED'];
  if (order.delivery?.method === 'PICKUP') return ['PLACED', 'PROCESSING', 'READY_FOR_PICKUP', 'COMPLETED'];
  return ['PLACED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
}

export function Timeline({ order, label }: { order: Order; label: string }) {
  const reached = new Map(order.events.map((e) => [e.status, e.at]));
  reached.set('PLACED', reached.get('PLACED') ?? order.placedAt);
  const steps = expectedStatuses(order).map((status) => ({ status, at: reached.get(status) ?? null }));
  const current = steps.findIndex((s) => !s.at);
  return (
    <ol className="shop-timeline" aria-label={label}>
      {steps.map((s, i) => (
        <li key={s.status} className={s.at ? 'is-done' : i === current ? 'is-current' : undefined} aria-current={i === current ? 'step' : undefined}>
          <span className="shop-timeline__dot" aria-hidden="true">
            {s.at ? <Check size={14} strokeWidth={2.5} /> : null}
          </span>
          <span className="shop-timeline__label">{LABEL[s.status]}</span>
          <span className="shop-timeline__at">{s.at ? time.format(new Date(s.at)) : i === current ? 'In progress' : 'Pending'}</span>
        </li>
      ))}
    </ol>
  );
}
