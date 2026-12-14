// Fills the official Judicial Council forms from the user's own answers. Pure: no network, no storage.
// Shared by the `form` edge function (Deno) and scripts/test-pdf.mts (Node).
// Nothing here invents content: blanks the user left empty stay blank, the signature and date are left
// for the user, and items A to E of TR-205 ("to be filled out by court clerk") are never touched.
// Form version: TR-205 [New January 1, 1999], in use through 2026-12-31. The 2027 revision needs its own field map.
import { PDFButton, PDFDocument, StandardFonts, type PDFFont, type PDFForm } from 'pdf-lib';

export type FormInput = {
  county: string;
  citation: string;
  statement: string;
  fullName: string;
  mailAddr: string;
  caseNumber: string;
  courtBranch: string;
  courtStreet: string;
  courtCityZip: string;
  evidence: string[];
  evidenceKinds: string[];
  violations: string;
  decisionMailed: string;
};

const COUNTY: Record<string, string> = { la: 'Los Angeles', orange: 'Orange', sb: 'San Bernardino', riverside: 'Riverside', sd: 'San Diego' };
const P1 = 'TR-205[0].Page1[0].';
const P2 = 'TR-205[0].Page2[0].';
const CAP = `${P1}P1Caption[0].`;
const EV = `${P1}List2[0].Li5[0].SubList5[0].`;
const F = {
  courtName: `${CAP}AttyPartyInfo[0].Name[0]`,
  courtStreet: `${CAP}AttyPartyInfo[0].CrtStreet[0]`,
  courtCityZip: `${CAP}AttyPartyInfo[0].CityZip_ft[0]`,
  courtBranch: `${CAP}AttyPartyInfo[0].CrtBranch[0]`,
  defendant: `${CAP}CourtInfo[0].Party1[0]`,
  citation: `${CAP}CitationNumber[0].CitationNumber[0]`,
  caseNumber: `${CAP}CaseNumber[0].CaseNumber[0]`,
  photoCount: `${EV}Lia[0].FillText109[0]`,
  otherText: `${EV}Lih[0].FillText11[0]`,
  p2Defendant: `${P2}PxCaption[0].TitlePartyName[0].Party1[0]`,
  p2CaseNumber: `${P2}PxCaption[0].CaseNumber[0].CaseNumber[0]`,
  name: `${P2}List2[0].Li6[0].TextField1[0]`,
  mailAddr: `${P2}List2[0].Li6[0].FillText19[0]`,
  facts: `${P2}List2[0].Li6[0].FillText20[0]`,
  pagesAttached: `${P2}List2[0].Li7[0].DateofHearing_dt[0]`,
  printName: `${P2}Sign[0].SigName[0]`,
};
const EV_BOX: Record<string, string> = {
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
const FACTS = { width: 510, maxLines: 33 }; // TR-205 item 6 box is 522 x 419 pt
const MC031 = { width: 530, maxLines: 37 }; // MC-031 body box is 542 x 462 pt

/** Characters the form's built-in font cannot print. Court papers are filed in English. */
export function unsupportedChars(text: string): string {
  const bad = new Set<string>();
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    const ok = c === 10 || c === 13 || c === 9 || (c >= 0x20 && c <= 0x7e) || (c >= 0xa1 && c <= 0xff) || '‘’“”–—…•'.includes(ch);
    if (!ok) bad.add(ch);
  }
  return [...bad].slice(0, 12).join(' ');
}

export const allText = (d: FormInput) =>
  [d.statement, d.fullName, d.mailAddr, d.caseNumber, d.citation, d.courtStreet, d.courtCityZip, d.courtBranch, d.violations, ...d.evidence].join('\n');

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

function finish(form: PDFForm, font: PDFFont, drop: string[] = []) {
  for (const n of drop) {
    try {
      form.removeField(form.getField(n));
    } catch {
      // Screen-only notice fields; fine if a later revision of the form drops them.
    }
  }
  form.updateFieldAppearances(font);
  for (const f of form.getFields()) if (f instanceof PDFButton) form.removeField(f);
  form.flatten();
}

const courtName = (d: FormInput) => (COUNTY[d.county] ? `Superior Court of California, County of ${COUNTY[d.county]}` : '');

