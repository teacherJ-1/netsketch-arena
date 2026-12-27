import { HostNode } from './types';
import { bi } from '../i18n';

export function executeShowCommand(host: HostNode, subCmd: string): string[] {
  const sub = subCmd.toLowerCase();
  if (sub === 'bgp') {
    if (!host.bgpTable || host.bgpTable.length === 0) {
      return [
        bi(
          'BGP RIB is empty (enable BGP or trigger BGP convergence on a border router).',
          '当前节点 BGP 路由表为空（请在边界路由器启用 BGP 或触发 BGP 收敛）。'
        ),
      ];
    }
    const lines = [
      `BGP RIB for ${host.name} (AS ${host.asNumber ?? '-'}, RPKI=${host.rpkiEnabled ? 'ENFORCED' : 'OFF'}):`,
      'Prefix              NextHop          LocPrf RPKI     AS-Path',
    ];
    for (const b of host.bgpTable) {
      const flags = [b.hijacked ? 'HIJACK' : '', b.blackholed ? 'RTBH' : '', b.leaked ? 'LEAK' : '']
        .filter(Boolean)
        .join(',');
      lines.push(
        `${b.prefix.padEnd(20)}${b.nextHopIp.padEnd(17)}${String(b.localPref).padEnd(7)}${b.rpkiStatus.padEnd(9)}${b.asPath.join(' ')}${flags ? ` [${flags}]` : ''}`
      );
    }
    return lines;
  }
  if (sub === 'conntrack') {
    if (!host.conntrack || host.conntrack.length === 0) {
      return [
        bi(
          'Conntrack table is empty (active stateful sessions appear as traffic traverses this node).',
          '连接跟踪表 (Conntrack) 为空（流量经过该节点后自动建立状态表项）。'
        ),
      ];
    }
    return [
      'State        5-Tuple                                      NAT Mapped           Expires',
      ...host.conntrack.map((c) => {
        const natStr = c.natMapped ? `${c.natMapped.ip}:${c.natMapped.port}` : '-';
        return `${c.state.padEnd(13)}${c.fiveTuple.padEnd(45)}${natStr.padEnd(21)}tick ${c.expiresAtTick}`;
      }),
    ];
  }
  if (sub === 'interfaces' || sub === 'int') {
    const nics =
      host.interfaces && host.interfaces.length > 0
        ? host.interfaces
        : [
            {
              id: 'eth0',
              name: 'eth0',
              mac: host.mac,
              ip: host.ip,
              cidr: host.cidr,
              vlanId: host.vlanId,
              portMode: 'access' as const,
              mtu: 1500,
              capacityMbps: 1000,
              status: host.status === 'offline' ? ('DOWN' as const) : ('UP' as const),
            },
          ];
    return [
      'Iface   State Mode   IP / CIDR                         VLAN MTU  MAC',
      ...nics.map(
        (nic) =>
          `${nic.id.padEnd(8)}${(nic.status ?? 'UP').padEnd(6)}${nic.portMode.padEnd(7)}${`${nic.ip} (${nic.cidr})`.padEnd(33)} ${String(nic.vlanId).padEnd(5)}${String(nic.mtu).padEnd(5)}${nic.mac}`
      ),
    ];
  }
  if (sub === 'ospf') {
    if (!host.ospfLsdb || host.ospfLsdb.length === 0) {
      return [
        bi(
          'No OSPF LSDB on this node (trigger OSPF convergence in Labs or select a core router).',
          '当前节点暂无 OSPF LSDB（可在靶场面板触发 OSPF 收敛或选中核心路由器）。'
        ),
      ];
    }
    return [
      `OSPF Area ${host.ospfArea ?? 0} LSDB (${host.ospfLsdb.length} LSAs):`,
      ...host.ospfLsdb.map(
        (l) =>
          `  Router ${l.routerName} seq=${l.seqNum} nets=[${l.networks.join(', ')}] neighbors=${l.neighbors.length}`
      ),
    ];
  }
  if (sub === 'mac') {
    if (!host.macTable || host.macTable.length === 0) {
      return [
        bi(
          'Switch MAC (CAM) table is empty (learns automatically as frames traverse this switch).',
          '交换机 MAC(CAM) 表为空（发送报文流经该交换机后自动学习）。'
        ),
      ];
    }
    return [
      'VLAN  MAC Address         Learned Port/Peer',
      ...host.macTable.map((m) => `${String(m.vlanId).padEnd(6)}${m.mac.padEnd(20)}${m.peerName}`),
    ];
  }
  if (sub === 'nat') {
    if (!host.natTable || host.natTable.length === 0) {
      return [
        bi(
          'NAT/PAT translation table is empty (recorded on cross-subnet traffic via NAT router).',
          'NAT/PAT 地址转换表为空（跨子网经 NAT 路由器通信后自动记录）。'
        ),
      ];
    }
    return [
      'Proto Inside Local          Inside Global         Outside Dst',
      ...host.natTable.map(
        (n) =>
          `${n.protocol.padEnd(6)}${n.insideLocal.padEnd(22)}${n.insideGlobal.padEnd(22)}${n.outsideDst}`
      ),
    ];
  }
  return [
    bi(
      'Usage: show bgp | ospf | mac | nat | conntrack | interfaces',
      '用法: show bgp | ospf | mac | nat | conntrack | interfaces'
    ),
  ];
}
