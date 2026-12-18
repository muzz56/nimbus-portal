import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Button, Field, NimbusLockup, NimbusMark, Notice, Skeleton } from '@nimbus/ui';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DataSourceBadge } from '../data/DataSourceBadge';
import type { Session, SignedOutReason } from './session';

const DEMO_USERS = gql`
  query DemoUsers {
    demoUsers {
      email
      name
      description
    }
  }
`;

const REQUEST_CODE = gql`
  mutation RequestSignInCode($email: String!) {
    requestSignInCode(email: $email) {
      email
      expiresAt
      demoCode
    }
  }
`;

const VERIFY_CODE = gql`
  mutation VerifySignInCode($email: String!, $code: String!) {
    verifySignInCode(email: $email, code: $code) {
      __typename
      ... on AuthPayload {
        accessToken
        refreshToken
        accessTokenExpiresAt
        customer {
          id
          email
          name
        }
      }
      ... on InvalidSignInCodeError {
        code
        message
        attemptsLeft
      }
      ... on ValidationError {
        message
      }
    }
  }
`;

type VerifyResult =
  | { __typename: 'AuthPayload'; accessToken: string; refreshToken: string; accessTokenExpiresAt: string; customer: { id: string; email: string; name: string } }
  | { __typename: 'InvalidSignInCodeError'; message: string; attemptsLeft: number }
  | { __typename: 'ValidationError'; message: string };

/** Passwordless sign-in, the same two steps as the Nimbus API: email → 6-digit code. Demo mode returns the code. */
const SIGNED_OUT_COPY: Record<SignedOutReason, { title: string; body: string }> = {
  'demo-expired': {
    title: 'Your demo session ended',
    body: 'Demo accounts reset an hour after you last use them. Sign in again for a fresh copy.',
  },
  expired: { title: 'You’ve been signed out', body: 'Your session expired. Sign in again to pick up where you left off.' },
};

export function SignIn({ onSignedIn, signedOut }: { onSignedIn(session: Omit<Session, 'source'>): void; signedOut: SignedOutReason | null }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const { data: demo, loading: demoLoading } = useQuery<{ demoUsers: { email: string; name: string; description: string }[] }>(DEMO_USERS);
  const [requestCode, requesting] = useMutation<{ requestSignInCode: { email: string; demoCode: string | null } }>(REQUEST_CODE);
  const [verifyCode, verifying] = useMutation<{ verifySignInCode: VerifyResult }>(VERIFY_CODE);

  useEffect(() => {
    document.title = 'Sign in · Nimbus My Account';
  }, []);
  useEffect(() => {
    if (sentTo) codeInput.current?.focus();
  }, [sentTo]);

  const sendCode = async (address: string) => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(address)) return setError('Enter your email address.');
    try {
      const res = await requestCode({ variables: { email: address } });
      const sent = res.data?.requestSignInCode;
      if (!sent) return;
      setEmail(sent.email);
      setSentTo(sent.email);
      setDemoCode(sent.demoCode);
      if (sent.demoCode) setCode(sent.demoCode);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a code.');
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!sentTo) return;
    setError(null);
    try {
      const res = await verifyCode({ variables: { email: sentTo, code: code.trim() } });
      const result = res.data?.verifySignInCode;
      if (!result) return;
      if (result.__typename !== 'AuthPayload') return setError(result.message);
      onSignedIn({ accessToken: result.accessToken, refreshToken: result.refreshToken, expiresAt: result.accessTokenExpiresAt, user: result.customer });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign you in.');
    }
  };

  return (
    <main id="main" className="signin">
      <div className="signin__panel">
        <div className="signin__inner">
          <div className="signin__brand">
            <NimbusLockup height={22} title="Nimbus" />
            <span>My Account</span>
            <DataSourceBadge className="signin__source" />
          </div>
          {signedOut && !sentTo && <Notice tone="info" title={SIGNED_OUT_COPY[signedOut].title}>
              {SIGNED_OUT_COPY[signedOut].body}
            </Notice>}
          <div className="signin__title">
            <h1>{sentTo ? 'Enter your code' : 'Sign in'}</h1>
            <p>{sentTo ? 'It expires in 10 minutes.' : 'No password. We’ll email you a 6-digit code.'}</p>
          </div>
          {!sentTo ? (
            <form
              className="stack"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void sendCode(email);
              }}
            >
              <Field label="Email" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              {error && <Notice tone="bad" title={error} />}
              <Button type="submit" size="lg" loading={requesting.loading} block>
                Email me a code
              </Button>
            </form>
          ) : (
            <form className="stack" noValidate onSubmit={verify}>
              <p className="muted small signin__sent">
                We sent it to <strong>{sentTo}</strong>.
                {demoCode && (
                  <>
                    {' '}
                    Demo mode, so here it is: <code className="signin__code">{demoCode}</code>
                  </>
                )}
              </p>
              <Field ref={codeInput} label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              {error && <Notice tone="bad" title={error} />}
              <Button type="submit" size="lg" loading={verifying.loading} block>
                Sign in
              </Button>
              <Button
                variant="tertiary"
                onClick={() => {
                  setSentTo(null);
                  setCode('');
                  setError(null);
                }}
              >
                Use a different email
              </Button>
            </form>
          )}
          {!sentTo && demo?.demoUsers.length ? (
            <div className="signin__demo">
              <p className="muted small">Or try it as one of our demo customers</p>
              <ul className="signin__people">
                {demo.demoUsers.map((u) => (
                  <li key={u.email}>
                    <button type="button" className="signin__person" onClick={() => void sendCode(u.email)}>
                      <span className="avatar" aria-hidden="true">
                        {u.name
                          .split(' ')
                          .map((p) => p[0])
                          .join('')}
                      </span>
                      <span className="signin__person-text">
                        <span className="nui-sr">Continue as </span>
                        <strong>{u.name}</strong>
                        <span>{u.description}</span>
                      </span>
                      <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : !sentTo && demoLoading ? (
            // Holds the list's place while the demo customers load, so the page doesn't jump when they arrive.
            <div className="signin__demo" aria-busy="true">
              <p className="muted small">Or try it as one of our demo customers</p>
              <ul className="signin__people" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="signin__person signin__person--placeholder">
                    <Skeleton width={32} height={32} radius={16} />
                    <span className="signin__person-text">
                      <Skeleton height={12} width="40%" />
                      <Skeleton height={10} width="85%" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="signin__foot">Nimbus Mobile is a fictional carrier. No real accounts, cards or payments.</p>
        </div>
      </div>
      <div className="signin__art" aria-hidden="true">
        <span className="signin__art-mark">
          <NimbusMark size={360} color="var(--nb-on-brand)" />
        </span>
        <h2>Your line, your bill, one place.</h2>
        <ul>
          <li>
            <Check size={18} strokeWidth={2.25} /> Pay your bill and see what changed since last month
          </li>
          <li>
            <Check size={18} strokeWidth={2.25} /> Watch your data before it runs out, not after
          </li>
          <li>
            <Check size={18} strokeWidth={2.25} /> Switch plans and upgrade phones without a call
          </li>
        </ul>
      </div>
    </main>
  );
}
