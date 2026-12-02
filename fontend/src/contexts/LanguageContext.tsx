import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import type { Locale } from 'antd/es/locale';
import viVN from 'antd/locale/vi_VN';
import enUS from 'antd/locale/en_US';
import jaJP from 'antd/locale/ja_JP';
import { dictionaries, LANGUAGE_OPTIONS, type AppLanguage, type TranslationKey } from '../i18n';

interface LanguageContextType {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  tr: (viText: string, enText: string, jaText: string) => string;
  antdLocale: Locale;
  dateLocale: string;
}

const STORAGE_KEY = 'app_language';

const ANTD_LOCALES: Record<AppLanguage, Locale> = {
  vi: viVN,
  en: enUS,
  ja: jaJP,
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function getInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'vi' || saved === 'en' || saved === 'ja') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'vi';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(getInitialLanguage);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      let text = dictionaries[lang]?.[key] ?? dictionaries.vi[key] ?? key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
        });
      }
      return text;
    },
    [lang]
  );

  const tr = useCallback(
    (viText: string, enText: string, jaText: string): string => {
      if (lang === 'en') return enText;
      if (lang === 'ja') return jaText;
      return viText;
    },
    [lang]
  );

  const dateLocale = useMemo(
    () => LANGUAGE_OPTIONS.find((o) => o.code === lang)?.dateLocale || 'vi-VN',
    [lang]
  );

  const value = useMemo<LanguageContextType>(
    () => ({
      lang,
      setLang,
      t,
      tr,
      antdLocale: ANTD_LOCALES[lang],
      dateLocale,
    }),
    [lang, setLang, t, tr, dateLocale]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextType => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
};
