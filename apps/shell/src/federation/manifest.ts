import { REMOTE_NAMES, type RemoteManifest, type RemoteManifestEntry, type RemoteName } from '@nimbus/contracts';
import { satisfy } from '@module-federation/enhanced/runtime';

export class ManifestError extends Error {
  constructor(
    message: string,
    readonly problems: string[] = [],
  ) {
    super(message);
    this.name = 'ManifestError';
  }
}

export interface ParsedManifest {
  manifest: RemoteManifest;
  /** Entries that were dropped, and why. A bad entry removes one remote, never the whole shell. */
  warnings: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const isAllowedUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return true;
    // Plain http only for local development.
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
};

function checkEntry(raw: unknown, index: number): { entry?: RemoteManifestEntry; problem?: string } {
  const at = `remotes[${index}]`;
  if (!isObject(raw)) return { problem: `${at} is not an object` };
  const { name, title, entry, version, team, route, framework, expose } = raw;
  if (typeof name !== 'string' || !(REMOTE_NAMES as readonly string[]).includes(name)) return { problem: `${at}.name "${String(name)}" is not a known remote` };
  if (typeof entry !== 'string' || !isAllowedUrl(entry)) return { problem: `${name}: entry must be an https URL (http only on localhost)` };
  if (typeof version !== 'string' || version.trim() === '') return { problem: `${name}: version range is missing` };
  if (typeof route !== 'string' || !route.startsWith('/')) return { problem: `${name}: route must start with "/"` };
  if (framework !== 'react' && framework !== 'vue') return { problem: `${name}: framework must be "react" or "vue"` };
  if (expose !== './App' && expose !== './mount') return { problem: `${name}: expose must be "./App" or "./mount"` };
  if (framework === 'react' && expose !== './App') return { problem: `${name}: React remotes expose "./App"` };
  if (framework === 'vue' && expose !== './mount') return { problem: `${name}: non-React remotes expose "./mount"` };
  return {
    entry: {
      name: name as RemoteName,
      title: typeof title === 'string' && title ? title : name,
      entry,
      version,
      team: typeof team === 'string' && team ? team : 'Unknown team',
      route,
      framework,
      expose,
    },
  };
}

/** Validate untrusted manifest JSON. Throws only if nothing usable is left. */
export function parseManifest(json: unknown): ParsedManifest {
  if (!isObject(json)) throw new ManifestError('Manifest is not a JSON object');
  if (json.schemaVersion !== 1) throw new ManifestError(`Unsupported manifest schemaVersion ${String(json.schemaVersion)}`);
  if (!Array.isArray(json.remotes)) throw new ManifestError('Manifest has no remotes array');

  const warnings: string[] = [];
  const seenNames = new Set<string>();
  const seenRoutes = new Set<string>();
  const remotes: RemoteManifestEntry[] = [];
  json.remotes.forEach((raw, i) => {
    const { entry, problem } = checkEntry(raw, i);
    if (problem || !entry) return void warnings.push(problem ?? `remotes[${i}] is invalid`);
    if (seenNames.has(entry.name)) return void warnings.push(`${entry.name}: duplicate entry ignored`);
    if (seenRoutes.has(entry.route)) return void warnings.push(`${entry.name}: route ${entry.route} is already taken`);
    seenNames.add(entry.name);
    seenRoutes.add(entry.route);
    remotes.push(entry);
  });
  if (remotes.length === 0) throw new ManifestError('Manifest has no valid remotes', warnings);
  return {
    manifest: { schemaVersion: 1, generatedAt: typeof json.generatedAt === 'string' ? json.generatedAt : undefined, remotes },
    warnings,
  };
}

export interface LoadManifestOptions {
  url: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Where the last good manifest is kept, so a manifest outage doesn't take the shell down. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface LoadedManifest extends ParsedManifest {
  source: 'network' | 'cache';
}

export const MANIFEST_CACHE_KEY = 'nimbus.manifest.lastGood';

/** Fetch and validate the runtime manifest, falling back to the last good copy. */
export async function loadManifest({ url, fetchImpl = fetch, timeoutMs = 5000, storage = safeLocalStorage() }: LoadManifestOptions): Promise<LoadedManifest> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { cache: 'no-store', signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new ManifestError(`Manifest request failed with HTTP ${res.status}`);
    const parsed = parseManifest(await res.json());
    storage?.setItem(MANIFEST_CACHE_KEY, JSON.stringify(parsed.manifest));
    return { ...parsed, source: 'network' };
  } catch (error) {
    const cached = storage?.getItem(MANIFEST_CACHE_KEY);
    if (cached) {
      try {
        const parsed = parseManifest(JSON.parse(cached));
        const reason = error instanceof Error ? error.message : String(error);
        return { ...parsed, warnings: [`Using the last good manifest: ${reason}`, ...parsed.warnings], source: 'cache' };
      } catch {
        /* cached copy is unusable too */
      }
    }
    throw error instanceof ManifestError ? error : new ManifestError(`Could not load the remote manifest: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Read the version a remote is actually serving, from its own mf-manifest.json
 * (Module Federation writes package.json's version to metaData.buildInfo.buildVersion).
 */
export async function readRemoteVersion(entry: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(entry, { cache: 'no-cache' });
    if (!res.ok) return null;
    const json = (await res.json()) as { metaData?: { buildInfo?: { buildVersion?: unknown } } };
    const v = json.metaData?.buildInfo?.buildVersion;
    return typeof v === 'string' ? v : null;
  } catch {
    return null;
  }
}

/** Is the live version inside the range this shell was tested with? */
export function isCompatible(version: string | null, range: string): boolean | null {
  if (!version) return null;
  try {
    return satisfy(version, range);
  } catch {
    return false;
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
