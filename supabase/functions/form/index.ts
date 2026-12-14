// Makes the filled court form for a ticket that has been paid for, and returns it as a PDF.
// The user's answers arrive in the request, are used to fill the form, and are not stored or logged.
// JWT verification is off: the ticket id and secret are checked here instead.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { allText, buildTr205, buildTr220, unsupportedChars, type FormInput } from './fill.ts';

const MAX_FORMS = 30;
const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://ticket.inventharbor.com').split(',').map((s: string) => s.trim()).filter(Boolean);
const BASE = Deno.env.get('FORMS_BASE_URL') ?? 'https://ticket.inventharbor.com/forms/';
// SHA-256 of the fill-ready blank forms in public/forms/. A file that does not match is refused.
const SHA: Record<string, string> = {
  tr205: '0f8758a77ef9884e680fac8cecfba3c14e762c367e32a9ef0441702500806c22',
  mc031: '8cc73596b6b25c4ced45fb0bccabd4dde904ac19ea985c3d1ac48d3b4bd39a2e',
  tr220: 'c79f0362d321bf614e2d871f36dfb8943f380a2a30272bee541a84ddc0fc3bba',
};
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const h: Record<string, string> = { 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
  if (origin && ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (data: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', data));

const cache = new Map<string, Uint8Array>();
async function blank(name: string): Promise<Uint8Array> {
  const hit = cache.get(name);
  if (hit) return hit;
  const r = await fetch(`${BASE}${name}.pdf`);
  if (!r.ok) throw new Error('forms');
  const bytes = new Uint8Array(await r.arrayBuffer());
  if ((await sha256(bytes)) !== SHA[name]) {
    console.error('blank form checksum mismatch', name);
    throw new Error('forms');
  }
  cache.set(name, bytes);
  return bytes;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, 30).map((x) => str(x, max)) : []);
function clean(d: Record<string, unknown>): FormInput {
  return {
    county: str(d.county, 20),
    citation: str(d.citation, 60),
    statement: str(d.statement, 12000),
    fullName: str(d.fullName, 120),
    mailAddr: str(d.mailAddr, 240),
    caseNumber: str(d.caseNumber, 60),
    courtBranch: str(d.courtBranch, 120),
    courtStreet: str(d.courtStreet, 120),
    courtCityZip: str(d.courtCityZip, 120),
    evidence: list(d.evidence, 300),
    evidenceKinds: list(d.evidenceKinds, 20),
    violations: str(d.violations, 600),
    decisionMailed: str(d.decisionMailed, 12),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method' });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(req, 400, { error: 'bad_json' });
  }
  const { kind, ticketId, secret } = body as Record<string, string>;
  if ((kind !== 'tr205' && kind !== 'tr220') || typeof ticketId !== 'string' || !UUID.test(ticketId) || typeof secret !== 'string' || secret.length < 20 || secret.length > 200) {
    return json(req, 400, { error: 'bad_request' });
  }
  const { data: ticket } = await db.from('tickets').select('id, paid_at, form_count').eq('id', ticketId).eq('secret_hash', await sha256(new TextEncoder().encode(secret))).maybeSingle();
  if (!ticket) return json(req, 403, { error: 'forbidden' });
  if (!ticket.paid_at) return json(req, 402, { error: 'unpaid' });
  if (ticket.form_count >= MAX_FORMS) return json(req, 429, { error: 'limit' });

  const d = clean((body.draft ?? {}) as Record<string, unknown>);
  const bad = unsupportedChars(allText(d));
  if (bad) return json(req, 400, { error: 'not_english', chars: bad });
  if (!d.fullName.trim() || !d.mailAddr.trim()) return json(req, 400, { error: 'missing_name' });
  try {
    const pdf = kind === 'tr205' ? await buildTr205(d, { tr205: await blank('tr205'), mc031: await blank('mc031') }) : await buildTr220(d, { tr220: await blank('tr220') });
    await db.from('tickets').update({ form_count: ticket.form_count + 1 }).eq('id', ticket.id);
    return new Response(pdf, { status: 200, headers: { ...cors(req), 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' } });
  } catch (e) {
    const code = e instanceof Error ? e.message : 'error';
    console.error('form error', kind, code.startsWith('unsupported:') ? 'unsupported' : code);
    return json(req, code === 'decisionDate' ? 400 : 502, { error: code === 'decisionDate' ? 'bad_date' : 'failed' });
  }
});
