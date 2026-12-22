import { DeviceType } from '../engine/types';
import { Locale } from './types';

export function parseLocaleParam(search?: string): Locale | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = (params.get('lang') || params.get('locale') || '').trim().toLowerCase();
    if (!raw) return null;
    if (raw === 'en' || raw.startsWith('en-')) return 'en-US';
    if (raw === 'zh' || raw.startsWith('zh-')) return 'zh-CN';
  } catch {
    return null;
  }
  return null;
}

export function parseThemeParam(search?: string): 'light' | 'dark' | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = (params.get('theme') || '').trim().toLowerCase();
    if (raw === 'dark') return 'dark';
    if (raw === 'light') return 'light';
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolves initial UI locale with strict precedence:
 * 1. Explicit URL query (`?lang=en` / `?lang=zh`) — allows direct links to open in a chosen language.
 * 2. Saved user choice in localStorage (persisted after clicking the language toggle).
 * 3. Default to English (`en-US`) on first visit so international users land directly in English.
 */
export function detectInitialLocale(opts: {
  search?: string;
  savedLocale?: string | null;
  navigatorLanguage?: string | null;
}): Locale {
  const fromUrl = parseLocaleParam(opts.search);
  if (fromUrl) return fromUrl;
  if (opts.savedLocale === 'en-US' || opts.savedLocale === 'zh-CN') return opts.savedLocale;
  return 'en-US';
}

export const EN_DEVICE_SHORT_LABELS: Record<DeviceType, string> = {
  pc: 'Host PC',
  server: 'Server',
  router: 'Router',
  switch: 'Switch',
  wifi_ap: 'Wi-Fi AP',
  cellular_5g: '5G gNodeB',
  iot_hub: 'IoT Node',
  red_attacker: 'Red Team',
  blue_firewall: 'Firewall IDS',
  load_balancer: 'L7 LB',
  cdn_edge: 'CDN Edge',
  dns_root: 'DNS Root',
  vpn_gateway: 'VPN GW',
};

export const EN_PRESET_TITLES: Record<string, string> = {
  'blank-sketch': 'Blank Internet Sandbox (Build from 0)',
  'global-isp-cloud': 'Global Multi-ISP & Cloud-Native Cluster',
  'global-anycast-ecmp-lab': 'Global Anycast 1.1.1.1 + ECMP + Session Hijack',
  'bgp-route-leak-rtbh': 'Classic Incident: BGP Route Leak + RTBH Scrubbing',
  'dmz-multinic-pki': 'Tri-Zone Multi-NIC Firewall + PKI Trust Chain',
  'enterprise-redblue': 'Enterprise Multi-Subnet Red vs Blue Arena',
  'ospf-stp-failover': 'OSPF Redundant Backbone + 802.1D STP',
  'iot-rf-walls': 'Multi-Protocol IoT + Physical RF Walls',
  'crypto-mitm-lab': 'Cryptography & GB/T SM2/SM4 MITM Lab',
};

export const EN_SUBNET_NAMES: Record<string, string> = {
  '总部私网 (AS65001)': 'HQ Private LAN (AS65001)',
  '运营商 BGP 骨干网 (AS65002)': 'Carrier BGP Backbone (AS65002)',
  '云原生集群 VPC (AS65003)': 'Cloud-Native VPC (AS65003)',
  '恶意自治系统 (AS65666)': 'Rogue Autonomous System (AS65666)',
  企业研发内网: 'Enterprise R&D LAN',
  核心服务器区: 'Core Server Zone',
  '边界 DMZ 区': 'Edge DMZ Zone',
  无线访客网: 'Wireless Guest LAN',
  物联网传感网: 'IoT Sensor Subnet',
  默认子网: 'Default Subnet',
};

export function getLocalizedDeviceShortLabel(type: DeviceType, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? EN_DEVICE_SHORT_LABELS[type] : fallbackZh;
}

export function getLocalizedPresetName(id: string, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? (EN_PRESET_TITLES[id] ?? fallbackZh) : fallbackZh;
}

export function getLocalizedSubnetName(name: string, locale: Locale): string {
  if (locale !== 'en-US') return name;
  return EN_SUBNET_NAMES[name] ?? name;
}
