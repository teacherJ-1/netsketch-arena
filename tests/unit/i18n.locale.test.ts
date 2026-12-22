import { describe, expect, it } from 'vitest';
import {
  detectInitialLocale,
  getLocalizedDeviceShortLabel,
  getLocalizedPresetName,
  parseLocaleParam,
  parseThemeParam,
} from '../../src/i18n/detectLocale';

describe('i18n locale & theme auto-detection', () => {
  it('prioritizes explicit URL query parameter (?lang=en / ?lang=zh) over saved preference and browser language', () => {
    expect(parseLocaleParam('?lang=en')).toBe('en-US');
    expect(parseLocaleParam('?lang=en-GB')).toBe('en-US');
    expect(parseLocaleParam('?locale=zh-CN')).toBe('zh-CN');
    expect(parseLocaleParam('?lang=fr')).toBeNull();

    expect(
      detectInitialLocale({
        search: '?lang=en',
        savedLocale: 'zh-CN',
        navigatorLanguage: 'zh-CN',
      })
    ).toBe('en-US');

    expect(
      detectInitialLocale({
        search: '?lang=zh',
        savedLocale: 'en-US',
        navigatorLanguage: 'en-US',
      })
    ).toBe('zh-CN');
  });

  it('falls back to saved localStorage choice before browser navigator.language', () => {
    expect(
      detectInitialLocale({
        search: '',
        savedLocale: 'zh-CN',
        navigatorLanguage: 'en-US',
      })
    ).toBe('zh-CN');

    expect(
      detectInitialLocale({
        search: '',
        savedLocale: 'en-US',
        navigatorLanguage: 'zh-CN',
      })
    ).toBe('en-US');
  });

  it('defaults to English (en-US) on first visit regardless of browser language', () => {
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: 'en-US' })).toBe('en-US');
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: 'fr-FR' })).toBe('en-US');
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: 'ja-JP' })).toBe('en-US');
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: 'zh-CN' })).toBe('en-US');
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: 'zh-TW' })).toBe('en-US');
    expect(detectInitialLocale({ search: '', savedLocale: null, navigatorLanguage: null })).toBe('en-US');
  });

  it('parses theme query override (?theme=dark / ?theme=light) and localizes preset/device labels', () => {
    expect(parseThemeParam('?lang=en&theme=dark')).toBe('dark');
    expect(parseThemeParam('?theme=light')).toBe('light');
    expect(parseThemeParam('?theme=sepia')).toBeNull();

    expect(getLocalizedDeviceShortLabel('router', '路由器', 'en-US')).toBe('Router');
    expect(getLocalizedDeviceShortLabel('router', '路由器', 'zh-CN')).toBe('路由器');
    expect(getLocalizedPresetName('global-isp-cloud', '全球多 ISP', 'en-US')).toBe(
      'Global Multi-ISP & Cloud-Native Cluster'
    );
  });
});
