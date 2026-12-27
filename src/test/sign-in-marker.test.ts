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
});
