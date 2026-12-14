/**
 * Court forms are made on the server (Supabase function `form`), which first checks that the ticket is paid for.
 * This file only sends the user's answers, receives the PDF, and saves it. The blank forms and the filling code
 * are not in the app.
 */
import { Platform } from 'react-native';
import { FORM_URL, hasBackend } from './api';
import type { Draft } from './logic';

export type EvidenceKind = 'photo' | 'medical' | 'registration' | 'inspection' | 'diagram' | 'repair' | 'insurance' | 'other';
export const EVIDENCE_KINDS: EvidenceKind[] = ['photo', 'medical', 'registration', 'inspection', 'diagram', 'repair', 'insurance', 'other'];

/** Same rule as the server: characters the court form's font cannot print. Checked here first for a quick answer. */
export function unsupportedChars(text: string): string {
  const bad = new Set<string>();
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    const ok = c === 10 || c === 13 || c === 9 || (c >= 0x20 && c <= 0x7e) || (c >= 0xa1 && c <= 0xff) || '‘’“”–—…•'.includes(ch);
    if (!ok) bad.add(ch);
  }
  return [...bad].slice(0, 12).join(' ');
}

const payload = (d: Draft) => ({
  county: d.check.county ?? '',
  citation: d.check.citation,
  statement: d.statement ?? '',
  fullName: d.fullName,
  mailAddr: d.mailAddr,
  caseNumber: d.caseNumber,
  courtBranch: d.courtBranch,
  courtStreet: d.courtStreet,
  courtCityZip: d.courtCityZip,
  evidence: d.evidence,
  evidenceKinds: d.evidenceKinds,
  violations: d.violations,
  decisionMailed: d.decisionMailed,
});

/** Error codes thrown: `unsupported:<chars>`, `preview`, `unpaid`, `limit`, `failed`. */
async function request(kind: 'tr205' | 'tr220', d: Draft): Promise<Uint8Array> {
  const p = payload(d);
  const bad = unsupportedChars(Object.values(p).flat().join('\n'));
  if (bad) throw new Error(`unsupported:${bad}`);
  if (!hasBackend) throw new Error('preview');
  let r: Response;
  try {
    r = await fetch(FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ticketId: d.ticketId, secret: d.ticketSecret, draft: p }) });
  } catch {
    throw new Error('failed');
  }
  if (r.ok) return new Uint8Array(await r.arrayBuffer());
  const j = (await r.json().catch(() => ({}))) as { error?: string; chars?: string };
  if (j.error === 'not_english') throw new Error(`unsupported:${j.chars ?? ''}`);
  throw new Error(r.status === 402 || r.status === 403 ? 'unpaid' : r.status === 429 ? 'limit' : 'failed');
}

export const buildTr205 = (d: Draft) => request('tr205', d);
export const buildTr220 = (d: Draft) => request('tr220', d);

/** Browser download. Native builds save through the share sheet instead (added with the iOS build). */
export function downloadPdf(bytes: Uint8Array, filename: string) {
  if (Platform.OS !== 'web') return;
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
