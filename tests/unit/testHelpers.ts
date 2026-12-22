import { HostNode } from '../../src/engine/types';

export function makeNode(
  overrides: Partial<HostNode> & { id: string; name: string; type: HostNode['type']; ip: string }
): HostNode {
  return {
    os: 'Linux',
    team: 'blue',
    x: 0,
    y: 0,
    cidr: '192.168.10.0/24',
    gateway: '192.168.10.1',
    vlanId: 10,
    mac: '02:00:00:00:00:01',
    wirelessRadius: 0,
    defaultCrypto: 'none',
    sniffing: false,
    status: 'online',
    cpuLoad: 10,
    daiEnabled: false,
    idsEnabled: false,
    ipsAutoBlock: false,
    honeypot: false,
    keyFingerprint: 'fp-test-0001',
    logs: [],
    services: [],
    firewallRules: [],
    arpTable: [],
    macTable: [],
    natTable: [],
    routes: [],
    ...overrides,
  };
}
