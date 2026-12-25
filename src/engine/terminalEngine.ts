import { AppProtocol, CryptoAlgorithm, HostNode, MediumType, NetworkLink } from './types';
import { CRYPTO_CATALOG } from './catalog';
import { longestPrefixMatch, parseCidr } from './subnet';
import { planPacketRoute } from './routerEngine';
import { bi } from '../i18n';
import { localizeCryptoCategory, localizeCryptoName } from '../i18n/catalogLabels';

export const TERMINAL_COMMANDS = [
  'help',
  'ifconfig',
  'ip',
  'route',
  'show bgp',
  'show ospf',
  'show mac',
  'show nat',
  'show conntrack',
  'show interfaces',
  'traceroute',
  'tracert',
  'nslookup',
  'arp -a',
  'netstat',
  'ping',
  'send',
  'nmap',
  'arpspoof',
  'sniff on',
  'sniff off',
  'iptables',
  'crypto list',
  'whoami',
  'uname',
  'clear',
] as const;

export interface TerminalContext {
  host: HostNode;
  allNodes: HostNode[];
  allLinks?: NetworkLink[];
  onSendPacket: (opts: {
    sourceId: string;
    targetId: string;
    protocol: AppProtocol;
    payload: string;
    crypto: CryptoAlgorithm;
    medium?: MediumType;
  }) => Promise<string>;
  onPortScan: (attackerId: string, targetId: string) => Promise<string> | string;
  onStartArpSpoof: (attackerId: string, victimId: string, targetId: string) => string;
  onToggleSniff: (hostId: string, enabled: boolean) => void;
  onAddFirewallDeny: (hostId: string, ip: string) => void;
  onDnsLookup?: (clientId: string, domain: string) => Promise<string>;
}

