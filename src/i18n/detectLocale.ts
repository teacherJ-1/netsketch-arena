import { DeviceType, WallMaterial } from '../engine/types';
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
  'enterprise-arena': 'Enterprise Multi-Subnet Red vs Blue Arena',
  'enterprise-redblue': 'Enterprise Multi-Subnet Red vs Blue Arena',
  'ospf-stp-backbone': 'OSPF Redundant Backbone + 802.1D STP',
  'ospf-stp-failover': 'OSPF Redundant Backbone + 802.1D STP',
  'all-protocol-iot': 'Multi-Protocol IoT + Physical RF Walls',
  'iot-rf-walls': 'Multi-Protocol IoT + Physical RF Walls',
  'crypto-mitm-lab': 'Cryptography & GB/T SM2/SM4 MITM Lab',
};

export const EN_PRESET_SUBTITLES: Record<string, string> = {
  'blank-sketch': 'Build custom LANs, subnets, and RF walls from scratch',
  'global-isp-cloud': 'Multi-AS BGP-4 + RPKI + Site-to-Site WireGuard + CDN + L7 LB',
  'global-anycast-ecmp-lab': '1.1.1.1 Global Anycast · 5-Tuple ECMP · OSPF Stub · Cookie Session Hijack',
  'bgp-route-leak-rtbh': 'Gao-Rexford Route Leak · Link Congestion Heatmap · RTBH 65535:666 · Chaos Assertions',
  'dmz-multinic-pki': 'LAN / DMZ / WAN Multi-NIC Stateful Firewall · SYN Cookie · TLS Cert Chain & CRL',
  'enterprise-arena': 'Dual-Subnet OSPF+NAT · Firewall IDS · ARP MITM Drill',
  'ospf-stp-backbone': 'L3 Dynamic OSPF Convergence · L2 STP Root Bridge · NAT Gateway',
  'all-protocol-iot': 'Zigbee + BLE + Wi-Fi 7 + 5G NR + LoRaWAN + RF Wall Attenuation',
  'crypto-mitm-lab': 'Alice <-> Eve (MITM) <-> Bob · 15 International & SM Ciphers Side-by-Side',
};

export const EN_PRESET_DESCRIPTIONS: Record<string, string> = {
  'blank-sketch': 'A clean sketchbook grid canvas to place devices, carve CIDR subnets, draw RF walls, and run drills.',
  'global-isp-cloud':
    'End-to-end carrier backbone with BGP-4 inter-AS routing, RPKI anti-hijack, WireGuard VPN tunnel, CDN edge caching, and L7 load balancing.',
  'global-anycast-ecmp-lab':
    'Switch to AS Macro view to drill into sub-canvases. Features dual 1.1.1.1 Anycast PoPs, 800 Mbps ECMP balancing, and a full Cookie session hijack lab.',
  'bgp-route-leak-rtbh':
    'Reproduces a real-world ISP route leak: AS65300 disables Valley-Free policy causing congestion tail drops; enable anti-leak or trigger RTBH 65535:666 scrubbing.',
  'dmz-multinic-pki':
    'Tri-zone firewall with eth0/eth1/wan0 NICs and stateful Conntrack, plus a DMZ payment gateway protected by PKI certificate pinning and CRL drills.',
  'enterprise-arena':
    'Includes 192.168.10.0/24 Office LAN and 10.0.20.0/24 Core Server Zone with full TCP/TLS handshakes, NAT translation, and Red vs Blue drills.',
  'ospf-stp-backbone':
    'Left switches automatically elect an STP root bridge to block loops; jam the primary fiber link on the right to watch OSPF reconverge onto the backup path.',
  'all-protocol-iot':
    'Experience physical RF attenuation: draw a concrete or Faraday metal wall to block the Red Fox sniffer rig while keeping encrypted IoT telemetry flowing.',
  'crypto-mitm-lab':
    'Compare AES-256-GCM, ChaCha20-Poly1305, TLS 1.3, RSA-2048, Ed25519, and SM2/SM3/SM4 live with tamper detection and anti-replay verification.',
};

