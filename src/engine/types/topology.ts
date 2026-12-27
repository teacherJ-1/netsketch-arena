import type {
  CryptoAlgorithm,
  CustomIdsRule,
  DpiFirewallConfig,
  FirewallRule,
  HostServiceConfig,
  HostSessionEntry,
  TlsCertificate,
} from './security';
import type {
  ArpEntry,
  BgpPeerConfig,
  BgpRouteEntry,
  ConntrackEntry,
  DnatRule,
  MacTableEntry,
  NatEntry,
  OspfLsaEntry,
  OverlayTunnel,
  RouteEntry,
  ServicePort,
} from './routing';

export type DeviceType =
  | 'pc'
  | 'server'
  | 'router'
  | 'switch'
  | 'wifi_ap'
  | 'cellular_5g'
  | 'iot_hub'
  | 'red_attacker'
  | 'blue_firewall'
  | 'load_balancer'
  | 'cdn_edge'
  | 'dns_root'
  | 'vpn_gateway';

export type TeamSide = 'neutral' | 'blue' | 'red';

export type MediumType =
  'ethernet' | 'fiber_wan' | 'wifi_6' | 'bluetooth_ble' | 'cellular_5g' | 'zigbee' | 'lorawan';

export type WallMaterial = 'glass' | 'brick' | 'concrete' | 'metal_shield';

export interface RfWall {
  id: string;
  name: string;
  material: WallMaterial;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  attenuationDb: number;
}

export interface NetworkInterface {
  id: string; // e.g. 'eth0' | 'eth1' | 'wan0' | 'dmz0' | 'wg0'
  name: string;
  mac: string;
  ip: string;
  cidr: string;
  ipv6?: string;
  ipv6Cidr?: string;
  vlanId: number;
  ospfArea?: number;
  portMode: 'access' | 'trunk';
  allowedVlans?: number[];
  inboundAclIds?: string[];
  outboundAclIds?: string[];
  mtu: number;
  capacityMbps?: number;
  status?: 'UP' | 'DOWN';
}

export interface SubnetZone {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  id: string;
  name: string;
  cidr: string;
  ipv6Cidr?: string;
  gateway: string;
  vlanId: number;
  color: string;
  description: string;
  collapsed?: boolean;
  asNumber?: number;
}

export interface HostNode {
  subnetId?: string;
  id: string;
  name: string;
  type: DeviceType;
  os: string;
  team: TeamSide;
  x: number;
  y: number;
  ip: string;
  cidr: string;
  ipv6?: string;
  ipv6Cidr?: string;
  gateway: string;
  mac: string;
  vlanId: number;
  wirelessMedium?: MediumType;
  wirelessRadius: number;
  wifiChannel?: number;
  status: 'online' | 'under_attack' | 'compromised' | 'quarantined' | 'offline';
  cpuLoad: number;
  services: ServicePort[];
  firewallRules: FirewallRule[];
  arpTable: ArpEntry[];
  routes: RouteEntry[];
  // Enterprise L2/L3 extensions
  bridgePriority?: number;
  stpDisabled?: boolean;
  macTable?: MacTableEntry[];
  natEnabled?: boolean;
  natPublicIp?: string;
  natTable?: NatEntry[];
  dnatRules?: DnatRule[];
  overlayTunnels?: OverlayTunnel[];
  ospfEnabled?: boolean;
  ospfArea?: number;
  ospfStubArea?: boolean;
  ospfLsdb?: OspfLsaEntry[];
  anycastIp?: string;
  dnsRecords?: { domain: string; ip: string }[];
  // BGP Autonomous System & Cloud-Native extensions ()
  asNumber?: number;
  asName?: string;
  bgpEnabled?: boolean;
  bgpRouteReflector?: boolean;
  rpkiEnabled?: boolean;
  bgpTable?: BgpRouteEntry[];
  bgpPeers?: BgpPeerConfig[];
  // Multi-NIC, Stateful Conntrack, PKI, SPAN Mirror & Custom Extension bindings
  interfaces?: NetworkInterface[];
  conntrack?: ConntrackEntry[];
  synCookieEnabled?: boolean;
  synRateLimitMbps?: number;
  tlsCert?: TlsCertificate;
  trustedCaIds?: string[];
  spanMirrorToNodeId?: string;
  customDeviceTypeId?: string;
  customStageIds?: string[];
  customIdsRules?: CustomIdsRule[];
  serviceConfig?: HostServiceConfig;
  sessionTable?: HostSessionEntry[];
  microScript?: string;
  scriptState?: Record<string, string | number | boolean>;
  lbAlgorithm?: 'round_robin' | 'least_load';
  lbPoolNodeIds?: string[];
  lbCursor?: number;
  cdnCachedKeys?: string[];
  dnsTier?: 'root' | 'tld' | 'authoritative';
  dnssecEnabled?: boolean;
  /** Carrier / National-Grade Stateful DPI & GFW inspection engine configuration */
  dpiConfig?: DpiFirewallConfig;
  /** Marks a node belonging to an imported cryptographically sealed Blue Challenge (config hidden until Master Key unlock) */
  sealedBlue?: boolean;
  /** Marks an active Red Team post-exploitation foothold/pivot on this compromised host */
  redPivotActive?: boolean;
  dnsPoisoned?: boolean;
  vpnPeerNodeId?: string;
  vpnCipher?: CryptoAlgorithm;
  // Security flags
  daiEnabled: boolean;
  idsEnabled: boolean;
  ipsAutoBlock: boolean;
  honeypot: boolean;
  sniffing: boolean;
  jammingActive?: boolean;
  defaultCrypto: CryptoAlgorithm;
  keyFingerprint: string;
  logs: string[];
}

export interface NetworkLink {
  id: string;
  sourceId: string;
  targetId: string;
  medium: MediumType;
  bandwidthMbps: number;
  latencyMs: number;
  lossRate: number;
  linkSecurity: CryptoAlgorithm;
  active: boolean;
  jammed: boolean;
  autoWireless?: boolean;
  // Enterprise L2/L3/RF extensions
  portMode?: 'access' | 'trunk';
  vlanId?: number;
  allowedVlans?: number[];
  sourceIfId?: string;
  targetIfId?: string;
  sourceIfName?: string;
  targetIfName?: string;
  stpState?: 'forwarding' | 'blocking';
  ospfCost?: number;
  rssiDbm?: number;
  wallLossDb?: number;
  channelConflict?: boolean;
  // Real-time congestion telemetry (pushed at 10Hz from Web Worker)
  capacityMbps?: number;
  currentLoadMbps?: number;
  queueDropRate?: number;
  queueDepth?: number;
}
