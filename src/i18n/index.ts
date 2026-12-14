import en from './en.json';
import es from './es.json';
import zhHans from './zhHans.json';
import zhHant from './zhHant.json';

export type Lang = 'en' | 'zh-Hant' | 'zh-Hans' | 'es';
export type Key = keyof typeof en;

// zhHans.json is generated from zhHant.json by scripts/gen-zh-hans.mjs. Edit zhHant.json, then re-run the script.
const tables: Record<Lang, Record<string, string>> = {
  en,
  es,
  'zh-Hant': zhHant,
  'zh-Hans': zhHans,
};

export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'zh-Hant', label: '繁體中文' },
  { code: 'zh-Hans', label: '简体中文' },
  { code: 'es', label: 'Español' },
];

export function t(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s = tables[lang][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-US', 'zh-Hant': 'zh-TW', 'zh-Hans': 'zh-CN' };

export function formatDate(lang: Lang, d: Date): string {
  try {
    return d.toLocaleDateString(LOCALE[lang], { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return d.toDateString();
  }
}
