// Fills the court forms with sample drafts and checks the result. Run: npx tsx scripts/test-pdf.mts <outdir>
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { buildStatement, emptyDraft, type Draft } from '../src/logic';
import { buildTr205 as fill205, buildTr220 as fill220, unsupportedChars, type FormInput } from '../supabase/functions/form/fill.ts';

const blank = Object.fromEntries(['tr205', 'mc031', 'tr220'].map((n) => [n, new Uint8Array(fs.readFileSync(`public/forms/${n}.pdf`))])) as Record<'tr205' | 'mc031' | 'tr220', Uint8Array>;
const input = (d: Draft): FormInput => ({ county: d.check.county ?? '', citation: d.check.citation, statement: d.statement ?? '', fullName: d.fullName, mailAddr: d.mailAddr, caseNumber: d.caseNumber, courtBranch: d.courtBranch, courtStreet: d.courtStreet, courtCityZip: d.courtCityZip, evidence: d.evidence, evidenceKinds: d.evidenceKinds, violations: d.violations, decisionMailed: d.decisionMailed });
const buildTr205 = async (d: Draft) => { const bytes = await fill205(input(d), blank); return { bytes, attachedPages: (await PDFDocument.load(bytes)).getPageCount() - 2 }; };
const buildTr220 = (d: Draft) => fill220(input(d), blank);

const out = process.argv[2] ?? '/tmp/dandan-pdf';
fs.mkdirSync(out, { recursive: true });
const results: Record<string, unknown> = {};
const base = (): Draft => ({
  ...emptyDraft(),
  check: { county: 'la', type: 'speeding', level: 'infraction', mandatory: 'no', due: '01/20/2027', bail: '238', citation: 'AB12345' },
  when: 'December 1, 2026, about 8:15 a.m.',
  where: 'Euclid Ave and Kimball Ave, Chino',
  story: 'I was moving with the flow of traffic behind a box truck.',
  answers: {},
  defenses: ['didNot'],
  fullName: 'Sample Driver',
  mailAddr: '123 Example St, Chino, CA 91710',
  courtBranch: 'Pomona Courthouse South',
  courtStreet: '400 Civic Center Plaza',
  courtCityZip: 'Pomona, CA 91766',
});

const a = base();
a.evidence = ['Photo of the 45 mph sign partly hidden by a tree', 'Photo of the intersection from the driver seat', 'Hand-drawn diagram of the lanes', 'Dashcam screenshot printout'];
a.evidenceKinds = ['photo', 'photo', 'diagram', 'other'];
a.statement = buildStatement(a);
const ra = await buildTr205(a);
fs.writeFileSync(`${out}/a-tr205.pdf`, ra.bytes);
results.a_pages = (await PDFDocument.load(ra.bytes)).getPageCount();
results.a_attached = ra.attachedPages;

const b = base();
b.check.county = 'riverside';
b.statement = Array.from({ length: 60 }, (_, i) => `${i + 1}. This is sample sentence number ${i + 1} of a long statement, written to check that text which does not fit in item 6 moves to the attached declaration.`).join('\n');
const rb = await buildTr205(b);
fs.writeFileSync(`${out}/b-tr205-long.pdf`, rb.bytes);
results.b_pages = (await PDFDocument.load(rb.bytes)).getPageCount();
results.b_attached = rb.attachedPages;

const c = base();
c.statement = '我當時跟著車流走。';
try { await buildTr205(c); results.c_blocked = false; } catch (e) { results.c_blocked = String((e as Error).message).startsWith('unsupported:'); }
results.c_chars = unsupportedChars('José Peña said “stop” – ok');

const d = base();
d.statement = buildStatement(d);
d.decisionMailed = '02/10/2027';
d.violations = 'VC 22350';
fs.writeFileSync(`${out}/d-tr220.pdf`, await buildTr220(d));
results.d_ok = true;
console.log(JSON.stringify(results, null, 1));
