import type { CryptoAlgorithm } from './security';

export interface RouteEntry {
  destinationCidr: string;
  nextHop: string;
  interfaceName: string;
  metric: number;
  proto?: 'C' | 'S' | 'O' | 'O IA' | 'B'; // Connected, Static, OSPF Intra/Inter-Area, BGP
}

export interface ArpEntry {
  ip: string;
  mac: string;
  type: 'dynamic' | 'static' | 'poisoned';
  updatedAt: number;
  expiresAt?: number;
}

export interface MacTableEntry {
  mac: string;
  peerNodeId: string;
  peerName: string;
  vlanId: number;
  learnedAt: number;
}

export interface NatEntry {
  id: string;
  kind?: 'SNAT' | 'DNAT';
  insideLocal: string;
  insideGlobal: string;
  outsideDst: string;
  protocol: string;
  createdAt: number;
}

export interface DnatRule {
  id: string;
  externalPort: number;
  internalIp: string;
  internalPort: number;
  protocol: 'TCP' | 'UDP' | 'ANY';
  enabled: boolean;
  comment?: string;
}

export interface OverlayTunnel {
  id: string;
  type: 'vxlan' | 'mpls';
  peerNodeId: string;
  vniOrLabel: number;
  localVtepIp: string;
  remoteVtepIp: string;
  active: boolean;
}

export interface OspfLsaEntry {
  routerId: string;
  routerName: string;
  networks: string[];
  neighbors: { id: string; name: string; cost: number }[];
  seqNum: number;
  updatedAt: number;
}

export interface StpSummary {
  rootBridgeId: string | null;
  rootBridgeName: string;
  blockedLinkIds: string[];
  loopDetected: boolean;
  broadcastStorm?: boolean;
  stormNodeIds?: string[];
}

export interface ServicePort {
  port: number;
  protocol: 'TCP' | 'UDP';
  service: string;
  state: 'OPEN' | 'FILTERED' | 'CLOSED';
  banner?: string;
}

export type BgpRelationship = 'customer' | 'peer' | 'provider';

export interface BgpPeerConfig {
  peerNodeId: string;
  peerAs: number;
  relationship: BgpRelationship;
  enforceValleyFree: boolean;
  importLocalPref?: number;
  exportAsPathPrepend?: number;
  exportMed?: number;
  isRouteReflectorClient?: boolean;
  routeMapAllowPrefixes?: string[];
  routeMapDenyPrefixes?: string[];
  acceptRtbhCommunity?: boolean;
  deniedPrefixes?: string[];
}

export interface BgpRouteEntry {
  prefix: string;
  originAs: number;
  asPath: number[];
  nextHopIp: string;
  nextHopNodeId: string;
  localPref: number;
  med?: number;
  learnedVia?: 'eBGP' | 'iBGP';
  originatorId?: string;
  clusterList?: string[];
  rpkiStatus: 'VALID' | 'INVALID' | 'UNKNOWN';
  hijacked?: boolean;
  communities?: string[];
  blackholed?: boolean;
  learnedFromRelationship?: BgpRelationship;
  leaked?: boolean;
}

export interface ConntrackEntry {
  fiveTuple: string; // srcIp:srcPort->dstIp:dstPort/proto
  state: 'SYN_SENT' | 'ESTABLISHED' | 'FIN_WAIT';
  expiresAtTick: number;
  natMapped?: { ip: string; port: number };
}

export interface RoaEntry {
  prefix: string;
  originAs: number;
  maxLength?: number;
}

export interface BgpHijackEvent {
  attackerId: string;
  attackerAs: number;
  hijackedPrefix: string;
  subPrefix?: string; // True RFC 4271 Sub-prefix hijack (/25 inside /24)!
  active: boolean;
}

export interface VpnTunnel {
  id: string;
  peerAId: string;
  peerBId: string;
  cipher: CryptoAlgorithm;
  active: boolean;
}
