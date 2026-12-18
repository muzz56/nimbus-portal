import { loadRemote, registerRemotes } from '@module-federation/enhanced/runtime';
import type { MountModule, ReactRemoteProps, RemoteManifest, RemoteManifestEntry, RemoteName } from '@nimbus/contracts';
import type { ComponentType } from 'react';
import { isCompatible, readRemoteVersion } from './manifest';

export type RemoteStatus = 'idle' | 'loading' | 'loaded' | 'failed';

export interface RemoteRuntimeInfo {
  entry: RemoteManifestEntry;
  status: RemoteStatus;
  /** Version the remote is serving right now, read from its own mf-manifest.json. */
  liveVersion: string | null;
  /** Whether liveVersion is inside the manifest's expected range (null while unknown). */
  compatible: boolean | null;
  /** Time from loadRemote() to the module being ready, first load only. */
  loadMs: number | null;
  error: string | null;
  blocked: boolean;
}

export type ReactRemoteModule = { default: ComponentType<ReactRemoteProps> };
export type AnyRemoteModule = ReactRemoteModule | MountModule;

export class RemoteLoadError extends Error {
  constructor(
    readonly remote: RemoteName,
    cause: unknown,
  ) {
    super(`Remote "${remote}" failed to load: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = 'RemoteLoadError';
  }
}

const OUTAGE_KEY = 'nimbus.simulatedOutage';

/**
 * Owns everything the shell knows about remotes at runtime: the manifest, Module Federation registration,
 * load timing for the inspector, live versions, and the simulated-outage switch. React reads it through
 * useSyncExternalStore.
 */
class RemoteRegistry {
  private manifest: RemoteManifest | null = null;
  private info = new Map<RemoteName, RemoteRuntimeInfo>();
  private listeners = new Set<() => void>();
  private snapshot: RemoteRuntimeInfo[] = [];
  private promises = new Map<string, Promise<AnyRemoteModule>>();
  private attempts = new Map<RemoteName, number>();
  private blocked = new Set<RemoteName>();

  init(manifest: RemoteManifest) {
    this.manifest = manifest;
    this.blocked = readOutage();
    for (const entry of manifest.remotes) {
      this.info.set(entry.name, { entry, status: 'idle', liveVersion: null, compatible: null, loadMs: null, error: null, blocked: this.blocked.has(entry.name) });
    }
    registerRemotes(manifest.remotes.map((r) => ({ name: r.name, entry: this.entryUrl(r) })));
    this.emit();
    void this.refreshVersions();
  }

  get remotes(): RemoteManifestEntry[] {
    return this.manifest?.remotes ?? [];
  }

  find(name: string): RemoteManifestEntry | undefined {
    return this.manifest?.remotes.find((r) => r.name === name);
  }

  /* ---------- store API for useSyncExternalStore ---------- */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    this.snapshot = [...this.info.values()];
    for (const fn of this.listeners) fn();
  }

  private patch(name: RemoteName, next: Partial<RemoteRuntimeInfo>) {
    const cur = this.info.get(name);
    if (!cur) return;
    this.info.set(name, { ...cur, ...next });
    this.emit();
  }

  /* ---------- loading ---------- */

  /** The attempt counter is part of the cache key, so "Retry" really retries. */
  attemptOf(name: RemoteName) {
    return this.attempts.get(name) ?? 0;
  }

  retry(name: RemoteName) {
    this.attempts.set(name, this.attemptOf(name) + 1);
    this.emit();
  }

  /** Start loading the remotes a path shows (all four on Overview), so they arrive with the first render. */
  warm(pathname: string) {
    for (const r of this.remotes) {
      if (this.blocked.has(r.name)) continue;
      if (pathname === '/' || pathname === r.route || pathname.startsWith(`${r.route}/`)) void this.load(r.name).catch(() => undefined);
    }
  }

  /** One promise per remote and attempt, cached outside React so suspending never refetches. */
  load(name: RemoteName): Promise<AnyRemoteModule> {
    const key = `${name}#${this.attemptOf(name)}`;
    let promise = this.promises.get(key);
    if (!promise) {
      promise = this.doLoad(name);
      this.promises.set(key, promise);
    }
    return promise;
  }

  private async doLoad(name: RemoteName): Promise<AnyRemoteModule> {
    const entry = this.find(name);
    if (!entry) throw new RemoteLoadError(name, new Error('not in the manifest'));
    const firstLoad = this.info.get(name)?.loadMs == null;
    this.patch(name, { status: 'loading', error: null });
    const t0 = performance.now();
    try {
      const mod = await loadRemote<AnyRemoteModule>(`${name}/${entry.expose.slice(2)}`);
      if (!mod) throw new Error('module was empty');
      this.patch(name, { status: 'loaded', ...(firstLoad ? { loadMs: Math.round(performance.now() - t0) } : {}) });
      return mod;
    } catch (cause) {
      const error = new RemoteLoadError(name, cause);
      this.patch(name, { status: 'failed', error: this.blocked.has(name) ? 'Simulated outage' : error.message });
      throw error;
    }
  }

  async refreshVersions() {
    await Promise.all(
      this.remotes.map(async (r) => {
        const liveVersion = this.blocked.has(r.name) ? null : await readRemoteVersion(r.entry);
        this.patch(r.name, { liveVersion, compatible: isCompatible(liveVersion, r.version) });
      }),
    );
  }

  /* ---------- simulated outage ---------- */

  isBlocked(name: RemoteName) {
    return this.blocked.has(name);
  }

  /**
   * Point the remote at a URL that 404s, the way a bad deploy or a CDN incident would.
   * The failure then travels the real path: Module Federation runtime → error boundary → fallback card.
   */
  setBlocked(name: RemoteName, blocked: boolean) {
    const entry = this.find(name);
    if (!entry) return;
    if (blocked) this.blocked.add(name);
    else this.blocked.delete(name);
    writeOutage(this.blocked);
    registerRemotes([{ name, entry: this.entryUrl(entry) }], { force: true });
    this.patch(name, { blocked, ...(blocked ? { liveVersion: null, compatible: null } : {}) });
    this.retry(name);
    if (!blocked) void this.refreshVersions();
  }

  private entryUrl(r: RemoteManifestEntry) {
    return this.blocked.has(r.name) ? new URL('/__simulated-outage__/mf-manifest.json', r.entry).href : r.entry;
  }
}

function readOutage(): Set<RemoteName> {
  const names = new Set<RemoteName>();
  try {
    // ?outage=payments,shop makes a shareable demo link (and drives the Playwright test).
    const fromUrl = new URLSearchParams(location.search).get('outage');
    const raw = fromUrl ?? localStorage.getItem(OUTAGE_KEY);
    if (raw) for (const n of raw.split(',')) if (n) names.add(n.trim() as RemoteName);
    if (fromUrl !== null) {
      writeOutage(names);
      // Drop the param so "End simulated outage" survives a reload.
      const url = new URL(location.href);
      url.searchParams.delete('outage');
      history.replaceState(history.state, '', url);
    }
  } catch {
    /* storage unavailable */
  }
  return names;
}

function writeOutage(names: Set<RemoteName>) {
  try {
    if (names.size) localStorage.setItem(OUTAGE_KEY, [...names].join(','));
    else localStorage.removeItem(OUTAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const registry = new RemoteRegistry();
