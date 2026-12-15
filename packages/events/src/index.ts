import type { EventBus, Handler, NimbusEvents } from '@nimbus/contracts';

export type { EventBus, Handler, NimbusEvents } from '@nimbus/contracts';

export interface EventBusOptions {
  /** Called when a listener throws. One remote's broken handler must never break another remote. */
  onError?: (error: unknown, type: PropertyKey) => void;
  /** Log every emit to the console (handy with the inspector open). */
  debug?: boolean;
}

/**
 * A tiny typed pub/sub. Synchronous, no dependencies, framework agnostic.
 * Listeners are snapshotted before dispatch so handlers can unsubscribe themselves safely.
 */
export function createEventBus<M extends object = NimbusEvents>(options: EventBusOptions = {}): EventBus<M> {
  const listeners = new Map<keyof M, Set<Handler<never>>>();
  const lastPayload = new Map<keyof M, unknown>();
  const taps = new Set<(type: keyof M, payload: M[keyof M]) => void>();
  const onError =
    options.onError ??
    ((error: unknown, type: PropertyKey) => console.error(`[nimbus/events] listener for "${String(type)}" threw`, error));

  const setFor = (type: keyof M) => {
    let set = listeners.get(type);
    if (!set) {
      set = new Set();
      listeners.set(type, set);
    }
    return set;
  };

  const bus: EventBus<M> = {
    on(type, handler, opts) {
      setFor(type).add(handler as Handler<never>);
      if (opts?.replay && lastPayload.has(type)) {
        try {
          handler(lastPayload.get(type) as M[typeof type]);
        } catch (error) {
          onError(error, type);
        }
      }
      return () => bus.off(type, handler);
    },
    once(type, handler) {
      const wrapped: Handler<M[typeof type]> = (payload) => {
        bus.off(type, wrapped);
        handler(payload);
      };
      return bus.on(type, wrapped);
    },
    off(type, handler) {
      const set = listeners.get(type);
      if (!set) return;
      set.delete(handler as Handler<never>);
      if (set.size === 0) listeners.delete(type);
    },
    emit(type, payload) {
      lastPayload.set(type, payload);
      if (options.debug) console.info(`[nimbus/events] ${String(type)}`, payload);
      for (const observer of taps) {
        try {
          observer(type, payload);
        } catch (error) {
          onError(error, type);
        }
      }
      const set = listeners.get(type);
      if (!set) return;
      for (const handler of [...set]) {
        try {
          (handler as Handler<M[typeof type]>)(payload);
        } catch (error) {
          onError(error, type);
        }
      }
    },
    last(type) {
      return lastPayload.get(type) as M[typeof type] | undefined;
    },
    listenerCount(type) {
      if (type !== undefined) return listeners.get(type)?.size ?? 0;
      let total = 0;
      for (const set of listeners.values()) total += set.size;
      return total;
    },
    tap(observer) {
      taps.add(observer);
      return () => void taps.delete(observer);
    },
    clear() {
      taps.clear();
      listeners.clear();
      lastPayload.clear();
    },
  };
  return bus;
}

const GLOBAL_KEY = Symbol.for('nimbus.eventBus');

/**
 * The page-wide bus. @nimbus/events is shared as a federated singleton, but the bus is also pinned on
 * globalThis so that a remote that ends up with its own copy of this package (a version mismatch, or a
 * remote built with another bundler) still talks to the same bus.
 */
export function getEventBus(): EventBus<NimbusEvents> {
  const g = globalThis as typeof globalThis & { [GLOBAL_KEY]?: EventBus<NimbusEvents> };
  g[GLOBAL_KEY] ??= createEventBus<NimbusEvents>();
  return g[GLOBAL_KEY];
}

/** Test helper: forget the page-wide bus. */
export function resetEventBus(): void {
  const g = globalThis as typeof globalThis & { [GLOBAL_KEY]?: EventBus<NimbusEvents> };
  delete g[GLOBAL_KEY];
}
