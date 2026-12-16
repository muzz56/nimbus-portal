import { ApolloLink, gql } from '@apollo/client';
import { Observable } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Rsbuild defines this at build time; config.ts reads it on import.
vi.hoisted(() => Object.assign(globalThis, { __SHELL_VERSION__: 'test' }));
import { createApolloClient } from './apollo';
import { runtime } from './config';

const ME = gql`
  query Me {
    me {
      id
    }
  }
`;
const PAY = gql`
  mutation Pay {
    setAutopay(enabled: true) {
      id
    }
  }
`;

/** A fake API: "new" is the only valid token. Queries answer me: null otherwise (like the API); mutations throw UNAUTHENTICATED. */
function fakeApi(seen: (string | null)[]) {
  runtime.inProcessLink = (getToken) =>
    new ApolloLink(
      (operation) =>
        new Observable((sub) => {
          const token = getToken();
          seen.push(token);
          const ok = token === 'new';
          if (operation.operationName === 'Pay' && !ok) sub.next({ errors: [{ message: 'Sign in to continue.', extensions: { code: 'UNAUTHENTICATED' } }] });
          else if (operation.operationName === 'Pay') sub.next({ data: { setAutopay: { __typename: 'Account', id: 'a1' } } });
          else sub.next({ data: { me: ok ? { __typename: 'Customer', id: 'c1' } : null } });
          sub.complete();
        }),
    );
}

afterEach(() => {
  runtime.inProcessLink = null;
});

describe('Apollo auth', () => {
  it('refreshes before the access token lapses, once for every request waiting on it', async () => {
    const seen: (string | null)[] = [];
    fakeApi(seen);
    let token = 'old';
    const refresh = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      token = 'new';
      return token;
    });
    let inflight: Promise<string | null> | null = null;
    const client = createApolloClient({
      getToken: () => token,
      getExpiry: () => (token === 'old' ? new Date(Date.now() + 5_000).toISOString() : new Date(Date.now() + 900_000).toISOString()),
      refresh: () => (inflight ??= refresh().finally(() => (inflight = null))),
    });
    const results = await Promise.all([1, 2, 3].map(() => client.query<{ me: { id: string } | null }>({ query: ME, fetchPolicy: 'network-only' })));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.data?.me)).toEqual([{ __typename: 'Customer', id: 'c1' }, { __typename: 'Customer', id: 'c1' }, { __typename: 'Customer', id: 'c1' }]);
    expect(seen.every((t) => t === 'new')).toBe(true);
  });

  it('retries a mutation once with the new token after UNAUTHENTICATED', async () => {
    const seen: (string | null)[] = [];
    fakeApi(seen);
    let token = 'old';
    const refresh = vi.fn(async () => (token = 'new'));
    const client = createApolloClient({ getToken: () => token, getExpiry: () => new Date(Date.now() + 900_000).toISOString(), refresh });
    const res = await client.mutate({ mutation: PAY });
    expect(res.data).toEqual({ setAutopay: { __typename: 'Account', id: 'a1' } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(['old', 'new']);
  });

  it('surfaces the error when the session is gone', async () => {
    fakeApi([]);
    const refresh = vi.fn(async () => null);
    const client = createApolloClient({ getToken: () => 'old', getExpiry: () => new Date(Date.now() + 900_000).toISOString(), refresh });
    await expect(client.mutate({ mutation: PAY })).rejects.toThrow('Sign in to continue.');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
