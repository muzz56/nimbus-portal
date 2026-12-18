/**
 * Which backend this tab talks to, decided once at startup and kept for the whole session:
 * - live: the deployed Nimbus API, when it is configured and its /health answers in time;
 * - mock: the in-browser mock of the same schema, when ?mock is in the URL, the API isn't configured, or it is down.
 *
 * A quote or session created on one side doesn't exist on the other, so the shell never flips mid-session.
 */
export type ApiMode = 'live' | 'mock';

/** Why the shell is on the mock. Null when it is on the live API. */
export type FallbackReason = 'forced' | 'unreachable' | 'unconfigured';

export interface DataSource {
  mode: ApiMode;
  apiUrl: string;
  reason: FallbackReason | null;
  /** The live API this build points at, so the UI can offer to try it again. Null when none is configured. */
  liveUrl: string | null;
}

export const MOCK_API_PATH = '/mock-api/graphql';
const FORCE_KEY = 'nimbus.forceMock';

import { healthUrl } from './defaults';

export { healthUrl } from './defaults';

/**
 * ?mock (or ?mock=1) forces the mock for the rest of the tab's session; ?live or ?mock=0 clears it.
 * Returns whether the mock is forced.
 */
export function readForcedMock(search: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null): boolean {
  const params = new URLSearchParams(search);
  const mock = params.get('mock');
  try {
    if (params.has('live') || mock === '0' || mock === 'false') storage?.removeItem(FORCE_KEY);
    else if (mock !== null) storage?.setItem(FORCE_KEY, '1');
    return storage?.getItem(FORCE_KEY) === '1';
  } catch {
    return mock !== null && mock !== '0' && mock !== 'false';
  }
}

export interface PickOptions {
  /** The live GraphQL endpoint, or null/empty when this build has none. */
  liveUrl: string | null | undefined;
  forcedMock: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** The health request the page's inline <head> script already started, so it overlaps the JS download. */
  early?: Promise<Response> | null;
}

/** Health must answer 2xx with ok !== false (it sends 503 and "database": false when the database is down). */
async function isHealthy(url: string, fetchImpl: typeof fetch, timeoutMs: number, early?: Promise<Response> | null): Promise<boolean> {
  try {
    const request = early ?? fetchImpl(healthUrl(url), { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('health check timed out')), timeoutMs));
    const res = await Promise.race([request, timeout]);
    if (!res.ok) return false;
    const body = (await res.json().catch(() => null)) as { ok?: boolean; database?: boolean } | null;
    return body?.ok !== false && body?.database !== false;
  } catch {
    return false;
  }
}

export async function pickSource({ liveUrl, forcedMock, fetchImpl = fetch, timeoutMs = 4000, early }: PickOptions): Promise<DataSource> {
  const live = liveUrl?.trim() || null;
  const mock = (reason: FallbackReason): DataSource => ({ mode: 'mock', apiUrl: MOCK_API_PATH, reason, liveUrl: live });
  if (!live) return mock('unconfigured');
  if (forcedMock) return mock('forced');
  return (await isHealthy(live, fetchImpl, timeoutMs, early)) ? { mode: 'live', apiUrl: live, reason: null, liveUrl: live } : mock('unreachable');
}

/** Reload this page on the other source: ?live to retry the API, ?mock to stay offline. */
export function switchSourceUrl(href: string, to: ApiMode): string {
  const url = new URL(href);
  url.searchParams.delete('mock');
  url.searchParams.delete('live');
  url.searchParams.set(to === 'mock' ? 'mock' : 'live', '');
  return url.toString().replace(/([?&](?:mock|live))=(?=&|$)/, '$1');
}
