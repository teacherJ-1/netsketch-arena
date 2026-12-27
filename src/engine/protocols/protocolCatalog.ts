import { AppProtocol, CryptoAlgorithm } from '../types';
import { CLASSIC_AND_MODERN_PROTOCOL_SPECS } from './classicProtocolSpecs';

export type ProtocolCategory = 'classic' | 'modern_web' | 'enterprise' | 'vpn_tunnel' | 'routing_overlay';

export interface ProtocolSpec {
  id: AppProtocol;
  label: string;
  category: ProtocolCategory;
  layer: 'L2' | 'L3' | 'L4' | 'L7' | 'TUNNEL';
  transport: 'TCP' | 'UDP' | 'RAW';
  defaultPort: number;
  defaultCrypto: CryptoAlgorithm;
  handshakeRtts: number;
  overheadBytes: number;
  zeroRtt: boolean;
  multiplexing: boolean;
  browserJa4Mimic: boolean;
  framedOuterHeader: boolean;
  activeProbeSafe: boolean;
  usesQuicUdp: boolean;
  wireguardMagicSig: boolean;
  typicalEntropy: number;
  summaryEn: string;
  summaryZh: string;
}

const VPN_PROTOCOL_SPECS: Record<
  'VLESS' | 'TUIC' | 'MIERU' | 'HYSTERIA2' | 'TROJAN' | 'SHADOWSOCKS' | 'ANYTLS' | 'WIREGUARD' | 'AMNEZIAWG' | 'IPSEC',
  ProtocolSpec
