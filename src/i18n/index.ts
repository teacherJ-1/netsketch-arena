import { useCallback } from 'react';
import { I18nMessages, Locale } from './types';
import { zhCN } from './zh-CN';
import { enUS } from './en-US';
import { getActiveLocale } from './localeState';
import { useUiStore } from '../store/uiStore';

export type { I18nMessages, Locale };

const DICTS: Record<Locale, I18nMessages> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export function getMessages(locale: Locale): I18nMessages {
  return DICTS[locale];
}

export function useLocale(): Locale {
  return useUiStore((s) => s.locale);
}

/** Zero-store-dependency bilingual helper safe for pure engine/worker layers. */
export function bi(en: string, zh: string): string {
  return getActiveLocale() === 'en-US' ? en : zh;
}

export function useBi(): (en: string, zh: string) => string {
  const locale = useUiStore((s) => s.locale);
  return useCallback((en: string, zh: string) => (locale === 'en-US' ? en : zh), [locale]);
}

export function useT(): I18nMessages {
  const locale = useUiStore((s) => s.locale);
  return DICTS[locale];
}
