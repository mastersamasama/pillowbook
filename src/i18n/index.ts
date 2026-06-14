import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en, es, fr, hi, ja, ko, ru, th, zhHans, zhHant } from './translations';

/** Keep in sync with `LanguagePref` in src/db/types.ts (duplicated to keep the domain
 *  model import-free; tsc flags any mismatch at the settings screen call sites). */
export type LanguagePref =
  | 'system'
  | 'en'
  | 'zh-Hans'
  | 'zh-Hant'
  | 'es'
  | 'fr'
  | 'ru'
  | 'hi'
  | 'th'
  | 'ko'
  | 'ja';
export type ResolvedLang = Exclude<LanguagePref, 'system'>;

const RESOURCES: Record<ResolvedLang, typeof en> = {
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

function deviceLang(): ResolvedLang {
  const locale = getLocales()[0];
  const code = locale?.languageCode ?? 'en';
  if (code === 'zh') {
    // Script beats region (zh-Hant-CN exists); region is the fallback signal when the
    // OS omits the script subtag.
    const script = locale?.languageScriptCode;
    if (script === 'Hant') return 'zh-Hant';
    if (script === 'Hans') return 'zh-Hans';
    const region = locale?.regionCode;
    return region === 'TW' || region === 'HK' || region === 'MO' ? 'zh-Hant' : 'zh-Hans';
  }
  return code in RESOURCES ? (code as ResolvedLang) : 'en';
}

export function resolveLang(pref: LanguagePref): ResolvedLang {
  return pref === 'system' ? deviceLang() : pref;
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: Object.fromEntries(
      Object.entries(RESOURCES).map(([lng, dict]) => [lng, { translation: dict }]),
    ),
    lng: deviceLang(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
} else {
  // Hot-reload path. Metro's Fast Refresh re-evaluates this module, but i18next's internal
  // `resources` map was frozen at first init. Without this branch, adding a new translation
  // key shows the raw key string in the UI until you fully restart the dev server. Replaying
  // addResourceBundle (deep=true, overwrite=true) keeps the in-memory dictionary in sync.
  for (const [lng, dict] of Object.entries(RESOURCES)) {
    i18n.addResourceBundle(lng, 'translation', dict, true, true);
  }
}

export default i18n;
