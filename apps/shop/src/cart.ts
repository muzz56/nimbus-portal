import type { EventBus } from '@nimbus/contracts';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'nimbus.shop.cart';

const read = (): string[] => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** Cart state lives in Shop. The shell only hears the count, through cart:updated. */
export function useCart(bus: EventBus) {
  const [ids, setIds] = useState<string[]>(read);
  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(ids));
    bus.emit('cart:updated', { count: ids.length });
  }, [ids, bus]);
  const toggle = useCallback((id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])), []);
  const remove = useCallback((gone: string[]) => setIds((cur) => cur.filter((x) => !gone.includes(x))), []);
  const clear = useCallback(() => setIds([]), []);
  return { ids, toggle, remove, clear };
}
