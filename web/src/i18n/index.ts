import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';
import { te } from './te';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'EN', nativeName: 'English' },
  { code: 'te', label: 'తె', nativeName: 'తెలుగు' },
  { code: 'hi', label: 'हि', nativeName: 'हिन्दी' },
  { code: 'kn', label: 'ಕ', nativeName: 'ಕನ್ನಡ' },
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]['code'];

const STORAGE_KEY = 'hemohub_lang';
const stored = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;

function syncDocumentMeta(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = i18n.language || 'en';
  document.title = i18n.t('app.pageTitle');
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    te: { translation: te },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: stored && ['en', 'te', 'hi', 'kn'].includes(stored) ? stored : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

syncDocumentMeta();
i18n.on('languageChanged', () => {
  syncDocumentMeta();
});

export function setAppLanguage(code: LanguageCode): void {
  void i18n.changeLanguage(code);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, code);
  }
  syncDocumentMeta();
}

export function getLanguageNativeName(code: LanguageCode): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.nativeName ?? 'English';
}

export default i18n;
