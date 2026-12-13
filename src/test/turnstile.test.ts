// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../../supabase/functions/_shared/turnstile';

describe('Turnstile server validation', () => {
  const hosts = ['fly-water-haven.lovable.app'];
  const success = { success: true, action: 'contact', hostname: hosts[0] };
  const response = (data: object) => vi.fn().mockResolvedValue(new Response(JSON.stringify(data)));
  it('rejects missing, malformed or oversized tokens before contacting Cloudflare', async () => {
    const request = response(success);
    for (const token of [undefined, '', ' ', 42, 'a'.repeat(2049)]) {
      expect(await verifyTurnstile(token, 'test-only-secret', 'contact', hosts, request)).toBe(false);
    }
    expect(request).not.toHaveBeenCalled();
  });
  it('fails closed when no secret is configured', async () => {
    const request = response(success);
    expect(await verifyTurnstile('test-token', undefined, 'contact', hosts, request)).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
  it('accepts only a successful verification for the exact form and approved host', async () => {
    expect(await verifyTurnstile('test-token', 'test-only-secret', 'contact', hosts, response(success))).toBe(true);
    for (const data of [{ ...success, success: false }, { ...success, action: 'auth' }, { ...success, hostname: 'attacker.example' }]) {
      expect(await verifyTurnstile('test-token', 'test-only-secret', 'contact', hosts, response(data))).toBe(false);
    }
  });
  it('rejects expired/replayed tokens and Cloudflare outages', async () => {
    expect(await verifyTurnstile('test-token', 'test-only-secret', 'contact', hosts, response({ success: false, 'error-codes': ['timeout-or-duplicate'] }))).toBe(false);
    expect(await verifyTurnstile('test-token', 'test-only-secret', 'contact', hosts, vi.fn().mockRejectedValue(new Error('offline')))).toBe(false);
    expect(await verifyTurnstile('test-token', 'test-only-secret', 'contact', hosts, vi.fn().mockResolvedValue(new Response('', { status: 500 })))).toBe(false);
  });
});