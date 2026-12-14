import { PDFDocument, PDFName } from 'pdf-lib';
import fs from 'node:fs';
for (const f of ['tr205','mc031','tr220']) {
  const bytes = fs.readFileSync(`assets/forms/${f}.pdf`);
  let doc;
  try { doc = await PDFDocument.load(bytes); } catch (e) { console.log(f, 'LOAD plain failed:', String(e).slice(0,120)); doc = await PDFDocument.load(bytes, { ignoreEncryption: true }); }
  const form = doc.getForm();
  const acro = doc.catalog.lookup(PDFName.of('AcroForm'));
  console.log(`\n== ${f}: pages ${doc.getPageCount()} encrypted ${doc.isEncrypted} xfa ${!!acro?.get?.(PDFName.of('XFA'))} fields ${form.getFields().length}`);
  for (const fld of form.getFields()) {
    const w = fld.acroField.getWidgets()[0]; const r = w?.getRectangle();
    const pageIdx = doc.getPages().findIndex(p => p.ref === w?.P());
    let extra = '';
    try { if (fld.constructor.name === 'PDFTextField') extra = ' max=' + (fld.getMaxLength() ?? '-') + (fld.isMultiline() ? ' multi' : ''); } catch {}
    console.log(`${fld.constructor.name.replace('PDF','')}\tp${pageIdx+1}\t${r ? Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height) : ''}\t${fld.getName()}${extra}`);
  }
}
