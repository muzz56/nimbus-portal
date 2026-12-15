import type { NimbusUser } from '@nimbus/contracts';

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: NimbusUser;
}

const KEY = 'nimbus.session.v2';

export function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return Date.parse(s.expiresAt) > Date.now() ? s : null;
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
