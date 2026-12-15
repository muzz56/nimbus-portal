import { ApolloClient, ApolloLink, CombinedGraphQLErrors, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import { config, runtime } from './config';

/**
 * One Apollo Client for the whole page. Remotes receive this instance as a prop, so they share
 * the cache, the auth header and the error handling instead of each team building its own.
 */
export function createApolloClient({ getToken, onUnauthenticated }: { getToken(): string | null; onUnauthenticated(): void }) {
  const auth = new SetContextLink((prev) => {
    const token = getToken();
    return token ? { headers: { ...prev.headers, authorization: `Bearer ${token}` } } : {};
  });

  const errors = new ErrorLink(({ error }) => {
    if (CombinedGraphQLErrors.is(error) && error.errors.some((e) => e.extensions?.code === 'UNAUTHENTICATED')) onUnauthenticated();
  });

  return new ApolloClient({
    link: ApolloLink.from([errors, auth, runtime.inProcessLink ? runtime.inProcessLink(getToken) : new HttpLink({ uri: config.apiUrl })]),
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
