import { AppProtocol, CryptoAlgorithm, HostNode, MediumType } from './types';
import { CRYPTO_CATALOG } from './catalog';
import { parseCidr } from './subnet';

export interface TerminalContext {
  host: HostNode;
  allNodes: HostNode[];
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
      'NetSketch OS Shell — 支持的仿真主机命令：',
      '  ifconfig / ip        查看网卡 IP、CIDR、掩码、MAC 与密钥指纹',
      '  route                查看主机/路由器三层路由表 (含 C/S/O OSPF 标记)',
      '  show ospf|mac|nat    查看路由器 OSPF LSDB / 交换机 MAC 表 / NAT 映射表',
      '  nslookup <domain>    发起真实 DNS 域名解析查询',
      '  arp -a               查看当前 ARP 缓存表（含中毒标记）',
      '  netstat              查看本机开放端口与监听服务',
      '  ping <ip|name>       发送真实 ICMP 探测报文',
      '  send <ip> <msg> [algo] 发送自定义加密消息 (如 aes-256-gcm / chacha20-poly1305 / sm4-cbc / none)',
      '  nmap <ip|name>       对目标主机执行端口与服务指纹扫描',
      '  arpspoof <victim> <target>  发起 ARP 欺骗中间人劫持',
      '  sniff on|off         开启/关闭无线与同网段被动抓包',
      '  iptables deny <ip>   在本机防火墙添加一条封禁规则',
      '  crypto list          列出当前支持的全部主流公开加密算法',
      '  whoami / uname       查看当前节点身份与内核系统',
      '  clear                清空终端屏幕',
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
    if (sub === 'ospf') {
      if (!host.ospfLsdb || host.ospfLsdb.length === 0) {
        return ['当前节点暂无 OSPF LSDB（可在靶场面板触发 OSPF 收敛或选中核心路由器）。'];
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
        return ['交换机 MAC(CAM) 表为空（发送报文流经该交换机后自动学习）。'];
      }
      return [
        'VLAN  MAC Address         Learned Port/Peer',
        ...host.macTable.map((m) => `${String(m.vlanId).padEnd(6)}${m.mac.padEnd(20)}${m.peerName}`),
      ];
    }
    if (sub === 'nat') {
      if (!host.natTable || host.natTable.length === 0) {
        return ['NAT/PAT 地址转换表为空（跨子网经 NAT 路由器通信后自动记录）。'];
      }
      return [
        'Proto Inside Local          Inside Global         Outside Dst',
        ...host.natTable.map(
          (n) =>
            `${n.protocol.padEnd(6)}${n.insideLocal.padEnd(22)}${n.insideGlobal.padEnd(22)}${n.outsideDst}`
        ),
      ];
    }
    return ['用法: show ospf | show mac | show nat'];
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
      if (summary.includes('失败') || summary.includes('拦截')) {
        return [`;; connection timed out; DNS lookup failed (${summary})`];
      }
      return [`Server:  ${dnsSrv.name} (${dnsSrv.ip})`, `Name:    ${domain}`, `Address: ${rec.ip}`];
    }
    return [`nslookup: 未找到域名 '${domain}'`];
  }

  if (cmd === 'arp') {
    if (host.arpTable.length === 0) {
      return ['ARP 缓存为空（发送流量或 ping 后自动学习目标 MAC）。'];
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
    const lines = ['可用加密算法与协议套件 ID（可在 send 命令中使用）：'];
    for (const c of Object.values(CRYPTO_CATALOG)) {
      lines.push(`  ${c.id.padEnd(20)} [${c.category}] ${c.name} (${c.keyBits}-bit)`);
    }
    return lines;
  }

  if (cmd === 'ping') {
    if (!args[0]) return ['用法: ping <目标IP或主机名>'];
    const target = findTarget(args[0]);
    if (!target) return [`ping: 未找到主机 '${args[0]}'`];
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
    if (!destArg || args.length < 2) return ['用法: send <目标IP或主机名> <消息内容> [加密算法ID]'];
    const target = findTarget(destArg);
    if (!target) return [`send: 未找到目标 '${args[0]}'`];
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
    if (!args[0]) return ['用法: nmap <目标IP或主机名>'];
    const target = findTarget(args[0]);
    if (!target) return [`nmap: 无法解析目标 '${args[0]}'`];
    const res = await ctx.onPortScan(host.id, target.id);
    return res.split('\n');
  }

  if (cmd === 'arpspoof') {
    const victimArg = args[0];
    const targetArg = args[1];
    if (!victimArg || !targetArg) return ['用法: arpspoof <受害主机IP/名> <目标网关或服务器IP/名>'];
    const victim = findTarget(victimArg);
    const target = findTarget(targetArg);
    if (!victim || !target) return ['arpspoof: 受害者或目标主机不存在'];
    return [ctx.onStartArpSpoof(host.id, victim.id, target.id)];
  }

  if (cmd === 'sniff') {
    const mode = (args[0] || '').toLowerCase();
    if (mode !== 'on' && mode !== 'off') return ['用法: sniff on | off'];
    ctx.onToggleSniff(host.id, mode === 'on');
    return [`混杂模式无线/链路抓包已${mode === 'on' ? '开启' : '关闭'}。`];
  }

  if (cmd === 'iptables') {
    if (args[0] === 'deny' && args[1]) {
      ctx.onAddFirewallDeny(host.id, args[1]);
      return [`已添加防火墙规则: DENY SRC=${args[1]} PROTO=ANY`];
    }
    if (host.firewallRules.length === 0) return ['当前防火墙规则表为空 (默认 ALLOW)。'];
    return host.firewallRules.map(
      (r, idx) =>
        `#${idx + 1} ${r.action} src=${r.sourceIp} proto=${r.protocol} port=${r.port} (${r.comment})`
    );
  }

  return [`bash: ${cmd}: 未找到命令，输入 'help' 查看所有可用命令。`];
}
