import { describe, expect, it, vi } from 'vitest';
import { MANIFEST_CACHE_KEY, ManifestError, isCompatible, loadManifest, parseManifest, readRemoteVersion } from './manifest';

const entry = (over: Record<string, unknown> = {}) => ({
  name: 'payments',
  title: 'Payments',
  entry: 'https://payments.example.com/mf-manifest.json',
  version: '^1.0.0',
  team: 'Team Ledger',
  route: '/payments',
  framework: 'react',
  expose: './App',
  ...over,
});

const valid = {
  schemaVersion: 1,
  remotes: [
    entry(),
    entry({ name: 'support', title: 'Support', entry: 'https://support.example.com/mf-manifest.json', route: '/support', framework: 'vue', expose: './mount' }),
  ],
};

const memoryStorage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
};

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('parseManifest', () => {
  it('accepts a valid manifest', () => {
    const { manifest, warnings } = parseManifest(valid);
    expect(warnings).toEqual([]);
    expect(manifest.remotes.map((r) => r.name)).toEqual(['payments', 'support']);
  });

  it('rejects an unsupported schema version', () => {
    expect(() => parseManifest({ ...valid, schemaVersion: 2 })).toThrow(ManifestError);
  });

  it('drops a bad entry but keeps the rest', () => {
    const { manifest, warnings } = parseManifest({ schemaVersion: 1, remotes: [entry(), entry({ name: 'account', route: 'account' })] });
    expect(manifest.remotes).toHaveLength(1);
    expect(warnings[0]).toMatch(/route must start/);
  });

  it('refuses plain-http remote URLs outside localhost', () => {
    const { warnings } = parseManifest({ schemaVersion: 1, remotes: [entry(), entry({ name: 'shop', route: '/shop', entry: 'http://evil.example/mf-manifest.json' })] });
    expect(warnings[0]).toMatch(/https/);
    expect(parseManifest({ schemaVersion: 1, remotes: [entry({ entry: 'http://localhost:3002/mf-manifest.json' })] }).warnings).toEqual([]);
  });

  it('rejects unknown remotes, duplicates and route clashes', () => {
    const { manifest, warnings } = parseManifest({
      schemaVersion: 1,
      remotes: [entry(), entry({ name: 'marketing' }), entry(), entry({ name: 'shop' })],
    });
    expect(manifest.remotes).toHaveLength(1);
    expect(warnings).toHaveLength(3);
  });

  it('enforces the framework/expose pairing', () => {
    expect(parseManifest({ schemaVersion: 1, remotes: [entry(), entry({ name: 'support', route: '/support', framework: 'vue', expose: './App' })] }).warnings[0]).toMatch(
      /non-React remotes expose/,
    );
  });

  it('throws when nothing valid is left', () => {
    expect(() => parseManifest({ schemaVersion: 1, remotes: [{ name: 'nope' }] })).toThrow(/no valid remotes/);
  });
});

describe('loadManifest', () => {
  it('fetches without the HTTP cache and stores the last good copy', async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => jsonResponse(valid));
    const res = await loadManifest({ url: '/remotes.manifest.json', fetchImpl: fetchImpl as unknown as typeof fetch, storage });
    expect(res.source).toBe('network');
    expect(fetchImpl).toHaveBeenCalledWith('/remotes.manifest.json', expect.objectContaining({ cache: 'no-store' }));
    expect(storage.map.has(MANIFEST_CACHE_KEY)).toBe(true);
  });

  it('falls back to the last good manifest when the network fails', async () => {
    const storage = memoryStorage();
    storage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(valid));
    const fetchImpl = vi.fn(async () => jsonResponse({}, 503));
    const res = await loadManifest({ url: '/m.json', fetchImpl: fetchImpl as unknown as typeof fetch, storage });
    expect(res.source).toBe('cache');
    expect(res.warnings[0]).toMatch(/last good manifest.*503/);
  });

  it('times out a hanging request', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
    );
    await expect(loadManifest({ url: '/m.json', fetchImpl: fetchImpl as unknown as typeof fetch, timeoutMs: 10, storage: memoryStorage() })).rejects.toThrow(ManifestError);
  });

  it('surfaces a validation error when there is no cache', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ schemaVersion: 9, remotes: [] }));
    await expect(loadManifest({ url: '/m.json', fetchImpl: fetchImpl as unknown as typeof fetch, storage: memoryStorage() })).rejects.toThrow(/schemaVersion 9/);
  });
});

describe('remote versions', () => {
  it('reads buildVersion from a remote mf-manifest.json', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ metaData: { buildInfo: { buildVersion: '1.2.0' } } }));
    expect(await readRemoteVersion('https://x/mf-manifest.json', fetchImpl as unknown as typeof fetch)).toBe('1.2.0');
  });

  it('returns null when the remote is down', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await readRemoteVersion('https://x/mf-manifest.json', fetchImpl as unknown as typeof fetch)).toBeNull();
  });

  it('checks the live version against the expected range', () => {
    expect(isCompatible('1.4.2', '^1.0.0')).toBe(true);
    expect(isCompatible('2.0.0', '^1.0.0')).toBe(false);
    expect(isCompatible(null, '^1.0.0')).toBeNull();
  });
});
