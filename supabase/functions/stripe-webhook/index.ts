// Stripe calls this when a Checkout payment completes. It is the source of truth for "paid";
// the app's own confirm call is only a faster path for the same update.
// JWT verification is off because Stripe cannot send one. The Stripe signature is verified instead.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PRICE_CENTS = 2759; // must match PRICE_CENTS in ../api/index.ts
const TOLERANCE_SECONDS = 300;
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('not configured', { status: 503 });
  const payload = await req.text();
  const header = req.headers.get('stripe-signature') ?? '';
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find((p) => p[0] === 't')?.[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return new Response('bad signature', { status: 400 });
  const expected = await hmacHex(secret, `${t}.${payload}`);
  if (!sigs.some((s) => safeEqual(s, expected))) return new Response('bad signature', { status: 400 });

  const event = JSON.parse(payload);
  const { error: seen } = await db.from('stripe_events').insert({ id: event.id, type: event.type });
  if (seen) return new Response('duplicate', { status: 200 });

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    const ticketId = s.metadata?.ticket_id ?? s.client_reference_id;
    if (ticketId && s.payment_status === 'paid' && s.amount_total >= PRICE_CENTS) {
      const { error } = await db
        .from('tickets')
        .update({ paid_at: new Date().toISOString(), paid_via: 'stripe', payment_ref: s.id, email: s.customer_details?.email ?? null, amount_cents: s.amount_total })
        .eq('id', ticketId)
        .is('paid_at', null);
      if (error) {
        console.error('webhook update', error.message);
        // Let Stripe retry: forget that this event was seen.
        await db.from('stripe_events').delete().eq('id', event.id);
        return new Response('db', { status: 500 });
      }
    }
  }
  return new Response('ok', { status: 200 });
});
