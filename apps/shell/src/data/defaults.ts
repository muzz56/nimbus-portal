/** The deployed Nimbus API. A build can point elsewhere with PUBLIC_API_URL, or opt out with PUBLIC_API_MODE=mock. */
export const DEFAULT_API_URL = 'https://nimbus-api-omega.vercel.app/api/graphql';

/** /api/graphql → /api/health */
export const healthUrl = (graphqlUrl: string) => graphqlUrl.replace(/\/graphql\/?$/, '/health');

/** The live GraphQL URL a build with these PUBLIC_* values uses, or null for a mock-only build. */
export function liveApiUrlFor(mode: string | undefined, url: string | undefined): string | null {
  return (mode ?? 'live').toLowerCase() === 'mock' ? null : url || DEFAULT_API_URL;
}
