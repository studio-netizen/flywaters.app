export async function verifyTurnstile(
  token: unknown,
  secret: string | undefined,
  action: string,
  hostnames: string[],
  request: typeof fetch = fetch,
): Promise<boolean> {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048 || !secret) return false;
  try {
    const response = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true && result.action === action && hostnames.includes(result.hostname);
  } catch { return false; }
}