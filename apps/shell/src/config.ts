import type { ApolloLink } from '@apollo/client';

/** Runtime config from PUBLIC_* env vars (inlined by Rsbuild at build time). */
export type ApiMode = 'mock' | 'live';

const mode = (import.meta.env.PUBLIC_API_MODE ?? 'mock').toLowerCase();

export const config = {
  apiMode: (mode === 'live' ? 'live' : 'mock') as ApiMode,
  /** In mock mode MSW intercepts this same-origin path; in live mode it is the deployed nimbus-api. */
  apiUrl: mode === 'live' ? (import.meta.env.PUBLIC_API_URL ?? '') : '/mock-api/graphql',
  manifestUrl: import.meta.env.PUBLIC_REMOTE_MANIFEST_URL || '/remotes.manifest.json',
  shellVersion: __SHELL_VERSION__,
};

/** Decided at startup: how mock mode reaches the mock schema. */
export const runtime: {
  mockTransport: 'msw' | 'in-process' | null;
  /** Set only when the MSW worker can't register: a link that executes the mock schema in-process. */
  inProcessLink: ((getToken: () => string | null) => ApolloLink) | null;
} = { mockTransport: null, inProcessLink: null };