export const EN_SUBNET_NAMES: Record<string, string> = {
  '总部私网 (AS65001)': 'HQ Private LAN (AS65001)',
  '运营商 BGP 骨干网 (AS65002)': 'Carrier BGP Backbone (AS65002)',
  '云原生集群 VPC (AS65003)': 'Cloud-Native VPC (AS65003)',
  '恶意自治系统 (AS65666)': 'Rogue Autonomous System (AS65666)',
  'Tier-1 骨干网 A (AS65100)': 'Tier-1 Backbone A (AS65100)',
  'Tier-1 骨干网 B (AS65200)': 'Tier-1 Backbone B (AS65200)',
  '双线客户网 · 路由泄漏源 (AS65300)': 'Dual-Homed Customer · Leak Source (AS65300)',
  '云核心业务区 (AS65400)': 'Cloud Core Services (AS65400)',
  '北美接入网 (AS65010)': 'North America Access (AS65010)',
  '双活 ECMP 骨干区 (OSPF Area 0)': 'Active-Active ECMP Backbone (OSPF Area 0)',
  '美西 Anycast PoP (AS65031)': 'US-West Anycast PoP (AS65031)',
  '欧洲 Anycast PoP (AS65032)': 'Europe Anycast PoP (AS65032)',
  '企业内网 Trust (eth0)': 'Corporate LAN Trust (eth0)',
  '隔离停火区 DMZ (eth1)': 'Isolated DMZ Zone (eth1)',
  '公网 Untrust (wan0)': 'Public WAN Untrust (wan0)',
  '办公终端子网 (VLAN 10)': 'Office Endpoints LAN (VLAN 10)',
  '核心服务器区 (VLAN 20)': 'Core Server Zone (VLAN 20)',
  'A 区接入网 (STP 冗余环)': 'Zone A Access (STP Redundant Ring)',
  'OSPF 骨干容灾区 (Area 0)': 'OSPF Failover Backbone (Area 0)',
  '数据中心服务区 (VLAN 40)': 'Data Center Services (VLAN 40)',
  '智能传感网 (Zigbee / BLE)': 'IoT Sensor Network (Zigbee / BLE)',
  '5G 蜂窝与云端回传网': '5G Cellular & Cloud Backhaul',
  密码学攻防实验网: 'Cryptography & MITM Lab LAN',
  默认局域网: 'Default LAN',
  企业研发内网: 'Enterprise R&D LAN',
  核心服务器区: 'Core Server Zone',
  '边界 DMZ 区': 'Edge DMZ Zone',
  无线访客网: 'Wireless Guest LAN',
  物联网传感网: 'IoT Sensor Subnet',
  默认子网: 'Default Subnet',
  '云原生集群 VPC': 'Cloud-Native VPC',
  清洗中心骨干: 'Scrubbing Center Backbone',
  '清洗中心骨干 AS': 'Scrubbing Center AS',
};

export const EN_WALL_NAMES: Record<string, string> = {
  办公玻璃隔断: 'Glass Wall',
  玻璃隔断: 'Glass Wall',
  砖墙隔墙: 'Brick Wall',
  钢筋混凝土墙: 'Concrete',
  法拉第金属屏蔽墙: 'Faraday',
};

export const EN_WALL_CATALOG: Record<WallMaterial, { label: string; desc: string }> = {
  glass: {
    label: 'Glass Partition (-4 dB)',
    desc: 'Office glass partition with light Wi-Fi / 5G signal attenuation.',
  },
  brick: {
    label: 'Brick Wall (-12 dB)',
    desc: 'Interior brick wall that lowers wireless throughput and raises packet loss.',
  },
  concrete: {
    label: 'Reinforced Concrete (-22 dB)',
    desc: 'Load-bearing concrete wall that heavily attenuates 2.4/5 GHz and Zigbee.',
  },
  metal_shield: {
    label: 'Faraday Metal Shield (-45 dB)',
    desc: 'Electromagnetic shield barrier that blocks external Red Team RF sniffing.',
  },
};

export const EN_PREFAB_NAMES: Record<string, { name: string; desc: string }> = {
  'builtin-cloud-vpc-cluster': {
    name: '☁️ Cloud-Native HA VPC (VPN + L7 LB + 2 Web Pods)',
    desc: 'Instantiate a self-contained AS with private /24 VPC ready to attach to any ISP backbone.',
  },
  'builtin-scrubbing-center': {
    name: '🛡️ ISP DDoS Scrubbing Center (BGP RTBH + SYN Cookie)',
    desc: 'Deploy an ISP edge scrubbing node with RTBH 65535:666 blackhole recognition and SYN Cookies.',
  },
};

export function getLocalizedDeviceShortLabel(type: DeviceType, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? EN_DEVICE_SHORT_LABELS[type] : fallbackZh;
}

export function getLocalizedPresetName(id: string, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? (EN_PRESET_TITLES[id] ?? fallbackZh) : fallbackZh;
}

export function getLocalizedPresetSubtitle(id: string, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? (EN_PRESET_SUBTITLES[id] ?? fallbackZh) : fallbackZh;
}

export function getLocalizedPresetDescription(id: string, fallbackZh: string, locale: Locale): string {
  return locale === 'en-US' ? (EN_PRESET_DESCRIPTIONS[id] ?? fallbackZh) : fallbackZh;
}

export function getLocalizedSubnetName(name: string, locale: Locale): string {
  if (locale !== 'en-US') return name;
  return EN_SUBNET_NAMES[name] ?? name;
}

export function getLocalizedWallName(name: string, material: WallMaterial, locale: Locale): string {
  if (locale !== 'en-US') return name;
  if (EN_WALL_NAMES[name]) return EN_WALL_NAMES[name];
  if (/[\u4e00-\u9fff]/.test(name)) {
    return material === 'glass'
      ? 'Glass'
      : material === 'brick'
        ? 'Brick'
        : material === 'concrete'
          ? 'Concrete'
          : 'Faraday';
  }
  return name;
}

export function getLocalizedWallOption(
  material: WallMaterial,
  fallback: { label: string; desc: string },
  locale: Locale
): { label: string; desc: string } {
  return locale === 'en-US' ? EN_WALL_CATALOG[material] : fallback;
}

export function getLocalizedPrefab(
  id: string,
  fallback: { name: string; desc: string },
  locale: Locale
): { name: string; desc: string } {
  if (locale !== 'en-US') return fallback;
  return EN_PREFAB_NAMES[id] ?? fallback;
}
