import { en, es, fr, hi, ja, ko, ru, th, zhHans, zhHant } from '../translations';

const LOCALES: Record<string, Record<string, unknown>> = {
  en,
  'zh-Hans': zhHans,
  'zh-Hant': zhHant,
  es,
  fr,
  ru,
  hi,
  th,
  ko,
  ja,
};

/** Flatten nested dictionaries to "ns.key" → value pairs. */
function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v as Record<string, unknown>, key));
  }
  return out;
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
}

describe('locale dictionaries', () => {
  const enFlat = flatten(en as unknown as Record<string, unknown>);

  it.each(Object.keys(LOCALES))('%s has exactly the en key set', (lng) => {
    // typeof-en typing already enforces this at compile time; this guards the runtime
    // shape too (e.g. a key accidentally typed as a nested object).
    const flat = flatten(LOCALES[lng]);
    expect(Object.keys(flat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it.each(Object.keys(LOCALES))('%s preserves every {{interpolation}} placeholder', (lng) => {
    const flat = flatten(LOCALES[lng]);
    const broken: string[] = [];
    for (const [key, value] of Object.entries(enFlat)) {
      const want = placeholders(value).join(',');
      const got = placeholders(flat[key]).join(',');
      if (want !== got) broken.push(`${key}: en[${want}] vs ${lng}[${got}]`);
    }
    expect(broken).toEqual([]);
  });

  it('i18n instance has all 10 locales registered', () => {
    // Import after the dictionaries so the init side effect has run.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const i18n = require('../index').default;
    for (const lng of Object.keys(LOCALES)) {
      expect(i18n.hasResourceBundle(lng, 'translation')).toBe(true);
    }
  });

  it('t() resolves a sample key in a non-default language', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const i18n = require('../index').default;
    expect(i18n.getFixedT('zh-Hant')('common.save')).toBe('儲存');
    expect(i18n.getFixedT('ja')('common.save')).toBe('保存');
    expect(i18n.getFixedT('ko')('settings.clearTypePrompt', { count: 5 })).toContain('5');
  });
});
