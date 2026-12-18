import { describe, expect, it, vi } from 'vitest';
import { healthUrl, MOCK_API_PATH, pickSource, readForcedMock, switchSourceUrl } from './source';

const LIVE = 'https://api.example/api/graphql';

const memoryStorage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};

const respond = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('pickSource', () => {
  it('uses the live API when /health answers ok', async () => {
    const fetchImpl = respond(200, { ok: true, database: true });
    expect(await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl })).toEqual({ mode: 'live', apiUrl: LIVE, reason: null, liveUrl: LIVE });
    expect(fetchImpl).toHaveBeenCalledWith('https://api.example/api/health', expect.anything());
  });

  it('falls back to the mock when health fails, times out or reports the database down', async () => {
    const down = await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl: respond(503, { ok: false, database: false }) });
    expect(down).toMatchObject({ mode: 'mock', apiUrl: MOCK_API_PATH, reason: 'unreachable', liveUrl: LIVE });
    const noDb = await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl: respond(200, { ok: true, database: false }) });
    expect(noDb.mode).toBe('mock');
    const offline = await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl: vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch });
    expect(offline.reason).toBe('unreachable');
    const hang = vi.fn((_: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect((await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl: hang, timeoutMs: 20 })).reason).toBe('unreachable');
  });

  it('never calls the API when the mock is forced or no API is configured', async () => {
    const fetchImpl = respond(200, { ok: true });
    expect((await pickSource({ liveUrl: LIVE, forcedMock: true, fetchImpl })).reason).toBe('forced');
    expect((await pickSource({ liveUrl: '', forcedMock: false, fetchImpl })).reason).toBe('unconfigured');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('uses the health request the page already started instead of sending another', async () => {
    const fetchImpl = respond(200, { ok: true });
    const early = Promise.resolve(new Response(JSON.stringify({ ok: true, database: true }), { status: 200 }));
    expect((await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl, early })).mode).toBe('live');
    expect(fetchImpl).not.toHaveBeenCalled();
    const failed = Promise.reject(new TypeError('Failed to fetch'));
    expect((await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl, early: failed })).reason).toBe('unreachable');
    const hung = new Promise<Response>(() => undefined);
    expect((await pickSource({ liveUrl: LIVE, forcedMock: false, fetchImpl, early: hung, timeoutMs: 20 })).reason).toBe('unreachable');
  });
});

describe('readForcedMock', () => {
  it('?mock forces the mock for the rest of the session; ?live or ?mock=0 clears it', () => {
    const storage = memoryStorage();
    expect(readForcedMock('', storage)).toBe(false);
    expect(readForcedMock('?mock', storage)).toBe(true);
    expect(readForcedMock('?tab=plans', storage)).toBe(true);
    expect(readForcedMock('?live', storage)).toBe(false);
    expect(readForcedMock('?mock=1', storage)).toBe(true);
    expect(readForcedMock('?mock=0', storage)).toBe(false);
  });

  it('still honours ?mock when storage is blocked', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
    expect(readForcedMock('?mock', blocked)).toBe(true);
    expect(readForcedMock('', blocked)).toBe(false);
  });
});

describe('urls', () => {
  it('derives the health URL from the GraphQL URL', () => {
    expect(healthUrl('https://nimbus-api-omega.vercel.app/api/graphql')).toBe('https://nimbus-api-omega.vercel.app/api/health');
  });

  it('switches source by reloading with ?mock or ?live, keeping the rest of the URL', () => {
    expect(switchSourceUrl('https://x.app/shop?tab=plans', 'mock')).toBe('https://x.app/shop?tab=plans&mock');
    expect(switchSourceUrl('https://x.app/shop?mock&tab=plans', 'live')).toBe('https://x.app/shop?tab=plans&live');
  });
});
