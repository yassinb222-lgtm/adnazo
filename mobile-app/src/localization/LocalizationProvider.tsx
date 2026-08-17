import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  initLocalization, switchLocale, t as translate, getLocale, isRTL,
  formatLocalizedDate, formatLocalizedCurrency, SUPPORTED_LOCALES
} from './index';

interface LocalizationContextValue {
  locale: string;
  rtl: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
  switchLanguage: (locale: string, apiTranslations?: Record<string, string>) => Promise<void>;
  formatDate: (iso: string) => string;
  formatCurrency: (amount: number, currency?: string) => string;
  supportedLocales: string[];
}

const LocalizationContext = createContext<LocalizationContextValue | null>(null);

interface Props {
  children: ReactNode;
  initialLocale?: string;
  apiTranslations?: Record<string, string>;
}

export function LocalizationProvider({ children, initialLocale, apiTranslations }: Props) {
  const [locale, setLocale] = useState(initialLocale || 'ar');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initLocalization(initialLocale, apiTranslations).then(() => {
      setLocale(getLocale());
      setReady(true);
    });
  }, [initialLocale, apiTranslations]);

  const switchLanguage = async (newLocale: string, translations?: Record<string, string>) => {
    await switchLocale(newLocale, translations);
    setLocale(getLocale());
  };

  if (!ready) return null;

  return (
    <LocalizationContext.Provider value={{
      locale,
      rtl: isRTL(locale),
      t: translate,
      switchLanguage,
      formatDate: formatLocalizedDate,
      formatCurrency: formatLocalizedCurrency,
      supportedLocales: SUPPORTED_LOCALES
    }}>
      {children}
    </LocalizationContext.Provider>
  );
}

export function useLocalization(): LocalizationContextValue {
  const ctx = useContext(LocalizationContext);
  if (!ctx) throw new Error('useLocalization must be used within LocalizationProvider');
  return ctx;
}
