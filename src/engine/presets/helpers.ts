import { HostNode, NetworkLink } from '../types';
import { DEVICE_CATALOG, MEDIUM_CATALOG } from '../catalog';
import { generateMac } from '../subnet';

export function makeNode(
  partial: Partial<HostNode> & Pick<HostNode, 'id' | 'name' | 'type' | 'x' | 'y' | 'ip' | 'cidr' | 'gateway'>
): HostNode {
  const meta = DEVICE_CATALOG[partial.type];
  return {
    os: meta.defaultOs,
    team: meta.defaultTeam,
    mac: generateMac(partial.id),
    vlanId: 10,
    wirelessMedium: meta.defaultMedium,
    wirelessRadius: meta.defaultRadius,
    wifiChannel: partial.type === 'wifi_ap' ? 6 : partial.type === 'iot_hub' ? 15 : undefined,
    status: 'online',
    cpuLoad: 8 + Math.floor((partial.x + partial.y) % 14),
    services: meta.defaultServices.map((s) => ({ ...s })),
    firewallRules: [],
    arpTable: [],
    routes: [
      { destinationCidr: partial.cidr, nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
      {
        destinationCidr: '0.0.0.0/0',
        nextHop: partial.gateway,
        interfaceName: 'eth0',
        metric: 10,
        proto: 'S',
      },
    ],
    bridgePriority: partial.type === 'switch' ? 32768 : undefined,
    macTable: partial.type === 'switch' ? [] : undefined,
    natEnabled: partial.type === 'router',
    natPublicIp: partial.type === 'router' ? '203.0.113.10' : undefined,
    natTable: partial.type === 'router' ? [] : undefined,
    ospfEnabled: partial.type === 'router' || partial.type === 'blue_firewall',
    ospfArea: 0,
    ospfLsdb: [],
    dnsRecords:
      partial.type === 'server' || partial.type === 'dns_root'
        ? [
            { domain: 'api.corp.internal', ip: '10.0.20.10' },
            { domain: 'vault.corp.internal', ip: '10.0.20.20' },
            { domain: 'cloud.iot.local', ip: '172.16.88.10' },
            { domain: 'app.globalcloud.com', ip: '100.64.30.10' },
          ]
        : undefined,
    lbAlgorithm: partial.type === 'load_balancer' ? 'round_robin' : undefined,
    lbCursor: partial.type === 'load_balancer' ? 0 : undefined,
    cdnCachedKeys: partial.type === 'cdn_edge' ? [] : undefined,
    dnsTier: partial.type === 'dns_root' ? 'root' : undefined,
    dnssecEnabled: partial.type === 'dns_root' ? true : undefined,
    vpnCipher: partial.type === 'vpn_gateway' ? 'wireguard-noise' : undefined,
    daiEnabled: false,
    idsEnabled: partial.type === 'blue_firewall',
    ipsAutoBlock: false,
    honeypot: false,
    sniffing: partial.type === 'red_attacker',
    defaultCrypto:
      partial.type === 'wifi_ap'
        ? 'wpa3-sae'
        : partial.type === 'cellular_5g'
          ? '5g-nea2'
          : partial.type === 'iot_hub'
            ? 'zigbee-ccm'
            : 'none',
    keyFingerprint: generateMac(`fp-${partial.id}`).replace(/:/g, '').slice(0, 12),
    logs: [`[BOOT] ${partial.name} (${meta.defaultOs}) online @ ${partial.ip}`],
    ...partial,
  };
}

export function makeLink(
  id: string,
  sourceId: string,
  targetId: string,
  medium: NetworkLink['medium'],
  linkSecurity?: NetworkLink['linkSecurity'],
  extra?: Partial<NetworkLink>
): NetworkLink {
  const meta = MEDIUM_CATALOG[medium];
  return {
    id,
    sourceId,
    targetId,
    medium,
    bandwidthMbps: meta.bandwidthMbps,
    latencyMs: meta.latencyMs,
    lossRate: meta.lossRate,
    linkSecurity: linkSecurity ?? meta.defaultSecurity,
    active: true,
    jammed: false,
    portMode: 'access',
    ospfCost: Math.max(1, Math.min(65535, Math.round(100000 / Math.max(1, meta.bandwidthMbps)))),
    ...extra,
  };
}
