import type { CryptoResult } from './security';
import type { MediumType } from './topology';

export type AppProtocol =
  | 'ICMP'
  | 'ARP'
  | 'DNS'
  | 'DHCP'
  | 'HTTP'
  | 'HTTPS'
  | 'HTTP3'
  | 'QUIC'
  | 'GRPC'
  | 'WEBSOCKET'
  | 'DOH'
  | 'DOT'
  | 'SSH'
  | 'SMB'
  | 'LDAP'
  | 'KERBEROS'
  | 'RDP'
  | 'MQTT'
  | 'CoAP'
  | 'TCP'
  | 'UDP'
  | 'OSPF'
  | 'BGP'
  | 'VXLAN'
  | 'GRE'
  | 'VLESS'
  | 'TUIC'
  | 'MIERU'
  | 'HYSTERIA2'
  | 'TROJAN'
  | 'SHADOWSOCKS'
  | 'ANYTLS'
  | 'WIREGUARD'
  | 'AMNEZIAWG'
  | 'IPSEC'
  | 'CUSTOM';

export interface CustomWirePacket {
  l2?: { srcMac?: string; dstMac?: string; vlanId?: number };
  l3?: { spoofedSrcIp?: string; ttl?: number; dscp?: number };
  l4?: {
    srcPort: number;
    dstPort: number;
    tcpFlags?: ('SYN' | 'ACK' | 'FIN' | 'RST' | 'PSH' | 'URG')[];
    seq?: number;
    ack?: number;
    window?: number;
  };
  l7?: {
    kind: 'http' | 'dns' | 'bgp' | 'icmp' | 'raw';
    http?: {
      method: 'GET' | 'POST' | 'PUT' | 'DELETE';
      path: string;
      headers: Record<string, string>;
      body: string;
    };
    dns?: { qname: string; qtype: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX'; rd: boolean };
    rawHexOrText?: string;
  };
}

export type AttackKind =
  'none' | 'sniff' | 'arp_spoof' | 'mitm_tamper' | 'port_scan' | 'syn_flood' | 'replay' | 'rf_jam';

export type TcpState =
  'CLOSED' | 'SYN_SENT' | 'SYN_RECEIVED' | 'ESTABLISHED' | 'FIN_WAIT_1' | 'CLOSE_WAIT' | 'TIME_WAIT';

export interface TcpSession {
  id: string;
  srcId: string;
  dstId: string;
  srcName: string;
  dstName: string;
  srcPort: number;
  dstPort: number;
  state: TcpState;
  seq: number;
  ack: number;
  cwnd: number; // congestion window (MSS units)
  rwnd: number; // receive window (bytes)
  mss: number;
  segmentsTotal: number;
  segmentsAcked: number;
  retransmits: number;
  tlsState: 'NONE' | 'HANDSHAKING' | 'ESTABLISHED';
  updatedAt: number;
}

export interface SimPacket {
  id: string;
  timestamp: number;
  sourceId: string;
  targetId: string;
  srcIp: string;
  dstIp: string;
  srcMac: string;
  dstMac: string;
  srcPort: number;
  dstPort: number;
  medium: MediumType;
  protocol: AppProtocol;
  phaseLabel?: string; // e.g., TCP SYN, TLS ClientHello, RETRANSMIT, OSPF LSA, DHCP OFFER
  tcpFlags?: string;
  seqNum?: number;
  ackNum?: number;
  windowSize?: number;
  vlanTag?: number;
  natTranslatedIp?: string;
  rssiDbm?: number;
  plaintext: string;
  deliveredText: string;
  crypto: CryptoResult;
  pathNodeIds: string[];
  hopIndex: number;
  progress: number;
  status: 'in_flight' | 'delivered' | 'blocked' | 'dropped' | 'tamper_rejected';
  interceptedBy: string[];
  attackerReadable: boolean;
  tamperedBy?: string;
  blockedBy?: string;
  blockReason?: string;
  attackKind: AttackKind;
  isReply?: boolean;
  inReplyToId?: string;
  replayedFromId?: string;
  ttl: number;
  sizeBytes: number;
  wirePacket?: CustomWirePacket;
  pipelineTrace?: string[];
  extraLatencyMs?: number;
  customProtocolId?: string;
  sniHost?: string;
}

export interface BattleEvent {
  id: string;
  timestamp: number;
  side: 'red' | 'blue' | 'system';
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  detail: string;
  nodeId?: string;
}

export interface ScoreState {
  redScore: number;
  blueScore: number;
  packetsSent: number;
  packetsEncrypted: number;
  packetsIntercepted: number;
  plaintextLeaked: number;
  attacksBlocked: number;
  tamperCaught: number;
  tcpRetransmits: number;
  ospfConvergences: number;
  bgpUpdates: number;
  cdnHits: number;
  wallBlocks: number;
  rpkiBlocks: number;
}

export type PipelinePhase =
  | 'ingress'
  | 'l2_switch'
  | 'conntrack_acl'
  | 'routing_lpm'
  | 'nat_pat'
  | 'vpn_crypto'
  | 'app_service'
  | 'ips_span'
  | 'custom_script'
  | 'egress_queue';

export interface LinkLoadTelemetry {
  linkId: string;
  loadMbps: number;
  capacityMbps: number;
  utilization: number; // 0..N
  queueDropRate: number; // 0..1
  extraLatencyMs: number;
}
