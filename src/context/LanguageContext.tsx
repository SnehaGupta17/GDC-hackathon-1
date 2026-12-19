/**
 * @fileoverview Global Application Language Context (English / मराठी)
 *
 * Feature Description:
 * Provides a React Context (LanguageProvider + useLanguage hook) managing the global
 * UI display language ('en' or 'mr') across the entire NagarSetu application. Reads and
 * persists the user's preference under localStorage key 'nagarsetu_lang', immediately
 * exposes the active TranslationDictionary, and synchronizes document.documentElement.lang.
 *
 * Use Cases:
 * 1. Wrapping the root App component so every screen updates immediately on header dropdown switch.
 * 2. Persisting Marathi ('mr') or English ('en') across page reloads without resetting ticket state.
 * 3. Supplying active `lang` to Gemini API calls and voice recognition language sync.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../config/appConfig.ts';
import { TRANSLATIONS, type TranslationDictionary } from '../i18n/translations.ts';
import type { UiLanguage } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Shape of the global LanguageContext value. */
export interface LanguageContextValue {
  lang: UiLanguage;
  setLang: (nextLang: UiLanguage) => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * Safely reads the persisted UI language from localStorage ('nagarsetu_lang').
 *
 * @returns Stored UiLanguage ('en' or 'mr'), defaulting to 'en'.
 */
function readStoredLanguage(): UiLanguage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.language);
    if (raw === 'mr' || raw === 'en') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted iframe contexts.
  }
  return 'en';
}

/**
 * Safely writes the active UI language to localStorage ('nagarsetu_lang').
 *
 * @param lang - Target UiLanguage ('en' or 'mr').
 */
function writeStoredLanguage(lang: UiLanguage): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.language, lang);
  } catch {
    // Ignore storage write errors in restricted iframe contexts.
  }
}

interface LanguageProviderProps {
  children: React.ReactNode;
}

/**
 * Top-level provider supplying English / मराठी translations and persisted language state.
 *
 * @param props - Children rendered inside the language provider.
 * @returns LanguageContext provider wrapping children.
 */
export const LanguageProvider: React.FC<LanguageProviderProps> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => readStoredLanguage());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  /**
   * Switches the active UI language, persists to 'nagarsetu_lang', and logs the change.
   *
   * @param nextLang - Next UiLanguage ('en' or 'mr').
   */
  const setLang = useCallback((nextLang: UiLanguage) => {
    const safeLang: UiLanguage = nextLang === 'mr' ? 'mr' : 'en';
    logFunctionCall('LanguageContext', 'setLang', { nextLang: safeLang });
    setLangState(safeLang);
    writeStoredLanguage(safeLang);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      t: TRANSLATIONS[lang],
    }),
    [lang, setLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

/**
 * Hook to access the active UI language, setter, and typed translation dictionary.
 *
 * @returns LanguageContextValue containing `{ lang, setLang, t }`.
 */
export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider.');
  }
  return context;
}
