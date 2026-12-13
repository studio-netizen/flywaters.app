import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { verifyTurnstile } from '../_shared/turnstile.ts';

const bodySchema = z.object({
  nome: z.string().trim().min(1).max(100),
  cognome: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  cellulare: z.string().trim().max(20).nullable(),
  provincia: z.string().trim().max(100).nullable(),
  messaggio: z.string().trim().min(1).max(1000),
  privacy: z.literal(true),
  token: z.string().min(1).max(2048),
}).strict();
const hostnames = [
  'fly-water-haven.lovable.app', 'flywaters.app', 'www.flywaters.app',
  'id-preview--e6308bc2-7c68-41d9-8f28-541821a5ac2a.lovable.app',
  'e6308bc2-7c68-41d9-8f28-541821a5ac2a.lovableproject.com',
];
const reply = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { error: 'invalid_request' }); }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return reply(400, { error: 'invalid_request' });
  // Public form: the verified, single-use CAPTCHA is the caller check.
  if (!Deno.env.get('TURNSTILE_SECRET_KEY')) return reply(503, { error: 'verification_unavailable' });
  if (!await verifyTurnstile(parsed.data.token, Deno.env.get('TURNSTILE_SECRET_KEY'), 'contact', hostnames)) {
    return reply(403, { error: 'verification_failed' });
  }
  const { token: _token, privacy: _privacy, ...contact } = parsed.data;
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { error } = await client.from('contact_submissions').insert(contact);
    if (error) return reply(500, { error: 'submission_failed' });
    return reply(200, { success: true });
  } catch { return reply(500, { error: 'submission_failed' }); }
});