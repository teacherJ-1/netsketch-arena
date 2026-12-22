import { CryptoAlgorithm, MediumType, WallMaterial } from '../types';

export interface WallMeta {
  material: WallMaterial;
  label: string;
  attenuationDb: number;
  color: string;
  strokeWidth: number;
  dash: string;
  desc: string;
}

export const WALL_CATALOG: Record<WallMaterial, WallMeta> = {
  glass: {
    material: 'glass',
    label: '玻璃隔断 (-4 dB)',
    attenuationDb: 4,
    color: '#38BDF8',
    strokeWidth: 5,
    dash: '8,3',
    desc: '办公玻璃隔断，对 Wi-Fi/5G 信号轻微衰减。',
  },
  brick: {
    material: 'brick',
    label: '砖墙隔墙 (-12 dB)',
    attenuationDb: 12,
    color: '#C26A3B',
    strokeWidth: 7,
    dash: '',
    desc: '常规室内砖墙，显著降低无线速率并提升丢包率。',
  },
  concrete: {
    material: 'concrete',
    label: '钢筋混凝土墙 (-22 dB)',
    attenuationDb: 22,
    color: '#64748B',
    strokeWidth: 9,
    dash: '',
    desc: '承重剪力墙，大幅阻挡 2.4G/5GHz 与 Zigbee 无线穿透。',
  },
  metal_shield: {
    material: 'metal_shield',
    label: '法拉第金属屏蔽墙 (-45 dB)',
    attenuationDb: 45,
    color: '#1E293B',
    strokeWidth: 10,
    dash: '4,2',
    desc: '物理电磁屏蔽屏障，可直接阻断外部红队无线窃听与 RF 渗透。',
  },
};

export interface MediumMeta {
  type: MediumType;
  label: string;
  standard: string;
  wireless: boolean;
  freqGhz: number;
  bandwidthMbps: number;
  latencyMs: number;
  lossRate: number;
  rangePx: number;
  defaultSecurity: CryptoAlgorithm;
  color: string;
  dash: string;
  notes: string;
}

export const MEDIUM_CATALOG: Record<MediumType, MediumMeta> = {
  ethernet: {
    type: 'ethernet',
    label: '以太网 (Ethernet)',
    standard: 'IEEE 802.3ab / 1000BASE-T',
    wireless: false,
    freqGhz: 0,
    bandwidthMbps: 1000,
    latencyMs: 1.2,
    lossRate: 0.001,
    rangePx: 0,
    defaultSecurity: 'none',
    color: '#2B3A55',
    dash: '',
    notes: '高速低延迟有线局域网链路，默认链路层明文，支持 802.1Q VLAN 与 STP 防环。',
  },
  fiber_wan: {
    type: 'fiber_wan',
    label: '光纤骨干 (Fiber WAN)',
    standard: '10GBASE-LR / Optical',
    wireless: false,
    freqGhz: 0,
    bandwidthMbps: 10000,
    latencyMs: 5.5,
    lossRate: 0.0005,
    rangePx: 0,
    defaultSecurity: 'wireguard-noise',
    color: '#1D4ED8',
    dash: '10,4',
    notes: '跨区域骨干网高速光纤链路，支持 OSPF 低开销优先路由与 WireGuard 隧道。',
  },
  wifi_6: {
    type: 'wifi_6',
    label: 'Wi-Fi 6 / 7',
    standard: 'IEEE 802.11ax / 802.11be',
    wireless: true,
    freqGhz: 5.0,
    bandwidthMbps: 1200,
    latencyMs: 4.0,
    lossRate: 0.015,
    rangePx: 235,
    defaultSecurity: 'wpa3-sae',
    color: '#1E9E89',
    dash: '6,5',
    notes: '主流无线局域网标准；受墙体 RSSI 衰减与同频信道干扰影响。',
  },
  bluetooth_ble: {
    type: 'bluetooth_ble',
    label: '蓝牙 5.3 / BLE',
    standard: 'IEEE 802.15.1 / BT Core 5.3',
    wireless: true,
    freqGhz: 2.4,
    bandwidthMbps: 2,
    latencyMs: 12,
    lossRate: 0.02,
    rangePx: 150,
    defaultSecurity: 'ble-sc',
    color: '#3B82F6',
    dash: '3,4',
    notes: '2.4GHz 近距离低功耗无线通信，支持 LE Secure Connections (ECDH + AES-CCM)。',
  },
  cellular_5g: {
    type: 'cellular_5g',
    label: '5G 蜂窝网络 (NR)',
    standard: '3GPP Release 17 5G NR',
    wireless: true,
    freqGhz: 3.5,
    bandwidthMbps: 500,
    latencyMs: 16,
    lossRate: 0.01,
    rangePx: 345,
    defaultSecurity: '5g-nea2',
    color: '#7B52AB',
    dash: '8,4,2,4',
    notes: '广覆盖移动通信，穿透能力优于 5GHz Wi-Fi，空口采用 5G-AKA 与 NEA2/NIA2 保护。',
  },
  zigbee: {
    type: 'zigbee',
    label: 'Zigbee 3.0 Mesh',
    standard: 'IEEE 802.15.4 / Zigbee 3.0',
    wireless: true,
    freqGhz: 2.4,
    bandwidthMbps: 0.25,
    latencyMs: 24,
    lossRate: 0.025,
    rangePx: 180,
    defaultSecurity: 'zigbee-ccm',
    color: '#D97706',
    dash: '2,5',
    notes: '2.4GHz 智能家居低功耗网状协议，与 2.4G Wi-Fi 同频时易产生信道冲突。',
  },
  lorawan: {
    type: 'lorawan',
    label: 'LoRaWAN 远距物联网',
    standard: 'LoRaWAN 1.0.4 Sub-GHz',
    wireless: true,
    freqGhz: 0.868,
    bandwidthMbps: 0.05,
    latencyMs: 58,
    lossRate: 0.03,
    rangePx: 415,
    defaultSecurity: 'aes-128-cbc-hmac',
    color: '#0D9488',
    dash: '12,6',
    notes: 'Sub-GHz 超远距低功耗传输，穿墙绕射能力强，双层 AES-128 加密。',
  },
};
