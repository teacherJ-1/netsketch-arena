import { DeviceType, HostNode } from '../engine/types';
import { DEVICE_CATALOG } from '../engine/catalog';
import { allocateNextIp, generateMac } from '../engine/subnet';
import { ensureNodeInterfaces } from '../engine/migrations';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { bi } from '../i18n';
import { getLocalizedDeviceShortLabel } from '../i18n/detectLocale';

export function buildDeviceNode(dtype: DeviceType, x: number, y: number, teamOverride?: HostNode['team']): HostNode {
  const topo = useTopologyStore.getState();
  const ui = useUiStore.getState();
  const meta = DEVICE_CATALOG[dtype];
  const subnet = topo.subnets.find((s) => s.id === ui.activeSubnetId) || topo.subnets[0];
  const cidr = subnet?.cidr || '192.168.10.0/24';
  const gw = subnet?.gateway || '192.168.10.1';
  // Avoid spawning a new node directly on top of an existing node.
  let spawnX = x;
  let spawnY = y;
  for (let attempt = 0; attempt < 24; attempt++) {
    const overlaps = topo.nodes.some((n) => Math.hypot(n.x - spawnX, n.y - spawnY) < 58);
    if (!overlaps) break;
    spawnX = x + ((attempt + 1) % 4) * 68;
    spawnY = y + Math.floor((attempt + 1) / 4) * 64;
  }
  const ip = allocateNextIp(
    cidr,
    topo.nodes.map((n) => n.ip)
  );
  const id = `${dtype}-${Date.now()}-${Math.floor(Math.random() * 100)}`;
  const idx = topo.nodes.filter((n) => n.type === dtype).length + 1;
  return ensureNodeInterfaces({
    id,
    name: `${getLocalizedDeviceShortLabel(dtype, meta.shortLabel, ui.locale).replace(/\s+/g, '')}-${idx}`,
    type: dtype,
    os: meta.defaultOs,
    team: teamOverride ?? meta.defaultTeam,
    x: spawnX,
    y: spawnY,
    ip,
    cidr,
    gateway: gw,
    mac: generateMac(id),
    vlanId: subnet?.vlanId || 1,
    asNumber: subnet?.asNumber,
    bgpEnabled: Boolean(subnet?.asNumber && (dtype === 'router' || dtype === 'vpn_gateway')),
    wirelessMedium: meta.defaultMedium,
    wirelessRadius: meta.defaultRadius,
    wifiChannel: dtype === 'wifi_ap' ? 6 : dtype === 'iot_hub' ? 15 : undefined,
    status: 'online',
    cpuLoad: 12,
    services: meta.defaultServices.map((s) => ({ ...s })),
    firewallRules: [],
    arpTable: [],
    routes: [
      { destinationCidr: cidr, nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
      { destinationCidr: '0.0.0.0/0', nextHop: gw, interfaceName: 'eth0', metric: 10, proto: 'S' },
    ],
    bridgePriority: dtype === 'switch' ? 32768 : undefined,
    macTable: dtype === 'switch' ? [] : undefined,
    natEnabled: dtype === 'router',
    natPublicIp: dtype === 'router' ? '203.0.113.50' : undefined,
    natTable: dtype === 'router' ? [] : undefined,
    ospfEnabled: dtype === 'router' || dtype === 'blue_firewall',
    ospfArea: 0,
    ospfLsdb: [],
    lbAlgorithm: dtype === 'load_balancer' ? 'round_robin' : undefined,
    lbCursor: dtype === 'load_balancer' ? 0 : undefined,
    cdnCachedKeys: dtype === 'cdn_edge' ? [] : undefined,
    dnssecEnabled: dtype === 'dns_root' ? true : undefined,
    vpnCipher: dtype === 'vpn_gateway' ? 'wireguard-noise' : undefined,
    daiEnabled: false,
    idsEnabled: dtype === 'blue_firewall',
    ipsAutoBlock: false,
    honeypot: false,
    sniffing: dtype === 'red_attacker',
    defaultCrypto:
      dtype === 'wifi_ap'
        ? 'wpa3-sae'
        : dtype === 'cellular_5g'
          ? '5g-nea2'
          : dtype === 'iot_hub'
            ? 'zigbee-ccm'
            : 'none',
    keyFingerprint: generateMac(`fp-${id}`).replace(/:/g, '').slice(0, 12),
    logs: [`[BOOT] ${meta.label} joined ${cidr} as ${ip}`],
  });
}

export function addDeviceNode(dtype: DeviceType, x: number, y: number) {
  const topo = useTopologyStore.getState();
  const ui = useUiStore.getState();
  const session = useSessionStore.getState();
  topo.pushHistory();
  const newNode = buildDeviceNode(dtype, x, y);
  topo.setNodes((prev) => [...prev, newNode]);
  ui.setSelectedNodeId(newNode.id);
  ui.setSelectedNodeIds([newNode.id]);
  ui.setTool('select');
  topo.markDirty();
  session.pushEvent(
    'system',
    'info',
    bi(`Added device: ${newNode.name}`, `新增设备：${newNode.name}`),
    bi(`Assigned IP ${newNode.ip} (${newNode.cidr})`, `已自动分配 IP ${newNode.ip} (${newNode.cidr})`),
    newNode.id
  );
}
