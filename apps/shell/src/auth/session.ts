import type { NimbusUser } from '@nimbus/contracts';
import type { ApiMode } from '../data/source';

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** When the access token expires. The refresh token outlives it, so an expired access token is not a signed-out user. */
  expiresAt: string;
  user: NimbusUser;
  /** The backend that issued these tokens. A live session means nothing to the mock, and the other way round. */
  source: ApiMode;
}

/** Why the visitor is back on the sign-in page, shown above the form. */
export type SignedOutReason = 'demo-expired' | 'expired';

const KEY = 'nimbus.session.v3';

export function readSession(source: ApiMode): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return s.source === source && s.refreshToken ? s : null;
  } catch {
    return null;
  }
}

export function writeSession(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

/** The refresh failure that means "your demo sandbox was deleted", as opposed to a revoked or reused token. */
export function signedOutReason(error: unknown): SignedOutReason {
  const errors = (error as { errors?: { extensions?: Record<string, unknown> }[] } | null)?.errors ?? [];
  return errors.some((e) => e.extensions?.reason === 'DEMO_SESSION_EXPIRED') ? 'demo-expired' : 'expired';
}