> = {
  VLESS: {
    id: 'VLESS', label: 'VLESS (XTLS-Reality)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 24, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.42,
    summaryEn: 'Stateless UUID proxy over XTLS-Reality: steals real TLS 1.3 SNI cert, immune to active probing & TLS-in-TLS detection.',
    summaryZh: 'XTLS-Reality 无状态代理协议：借用真实大厂 TLS 1.3 证书握手，免疫主动探测与 TLS-in-TLS 指纹识别。',
  },
  TUIC: {
    id: 'TUIC', label: 'TUIC v5 (QUIC 0-RTT)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'UDP', defaultPort: 443, defaultCrypto: 'tls13-chacha20',
    handshakeRtts: 0, overheadBytes: 38, zeroRtt: true, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: true, wireguardMagicSig: false, typicalEntropy: 7.51,
    summaryEn: 'QUIC-native 0-RTT multiplexed proxy with BBR congestion control and native UDP relay; vulnerable only to hard QUIC/UDP blocks.',
    summaryZh: '基于 QUIC 的 0-RTT 多路复用低延迟隧道，支持原生 UDP 转发与 BBR；主要畏惧运营商硬阻断 QUIC/UDP。',
  },
  MIERU: {
    id: 'MIERU', label: 'Mieru (Multiplexed AEAD)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 8443, defaultCrypto: 'x25519-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 42, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.18,
    summaryEn: 'High-stealth TCP/UDP multiplexed AEAD proxy with randomized length padding and anti-entropy printable framing.',
    summaryZh: '高隐蔽多路复用 AEAD 代理，内置随机长度填充与抗熵值伪装帧，专治全加密流量熵值识别。',
  },
  HYSTERIA2: {
    id: 'HYSTERIA2', label: 'Hysteria2 (QUIC Brutal)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'UDP', defaultPort: 443, defaultCrypto: 'tls13-chacha20',
    handshakeRtts: 0, overheadBytes: 48, zeroRtt: true, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: true, wireguardMagicSig: false, typicalEntropy: 7.58,
    summaryEn: 'Loss-tolerant QUIC tunnel with Brutal congestion control, HTTP/3 decoy masquerading, and Salamander obfuscation.',
    summaryZh: '抗高丢包 QUIC 隧道，支持 Brutal 拥塞控制、HTTP/3 真实站点伪装与 Salamander 混淆。',
  },
  TROJAN: {
    id: 'TROJAN', label: 'Trojan-Go (TLS Fallback)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 58, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.45,
    summaryEn: 'Mimics standard HTTPS/TLS 1.3 web traffic and transparently falls back to a genuine Nginx decoy on invalid probes.',
    summaryZh: '全伪装标准 HTTPS/TLS 1.3 流量，遇到防火墙主动探测自动回落至真实 Nginx 网站。',
  },
  SHADOWSOCKS: {
    id: 'SHADOWSOCKS', label: 'Shadowsocks-2022 (AEAD)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 8388, defaultCrypto: 'chacha20-poly1305',
    handshakeRtts: 0, overheadBytes: 32, zeroRtt: true, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: false, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.96,
    summaryEn: 'BLAKE3 PSK + AEAD headerless proxy; raw fully-encrypted entropy (>7.9) is detectable by GFW entropy DPI.',
    summaryZh: 'BLAKE3 预共享密钥 + AEAD 抗重放无特征代理；但裸奔全加密高熵值（>7.9）易被国家级熵值 DPI 拦截。',
  },
  ANYTLS: {
    id: 'ANYTLS', label: 'AnyTLS / NaiveProxy', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 44, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.36,
    summaryEn: 'Chrome-stack TLS padding + HTTP/2 CONNECT mimicry neutralizing TLS-in-TLS packet-length correlation.',
    summaryZh: '基于浏览器 TLS 栈的动态填充与 HTTP/2 CONNECT 伪装，对抗 TLS-in-TLS 包长相关性分析。',
  },
  WIREGUARD: {
    id: 'WIREGUARD', label: 'WireGuard (Noise_IKpsk2)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'UDP', defaultPort: 51820, defaultCrypto: 'wireguard-noise',
    handshakeRtts: 1, overheadBytes: 32, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: false, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: true, typicalEntropy: 7.92,
    summaryEn: 'Ultra-fast kernel L3 VPN (Curve25519 + ChaCha20-Poly1305); fixed 0x01/0x02 handshake headers can be fingerprinted by carrier DPI.',
    summaryZh: '内核态超高速三层 VPN（Noise_IKpsk2）；固定 0x01/0x02 握手魔数易被运营商 DPI 精准识别阻断。',
  },
  AMNEZIAWG: {
    id: 'AMNEZIAWG', label: 'AmneziaWG (Obfuscated WG)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'UDP', defaultPort: 51820, defaultCrypto: 'wireguard-noise',
    handshakeRtts: 1, overheadBytes: 64, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.32,
    summaryEn: 'WireGuard hardened with junk packets (Jc/Jmin/Jmax) and randomized header magic (S1/S2/H1-H4) to evade WireGuard DPI blocks.',
    summaryZh: 'WireGuard 混淆增强版，通过垃圾前导包与随机化魔数头（S1/S2/H1-H4）绕过 WireGuard 特征封锁。',
  },
  IPSEC: {
    id: 'IPSEC', label: 'IPsec / IKEv2 (ESP)', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'UDP', defaultPort: 4500, defaultCrypto: 'aes-256-gcm',
    handshakeRtts: 2, overheadBytes: 56, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.75,
    summaryEn: 'Enterprise site-to-site IPsec ESP tunnel over UDP/4500 NAT-T with AES-256-GCM.',
    summaryZh: '企业级站点到站点 IPsec IKEv2/ESP 隧道（UDP 4500 NAT-T + AES-256-GCM）。',
  },
};

export const PROTOCOL_CATALOG: Record<AppProtocol, ProtocolSpec> = {
  ...VPN_PROTOCOL_SPECS,
  ...CLASSIC_AND_MODERN_PROTOCOL_SPECS,
};

export const VPN_CIRCUMVENTION_PROTOCOLS: AppProtocol[] = [
  'VLESS', 'TUIC', 'MIERU', 'HYSTERIA2', 'TROJAN', 'SHADOWSOCKS', 'ANYTLS', 'WIREGUARD', 'AMNEZIAWG', 'IPSEC',
];

export const MODERN_INTERNET_PROTOCOLS: AppProtocol[] = [
  'HTTP3', 'QUIC', 'GRPC', 'WEBSOCKET', 'DOH', 'DOT', 'SMB', 'LDAP', 'KERBEROS', 'RDP', 'VXLAN', 'GRE',
];
