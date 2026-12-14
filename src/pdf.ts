/**
 * Fills the official Judicial Council forms with the user's own answers.
 * Runs anywhere pdf-lib runs (browser, iOS, server). Nothing here invents content:
 * every value written on a form comes from the draft, and blanks stay blank for the user to complete by hand.
 *
 * Form version: TR-205 [New January 1, 1999], in use through December 31, 2026.
 * A revised TR-205 takes effect January 1, 2027 and needs its own field map.
 */
import { PDFButton, PDFDocument, StandardFonts, type PDFFont, type PDFForm } from 'pdf-lib';
import { COURTS } from './data';
import { FORMS } from './forms.generated';
import { parseDate, type Draft } from './logic';

export type EvidenceKind = 'photo' | 'medical' | 'registration' | 'inspection' | 'diagram' | 'repair' | 'insurance' | 'other';
export const EVIDENCE_KINDS: EvidenceKind[] = ['photo', 'medical', 'registration', 'inspection', 'diagram', 'repair', 'insurance', 'other'];

const P1 = 'TR-205[0].Page1[0].';
const P2 = 'TR-205[0].Page2[0].';
const EV = `${P1}List2[0].Li5[0].SubList5[0].`;
const TR205 = {
  courtName: `${P1}P1Caption[0].AttyPartyInfo[0].Name[0]`,
  courtStreet: `${P1}P1Caption[0].AttyPartyInfo[0].CrtStreet[0]`,
  courtMailing: `${P1}P1Caption[0].AttyPartyInfo[0].CrtMailingAdd[0]`,
  courtCityZip: `${P1}P1Caption[0].AttyPartyInfo[0].CityZip_ft[0]`,
  courtBranch: `${P1}P1Caption[0].AttyPartyInfo[0].CrtBranch[0]`,
  defendant: `${P1}P1Caption[0].CourtInfo[0].Party1[0]`,
  citation: `${P1}P1Caption[0].CitationNumber[0].CitationNumber[0]`,
  caseNumber: `${P1}P1Caption[0].CaseNumber[0].CaseNumber[0]`,
  // Items A to E on page 1 are "to be filled out by court clerk" and are never touched.
  photoCount: `${EV}Lia[0].FillText109[0]`,
  otherText: `${EV}Lih[0].FillText11[0]`,
  p2Defendant: `${P2}PxCaption[0].TitlePartyName[0].Party1[0]`,
  p2CaseNumber: `${P2}PxCaption[0].CaseNumber[0].CaseNumber[0]`,
  name: `${P2}List2[0].Li6[0].TextField1[0]`,
  mailAddr: `${P2}List2[0].Li6[0].FillText19[0]`,
  facts: `${P2}List2[0].Li6[0].FillText20[0]`,
  pagesAttached: `${P2}List2[0].Li7[0].DateofHearing_dt[0]`,
  printName: `${P2}Sign[0].SigName[0]`,
} as const;
const EV_BOX: Record<EvidenceKind, string> = {
  photo: `${EV}Lia[0].Choice1[0]`,
  medical: `${EV}Lib[0].Choice9[0]`,
  registration: `${EV}Lic[0].Choice3[0]`,
  inspection: `${EV}Lid[0].Choice4[0]`,
  diagram: `${EV}Lie[0].Choice5[0]`,
  repair: `${EV}Lif[0].Choice6[0]`,
  insurance: `${EV}Lig[0].Choice7[0]`,
  other: `${EV}Lih[0].Choice8[0]`,
};

const SIZE = 10;
const LINE = 12;
const FACTS = { width: 510, maxLines: 33 }; // TR-205 item 6 box is 522 x 419 pt
const MC031 = { width: 530, maxLines: 37 }; // MC-031 body box is 542 x 462 pt

/** Characters the form's built-in font cannot print. Court papers are filed in English, so these must be fixed first. */
export function unsupportedChars(text: string): string {
  const bad = new Set<string>();
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    const ok = c === 10 || c === 13 || c === 9 || (c >= 0x20 && c <= 0x7e) || (c >= 0xa1 && c <= 0xff) || '‘’“”–—…•'.includes(ch);
    if (!ok) bad.add(ch);
  }
  return [...bad].slice(0, 12).join(' ');
}

function wrap(text: string, font: PDFFont, width: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, '').replace(/\t/g, ' ').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, SIZE) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      let rest = word;
      while (font.widthOfTextAtSize(rest, SIZE) > width) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), SIZE) > width) n--;
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    out.push(line);
  }
  return out;
}

function setText(form: PDFForm, name: string, value: string, multiline = false) {
  const f = form.getTextField(name);
  if (multiline) f.setFontSize(SIZE);
  f.setText(value);
}

async function finish(doc: PDFDocument, form: PDFForm, font: PDFFont) {
  form.updateFieldAppearances(font);
  for (const f of form.getFields()) if (f instanceof PDFButton) form.removeField(f);
  form.flatten();
  return doc;
}

function courtLines(d: Draft) {
  const county = d.check.county;
  const known = county && county !== 'otherCA' && county !== 'notCA' ? COURTS[county] : null;
  return {
    name: known ? `Superior Court of California, County of ${known.countyEn}` : '',
    street: d.courtStreet.trim(),
    cityZip: d.courtCityZip.trim(),
    branch: d.courtBranch.trim(),
  };
}

const allText = (d: Draft) =>
  [d.statement ?? '', d.fullName, d.mailAddr, d.caseNumber, d.check.citation, d.courtStreet, d.courtCityZip, d.courtBranch, d.violations, ...d.evidence].join('\n');

