import { I18nMessages, Locale } from './types';
import { zhCN } from './zh-CN';
import { enUS } from './en-US';
import { useUiStore } from '../store/uiStore';

export type { I18nMessages, Locale };

const DICTS: Record<Locale, I18nMessages> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export function getMessages(locale: Locale): I18nMessages {
  return DICTS[locale];
}

export function useT(): I18nMessages {
  const locale = useUiStore((s) => s.locale);
  return DICTS[locale];
}
