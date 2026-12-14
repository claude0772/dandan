// Generates src/i18n/zhHans.json from zhHant.json (Taiwan Traditional -> Mainland Simplified, with phrase conversion).
import { readFileSync, writeFileSync } from 'node:fs';
import * as OpenCC from 'opencc-js';
const convert = OpenCC.Converter({ from: 'twp', to: 'cn' });
const src = JSON.parse(readFileSync(new URL('../src/i18n/zhHant.json', import.meta.url), 'utf8'));
const out = {};
for (const [k, v] of Object.entries(src)) out[k] = convert(v);
writeFileSync(new URL('../src/i18n/zhHans.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
// Key consistency check across locales
const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
const es = JSON.parse(readFileSync(new URL('../src/i18n/es.json', import.meta.url), 'utf8'));
const keys = Object.keys(en);
let bad = 0;
for (const [name, loc] of [['zhHant', src], ['es', es]]) {
  for (const k of keys) if (!(k in loc)) { console.log('MISSING', name, k); bad++; }
  for (const k of Object.keys(loc)) if (!(k in en)) { console.log('EXTRA', name, k); bad++; }
}
console.log('keys', keys.length, 'problems', bad);
