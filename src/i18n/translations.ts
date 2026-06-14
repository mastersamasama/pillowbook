// Barrel for all locale dictionaries. Each locale lives in ./locales/<code>.ts and is
// typed `Translation` (= typeof en), so tsc guarantees every locale carries every key.

export { en, type Translation } from './locales/en';
export { zhHans } from './locales/zh-hans';
export { zhHant } from './locales/zh-hant';
export { es } from './locales/es';
export { fr } from './locales/fr';
export { ru } from './locales/ru';
export { hi } from './locales/hi';
export { th } from './locales/th';
export { ko } from './locales/ko';
export { ja } from './locales/ja';
