import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Button, Card, Field, Notice } from '@nimbus/ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Logo } from '../layout/icons';
import type { Session } from './session';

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
export function SignIn({ onSignedIn }: { onSignedIn(session: Session): void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const { data: demo } = useQuery<{ demoUsers: { email: string; name: string; description: string }[] }>(DEMO_USERS);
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
      <div className="signin__brand">
        <Logo />
        <p>
          Nimbus <span className="brand__sub">My Account</span>
        </p>
      </div>
      <Card title={sentTo ? 'Enter your code' : 'Sign in'} eyebrow="Fictional demo">
        {!sentTo ? (
          <form
            className="stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode(email);
            }}
          >
            <Field label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            {error && <Notice tone="bad" title={error} />}
            <Button type="submit" loading={requesting.loading} block>
              Email me a code
            </Button>
          </form>
        ) : (
          <form className="stack" noValidate onSubmit={verify}>
            <p className="muted small signin__sent">
              We sent a 6-digit code to <strong>{sentTo}</strong>.
              {demoCode && (
                <>
                  {' '}
                  Demo mode, so here it is: <code>{demoCode}</code>
                </>
              )}
            </p>
            <Field ref={codeInput} label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            {error && <Notice tone="bad" title={error} />}
            <Button type="submit" loading={verifying.loading} block>
              Sign in
            </Button>
            <Button
              variant="ghost"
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
            <p className="muted small">Or continue as a demo customer:</p>
            <ul className="signin__people">
              {demo.demoUsers.map((u) => (
                <li key={u.email}>
                  <button type="button" className="signin__person" onClick={() => void sendCode(u.email)} aria-label={`Continue as ${u.name}. ${u.description}`}>
                    <strong>{u.name}</strong>
                    <span>{u.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>
      <p className="muted small signin__foot">Nimbus Mobile is a fictional carrier. No real accounts or payments.</p>
    </main>
  );
}
