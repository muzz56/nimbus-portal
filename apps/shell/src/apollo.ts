import { ApolloClient, ApolloLink, CombinedGraphQLErrors, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import { from, switchMap, throwError } from 'rxjs';
import { runtime } from './config';

export interface AuthHooks {
  getToken(): string | null;
  /** When the current access token expires (ISO), or null when signed out. */
  getExpiry(): string | null;
  /**
   * Exchange the refresh token for a new access token. The shell makes this single-flight, so ten remotes
   * failing at once share one refresh. Resolves the new token, or null once the session is gone.
   */
  refresh(): Promise<string | null>;
}

/** Operations that must never trigger a refresh: they are the refresh, or they end the session anyway. */
const NO_RETRY = new Set(['RefreshSession', 'SignOut']);

export const isUnauthenticated = (error: unknown) =>
  CombinedGraphQLErrors.is(error) && error.errors.some((e) => e.extensions?.code === 'UNAUTHENTICATED');

/** Refresh this long before the access token expires, so a request never goes out with a token about to lapse. */
const EXPIRY_MARGIN_MS = 60_000;

/**
 * One Apollo Client for the whole page. Remotes receive this instance as a prop, so they share
 * the cache, the auth header and the error handling instead of each team building its own.
 */

export function createApolloClient({ getToken, getExpiry, refresh }: AuthHooks) {
  // The API treats an expired token as signed out (me comes back null rather than as an error), so renew it before
  // it lapses instead of waiting for a failure.
  const auth = new SetContextLink(async (prev, operation) => {
    let token = getToken();
    const expiry = getExpiry();
    if (token && expiry && !NO_RETRY.has(operation.operationName ?? '') && Date.parse(expiry) - Date.now() < EXPIRY_MARGIN_MS) token = await refresh();
    return token ? { headers: { ...prev.headers, authorization: `Bearer ${token}` } } : {};
  });

  // Belt and braces: a mutation that still hits UNAUTHENTICATED refreshes once and replays with the new token.
  const renew = new ErrorLink(({ error, operation, forward }) => {
    if (!isUnauthenticated(error) || NO_RETRY.has(operation.operationName ?? '') || operation.getContext().retried) return;
    operation.setContext({ retried: true });
    return from(refresh()).pipe(switchMap((token) => (token ? forward(operation) : throwError(() => error))));
  });

  const transport = runtime.inProcessLink ? runtime.inProcessLink(getToken) : new HttpLink({ uri: runtime.source.apiUrl });

  return new ApolloClient({
    link: ApolloLink.from([renew, auth, transport]),
    cache: new InMemoryCache({
      typePolicies: {
        // Normalised by id, so a mutation that returns Account or Subscription updates every remote's view.
        Money: { keyFields: false },
        UsageSummary: { merge: true },
        Query: { fields: { me: { merge: true } } },
      },
    }),
    defaultOptions: { watchQuery: { fetchPolicy: 'cache-and-network' } },
  });
}