export async function executeHostCommand(rawCmd: string, ctx: TerminalContext): Promise<string[]> {
  const trimmed = rawCmd.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/\s+/);
  const cmd = (parts[0] ?? '').toLowerCase();
  const args = parts.slice(1);
  const { host, allNodes } = ctx;

  const findTarget = (token: string) =>
    allNodes.find((n) => n.ip === token || n.name.toLowerCase() === token.toLowerCase());

  if (cmd === 'help' || cmd === '?') {
    return [
      bi('NetSketch OS Shell — Available Host Commands:', 'NetSketch OS Shell — 支持的仿真主机命令：'),
      bi('  ifconfig / ip        Show NIC IP, CIDR, netmask, MAC & key fingerprint', '  ifconfig / ip        查看网卡 IP、CIDR、掩码、MAC 与密钥指纹'),
      bi('  route                Show L3 routing table (C/S/B/O flags)', '  route                查看主机/路由器三层路由表 (含 C/S/B/O 标记)'),
      bi('  show bgp|ospf|mac|nat|conntrack|interfaces  Inspect control & data plane tables', '  show bgp|ospf|mac|nat|conntrack|interfaces  查看 BGP/OSPF/MAC/NAT/连接跟踪/网卡接口'),
      bi('  traceroute <ip|name> Trace hop-by-hop L3/L2 path and per-hop RTT', '  traceroute <ip|name> 逐跳追踪三层/二层转发路径与延迟'),
      bi('  nslookup <domain>    Run DNS domain resolution query', '  nslookup <domain>    发起真实 DNS 域名解析查询'),
      bi('  arp -a               Show ARP cache table (including poisoned entries)', '  arp -a               查看当前 ARP 缓存表（含中毒标记）'),
      bi('  netstat              Show open ports and listening services', '  netstat              查看本机开放端口与监听服务'),
      bi('  ping <ip|name>       Send ICMP echo probe', '  ping <ip|name>       发送真实 ICMP 探测报文'),
      bi('  send <ip> <msg> [algo] Send encrypted message (e.g. aes-256-gcm / chacha20-poly1305 / sm4-cbc / none)', '  send <ip> <msg> [algo] 发送自定义加密消息 (如 aes-256-gcm / chacha20-poly1305 / sm4-cbc / none)'),
      bi('  nmap <ip|name>       Scan target host ports and service banners', '  nmap <ip|name>       对目标主机执行端口与服务指纹扫描'),
      bi('  arpspoof <victim> <target>  Launch ARP spoofing MITM hijack', '  arpspoof <victim> <target>  发起 ARP 欺骗中间人劫持'),
      bi('  sniff on|off         Toggle wireless / segment promiscuous capture', '  sniff on|off         开启/关闭无线与同网段被动抓包'),
      bi('  iptables deny <ip>   Add a DENY firewall rule on this host', '  iptables deny <ip>   在本机防火墙添加一条封禁规则'),
      bi('  crypto list          List all supported cipher suites and protocols', '  crypto list          列出当前支持的全部主流公开加密算法'),
      bi('  whoami / uname       Show node identity and kernel info', '  whoami / uname       查看当前节点身份与内核系统'),
      bi('  clear                Clear terminal output', '  clear                清空终端屏幕'),
    ];
  }

  if (cmd === 'whoami') {
    return [`${host.name} (${host.team.toUpperCase()} TEAM) — ${host.ip}`];
  }

  if (cmd === 'uname') {
    return [`${host.os} | NetSketch-Kernel 6.8-sim | KeyFP=${host.keyFingerprint}`];
  }

  if (cmd === 'ifconfig' || cmd === 'ip') {
    const parsed = parseCidr(host.cidr);
    return [
      `eth0: flags=4163<UP,BROADCAST,RUNNING>  status=${host.status.toUpperCase()}`,
      `      inet ${host.ip}  netmask ${parsed?.netmask ?? '255.255.255.0'}  broadcast ${parsed?.broadcastIp ?? '-'}`,
      `      cidr ${host.cidr}  gateway ${host.gateway}  vlan ${host.vlanId}`,
      `      ether ${host.mac}  cpu_load ${host.cpuLoad}%  dai=${host.daiEnabled ? 'ON' : 'OFF'}`,
      `      default_crypto ${host.defaultCrypto}  pubkey_fp ${host.keyFingerprint}`,
    ];
  }

  if (cmd === 'route') {
    const lines = ['Proto Destination         NextHop             Iface   Metric'];
    for (const r of host.routes) {
      lines.push(
        `${(r.proto || 'S').padEnd(6)}${r.destinationCidr.padEnd(20)}${r.nextHop.padEnd(20)}${r.interfaceName.padEnd(8)}${r.metric}`
      );
    }
    return lines;
  }

  if (cmd === 'show') {
    const sub = (args[0] || '').toLowerCase();
    if (sub === 'bgp') {
      if (!host.bgpTable || host.bgpTable.length === 0) {
        return [bi('BGP RIB is empty (enable BGP or trigger BGP convergence on a border router).', '当前节点 BGP 路由表为空（请在边界路由器启用 BGP 或触发 BGP 收敛）。')];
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
        return [bi('Conntrack table is empty (active stateful sessions appear as traffic traverses this node).', '连接跟踪表 (Conntrack) 为空（流量经过该节点后自动建立状态表项）。')];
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
        'Iface   State Mode   IP / CIDR                   VLAN MTU  MAC',
        ...nics.map((nic) =>
          `${nic.id.padEnd(8)}${(nic.status ?? 'UP').padEnd(6)}${nic.portMode.padEnd(7)}${`${nic.ip} (${nic.cidr})`.padEnd(28)}${String(nic.vlanId).padEnd(5)}${String(nic.mtu).padEnd(5)}${nic.mac}`
        ),
      ];
    }
    if (sub === 'ospf') {
      if (!host.ospfLsdb || host.ospfLsdb.length === 0) {
        return [bi('No OSPF LSDB on this node (trigger OSPF convergence in Labs or select a core router).', '当前节点暂无 OSPF LSDB（可在靶场面板触发 OSPF 收敛或选中核心路由器）。')];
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
        return [bi('Switch MAC (CAM) table is empty (learns automatically as frames traverse this switch).', '交换机 MAC(CAM) 表为空（发送报文流经该交换机后自动学习）。')];
      }
      return [
        'VLAN  MAC Address         Learned Port/Peer',
        ...host.macTable.map((m) => `${String(m.vlanId).padEnd(6)}${m.mac.padEnd(20)}${m.peerName}`),
      ];
    }
    if (sub === 'nat') {
      if (!host.natTable || host.natTable.length === 0) {
        return [bi('NAT/PAT translation table is empty (recorded on cross-subnet traffic via NAT router).', 'NAT/PAT 地址转换表为空（跨子网经 NAT 路由器通信后自动记录）。')];
      }
      return [
        'Proto Inside Local          Inside Global         Outside Dst',
        ...host.natTable.map(
          (n) =>
            `${n.protocol.padEnd(6)}${n.insideLocal.padEnd(22)}${n.insideGlobal.padEnd(22)}${n.outsideDst}`
        ),
      ];
    }
    return [bi('Usage: show bgp | ospf | mac | nat | conntrack | interfaces', '用法: show bgp | ospf | mac | nat | conntrack | interfaces')];
  }

  if (cmd === 'traceroute' || cmd === 'tracert') {
    const destArg = args[0];
    if (!destArg) return [bi('Usage: traceroute <target-ip-or-host>', '用法: traceroute <目标IP或主机名>')];
    const target = findTarget(destArg);
    if (!target) return [bi(`traceroute: unknown host '${destArg}'`, `traceroute: 未找到主机 '${destArg}'`)];
    if (target.id === host.id) return [`traceroute to ${target.name} (${target.ip}), 1 hop: 1  ${host.ip}  0.1 ms`];

    const lines = [`traceroute to ${target.name} (${target.ip}), 16 hops max, 60 byte packets`];
    if (ctx.allLinks && ctx.allLinks.length > 0) {
      const plan = planPacketRoute({
        source: host,
        target,
        nodes: allNodes,
        links: ctx.allLinks,
        mitmSessions: [],
        protocol: 'ICMP',
        dstPort: 0,
      });
      if (!plan.reachable) {
        lines.push(` 1  * * *  (${plan.reason || 'Host unreachable'})`);
        return lines;
      }
      const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
      const linkMap = new Map(ctx.allLinks.map((l) => [l.id, l]));
      let cumMs = 0;
      for (let i = 1; i < plan.pathNodeIds.length; i++) {
        const hopNode = nodeMap.get(plan.pathNodeIds[i] ?? '');
        const hopLink = linkMap.get(plan.pathLinkIds[i - 1] ?? '');
        cumMs += hopLink?.latencyMs ?? 1;
        const blockedMark = plan.blockedBy === hopNode?.id ? '  !X (administratively prohibited)' : '';
        lines.push(
          `${String(i).padStart(2)}  ${(hopNode?.ip || '*').padEnd(16)} (${hopNode?.name || 'unknown'})  ${cumMs.toFixed(1)} ms${blockedMark}`
        );
        if (plan.blockedBy === hopNode?.id) break;
      }
      return lines;
    }

    // Fallback when links are unavailable in standalone unit tests: walk LPM next-hops directly.
    let cur: HostNode | undefined = host;
    const seen = new Set<string>([host.id]);
    for (let hop = 1; hop <= 16 && cur && cur.id !== target.id; hop++) {
      const match = longestPrefixMatch(target.ip, cur.routes);
      if (!match) {
        lines.push(`${String(hop).padStart(2)}  * * *  (NO_ROUTE_TO_HOST at ${cur.name})`);
        break;
      }
      const next =
        match.proto === 'C' || match.nextHop === '0.0.0.0'
          ? target
          : allNodes.find((n) => n.ip === match.nextHop || n.interfaces?.some((i) => i.ip === match.nextHop));
      if (!next || seen.has(next.id)) {
        lines.push(`${String(hop).padStart(2)}  * * *  (next-hop ${match.nextHop} unreachable)`);
        break;
      }
      seen.add(next.id);
      lines.push(`${String(hop).padStart(2)}  ${next.ip.padEnd(16)} (${next.name})  ${(hop * 1.5).toFixed(1)} ms`);
      cur = next;
    }
    return lines;
  }

  if (cmd === 'nslookup') {
    const domain = args[0] || 'api.corp.internal';
    if (ctx.onDnsLookup) {
      const out = await ctx.onDnsLookup(host.id, domain);
      return out.split('\n');
    }
    const dnsSrv = allNodes.find((n) => n.dnsRecords && n.dnsRecords.some((r) => r.domain === domain));
    const rec = dnsSrv?.dnsRecords?.find((r) => r.domain === domain);
    if (dnsSrv && rec) {
      const summary = await ctx.onSendPacket({
        sourceId: host.id,
        targetId: dnsSrv.id,
        protocol: 'DNS',
        payload: `DNS Query A ${domain}`,
        crypto: 'none',
      });
      if (summary.includes('失败') || summary.includes('拦截') || summary.toLowerCase().includes('fail') || summary.toLowerCase().includes('block')) {
        return [`;; connection timed out; DNS lookup failed (${summary})`];
      }
      return [`Server:  ${dnsSrv.name} (${dnsSrv.ip})`, `Name:    ${domain}`, `Address: ${rec.ip}`];
    }
    return [bi(`nslookup: domain '${domain}' not found`, `nslookup: 未找到域名 '${domain}'`)];
  }

  if (cmd === 'arp') {
    if (host.arpTable.length === 0) {
      return [bi('ARP cache is empty (send traffic or ping to learn peer MAC addresses).', 'ARP 缓存为空（发送流量或 ping 后自动学习目标 MAC）。')];
    }
    const lines = ['IP Address        HW Address          Type'];
    for (const a of host.arpTable) {
      const flag = a.type === 'poisoned' ? 'POISONED (!)' : a.type;
      lines.push(`${a.ip.padEnd(18)}${a.mac.padEnd(20)}${flag}`);
    }
    return lines;
  }

  if (cmd === 'netstat') {
    const lines = ['Proto  Port   State     Service       Banner'];
    for (const s of host.services) {
      lines.push(
        `${s.protocol.padEnd(7)}${String(s.port).padEnd(7)}${s.state.padEnd(10)}${s.service.padEnd(14)}${s.banner || ''}`
      );
    }
    return lines;
  }

  if (cmd === 'crypto') {
    const locale = bi('en-US', 'zh-CN') as 'en-US' | 'zh-CN';
    const lines = [bi('Available cipher suites & protocol IDs (use with send):', '可用加密算法与协议套件 ID（可在 send 命令中使用）：')];
    for (const c of Object.values(CRYPTO_CATALOG)) {
      lines.push(`  ${c.id.padEnd(20)} [${localizeCryptoCategory(c.category, locale)}] ${localizeCryptoName(c, locale)} (${c.keyBits}-bit)`);
    }
    return lines;
  }

  if (cmd === 'ping') {
    if (!args[0]) return [bi('Usage: ping <target-ip-or-host>', '用法: ping <目标IP或主机名>')];
    const target = findTarget(args[0]);
    if (!target) return [bi(`ping: host '${args[0]}' not found`, `ping: 未找到主机 '${args[0]}'`)];
    const summary = await ctx.onSendPacket({
      sourceId: host.id,
      targetId: target.id,
      protocol: 'ICMP',
      payload: `ICMP Echo Request seq=1 from ${host.ip}`,
      crypto: host.defaultCrypto,
    });
    return [`PING ${target.name} (${target.ip}): 64 bytes`, summary];
  }

  if (cmd === 'send') {
    const destArg = args[0];
    if (!destArg || args.length < 2) return [bi('Usage: send <target-ip-or-host> <message> [cipher-id]', '用法: send <目标IP或主机名> <消息内容> [加密算法ID]')];
    const target = findTarget(destArg);
    if (!target) return [bi(`send: target '${args[0]}' not found`, `send: 未找到目标 '${args[0]}'`)];
    const maybeAlgo = args[args.length - 1] as CryptoAlgorithm;
    const hasAlgo = args.length >= 3 && maybeAlgo in CRYPTO_CATALOG;
    const cryptoAlgo = hasAlgo ? maybeAlgo : host.defaultCrypto;
    const msg = (hasAlgo ? args.slice(1, -1) : args.slice(1)).join(' ');
    const summary = await ctx.onSendPacket({
      sourceId: host.id,
      targetId: target.id,
      protocol: 'CUSTOM',
      payload: msg,
      crypto: cryptoAlgo,
    });
    return [`[TX ${cryptoAlgo}] -> ${target.name} (${target.ip})`, summary];
  }

  if (cmd === 'nmap') {
    if (!args[0]) return [bi('Usage: nmap <target-ip-or-host>', '用法: nmap <目标IP或主机名>')];
    const target = findTarget(args[0]);
    if (!target) return [bi(`nmap: could not resolve target '${args[0]}'`, `nmap: 无法解析目标 '${args[0]}'`)];
    const res = await ctx.onPortScan(host.id, target.id);
    return res.split('\n');
  }

  if (cmd === 'arpspoof') {
    const victimArg = args[0];
    const targetArg = args[1];
    if (!victimArg || !targetArg) return [bi('Usage: arpspoof <victim-ip-or-host> <target-gw-or-server>', '用法: arpspoof <受害主机IP/名> <目标网关或服务器IP/名>')];
    const victim = findTarget(victimArg);
    const target = findTarget(targetArg);
    if (!victim || !target) return [bi('arpspoof: victim or target host not found', 'arpspoof: 受害者或目标主机不存在')];
    return [ctx.onStartArpSpoof(host.id, victim.id, target.id)];
  }

  if (cmd === 'sniff') {
    const mode = (args[0] || '').toLowerCase();
    if (mode !== 'on' && mode !== 'off') return [bi('Usage: sniff on | off', '用法: sniff on | off')];
    ctx.onToggleSniff(host.id, mode === 'on');
    return [bi(`Promiscuous wireless/link capture ${mode === 'on' ? 'enabled' : 'disabled'}.`, `混杂模式无线/链路抓包已${mode === 'on' ? '开启' : '关闭'}。`)];
  }

  if (cmd === 'iptables') {
    if (args[0] === 'deny' && args[1]) {
      ctx.onAddFirewallDeny(host.id, args[1]);
      return [bi(`Added firewall rule: DENY SRC=${args[1]} PROTO=ANY`, `已添加防火墙规则: DENY SRC=${args[1]} PROTO=ANY`)];
    }
    if (host.firewallRules.length === 0) return [bi('Firewall rule table is empty (default ALLOW).', '当前防火墙规则表为空 (默认 ALLOW)。')];
    return host.firewallRules.map(
      (r, idx) =>
        `#${idx + 1} ${r.action} src=${r.sourceIp} proto=${r.protocol} port=${r.port} (${r.comment})`
    );
  }

  return [bi(`bash: ${cmd}: command not found. Type 'help' for available commands.`, `bash: ${cmd}: 未找到命令，输入 'help' 查看所有可用命令。`)];
}
