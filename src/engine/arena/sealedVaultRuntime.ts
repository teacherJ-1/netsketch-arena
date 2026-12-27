import { HostNode, RfWall } from '../types';
import { openBlackBoxEvalCapsule, SealedChallengePackage } from './sealedChallenge';

function cloneDeep<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

/**
 * Module-private closure isolating decrypted Blue defense evaluation rules from React UI & Zustand stores.
 */
let activePackage: SealedChallengePackage | null = null;
let hiddenNodesById = new Map<string, HostNode>();
let hiddenWalls: RfWall[] = [];

export function loadSealedChallengeIntoRuntime(pkg: SealedChallengePackage): boolean {
  const cap = openBlackBoxEvalCapsule(pkg);
  if (!cap) return false;
  activePackage = pkg;
  hiddenNodesById = new Map(cap.nodes.map((n) => [n.id, cloneDeep(n)]));
  hiddenWalls = cloneDeep(cap.walls);
  return true;
}

export function clearSealedChallengeRuntime(): void {
  activePackage = null;
  hiddenNodesById = new Map();
  hiddenWalls = [];
}

export function getActiveSealedChallenge(): SealedChallengePackage | null {
  return activePackage;
}

export function isSealedChallengeActive(): boolean {
  return activePackage !== null;
}

/**
 * Resolves a node for ephemeral packet-pipeline / pentest evaluation ONLY.
 * Deep-clones all restored rules, routes, services, DPI/service configs, and micro-scripts.
 */
export function resolveSealedNodeForEval(node: HostNode): HostNode {
  if (!node.sealedBlue) return node;
  const hidden = hiddenNodesById.get(node.id);
  if (!hidden) return node;
  return {
    ...node,
    routes: cloneDeep(hidden.routes),
    bgpTable: hidden.bgpTable ? cloneDeep(hidden.bgpTable) : undefined,
    bgpPeers: hidden.bgpPeers ? cloneDeep(hidden.bgpPeers) : undefined,
    dnatRules: hidden.dnatRules ? cloneDeep(hidden.dnatRules) : undefined,
    overlayTunnels: hidden.overlayTunnels ? cloneDeep(hidden.overlayTunnels) : undefined,
    dnsRecords: hidden.dnsRecords ? cloneDeep(hidden.dnsRecords) : undefined,
    tlsCert: hidden.tlsCert ? cloneDeep(hidden.tlsCert) : undefined,
    trustedCaIds: hidden.trustedCaIds ? [...hidden.trustedCaIds] : undefined,
    lbPoolNodeIds: hidden.lbPoolNodeIds ? [...hidden.lbPoolNodeIds] : undefined,
    vpnPeerNodeId: hidden.vpnPeerNodeId,
    services: cloneDeep(hidden.services),
    firewallRules: cloneDeep(hidden.firewallRules),
    customIdsRules: hidden.customIdsRules ? cloneDeep(hidden.customIdsRules) : [],
    dpiConfig: hidden.dpiConfig ? cloneDeep(hidden.dpiConfig) : undefined,
    serviceConfig: hidden.serviceConfig ? cloneDeep(hidden.serviceConfig) : undefined,
    microScript: hidden.microScript,
    scriptState: hidden.scriptState ? { ...hidden.scriptState } : undefined,
    honeypot: hidden.honeypot,
    idsEnabled: hidden.idsEnabled,
    ipsAutoBlock: hidden.ipsAutoBlock,
    daiEnabled: hidden.daiEnabled,
    synCookieEnabled: hidden.synCookieEnabled,
    rpkiEnabled: hidden.rpkiEnabled,
  };
}

export function getSealedHiddenWallsForEval(): RfWall[] {
  return hiddenWalls;
}
