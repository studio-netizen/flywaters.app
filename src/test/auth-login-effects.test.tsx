import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';

const mocks = vi.hoisted(() => ({ callback: null as any, update: vi.fn(), audit: vi.fn(), invoke: vi.fn() }));
vi.mock('@/lib/audit', () => ({ logAudit: mocks.audit }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: {
    onAuthStateChange: (callback: any) => { mocks.callback = callback; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
    getSession: () => Promise.resolve({ data: { session: null }, error: null }),
  },
  from: () => ({ update: mocks.update }),
  functions: { invoke: mocks.invoke },
} }));

const Consumer = () => <div>{useAuth().loading ? 'loading' : 'ready'}</div>;
let root: Root;
let container: HTMLDivElement;
const session = (id: string, lastSignIn: string, createdAt = '2020-01-01T00:00:00Z') => ({
  access_token: `h.${btoa(JSON.stringify({ session_id: id }))}.s`,
  user: { id: 'test-member', last_sign_in_at: lastSignIn, created_at: createdAt, app_metadata: {}, user_metadata: {} },
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  localStorage.clear();
  vi.clearAllMocks();
  mocks.update.mockReturnValue({ eq: () => Promise.resolve({ error: null }) });
  mocks.invoke.mockResolvedValue({ error: null });
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('login side effects', () => {
  it('does not write last-login, audit entries or welcome emails when reopening a stored session, even for a newly registered member', async () => {
    await act(async () => root.render(<AuthProvider><Consumer /></AuthProvider>));
    expect(container.textContent).toBe('ready');
    await act(async () => {
      mocks.callback('SIGNED_IN', session('restored', '2020-01-01T00:00:00Z', new Date().toISOString()));
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('records a real sign-in once despite repeated authentication signals', async () => {
    await act(async () => root.render(<AuthProvider><Consumer /></AuthProvider>));
    expect(container.textContent).toBe('ready');
    const fresh = session('fresh', new Date(Date.now() + 1000).toISOString());
    await act(async () => {
      mocks.callback('SIGNED_IN', fresh);
      mocks.callback('SIGNED_IN', fresh);
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    expect(mocks.audit).toHaveBeenCalledWith('user.login', 'user', 'test-member', { provider: undefined });
  });
});