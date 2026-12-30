// Tells a real sign-in apart from the app simply being reopened.
// Supabase emits SIGNED_IN on every app open with a stored session; a real
// sign-in creates a new auth session, so its session id differs from the last one seen.
const KEY = 'fw-last-signin';

type SessionLike = {
  access_token?: string | null;
  user?: { id: string; last_sign_in_at?: string | null } | null;
} | null | undefined;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function sessionMarker(session: SessionLike): string | null {
  if (!session?.user) return null;
  try {
    const payload = session.access_token?.split('.')[1];
    if (payload) {
      const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const claims = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
      if (typeof claims.session_id === 'string' && claims.session_id) {
        return `${session.user.id}:${claims.session_id}`;
      }
    }
  } catch {
    // fall through to the sign-in time
  }
  return session.user.last_sign_in_at ? `${session.user.id}:${session.user.last_sign_in_at}` : null;
}

/** True the first time a given auth session is seen on this device, false on later app opens. */
export function isNewSignIn(session: SessionLike, storage?: StorageLike, openedAt?: number): boolean {
  const marker = sessionMarker(session);
  if (!marker) return false;
  const signedInAt = Date.parse(session?.user?.last_sign_in_at ?? '');
  const restoredSession = openedAt !== undefined && (!Number.isFinite(signedInAt) || signedInAt < openedAt);
  try {
    const store = storage ?? window.localStorage;
    if (store.getItem(KEY) === marker) return false;
    store.setItem(KEY, marker);
  } catch {
    // A restored session must not become a login merely because storage is unavailable.
  }
  return !restoredSession;
}
