import { DEFENSES, QUESTIONS, TYPE_EN, type County, type Level, type TicketType, type YesNo } from './data';
import type { Key } from './i18n';

export type CheckInput = {
  county: County | null;
  type: TicketType | null;
  level: Level | null;
  mandatory: YesNo | null;
  due: string;
  bail: string;
  citation: string;
};

export type Draft = {
  check: CheckInput;
  email: string;
  agreed: boolean;
  when: string;
  where: string;
  story: string;
  answers: Record<string, string>;
  defenses: string[];
  trafficSchool: YesNo | null;
  evidence: string[];
  /** Same order as `evidence`. Which box of TR-205 item 5 each exhibit belongs to. */
  evidenceKinds: string[];
  fullName: string;
  mailAddr: string;
  caseNumber: string;
  courtBranch: string;
  courtStreet: string;
  courtCityZip: string;
  /** Code sections from the decision, for TR-220 item 3. */
  violations: string;
  /** Made on this device when the user starts to pay. Together they identify the purchase on the server. */
  ticketId: string;
  ticketSecret: string;
  /** The statement as the user wrote it, kept for the side-by-side check after translation. */
  statementOriginal: string | null;
  paid: boolean;
  statement: string | null;
  tracking: string;
  mailed: string;
  decisionMailed: string;
};

export const emptyDraft = (): Draft => ({
  check: { county: null, type: null, level: null, mandatory: null, due: '', bail: '', citation: '' },
  email: '',
  agreed: false,
  when: '',
  where: '',
  story: '',
  answers: {},
  defenses: [],
  trafficSchool: null,
  evidence: [],
  evidenceKinds: [],
  fullName: '',
  mailAddr: '',
  caseNumber: '',
  courtBranch: '',
  courtStreet: '',
  courtCityZip: '',
  violations: '',
  ticketId: '',
  ticketSecret: '',
  statementOriginal: null,
  paid: false,
  statement: null,
  tracking: '',
  mailed: '',
  decisionMailed: '',
});

/** Parses MM/DD/YYYY. Returns null for anything else, including impossible dates. */
export function parseDate(s: string): Date | null {
  const m = /^\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\s*$/.exec(s);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

export function startOfToday(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

export function daysUntil(d: Date, from: Date = startOfToday()): number {
  return Math.round((d.getTime() - from.getTime()) / 86400000);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Request for New Trial (TR-220): within 20 calendar days of the date the court mailed its decision (Cal. Rules of Court, rule 4.210). */
export const NEW_TRIAL_DAYS = 20;

export function money(n: number): string {
  return '$' + n.toFixed(2);
}

export function parseMoney(s: string): number | null {
  const v = Number(s.replace(/[$,\s]/g, ''));
  return s.trim() !== '' && Number.isFinite(v) && v >= 0 ? v : null;
}

export type CheckResult = { ok: boolean; reasons: Key[]; due: Date | null };

export function checkTicket(c: CheckInput, today: Date = startOfToday()): CheckResult {
  const reasons: Key[] = [];
  const due = parseDate(c.due);
  if (c.county === 'notCA') reasons.push('result.reason.notCA');
  if (c.level === 'misdemeanor') reasons.push('result.reason.misdemeanor');
  if (c.level === 'parking') reasons.push('result.reason.parking');
  if (due && daysUntil(due, today) < 0) reasons.push('result.reason.pastDue');
  if (c.mandatory === 'yes') reasons.push('result.reason.mandatory');
  return { ok: reasons.length === 0, reasons, due };
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ').replace(/[.。]+$/, '');

/**
 * Builds the English statement from the user's own answers. It only arranges what the user entered:
 * no fact is added, and free-text answers are inserted exactly as typed.
 */
export function buildStatement(d: Draft): string {
  const type: TicketType = d.check.type ?? 'other';
  const lines: string[] = [];
  const cite = d.check.citation.trim() ? ` (citation no. ${d.check.citation.trim()})` : '';
  // `when` keeps its own punctuation so that "8:15 a.m." stays intact.
  lines.push(`On ${d.when.trim().replace(/\s+/g, ' ')}, at or near ${clean(d.where)}, I was cited for ${TYPE_EN[type]}${cite}.`);
  for (const q of QUESTIONS[type]) {
    const a = (d.answers[q.id] ?? '').trim();
    if (!a) continue;
    if (q.kind === 'text' && q.en) lines.push(q.en.replace('{a}', clean(a)));
    if (q.kind === 'choice') {
      const opt = q.options?.find((o) => o.value === a);
      if (opt) lines.push(opt.en);
    }
    if (q.kind === 'yesno') {
      const s = q.enYesNo?.[a as YesNo];
      if (s) lines.push(s);
    }
  }
  if (d.story.trim()) lines.push(`What happened, in my own words: ${d.story.trim()}`);
  const grounds = DEFENSES.filter((x) => d.defenses.includes(x.id)).map((x) => x.en);
  if (grounds.length) lines.push('I contest this citation on the following grounds: ' + grounds.join(' '));
  d.evidence
    .map((e) => e.trim())
    .filter(Boolean)
    .forEach((e, i) => lines.push(`Exhibit ${String.fromCharCode(65 + i)}: ${clean(e)}.`));
  return lines.map((l, i) => `${i + 1}. ${l}`).join('\n');
}
