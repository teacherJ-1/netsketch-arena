import { AppProtocol } from '../types';
import type { ProtocolSpec } from './protocolCatalog';

export const CLASSIC_AND_MODERN_PROTOCOL_SPECS: Record<
  Exclude<
    AppProtocol,
    'VLESS' | 'TUIC' | 'MIERU' | 'HYSTERIA2' | 'TROJAN' | 'SHADOWSOCKS' | 'ANYTLS' | 'WIREGUARD' | 'AMNEZIAWG' | 'IPSEC'
  >,
  ProtocolSpec
> = {
  HTTP3: {
    id: 'HTTP3', label: 'HTTP/3 (QUIC)', category: 'modern_web', layer: 'L7', transport: 'UDP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 0, overheadBytes: 34, zeroRtt: true, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: true, wireguardMagicSig: false, typicalEntropy: 7.4,
    summaryEn: 'RFC 9114 HTTP/3 over QUIC with 0-RTT resumption and independent multiplexed streams.',
    summaryZh: 'RFC 9114 HTTP/3 over QUIC，支持 0-RTT 建连与无队头阻塞多路复用。',
  },
  QUIC: {
    id: 'QUIC', label: 'QUIC v1 (RFC 9000)', category: 'modern_web', layer: 'L4', transport: 'UDP', defaultPort: 443, defaultCrypto: 'tls13-chacha20',
    handshakeRtts: 1, overheadBytes: 30, zeroRtt: true, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: true, wireguardMagicSig: false, typicalEntropy: 7.45,
    summaryEn: 'Encrypted UDP transport with built-in TLS 1.3 and connection migration across Wi-Fi/5G.',
    summaryZh: '内置 TLS 1.3 的加密 UDP 传输层，支持连接迁移。',
  },
  GRPC: {
    id: 'GRPC', label: 'gRPC (HTTP/2 Protobuf)', category: 'modern_web', layer: 'L7', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 28, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.3,
    summaryEn: 'Cloud-native bidirectional HTTP/2 RPC over TLS 1.3; widely used as CDN-friendly proxy transport.',
    summaryZh: '云原生 HTTP/2 双向 RPC，广泛用于微服务网格及过 CDN 隧道传输。',
  },
  WEBSOCKET: {
    id: 'WEBSOCKET', label: 'WebSocket (WSS)', category: 'modern_web', layer: 'L7', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 18, zeroRtt: false, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.25,
    summaryEn: 'Full-duplex TCP stream upgraded from HTTP/HTTPS; traverses enterprise proxies and CDNs.',
    summaryZh: '基于 HTTP 升级的全双工长连接，可穿透企业 HTTP 代理与 CDN。',
  },
  DOH: {
    id: 'DOH', label: 'DoH (DNS-over-HTTPS)', category: 'modern_web', layer: 'L7', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 60, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.3,
    summaryEn: 'RFC 8484 encrypted DNS inside HTTPS; defeats on-path plaintext UDP/53 DNS poisoning.',
    summaryZh: 'RFC 8484 加密 DNS 解析，彻底抵御路径上的明文 UDP/53 DNS 污染劫持。',
  },
  DOT: {
    id: 'DOT', label: 'DoT (DNS-over-TLS)', category: 'modern_web', layer: 'L7', transport: 'TCP', defaultPort: 853, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 40, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.35,
    summaryEn: 'RFC 7858 dedicated TLS 1.3 DNS on port 853.',
    summaryZh: 'RFC 7858 专用 853 端口加密 DNS。',
  },
  SMB: {
    id: 'SMB', label: 'SMB v3 (445/TCP)', category: 'enterprise', layer: 'L7', transport: 'TCP', defaultPort: 445, defaultCrypto: 'aes-256-gcm',
    handshakeRtts: 2, overheadBytes: 64, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.8,
    summaryEn: 'Enterprise file sharing & lateral movement vector (Pass-the-Hash / PsExec).',
    summaryZh: '企业文件共享与内网横向移动高频协议（445）。',
  },
  LDAP: {
    id: 'LDAP', label: 'LDAP / LDAPS (389/636)', category: 'enterprise', layer: 'L7', transport: 'TCP', defaultPort: 636, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 36, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.5,
    summaryEn: 'Active Directory identity lookup & enumeration target.',
    summaryZh: 'Active Directory 域目录查询与内网身份枚举核心协议。',
  },
  KERBEROS: {
    id: 'KERBEROS', label: 'Kerberos v5 (88/TCP)', category: 'enterprise', layer: 'L7', transport: 'TCP', defaultPort: 88, defaultCrypto: 'aes-256-gcm',
    handshakeRtts: 2, overheadBytes: 80, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 6.9,
    summaryEn: 'Enterprise domain SSO ticket authentication (TGT/TGS).',
    summaryZh: '企业域控票据认证协议（88），Kerberoasting 与黄金票据目标。',
  },
  RDP: {
    id: 'RDP', label: 'RDP (3389/TCP)', category: 'enterprise', layer: 'L7', transport: 'TCP', defaultPort: 3389, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 2, overheadBytes: 52, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.1,
    summaryEn: 'Remote Desktop administration protocol.',
    summaryZh: '远程桌面管理协议（3389）。',
  },
  HTTPS: {
    id: 'HTTPS', label: 'HTTPS (TLS 1.3)', category: 'classic', layer: 'L7', transport: 'TCP', defaultPort: 443, defaultCrypto: 'tls13-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 32, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.38,
    summaryEn: 'Standard encrypted HTTP over TLS 1.3.', summaryZh: '标准 TLS 1.3 加密 Web 通信。',
  },
  HTTP: {
    id: 'HTTP', label: 'HTTP/1.1 (Plaintext)', category: 'classic', layer: 'L7', transport: 'TCP', defaultPort: 80, defaultCrypto: 'none',
    handshakeRtts: 1, overheadBytes: 16, zeroRtt: false, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 4.9,
    summaryEn: 'Unencrypted HTTP; visible to MITM, WAF, and DPI.', summaryZh: '明文 HTTP，对 MITM、WAF 与 DPI 完全透明。',
  },
  DNS: {
    id: 'DNS', label: 'DNS (UDP/53)', category: 'classic', layer: 'L7', transport: 'UDP', defaultPort: 53, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 12, zeroRtt: true, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 4.8,
    summaryEn: 'Plaintext UDP/53 DNS; vulnerable to on-path poisoning or usable for DNS tunneling.',
    summaryZh: '明文 UDP/53 DNS；易被路径污染，也可用于 DNS 隐蔽隧道。',
  },
  SSH: {
    id: 'SSH', label: 'SSH v2 (22/TCP)', category: 'classic', layer: 'L7', transport: 'TCP', defaultPort: 22, defaultCrypto: 'chacha20-poly1305',
    handshakeRtts: 2, overheadBytes: 36, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.65,
    summaryEn: 'Encrypted remote shell & SOCKS5 dynamic port forwarding.', summaryZh: '加密远程终端及动态 SOCKS5 隧道转发。',
  },
  ICMP: {
    id: 'ICMP', label: 'ICMP (Ping / Tunnel)', category: 'classic', layer: 'L3', transport: 'RAW', defaultPort: 0, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 8, zeroRtt: true, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 4.2,
    summaryEn: 'L3 reachability diagnostics and covert ICMP echo tunneling.', summaryZh: '三层连通性探测与隐蔽 ICMP 回显隧道。',
  },
  TCP: {
    id: 'TCP', label: 'Raw TCP Stream', category: 'classic', layer: 'L4', transport: 'TCP', defaultPort: 8080, defaultCrypto: 'none',
    handshakeRtts: 1, overheadBytes: 20, zeroRtt: false, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: false, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.5,
    summaryEn: 'Generic TCP socket stream.', summaryZh: '通用原始 TCP 字节流。',
  },
  UDP: {
    id: 'UDP', label: 'Raw UDP Datagram', category: 'classic', layer: 'L4', transport: 'UDP', defaultPort: 9000, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 8, zeroRtt: true, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: false, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.5,
    summaryEn: 'Connectionless UDP datagram.', summaryZh: '无连接原始 UDP 数据报。',
  },
  ARP: {
    id: 'ARP', label: 'ARP (L2 Resolution)', category: 'classic', layer: 'L2', transport: 'RAW', defaultPort: 0, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 28, zeroRtt: true, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 3.1,
    summaryEn: 'L2 IPv4-to-MAC address resolution.', summaryZh: '二层 IPv4 到 MAC 地址解析。',
  },
  DHCP: {
    id: 'DHCP', label: 'DHCP (DORA)', category: 'classic', layer: 'L7', transport: 'UDP', defaultPort: 67, defaultCrypto: 'none',
    handshakeRtts: 2, overheadBytes: 240, zeroRtt: false, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 3.9,
    summaryEn: 'Dynamic IPv4 lease assignment.', summaryZh: '动态 IPv4 租约分配协议。',
  },
  MQTT: {
    id: 'MQTT', label: 'MQTT (IoT PubSub)', category: 'classic', layer: 'L7', transport: 'TCP', defaultPort: 1883, defaultCrypto: 'aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 14, zeroRtt: false, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.4,
    summaryEn: 'Lightweight IoT telemetry pub/sub broker protocol.', summaryZh: '轻量级物联网发布/订阅遥测协议。',
  },
  CoAP: {
    id: 'CoAP', label: 'CoAP (UDP IoT)', category: 'classic', layer: 'L7', transport: 'UDP', defaultPort: 5683, defaultCrypto: 'zigbee-ccm',
    handshakeRtts: 0, overheadBytes: 10, zeroRtt: true, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.2,
    summaryEn: 'Constrained RESTful UDP IoT protocol.', summaryZh: '受限物联网 UDP REST 协议。',
  },
  OSPF: {
    id: 'OSPF', label: 'OSPFv2 (IGP)', category: 'routing_overlay', layer: 'L3', transport: 'RAW', defaultPort: 0, defaultCrypto: 'none',
    handshakeRtts: 1, overheadBytes: 24, zeroRtt: false, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 4.5,
    summaryEn: 'Intra-AS Link-State routing protocol (SPF).', summaryZh: '自治系统内部链路状态路由协议。',
  },
  BGP: {
    id: 'BGP', label: 'BGP-4 (Inter-AS)', category: 'routing_overlay', layer: 'L7', transport: 'TCP', defaultPort: 179, defaultCrypto: 'none',
    handshakeRtts: 1, overheadBytes: 19, zeroRtt: false, multiplexing: false, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 4.6,
    summaryEn: 'Internet backbone Autonomous System path-vector routing.', summaryZh: '互联网骨干自治系统边界路由协议。',
  },
  VXLAN: {
    id: 'VXLAN', label: 'VXLAN (L2-over-UDP)', category: 'routing_overlay', layer: 'TUNNEL', transport: 'UDP', defaultPort: 4789, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 50, zeroRtt: true, multiplexing: true, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.8,
    summaryEn: 'Cloud data-center VPC L2-over-L3 overlay encapsulation (RFC 7348).', summaryZh: '云数据中心 VPC 虚拟二层覆盖封装隧道。',
  },
  GRE: {
    id: 'GRE', label: 'GRE (IP Proto 47)', category: 'routing_overlay', layer: 'TUNNEL', transport: 'RAW', defaultPort: 0, defaultCrypto: 'none',
    handshakeRtts: 0, overheadBytes: 24, zeroRtt: true, multiplexing: false, browserJa4Mimic: false, framedOuterHeader: true, activeProbeSafe: false, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 5.5,
    summaryEn: 'Generic Routing Encapsulation point-to-point L3 tunnel.', summaryZh: '通用三层路由封装隧道（IP 协议 47）。',
  },
  CUSTOM: {
    id: 'CUSTOM', label: 'Custom User Protocol', category: 'vpn_tunnel', layer: 'TUNNEL', transport: 'TCP', defaultPort: 443, defaultCrypto: 'x25519-aes-256-gcm',
    handshakeRtts: 1, overheadBytes: 32, zeroRtt: false, multiplexing: true, browserJa4Mimic: true, framedOuterHeader: true, activeProbeSafe: true, usesQuicUdp: false, wireguardMagicSig: false, typicalEntropy: 7.3,
    summaryEn: 'User-defined custom protocol designed in Protocol Forge.', summaryZh: '用户在协议工坊中完全自定义的专属协议。',
  },
};
