import { AppProtocol, CryptoAlgorithm, CustomWirePacket, HostNode, MediumType, NetworkLink, RfWall, SimPacket, VpnTunnel } from './types';
import { CRYPTO_CATALOG } from './catalog';
import { longestPrefixMatch, parseCidr } from './subnet';
import { planPacketRoute } from './routerEngine';
import { bi } from '../i18n';
import { localizeCryptoCategory, localizeCryptoName } from '../i18n/catalogLabels';
import { executeRealOsCommand } from './terminalNetCommands';
import {
  applyShellPipeline,
  isShellOutputError,
  parseShellPipeline,
  splitShellChainWithOps,
  tokenizeShellArgs,
} from './terminalPipeline';
import { executeShowCommand } from './terminalShowCommands';

export { tokenizeShellArgs };

export const TERMINAL_COMMANDS = [
  'help', 'ifconfig', 'ip addr', 'ip route', 'ip neigh', 'route', 'show bgp', 'show ospf',
  'show mac', 'show nat', 'show conntrack', 'show interfaces', 'curl', 'dig', 'ss -tulnp',
  'tcpdump', 'ssh', 'iptables -L', 'iptables -A INPUT', 'sysctl', 'systemctl', 'cat /etc/hosts',
  'traceroute', 'nslookup', 'arp -a', 'netstat', 'ping', 'send', 'nmap', 'arpspoof',
  'sniff on', 'sniff off', 'crypto list', 'hostname', 'uptime', 'ps aux', 'free -h',
  'whoami', 'uname', 'clear',
] as const;

export interface TerminalContext {
  host: HostNode;
  allNodes: HostNode[];
  allLinks?: NetworkLink[];
  walls?: RfWall[];
  vpnTunnels?: VpnTunnel[];
  recentPackets?: SimPacket[];
  onSendPacket: (opts: {
    sourceId: string;
    targetId: string;
    protocol: AppProtocol;
    dstPort?: number;
    payload: string;
    crypto: CryptoAlgorithm;
    medium?: MediumType;
    wirePacket?: CustomWirePacket;
  }) => Promise<string>;
  onPortScan: (attackerId: string, targetId: string) => Promise<string> | string;
  onStartArpSpoof: (attackerId: string, victimId: string, targetId: string) => string;
  onToggleSniff: (hostId: string, enabled: boolean) => void;
  onAddFirewallDeny: (hostId: string, ip: string) => void;
  onUpdateHost?: (hostId: string, patch: Partial<HostNode>) => void;
  onDnsLookup?: (clientId: string, domain: string) => Promise<string>;
  onRunRemoteCommand?: (nodeId: string, command: string) => Promise<string[] | null>;
}


export async function executeHostCommand(rawCmd: string, ctx: TerminalContext): Promise<string[]> {
  const segments = splitShellChainWithOps(rawCmd.trim());
  if (segments.length === 0) return [];
  const allOut: string[] = [];
  let prevFailed = false;
  for (const seg of segments) {
    if (seg.prevOp === '&&' && prevFailed) break;
    const { baseCmd, stages } = parseShellPipeline(seg.cmd);
    const lines = await executeSingleHostCommand(baseCmd, ctx);
    const finalLines = stages.length > 0 ? applyShellPipeline(lines, stages) : lines;
    allOut.push(...finalLines);
    prevFailed = isShellOutputError(finalLines);
  }
  return allOut;
}

async function executeSingleHostCommand(trimmed: string, ctx: TerminalContext): Promise<string[]> {
  if (!trimmed) return [];
  const parts = tokenizeShellArgs(trimmed);
  const cmd = (parts[0] ?? '').toLowerCase();
  const args = parts.slice(1);
  const { host, allNodes } = ctx;

  const findTarget = (token: string) =>
    allNodes.find((n) => n.ip === token || n.name.toLowerCase() === token.toLowerCase());

  if (cmd === 'help' || cmd === '?') {
    return [
      bi('NetSketch Linux/NetOps Shell — Available Commands:', 'NetSketch 真实主机终端 — 支持的 Linux / NetOps 命令：'),
      bi('  ip addr | ip route [add|del] | ip neigh | ifconfig   Real iproute2 NIC/route/ARP', '  ip addr | ip route [add|del] | ip neigh | ifconfig   真实 iproute2 网卡/路由/邻居管理'),
      bi('  curl [-X POST] [-H "K:V"] http(s)://ip/path | ssh    Send real HTTP/HTTPS/SSH traffic', '  curl [-X POST] [-H "K:V"] http(s)://ip/path | ssh    经 9 阶段管线发送真实 HTTP/HTTPS/SSH'),
      bi('  iptables -L | -A INPUT -s <ip> --dport <p> -j DROP   Live Netfilter firewall rules', '  iptables -L | -A INPUT -s <ip> --dport <p> -j DROP   实时 Linux 防火墙规则'),
      bi('  sysctl -w net.ipv4.tcp_syncookies=1 | systemctl      Kernel tuning & daemon control', '  sysctl -w net.ipv4.tcp_syncookies=1 | systemctl      内核调优与系统服务启停'),
      bi('  tcpdump | ss -tulnp | dig | traceroute | ping | nmap Live packet capture & diagnostics', '  tcpdump | ss -tulnp | dig | traceroute | ping | nmap 实时抓包/套接字/DNS/探测扫描'),
      bi('  cat /etc/hosts | /etc/resolv.conf | /var/log/syslog  Inspect OS config & logs', '  cat /etc/hosts | /etc/resolv.conf | /var/log/syslog  查看系统配置与日志'),
      bi('  show bgp|ospf|mac|nat|conntrack|interfaces           Control & data plane tables', '  show bgp|ospf|mac|nat|conntrack|interfaces           查看 BGP/OSPF/MAC/NAT/连接跟踪/接口'),
      bi('  send <ip> <msg> [algo] | arpspoof | sniff | crypto   Custom crypto & Red/Blue tools', '  send <ip> <msg> [algo] | arpspoof | sniff | crypto   自定义加密发包与红蓝对抗命令'),
      bi('  hostname | uptime | ps | free | whoami | uname | clear  Host OS telemetry', '  hostname | uptime | ps | free | whoami | uname | clear  主机系统信息与清屏'),
    ];
  }

  const realOsOut = await executeRealOsCommand(cmd, args, trimmed, ctx);
  if (realOsOut !== null) return realOsOut;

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
    return executeShowCommand(host, args[0] || '');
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
        walls: ctx.walls,
        vpnTunnels: ctx.vpnTunnels,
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
      crypto: 'none',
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
