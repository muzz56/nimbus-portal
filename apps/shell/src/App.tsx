import { gql } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import type { NimbusAuth, Theme } from '@nimbus/contracts';
import { getEventBus } from '@nimbus/events';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { createApolloClient } from './apollo';
import { readSession, signedOutReason, writeSession, type Session, type SignedOutReason } from './auth/session';
import { SignIn } from './auth/SignIn';
import { registry } from './federation/registry';
import { InspectorProvider } from './inspector/Inspector';
import { Layout } from './layout/Layout';
import { NotFound } from './pages/NotFound';
import { Overview } from './pages/Overview';
import { RemotePage } from './pages/RemotePage';
import { apiMode } from './config';
import { ShellContext, type ShellValue } from './ShellContext';
import { applyTheme, initialTheme } from './theme';

const SIGN_OUT = gql`
  mutation SignOut($refreshToken: String!) {
    signOut(refreshToken: $refreshToken)
  }
`;

const REFRESH_SESSION = gql`
  mutation RefreshSession($refreshToken: String!) {
    refreshSession(refreshToken: $refreshToken) {
      accessToken
      refreshToken
      accessTokenExpiresAt
      customer {
        id
        email
        name
      }
    }
  }
`;

interface RefreshData {
  refreshSession: { accessToken: string; refreshToken: string; accessTokenExpiresAt: string; customer: { id: string; email: string; name: string } };
}

function ShellRoot() {
  const navigateRR = useNavigate();
  const location = useLocation();
  const bus = getEventBus();
  const [session, setSession] = useState<Session | null>(() => readSession(apiMode()));
  const [signedOut, setSignedOut] = useState<SignedOutReason | null>(null);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const sessionRef = useRef(session);

  const storeSession = useCallback((next: Session | null) => {
    sessionRef.current = next;
    writeSession(next);
    setSession(next);
  }, []);

  /** Forget the session locally. With a reason, the sign-in page says why (a demo sandbox that ended, an expired session). */
  const endSession = useRef<(reason?: SignedOutReason) => void>(() => {});

  const refreshing = useRef<Promise<string | null> | null>(null);
  const clientRef = useRef<ReturnType<typeof createApolloClient> | null>(null);
  const refresh = useCallback((): Promise<string | null> => {
    // Single flight: every operation that hit UNAUTHENTICATED while a refresh is running waits for that one.
    refreshing.current ??= (async () => {
      const current = sessionRef.current;
      if (!current || !clientRef.current) return null;
      try {
        const res = await clientRef.current.mutate<RefreshData>({ mutation: REFRESH_SESSION, variables: { refreshToken: current.refreshToken } });
        const r = res.data?.refreshSession;
        if (!r) throw new Error('No session returned');
        storeSession({ ...current, accessToken: r.accessToken, refreshToken: r.refreshToken, expiresAt: r.accessTokenExpiresAt, user: r.customer });
        return r.accessToken;
      } catch (error) {
        // The refresh token rotates on every use, so a failed refresh can't be retried: sign in again.
        endSession.current(signedOutReason(error));
        return null;
      } finally {
        refreshing.current = null;
      }
    })();
    return refreshing.current;
  }, [storeSession]);

  const client = useMemo(() => createApolloClient({ getToken: () => sessionRef.current?.accessToken ?? null, getExpiry: () => sessionRef.current?.expiresAt ?? null, refresh }), [refresh]);
  clientRef.current = client;

  endSession.current = (reason) => {
    storeSession(null);
    setSignedOut(reason ?? null);
    void client.clearStore();
    navigateRR(`/signin${reason ? `?next=${encodeURIComponent(location.pathname + location.search)}` : ''}`, { replace: true });
  };

  const signOut = useCallback(() => {
    const current = sessionRef.current;
    // Best effort: revoke the refresh token on the server, then forget the session locally.
    if (current)
      void client
        .mutate({ mutation: SIGN_OUT, variables: { refreshToken: current.refreshToken }, context: { headers: { authorization: `Bearer ${current.accessToken}` } } })
        .catch(() => {});
    endSession.current();
  }, [client]);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      applyTheme(next);
      bus.emit('theme:changed', { theme: next });
    },
    [bus],
  );

  // Remotes get a stable navigate, so a shell re-render never forces them to re-render.
  const navigate = useCallback((to: string) => navigateRR(to), [navigateRR]);

  const auth = useMemo<NimbusAuth | null>(() => (session ? { user: session.user, token: session.accessToken, signOut } : null), [session, signOut]);

  const value = useMemo<ShellValue>(
    () => ({ client, bus, auth, theme, setTheme, navigate, refreshSession: refresh }),
    [client, bus, auth, theme, setTheme, navigate, refresh],
  );

  useEffect(() => applyTheme(theme), [theme]);

  const onSignedIn = (s: Omit<Session, 'source'>) => {
    setSignedOut(null);
    storeSession({ ...s, source: apiMode() });
  };

  // Only same-origin paths: never redirect to another site after sign-in.
  const nextParam = new URLSearchParams(location.search).get('next');
  const afterSignIn = nextParam?.startsWith('/') && !nextParam.startsWith('//') && !nextParam.startsWith('/\\') ? nextParam : '/';

  return (
    <ShellContext.Provider value={value}>
      <ApolloProvider client={client}>
        <InspectorProvider>
          <Routes>
            <Route path="/signin" element={session ? <Navigate to={afterSignIn} replace /> : <SignIn onSignedIn={onSignedIn} signedOut={signedOut} />} />
            <Route element={session ? <Layout /> : <Navigate to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} replace />}>
              <Route index element={<Overview />} />
              {/* routes → remotes, straight from the runtime manifest */}
              {registry.remotes.map((r) => (
                <Route key={r.name} path={`${r.route}/*`} element={<RemotePage name={r.name} />} />
              ))}
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </InspectorProvider>
      </ApolloProvider>
    </ShellContext.Provider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ShellRoot />
    </BrowserRouter>
  );
}
