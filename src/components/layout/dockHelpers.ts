import { allocateNextIp, isIpInCidr } from '../../engine/subnet';
import { HostNode, SubnetZone } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { bi } from '../../i18n';

export function updateSubnetWithMemberSync(id: string, patch: Partial<SubnetZone>): void {
  const topo = useTopologyStore.getState();
  const prevSub = topo.subnets.find((s) => s.id === id);
  if (!prevSub) return;
  const nextSub: SubnetZone = { ...prevSub, ...patch };
  topo.pushHistory();
  topo.setSubnets((p) => p.map((s) => (s.id === id ? nextSub : s)));

  const cidrChanged = patch.cidr !== undefined && patch.cidr !== prevSub.cidr;
  const gatewayChanged = patch.gateway !== undefined && patch.gateway !== prevSub.gateway;
  const vlanChanged = patch.vlanId !== undefined && patch.vlanId !== prevSub.vlanId;
  const asChanged = 'asNumber' in patch && patch.asNumber !== prevSub.asNumber;

  if (cidrChanged || gatewayChanged || vlanChanged || asChanged) {
    const usedIps = topo.nodes.filter((n) => n.cidr !== prevSub.cidr).map((n) => n.ip);
    topo.setNodes((p) =>
      p.map((n) => {
        if (n.cidr !== prevSub.cidr) return n;
        let nextIp = n.ip;
        if (cidrChanged && !isIpInCidr(n.ip, nextSub.cidr)) {
          nextIp = allocateNextIp(nextSub.cidr, usedIps);
        }
        usedIps.push(nextIp);
        const nextRoutes = n.routes.map((r) => {
          if (cidrChanged && r.proto === 'C' && r.destinationCidr === prevSub.cidr) {
            return { ...r, destinationCidr: nextSub.cidr };
          }
          if (gatewayChanged && r.destinationCidr === '0.0.0.0/0' && r.nextHop === prevSub.gateway) {
            return { ...r, nextHop: nextSub.gateway };
          }
          return r;
        });
        return {
          ...n,
          ip: nextIp,
          cidr: nextSub.cidr,
          gateway: gatewayChanged ? nextSub.gateway : n.gateway,
          vlanId: vlanChanged ? nextSub.vlanId : n.vlanId,
          asNumber: asChanged ? nextSub.asNumber : n.asNumber,
          interfaces: n.interfaces?.map((nic, idx) =>
            idx === 0 ? { ...nic, ip: nextIp, cidr: nextSub.cidr, vlanId: nextSub.vlanId } : nic
          ),
          routes: nextRoutes,
        };
      })
    );
  }
  topo.markDirty();
}

export function assignHostToSubnetWithNicSync(hostId: string, sub: SubnetZone): void {
  const topo = useTopologyStore.getState();
  const session = useSessionStore.getState();
  topo.pushHistory();
  const newIp = allocateNextIp(
    sub.cidr,
    topo.nodes.filter((n) => n.id !== hostId).map((n) => n.ip)
  );
  topo.setNodes((p) =>
    p.map((n: HostNode) =>
      n.id === hostId
        ? {
            ...n,
            ip: newIp,
            cidr: sub.cidr,
            gateway: sub.gateway,
            vlanId: sub.vlanId,
            asNumber: sub.asNumber,
            interfaces: n.interfaces?.map((nic, idx) =>
              idx === 0 ? { ...nic, ip: newIp, cidr: sub.cidr, vlanId: sub.vlanId } : nic
            ),
            routes: [
              { destinationCidr: sub.cidr, nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
              { destinationCidr: '0.0.0.0/0', nextHop: sub.gateway, interfaceName: 'eth0', metric: 10, proto: 'S' },
            ],
          }
        : n
    )
  );
  topo.markDirty();
  session.pushEvent(
    'system',
    'info',
    bi('DHCP Subnet Reassignment', 'DHCP 重分配子网'),
    bi(`Node assigned to ${sub.cidr} (${newIp})`, `节点已划入 ${sub.cidr} (${newIp})`),
    hostId
  );
}
