import { HostNode, RouteEntry } from '../types';
import { sameSubnet } from '../subnet';
import { isIpv6InCidr } from '../ipv6';

/**
 * Merges static/OSPF routes, active multi-NIC connected subnets, and BGP RIB entries
 * (including RTBH 65535:666 null0-rtbh) into a unified L3 forwarding table.
 */
export function buildUnifiedL3Routes(node: HostNode): RouteEntry[] {
  const routes: RouteEntry[] = [...node.routes];
  for (const nic of node.interfaces ?? []) {
    if (
      nic.status !== 'DOWN' &&
      nic.cidr &&
      nic.ip !== node.ip &&
      !routes.some((r) => r.proto === 'C' && r.destinationCidr === nic.cidr)
    ) {
      routes.push({
        destinationCidr: nic.cidr,
        nextHop: '0.0.0.0',
        interfaceName: nic.id,
        metric: 0,
        proto: 'C',
      });
    }
  }
  if (node.bgpTable) {
    for (const b of node.bgpTable) {
      if (b.hijacked && b.nextHopNodeId === node.id) continue;
      const isIbgp = b.asPath.length <= 1 && b.nextHopNodeId !== node.id && !b.blackholed;
      routes.push({
        destinationCidr: b.prefix,
        nextHop: b.blackholed ? '0.0.0.0' : b.nextHopIp,
        interfaceName: b.blackholed ? 'null0-rtbh' : isIbgp ? 'ibgp0' : 'bgp0',
        metric: b.asPath.length,
        proto: 'B',
      });
    }
  }
  return routes;
}

export function shareAnyActiveSubnet(a: HostNode, b: HostNode): boolean {
  const isV6 = a.ip.includes(':') || b.ip.includes(':');
  if (isV6) {
    return isIpv6InCidr(a.ip, a.cidr) && isIpv6InCidr(b.ip, a.cidr);
  }
  if (sameSubnet(a.ip, a.cidr, b.ip)) return true;
  const aNics = (a.interfaces ?? []).filter((nic) => nic.status !== 'DOWN' && nic.cidr);
  const bIps = [
    b.ip,
    ...(b.interfaces ?? []).filter((nic) => nic.status !== 'DOWN').map((nic) => nic.ip),
  ];
  return aNics.some((nic) => bIps.some((ip) => sameSubnet(nic.ip, nic.cidr, ip)));
}
