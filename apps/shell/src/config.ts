import type { ApolloLink } from '@apollo/client';
import { MOCK_API_PATH, type ApiMode, type DataSource } from './data/source';

export type { ApiMode } from './data/source';

import { liveApiUrlFor } from './data/defaults';

export { DEFAULT_API_URL } from './data/defaults';

/** Build-time config from PUBLIC_* env vars (inlined by Rsbuild). */
export const config = {
  /** The live API this build may use; null when the build is mock-only. */
  liveApiUrl: liveApiUrlFor(import.meta.env.PUBLIC_API_MODE, import.meta.env.PUBLIC_API_URL),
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
