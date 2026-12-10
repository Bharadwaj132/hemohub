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
const CHOICE_STORAGE_KEY = 'hemohub_lang_chosen';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

function isLanguageCode(value: string | null | undefined): value is LanguageCode {
  return value === 'en' || value === 'te' || value === 'hi' || value === 'kn';
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
}

function readPreference(key: string): string | null {
  if (typeof window !== 'undefined') {
    try {
      const localVal = window.localStorage.getItem(key);
      if (localVal !== null) return localVal;
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
  return readCookie(key);
}

function writePreference(key: string, value: string): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
  writeCookie(key, value, COOKIE_MAX_AGE_SECONDS);
}

function clearPreference(key: string): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
  writeCookie(key, '', 0);
}

export function getStoredLanguage(): LanguageCode | null {
  const stored = readPreference(STORAGE_KEY);
  return isLanguageCode(stored) ? stored : null;
}

export function getCurrentLanguage(): LanguageCode {
  const code = (i18n.language || 'en').split('-')[0];
  return isLanguageCode(code) ? code : 'en';
}

export function hasExplicitLanguageChoice(): boolean {
  if (readPreference(CHOICE_STORAGE_KEY) === '1') return true;
  const stored = getStoredLanguage();
  return stored !== null && stored !== 'en';
}

function syncDocumentMeta(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = i18n.language || 'en';
  document.title = i18n.t('app.pageTitle');
}

const initialLanguage = getStoredLanguage() ?? 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    te: { translation: te },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

syncDocumentMeta();
i18n.on('languageChanged', () => {
  syncDocumentMeta();
});

export function setAppLanguage(code: LanguageCode, persistChoice = true): void {
  void i18n.changeLanguage(code);
  if (persistChoice) {
    writePreference(STORAGE_KEY, code);
    writePreference(CHOICE_STORAGE_KEY, '1');
  }
  syncDocumentMeta();
}

export function resetLanguagePreference(): void {
  clearPreference(STORAGE_KEY);
  clearPreference(CHOICE_STORAGE_KEY);
  void i18n.changeLanguage('en');
  syncDocumentMeta();
}

export function getLanguageNativeName(code: LanguageCode): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.nativeName ?? 'English';
}

export default i18n;
