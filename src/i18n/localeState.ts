import type { Locale } from './types';

let activeLocale: Locale = 'zh-CN';

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}
