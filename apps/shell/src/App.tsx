import { gql } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import type { NimbusAuth, Theme } from '@nimbus/contracts';
import { getEventBus } from '@nimbus/events';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { createApolloClient } from './apollo';
import { readSession, writeSession, type Session } from './auth/session';
import { SignIn } from './auth/SignIn';
import { registry } from './federation/registry';
import { InspectorProvider } from './inspector/Inspector';
import { Layout } from './layout/Layout';
import { NotFound } from './pages/NotFound';
import { Overview } from './pages/Overview';
import { RemotePage } from './pages/RemotePage';
import { ShellContext, type ShellValue } from './ShellContext';
import { applyTheme, initialTheme } from './theme';

const SIGN_OUT = gql`
  mutation SignOut($refreshToken: String!) {
    signOut(refreshToken: $refreshToken)
  }
`;

function ShellRoot() {
  const navigateRR = useNavigate();
  const location = useLocation();
  const bus = getEventBus();
  const [session, setSession] = useState<Session | null>(readSession);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const signOutRef = useRef<() => void>(() => {});
  const client = useMemo(
    () => createApolloClient({ getToken: () => sessionRef.current?.accessToken ?? null, onUnauthenticated: () => signOutRef.current() }),
    [],
  );

  const signOut = useCallback(() => {
    const current = sessionRef.current;
    // Best effort: revoke the refresh token on the server, then forget the session locally.
    if (current)
      void client
        .mutate({ mutation: SIGN_OUT, variables: { refreshToken: current.refreshToken }, context: { headers: { authorization: `Bearer ${current.accessToken}` } } })
        .catch(() => {});
    writeSession(null);
    setSession(null);
    void client.clearStore();
    navigateRR('/signin', { replace: true });
  }, [client, navigateRR]);
  signOutRef.current = signOut;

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

  const value = useMemo<ShellValue>(() => ({ client, bus, auth, theme, setTheme, navigate }), [client, bus, auth, theme, setTheme, navigate]);

  useEffect(() => applyTheme(theme), [theme]);

  const onSignedIn = (s: Session) => {
    writeSession(s);
    setSession(s);
  };

  // Only same-origin paths: never redirect to another site after sign-in.
  const nextParam = new URLSearchParams(location.search).get('next');
  const afterSignIn = nextParam?.startsWith('/') && !nextParam.startsWith('//') && !nextParam.startsWith('/\\') ? nextParam : '/';

  return (
    <ShellContext.Provider value={value}>
      <ApolloProvider client={client}>
        <InspectorProvider>
          <Routes>
            <Route path="/signin" element={session ? <Navigate to={afterSignIn} replace /> : <SignIn onSignedIn={onSignedIn} />} />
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
