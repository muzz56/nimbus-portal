import type { MountHandle, MountModule, RemoteContext, RemoteManifestEntry, RemoteName, RemoteView } from '@nimbus/contracts';
import { Button, Card, Skeleton } from '@nimbus/ui';
import { CloudOff } from 'lucide-react';
import { Component, Suspense, use, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ErrorInfo, type ReactNode } from 'react';
import { InspectorFrame } from '../inspector/Inspector';
import { runtime } from '../config';
import { useShell } from '../ShellContext';

/** Read when a remote mounts: the data source is decided at startup, after this module loads. */
const remoteConfig = () => ({ apiMode: runtime.source.mode, apiUrl: runtime.source.apiUrl });
import { registry, type ReactRemoteModule } from './registry';

/* ------------------------------------------------------------ error boundary */

interface BoundaryProps {
  entry: RemoteManifestEntry;
  onRetry(): void;
  children: ReactNode;
}

class RemoteErrorBoundary extends Component<BoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In production this is where the shell would report to monitoring, tagged with the owning team.
    console.warn(`[shell] ${this.props.entry.name} (${this.props.entry.team}) failed`, error.message, info.componentStack?.split('\n')[1]?.trim());
  }

  render() {
    if (this.state.error) return <RemoteFallback entry={this.props.entry} onRetry={this.props.onRetry} />;
    return this.props.children;
  }
}

export function RemoteFallback({ entry, onRetry }: { entry: RemoteManifestEntry; onRetry(): void }) {
  const blocked = registry.isBlocked(entry.name);
  return (
    <Card className="remote-fallback" as="section" headingLevel={2} title={`${entry.title} is temporarily unavailable`}>
      <span className="remote-fallback__icon" aria-hidden="true">
        <CloudOff size={20} strokeWidth={1.75} />
      </span>
      <p className="muted">
        The rest of your account still works. {blocked ? 'This outage is simulated from Demo controls.' : 'We’ve let the team know and will keep trying.'}
      </p>
      <div className="row">
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
        {blocked && (
          <Button variant="tertiary" size="sm" onClick={() => registry.setBlocked(entry.name, false)}>
            End simulated outage
          </Button>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ loaders */

function ReactRemote({ name, ctx }: { name: RemoteName; ctx: RemoteContext }) {
  const mod = use(registry.load(name)) as ReactRemoteModule;
  const App = mod.default;
  if (typeof App !== 'function') throw new Error(`${name}/App has no default export`);
  return <App {...ctx} />;
}

/** Mounts a non-React remote through the framework-agnostic contract: mount(el, ctx) → { update, unmount }. */
function ForeignRemote({ name, ctx }: { name: RemoteName; ctx: RemoteContext }) {
  const mod = use(registry.load(name)) as MountModule;
  const el = useRef<HTMLDivElement>(null);
  const handle = useRef<MountHandle | null>(null);
  const [mountError, setMountError] = useState<Error | null>(null);
  if (mountError) throw mountError;
  if (typeof mod.mount !== 'function') throw new Error(`${name}/mount does not export mount()`);

  const latest = useRef(ctx);
  latest.current = ctx;

  useEffect(() => {
    const host = el.current;
    if (!host) return;
    // Each mount gets its own container, so a late unmount (async mount, StrictMode double effects)
    // can never wipe out a newer mount sharing the same host element.
    const container = document.createElement('div');
    host.append(container);
    let disposed = false;
    let mounted: MountHandle | null = null;
    const dispose = (h: MountHandle) => {
      try {
        h.unmount();
      } finally {
        container.remove();
      }
    };
    Promise.resolve()
      .then(() => mod.mount(container, latest.current))
      .then((h) => {
        if (disposed) return dispose(h);
        mounted = h;
        handle.current = h;
      })
      .catch((e: unknown) => !disposed && setMountError(e instanceof Error ? e : new Error(String(e))));
    return () => {
      disposed = true;
      if (mounted) dispose(mounted);
      handle.current = null;
    };
  }, [mod]);

  useEffect(() => {
    handle.current?.update(ctx);
  }, [ctx]);

  return <div ref={el} className="foreign-remote" data-framework="vue" />;
}

function RemoteSkeleton({ view }: { view: RemoteView }) {
  return (
    <div className="nui-card remote-skeleton" role="status" aria-label="Loading">
      <Skeleton height={12} width="28%" />
      <Skeleton height={28} width="55%" />
      {view === 'full' && <Skeleton height={160} radius={14} />}
      <Skeleton height={12} width="80%" />
      <Skeleton height={12} width="64%" />
    </div>
  );
}

/* --------------------------------------------------------------------- slot */

export interface RemoteSlotProps {
  name: RemoteName;
  view?: RemoteView;
}

/**
 * Where a remote goes on the page. Lazy-loads it through the Module Federation runtime behind Suspense
 * and an error boundary, gives it the shared context, and frames it for the inspector.
 */
export function RemoteSlot({ name, view = 'full' }: RemoteSlotProps) {
  const shell = useShell();
  useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const entry = registry.find(name);
  const attempt = registry.attemptOf(name);

  const ctx = useMemo<RemoteContext | null>(
    () =>
      entry && shell.auth
        ? { client: shell.client, auth: shell.auth, bus: shell.bus, theme: shell.theme, navigate: shell.navigate, basePath: entry.route, view, config: remoteConfig() }
        : null,
    [entry, shell.client, shell.auth, shell.bus, shell.theme, shell.navigate, view],
  );

  if (!entry) return null;
  return (
    <InspectorFrame name={name}>
      <RemoteErrorBoundary key={attempt} entry={entry} onRetry={() => registry.retry(name)}>
        <Suspense fallback={<RemoteSkeleton view={view} />}>
          {ctx && (entry.framework === 'react' ? <ReactRemote name={name} ctx={ctx} /> : <ForeignRemote name={name} ctx={ctx} />)}
        </Suspense>
      </RemoteErrorBoundary>
    </InspectorFrame>
  );
}