/** TR-205, plus MC-031 pages when the statement does not fit in item 6. Returns one PDF. */
export async function buildTr205(d: FormInput, blank: { tr205: Uint8Array; mc031: Uint8Array }): Promise<Uint8Array> {
  const bad = unsupportedChars(allText(d));
  if (bad) throw new Error(`unsupported:${bad}`);
  const statement = d.statement.trim();
  const name = d.fullName.trim();
  const caseNo = d.caseNumber.trim();

  const doc = await PDFDocument.load(blank.tr205);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  setText(form, F.courtName, courtName(d));
  setText(form, F.courtStreet, d.courtStreet.trim());
  setText(form, F.courtCityZip, d.courtCityZip.trim());
  setText(form, F.courtBranch, d.courtBranch.trim());
  setText(form, F.defendant, name);
  setText(form, F.citation, d.citation.trim());
  setText(form, F.caseNumber, caseNo);
  setText(form, F.p2Defendant, name);
  setText(form, F.p2CaseNumber, caseNo);
  setText(form, F.name, name);
  setText(form, F.mailAddr, d.mailAddr.trim(), true);
  setText(form, F.printName, name);

  const items = d.evidence.map((text, i) => ({ text: text.trim(), kind: EV_BOX[d.evidenceKinds[i]] ? d.evidenceKinds[i] : 'other' })).filter((e) => e.text);
  for (const kind of new Set(items.map((e) => e.kind))) form.getCheckBox(EV_BOX[kind]).check();
  const photos = items.filter((e) => e.kind === 'photo').length;
  if (photos) setText(form, F.photoCount, String(photos));
  const others = items.filter((e) => e.kind === 'other').map((e) => e.text);
  if (others.length) setText(form, F.otherText, others.join('; '), true);

  const lines = wrap(statement, font, FACTS.width);
  const extra: string[][] = [];
  if (lines.length > FACTS.maxLines) {
    const all = wrap(statement, font, MC031.width);
    for (let i = 0; i < all.length; i += MC031.maxLines) extra.push(all.slice(i, i + MC031.maxLines));
  }
  setText(form, F.facts, extra.length ? `See the attached declaration (form MC-031), ${extra.length} page${extra.length > 1 ? 's' : ''}.` : lines.join('\n'), true);
  // Item 7 counts every attached page. Evidence page counts are only known to the user, so it is filled only when there is no evidence.
  if (!items.length) setText(form, F.pagesAttached, String(extra.length));
  finish(form, font);

  const out = await PDFDocument.create();
  for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
  for (const chunk of extra) {
    const mc = await PDFDocument.load(blank.mc031);
    const mcFont = await mc.embedFont(StandardFonts.Helvetica);
    const f = mc.getForm();
    setText(f, 'FillText10', 'PEOPLE OF THE STATE OF CALIFORNIA');
    setText(f, 'FillText9', name);
    setText(f, 'FillText11', caseNo);
    setText(f, 'FillText8', chunk.join('\n'), true);
    setText(f, 'FillText7', name);
    f.getCheckBox('ChckBox6').check(); // "Defendant"
    finish(f, mcFont, ['NoticeHeader1', 'NoticeFooter1']);
    for (const p of await out.copyPages(mc, mc.getPageIndices())) out.addPage(p);
  }
  out.setTitle('TR-205 Request for Trial by Written Declaration');
  return out.save();
}

/** TR-220, the request for a new trial after a written-trial decision. `decisionMailed` is MM/DD/YYYY. */
export async function buildTr220(d: FormInput, blank: { tr220: Uint8Array }): Promise<Uint8Array> {
  const bad = unsupportedChars(allText(d));
  if (bad) throw new Error(`unsupported:${bad}`);
  const m = /^\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\s*$/.exec(d.decisionMailed);
  if (!m) throw new Error('decisionDate');
  const doc = await PDFDocument.load(blank.tr220);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const name = d.fullName.trim();
  setText(form, 'TEXT.1.0', courtName(d));
  setText(form, 'TEXT.1.1', d.courtStreet.trim());
  setText(form, 'TEXT.1.3', d.courtCityZip.trim());
  setText(form, 'TEXT.1.4', d.courtBranch.trim());
  setText(form, 'TEXT.1.5', name);
  setText(form, 'TEXT.1.6', d.citation.trim());
  setText(form, 'TEXT.1.7', d.caseNumber.trim());
  setText(form, 'TEXT.1.8', `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`);
  setText(form, 'TEXT.1.9', d.violations.trim(), true);
  setText(form, 'TEXT.1.11', name);
  finish(form, font, ['WhiteOut', 'NoticeHeaderMulti2', 'NoticeFooter1']);
  doc.setTitle('TR-220 Request for New Trial (Trial de Novo)');
  return doc.save();
}
