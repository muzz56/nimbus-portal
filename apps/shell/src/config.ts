import type { ApolloLink } from '@apollo/client';
import { MOCK_API_PATH, type ApiMode, type DataSource } from './data/source';

export type { ApiMode } from './data/source';

/** The deployed Nimbus API. A build can point elsewhere with PUBLIC_API_URL, or opt out with PUBLIC_API_MODE=mock. */
export const DEFAULT_API_URL = 'https://nimbus-api-omega.vercel.app/api/graphql';

const buildMode = (import.meta.env.PUBLIC_API_MODE ?? 'live').toLowerCase();

/** Build-time config from PUBLIC_* env vars (inlined by Rsbuild). */
export const config = {
  /** The live API this build may use; null when the build is mock-only. */
  liveApiUrl: buildMode === 'mock' ? null : import.meta.env.PUBLIC_API_URL || DEFAULT_API_URL,
  manifestUrl: import.meta.env.PUBLIC_REMOTE_MANIFEST_URL || '/remotes.manifest.json',
  shellVersion: __SHELL_VERSION__,
};

/** Decided once at startup (bootstrap.tsx), before the app renders, and fixed for the tab's session. */
export const runtime: {
  source: DataSource;
  /** How mock mode reaches the mock schema. Null in live mode. */
  mockTransport: 'msw' | 'in-process' | null;
  /** Set only when the MSW worker can't register: a link that executes the mock schema in-process. */
  inProcessLink: ((getToken: () => string | null) => ApolloLink) | null;
} = {
  source: { mode: 'mock', apiUrl: MOCK_API_PATH, reason: 'unconfigured', liveUrl: null },
  mockTransport: null,
  inProcessLink: null,
};

export const apiMode = (): ApiMode => runtime.source.mode;
