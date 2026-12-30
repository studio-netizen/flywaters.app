import { describe, it, expect } from 'vitest';
import { isNewSignIn } from '@/lib/sign-in-marker';

const token = (sessionId: string) =>
  `h.${btoa(JSON.stringify({ session_id: sessionId })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;
const session = (sessionId: string, userId = 'u1') => ({ access_token: token(sessionId), user: { id: userId } });
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('isNewSignIn', () => {
  it('records a real sign-in once, not on every app open', () => {
    const store = memory();
    expect(isNewSignIn(session('s1'), store)).toBe(true);
    expect(isNewSignIn(session('s1'), store)).toBe(false);
    expect(isNewSignIn(session('s1'), store)).toBe(false);
  });

  it('records again after signing out and back in, or as another member', () => {
    const store = memory();
    isNewSignIn(session('s1'), store);
    expect(isNewSignIn(session('s2'), store)).toBe(true);
    expect(isNewSignIn(session('s2', 'u2'), store)).toBe(true);
  });

  it('does not log an existing session on first app open, even without a stored marker', () => {
    const store = memory();
    const restored = { ...session('old'), user: { id: 'u1', last_sign_in_at: '2026-12-29T10:00:00Z' } };
    expect(isNewSignIn(restored, store, Date.parse('2026-12-30T10:00:00Z'))).toBe(false);
    expect(isNewSignIn(restored, store, Date.parse('2026-12-30T10:01:00Z'))).toBe(false);
  });

  it('logs a real sign-in after the app opens exactly once', () => {
    const store = memory();
    const fresh = { ...session('fresh'), user: { id: 'u1', last_sign_in_at: '2026-12-30T10:01:00Z' } };
    const openedAt = Date.parse('2026-12-30T10:00:00Z');
    expect(isNewSignIn(fresh, store, openedAt)).toBe(true);
    expect(isNewSignIn(fresh, store, openedAt)).toBe(false);
  });

  it('never treats a missing session as a login', () => {
    expect(isNewSignIn(null, memory())).toBe(false);
  });
});
