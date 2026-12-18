import '@nimbus/ui/tokens.css';
import '@nimbus/ui';
import './shell.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { readSession } from './auth/session';
import { config, runtime } from './config';
import { pickSource, readForcedMock } from './data/source';
import { loadManifest } from './federation/manifest';
import { registry } from './federation/registry';
import { applyTheme, initialTheme } from './theme';

/**
 * Live API when it is configured and healthy; otherwise the mock. In mock mode MSW intercepts real fetches to the
 * GraphQL endpoint, and if the worker can't register, the same schema runs in-process.
 */
async function chooseDataSource() {
  let storage: Storage | null = null;
  try {
    storage = sessionStorage;
  } catch {
    /* storage blocked */
  }
  const early = (window as { __nimbusHealth?: Promise<Response> }).__nimbusHealth ?? null;
  runtime.source = await pickSource({ liveUrl: config.liveApiUrl, forcedMock: readForcedMock(location.search, storage), early });
  document.documentElement.dataset.api = runtime.source.mode;
  if (runtime.source.mode !== 'mock') return;
  if (runtime.source.reason === 'unreachable') console.info('[shell] Nimbus API unreachable, using the offline demo.');
  try {
    const { startMockApi } = await import(/* webpackChunkName: "mock-api" */ '@nimbus/mock-api/browser');
    await startMockApi({ apiUrl: runtime.source.apiUrl });
    runtime.mockTransport = 'msw';
  } catch (error) {
    console.info('[shell] MSW service worker unavailable, using the in-process mock link instead.', error instanceof Error ? error.message.split('\n')[0] : error);
    const { createInProcessLink } = await import(/* webpackChunkName: "mock-api-link" */ '@nimbus/mock-api/apollo');
    runtime.inProcessLink = createInProcessLink;
    runtime.mockTransport = 'in-process';
  }
}

async function start() {
  applyTheme(initialTheme());
  const root = createRoot(document.getElementById('root')!);
  // The manifest and the mock API start in parallel; neither blocks the other.
  const [manifest] = await Promise.all([
    loadManifest({ url: config.manifestUrl }).catch((error: Error) => error),
    chooseDataSource(),
  ]);
  if (manifest instanceof Error) {
    root.render(
      <main className="fatal">
        <h1>My Account can’t start right now</h1>
        <p>{manifest.message}</p>
        <button type="button" className="nui-btn nui-btn--primary" onClick={() => location.reload()}>
          Try again
        </button>
      </main>,
    );
    return;
  }
  for (const warning of manifest.warnings) console.warn('[shell] manifest:', warning);
  registry.init(manifest.manifest);
  // Signed in on a page with remotes: start fetching them now instead of after the first render.
  if (readSession(runtime.source.mode) && !location.pathname.startsWith('/signin')) registry.warm(location.pathname);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
