import type { RemoteName } from '@nimbus/contracts';
import { Badge, Button, Kbd, UI_VERSION } from '@nimbus/ui';
import { RefreshCw, X } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, version as reactVersion, type ReactNode } from 'react';
import { config, runtime } from '../config';
import { registry, type RemoteRuntimeInfo } from '../federation/registry';
import { useShell } from '../ShellContext';

interface InspectorValue {
  enabled: boolean;
  toggle(): void;
}

const InspectorContext = createContext<InspectorValue>({ enabled: false, toggle: () => {} });
export const useInspector = () => useContext(InspectorContext);

export const INSPECTOR_SHORTCUT = 'Alt+Shift+I';

/** Alt+Shift+I (⌥⇧I on a Mac) toggles the inspector. A modifier combo, so it never fires while typing (WCAG 2.1.4). */
export function InspectorProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => new URLSearchParams(location.search).has('inspect'));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyI') {
        e.preventDefault();
        setEnabled((v) => !v);
      }
      if (e.key === 'Escape') setEnabled(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-inspecting', enabled);
  }, [enabled]);
  const value = useMemo(() => ({ enabled, toggle: () => setEnabled((v) => !v) }), [enabled]);
  return (
    <InspectorContext.Provider value={value}>
      {children}
      {enabled && <InspectorPanel onClose={() => setEnabled(false)} />}
    </InspectorContext.Provider>
  );
}

const useRemoteInfo = () => useSyncExternalStore(registry.subscribe, registry.getSnapshot);

const versionLabel = (i: RemoteRuntimeInfo) => (i.liveVersion ? `v${i.liveVersion}` : i.blocked ? 'offline' : 'v…');

/** Outlines one remote on the page and labels it with name, team, version and load time. */
export function InspectorFrame({ name, children }: { name: RemoteName; children: ReactNode }) {
  const { enabled } = useInspector();
  const info = useRemoteInfo().find((i) => i.entry.name === name);
  return (
    <div className="mfe-frame" data-remote={name} data-status={info?.status} data-version={info?.liveVersion ?? undefined}>
      {enabled && info && (
        <div className={`mfe-label mfe-label--${info.entry.framework}`} aria-hidden="true">
          <strong>{name}</strong>
          <span>{info.entry.team}</span>
          <span>{versionLabel(info)}</span>
          <span>{info.status === 'failed' ? 'failed' : info.loadMs != null ? `${info.loadMs} ms` : info.status}</span>
          <span>{info.entry.framework === 'vue' ? 'Vue 3' : 'React'}</span>
        </div>
      )}
      {children}
    </div>
  );
}

interface LoggedEvent {
  id: number;
  type: string;
  payload: string;
  at: string;
}

function InspectorPanel({ onClose }: { onClose(): void }) {
  const remotes = useRemoteInfo();
  const { bus } = useShell();
  const [events, setEvents] = useState<LoggedEvent[]>([]);
  useEffect(() => {
    let id = 0;
    return bus.tap((type, payload) =>
      setEvents((list) => [{ id: ++id, type: String(type), payload: JSON.stringify(payload), at: new Date().toLocaleTimeString() }, ...list].slice(0, 8)),
    );
  }, [bus]);

  return (
    <aside className="inspector" aria-label="Micro-frontend inspector">
      <header className="inspector__head">
        <div>
          <h2>Micro-frontend inspector</h2>
          <p className="muted">
            <Kbd>{INSPECTOR_SHORTCUT}</Kbd> toggles · <Kbd>Esc</Kbd> closes
          </p>
        </div>
        <button type="button" className="icon-action" aria-label="Close inspector" onClick={onClose}>
          <X size={20} strokeWidth={1.75} aria-hidden />
        </button>
      </header>

      <table className="inspector__table">
        <caption className="sr-only">Remotes in the runtime manifest</caption>
        <thead>
          <tr>
            <th scope="col">Remote</th>
            <th scope="col">Version</th>
            <th scope="col">Load</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              shell
              <small>Team Platform · React</small>
            </th>
            <td>v{config.shellVersion}</td>
            <td>–</td>
            <td>
              <Badge tone="ok">host</Badge>
            </td>
          </tr>
          {remotes.map((r) => (
            <tr key={r.entry.name}>
              <th scope="row">
                {r.entry.name}
                <small>
                  {r.entry.team} · {r.entry.framework === 'vue' ? 'Vue 3' : 'React'}
                </small>
              </th>
              <td>
                {versionLabel(r)}
                <small title="Range this shell was tested with">wants {r.entry.version}</small>
                {r.compatible === false && <Badge tone="warn">out of range</Badge>}
              </td>
              <td>{r.loadMs != null ? `${r.loadMs} ms` : '–'}</td>
              <td>
                <Badge tone={r.status === 'loaded' ? 'ok' : r.status === 'failed' ? 'bad' : 'neutral'}>{r.blocked ? 'outage' : r.status}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <section>
        <h3>Shared singletons</h3>
        <ul className="inspector__chips">
          <li>react {reactVersion}</li>
          <li>@nimbus/ui {UI_VERSION}</li>
          <li>@nimbus/events · {bus.listenerCount()} listeners</li>
          <li>API: {runtime.source.mode === 'live' ? `live (${new URL(runtime.source.apiUrl).host})` : runtime.mockTransport === 'msw' ? 'MSW mock' : 'in-process mock'}</li>
        </ul>
      </section>

      <section>
        <h3>Event bus</h3>
        {events.length === 0 ? (
          <p className="muted">No events yet. Change your plan in Shop or make a payment to see them flow.</p>
        ) : (
          <ol className="inspector__events" aria-live="polite">
            {events.map((e) => (
              <li key={e.id}>
                <code>{e.type}</code> <span className="muted">{e.at}</span>
                <pre>{e.payload}</pre>
              </li>
            ))}
          </ol>
        )}
      </section>
      <Button variant="tonal" size="sm" icon={<RefreshCw size={16} strokeWidth={1.75} aria-hidden />} onClick={() => void registry.refreshVersions()}>
        Re-check live versions
      </Button>
    </aside>
  );
}
