import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventBus, getEventBus, resetEventBus } from './index';

type TestEvents = {
  'plan:changed': { planId: string };
  ping: { n: number };
};

describe('createEventBus', () => {
  it('delivers typed payloads to every listener of a type', () => {
    const bus = createEventBus<TestEvents>();
    const a = vi.fn();
    const b = vi.fn();
    bus.on('plan:changed', a);
    bus.on('plan:changed', b);
    bus.emit('plan:changed', { planId: 'p-50' });
    expect(a).toHaveBeenCalledWith({ planId: 'p-50' });
    expect(b).toHaveBeenCalledWith({ planId: 'p-50' });
  });

  it('does not deliver to listeners of other types', () => {
    const bus = createEventBus<TestEvents>();
    const ping = vi.fn();
    bus.on('ping', ping);
    bus.emit('plan:changed', { planId: 'x' });
    expect(ping).not.toHaveBeenCalled();
  });

  it('returns an unsubscribe function from on()', () => {
    const bus = createEventBus<TestEvents>();
    const handler = vi.fn();
    const off = bus.on('ping', handler);
    off();
    bus.emit('ping', { n: 1 });
    expect(handler).not.toHaveBeenCalled();
    expect(bus.listenerCount('ping')).toBe(0);
  });

  it('once() fires a single time', () => {
    const bus = createEventBus<TestEvents>();
    const handler = vi.fn();
    bus.once('ping', handler);
    bus.emit('ping', { n: 1 });
    bus.emit('ping', { n: 2 });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ n: 1 });
  });

  it('isolates a throwing listener so others still run', () => {
    const onError = vi.fn();
    const bus = createEventBus<TestEvents>({ onError });
    const after = vi.fn();
    bus.on('ping', () => {
      throw new Error('remote bug');
    });
    bus.on('ping', after);
    bus.emit('ping', { n: 1 });
    expect(after).toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 'ping');
  });

  it('lets a listener unsubscribe itself during dispatch without skipping others', () => {
    const bus = createEventBus<TestEvents>();
    const calls: string[] = [];
    const off = bus.on('ping', () => {
      calls.push('first');
      off();
    });
    bus.on('ping', () => calls.push('second'));
    bus.emit('ping', { n: 1 });
    bus.emit('ping', { n: 2 });
    expect(calls).toEqual(['first', 'second', 'second']);
  });

  it('remembers the last payload and replays it on request', () => {
    const bus = createEventBus<TestEvents>();
    bus.emit('ping', { n: 7 });
    expect(bus.last('ping')).toEqual({ n: 7 });
    const late = vi.fn();
    bus.on('ping', late, { replay: true });
    expect(late).toHaveBeenCalledWith({ n: 7 });
    const lateNoReplay = vi.fn();
    bus.on('ping', lateNoReplay);
    expect(lateNoReplay).not.toHaveBeenCalled();
  });

  it('lets devtools tap every event without affecting listener counts', () => {
    const bus = createEventBus<TestEvents>();
    const seen: Array<[PropertyKey, unknown]> = [];
    const untap = bus.tap((type, payload) => seen.push([type, payload]));
    bus.emit('ping', { n: 1 });
    bus.emit('plan:changed', { planId: 'p' });
    expect(seen).toEqual([
      ['ping', { n: 1 }],
      ['plan:changed', { planId: 'p' }],
    ]);
    expect(bus.listenerCount()).toBe(0);
    untap();
    bus.emit('ping', { n: 2 });
    expect(seen).toHaveLength(2);
  });

  it('counts listeners and clears everything', () => {
    const bus = createEventBus<TestEvents>();
    bus.on('ping', () => {});
    bus.on('ping', () => {});
    bus.on('plan:changed', () => {});
    expect(bus.listenerCount('ping')).toBe(2);
    expect(bus.listenerCount()).toBe(3);
    bus.emit('ping', { n: 1 });
    bus.clear();
    expect(bus.listenerCount()).toBe(0);
    expect(bus.last('ping')).toBeUndefined();
  });
});

describe('getEventBus', () => {
  afterEach(() => resetEventBus());

  it('returns the same page-wide instance on every call', () => {
    expect(getEventBus()).toBe(getEventBus());
  });

  it('is pinned on globalThis so separate copies of the package share it', () => {
    const bus = getEventBus();
    const pinned = (globalThis as Record<symbol, unknown>)[Symbol.for('nimbus.eventBus')];
    expect(pinned).toBe(bus);
  });
});