/** TR-205, plus MC-031 pages when the statement does not fit in item 6. Returns one PDF. */
export async function buildTr205(d: Draft): Promise<{ bytes: Uint8Array; attachedPages: number }> {
  const bad = unsupportedChars(allText(d));
  if (bad) throw new Error(`unsupported:${bad}`);
  const statement = (d.statement ?? '').trim();
  const name = d.fullName.trim();
  const caseNo = d.caseNumber.trim();

  const doc = await PDFDocument.load(FORMS.tr205);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const court = courtLines(d);
  setText(form, TR205.courtName, court.name);
  setText(form, TR205.courtStreet, court.street);
  setText(form, TR205.courtCityZip, court.cityZip);
  setText(form, TR205.courtBranch, court.branch);
  setText(form, TR205.defendant, name);
  setText(form, TR205.citation, d.check.citation.trim());
  setText(form, TR205.caseNumber, caseNo);
  setText(form, TR205.p2Defendant, name);
  setText(form, TR205.p2CaseNumber, caseNo);
  setText(form, TR205.name, name);
  setText(form, TR205.mailAddr, d.mailAddr.trim(), true);
  setText(form, TR205.printName, name);

  const items = d.evidence.map((text, i) => ({ text: text.trim(), kind: (d.evidenceKinds[i] ?? 'other') as EvidenceKind })).filter((e) => e.text);
  for (const kind of new Set(items.map((e) => e.kind))) form.getCheckBox(EV_BOX[kind]).check();
  const photos = items.filter((e) => e.kind === 'photo').length;
  if (photos) setText(form, TR205.photoCount, String(photos));
  const others = items.filter((e) => e.kind === 'other').map((e) => e.text);
  if (others.length) setText(form, TR205.otherText, others.join('; '), true);

  const lines = wrap(statement, font, FACTS.width);
  const overflow = lines.length > FACTS.maxLines;
  const extra: string[][] = [];
  if (overflow) {
    const all = wrap(statement, font, MC031.width);
    for (let i = 0; i < all.length; i += MC031.maxLines) extra.push(all.slice(i, i + MC031.maxLines));
  }
  setText(form, TR205.facts, overflow ? `See the attached declaration (form MC-031), ${extra.length} page${extra.length > 1 ? 's' : ''}.` : lines.join('\n'), true);
  // Item 7 counts every attached page. Evidence page counts are only known to the user, so it is filled only when there is no evidence.
  if (!items.length) setText(form, TR205.pagesAttached, String(extra.length));
  await finish(doc, form, font);

  const out = await PDFDocument.create();
  for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
  for (let i = 0; i < extra.length; i++) {
    const mc = await PDFDocument.load(FORMS.mc031);
    const mcFont = await mc.embedFont(StandardFonts.Helvetica);
    const f = mc.getForm();
    setText(f, 'FillText10', 'PEOPLE OF THE STATE OF CALIFORNIA');
    setText(f, 'FillText9', name);
    setText(f, 'FillText11', caseNo);
    setText(f, 'FillText8', extra[i].join('\n'), true);
    setText(f, 'FillText7', name);
    f.getCheckBox('ChckBox6').check(); // "Defendant"
    for (const n of ['NoticeHeader1', 'NoticeFooter1']) f.removeField(f.getField(n));
    await finish(mc, f, mcFont);
    for (const p of await out.copyPages(mc, mc.getPageIndices())) out.addPage(p);
  }
  out.setTitle('TR-205 Request for Trial by Written Declaration');
  return { bytes: await out.save(), attachedPages: extra.length };
}

/** TR-220, the request for a new trial after a written-trial decision. */
export async function buildTr220(d: Draft): Promise<Uint8Array> {
  const bad = unsupportedChars(allText(d));
  if (bad) throw new Error(`unsupported:${bad}`);
  const mailed = parseDate(d.decisionMailed);
  if (!mailed) throw new Error('decisionDate');
  const doc = await PDFDocument.load(FORMS.tr220);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const court = courtLines(d);
  const name = d.fullName.trim();
  const mm = String(mailed.getMonth() + 1).padStart(2, '0');
  const dd = String(mailed.getDate()).padStart(2, '0');
  setText(form, 'TEXT.1.0', court.name);
  setText(form, 'TEXT.1.1', court.street);
  setText(form, 'TEXT.1.3', court.cityZip);
  setText(form, 'TEXT.1.4', court.branch);
  setText(form, 'TEXT.1.5', name);
  setText(form, 'TEXT.1.6', d.check.citation.trim());
  setText(form, 'TEXT.1.7', d.caseNumber.trim());
  setText(form, 'TEXT.1.8', `${mm}/${dd}/${mailed.getFullYear()}`);
  setText(form, 'TEXT.1.9', d.violations.trim(), true);
  setText(form, 'TEXT.1.11', name);
  for (const n of ['WhiteOut', 'NoticeHeaderMulti2', 'NoticeFooter1']) {
    try {
      form.removeField(form.getField(n));
    } catch {
      // Screen-only notice fields; fine if a later revision of the form drops them.
    }
  }
  await finish(doc, form, font);
  doc.setTitle('TR-220 Request for New Trial (Trial de Novo)');
  return doc.save();
}

/** Browser download. Native builds save through the share sheet instead (added with the iOS build). */
export function downloadPdf(bytes: Uint8Array, filename: string) {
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
