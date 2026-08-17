/**
 * Mobile Localization — offline cache + i18n helpers (Phase 15.5)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';

const CACHE_PREFIX = '@adnazo/i18n/';
const DEFAULT_LOCALE = 'ar';
const RTL_LOCALES = new Set(['ar']);

export const SUPPORTED_LOCALES = ['ar', 'en', 'fr', 'es', 'de'];

const FALLBACK_STRINGS: Record<string, Record<string, string>> = {
  ar: {
    home: 'الرئيسية', search: 'بحث', cart: 'السلة', orders: 'الطلبات',
    promotions: 'العروض', campaigns: 'الحملات', revenue: 'الإيرادات', settings: 'الإعدادات'
  },
  en: {
    home: 'Home', search: 'Search', cart: 'Cart', orders: 'Orders',
    promotions: 'Promotions', campaigns: 'Campaigns', revenue: 'Revenue', settings: 'Settings'
  },
  fr: {
    home: 'Accueil', search: 'Recherche', cart: 'Panier', orders: 'Commandes',
    promotions: 'Promotions', campaigns: 'Campagnes', revenue: 'Revenus', settings: 'Paramètres'
  },
  es: {
    home: 'Inicio', search: 'Buscar', cart: 'Carrito', orders: 'Pedidos',
    promotions: 'Promociones', campaigns: 'Campañas', revenue: 'Ingresos', settings: 'Ajustes'
  },
  de: {
    home: 'Startseite', search: 'Suche', cart: 'Warenkorb', orders: 'Bestellungen',
    promotions: 'Aktionen', campaigns: 'Kampagnen', revenue: 'Umsatz', settings: 'Einstellungen'
  }
};

let currentLocale = DEFAULT_LOCALE;
let strings: Record<string, string> = { ...FALLBACK_STRINGS[DEFAULT_LOCALE] };

export function getLocale(): string {
  return currentLocale;
}

export function isRTL(locale = currentLocale): boolean {
  return RTL_LOCALES.has(locale);
}

export async function loadCachedTranslations(locale: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${locale}`);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return FALLBACK_STRINGS[locale] || FALLBACK_STRINGS.en;
}

export async function cacheTranslations(locale: string, data: Record<string, string>): Promise<void> {
  await AsyncStorage.setItem(`${CACHE_PREFIX}${locale}`, JSON.stringify(data));
}

export async function initLocalization(locale?: string, apiTranslations?: Record<string, string>): Promise<void> {
  const loc = locale && SUPPORTED_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE;
  currentLocale = loc;
  const cached = await loadCachedTranslations(loc);
  strings = { ...FALLBACK_STRINGS[loc], ...cached, ...(apiTranslations || {}) };
  if (apiTranslations) await cacheTranslations(loc, strings);
  const rtl = isRTL(loc);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
}

export async function switchLocale(locale: string, apiTranslations?: Record<string, string>): Promise<void> {
  await initLocalization(locale, apiTranslations);
}

export function t(key: string, params?: Record<string, string | number>): string {
  let value = strings[key] || FALLBACK_STRINGS.en[key] || key;
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      value = value.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
    });
  }
  return value;
}

export function formatLocalizedDate(iso: string, locale = currentLocale): string {
  try {
    return new Date(iso).toLocaleDateString(locale, {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  } catch {
    return iso;
  }
}

export function formatLocalizedCurrency(amount: number, currency = 'MAD', locale = currentLocale): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    const symbols: Record<string, string> = { MAD: 'د.م.', USD: '$', EUR: '€', GBP: '£', CAD: 'C$', AED: 'د.إ', SAR: '﷼' };
    return `${symbols[currency] || currency}${amount.toFixed(2)}`;
  }
}

export { FALLBACK_STRINGS };
