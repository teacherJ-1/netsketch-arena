import { AppProtocol, HostNode, SimPacket } from './types';
import { parseCidr } from './subnet';
import { bi } from '../i18n';
import type { TerminalContext } from './terminalEngine';

function findTargetHost(token: string, allNodes: HostNode[]): HostNode | undefined {
  const clean = token.trim().toLowerCase();
  return allNodes.find(
    (n) =>
      n.ip.toLowerCase() === clean ||
      n.anycastIp?.toLowerCase() === clean ||
      n.name.toLowerCase() === clean
  );
}

function formatLinuxIpAddr(host: HostNode): string[] {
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
  const lines = [
    '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
    '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
    '    inet 127.0.0.1/8 scope host lo',
  ];
  nics.forEach((nic, idx) => {
    const parsed = parseCidr(nic.cidr);
    const prefix = parsed?.prefix ?? 24;
    const up = nic.status !== 'DOWN' && host.status !== 'offline';
    lines.push(
      `${idx + 2}: ${nic.id}: <BROADCAST,MULTICAST${up ? ',UP,LOWER_UP' : ''}> mtu ${nic.mtu} state ${up ? 'UP' : 'DOWN'} vlan ${nic.vlanId} mode ${nic.portMode}`
    );
    lines.push(`    link/ether ${nic.mac} brd ff:ff:ff:ff:ff:ff`);
    lines.push(`    inet ${nic.ip}/${prefix} brd ${parsed?.broadcastIp ?? '255.255.255.255'} scope global ${nic.id}`);
    if (idx === 0 && host.ipv6) {
      lines.push(`    inet6 ${host.ipv6}/64 scope global`);
    }
  });
  return lines;
}

function formatTcpdump(host: HostNode, recentPackets: SimPacket[] = []): string[] {
  const matched = recentPackets
    .filter((p) => p.sourceId === host.id || p.targetId === host.id || p.pathNodeIds.includes(host.id))
    .slice(0, 8);
  if (matched.length === 0) {
    return [
      `tcpdump: listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes`,
      bi('0 packets captured on this interface yet.', '此网卡尚未捕获到流经报文。'),
    ];
  }
  const lines = [`tcpdump: listening on eth0, link-type EN10MB (Ethernet), ${matched.length} packets shown:`];
  for (const p of matched) {
    const d = new Date(p.timestamp);
    const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
    const flags = p.tcpFlags ? `Flags [${p.tcpFlags}]` : p.protocol;
    lines.push(
      `${ts} IP ${p.srcIp}.${p.srcPort} > ${p.dstIp}.${p.dstPort}: ${flags}, ttl ${p.ttl}, length ${p.sizeBytes} [${p.status}]`
    );
  }
  return lines;
}

/**
 * Handles authentic Linux / NetOps real-computer commands (iproute2, curl, dig, ss, iptables,
 * sysctl, systemctl, cat, tcpdump, ssh, ps, free, uptime, hostname).
 * Returns null if the command is not handled here so terminalEngine falls through.
 */
export async function executeRealOsCommand(
  cmd: string,
  args: string[],
  rawTrimmed: string,
  ctx: TerminalContext
): Promise<string[] | null> {
  const { host, allNodes } = ctx;

  // 1. iproute2 suite: ip addr / ip route [add|del] / ip neigh
  if (cmd === 'ip' && args.length > 0) {
    const sub = (args[0] ?? '').toLowerCase();
    if (sub === 'a' || sub === 'addr' || sub === 'address' || sub === 'link') {
      return formatLinuxIpAddr(host);
    }
    if (sub === 'r' || sub === 'route') {
      const op = (args[1] ?? '').toLowerCase();
      if (op === 'add' && args[2] && args[3] === 'via' && args[4]) {
        const cidr = args[2];
        const gw = args[4];
        if (!parseCidr(cidr)) return [`Error: invalid CIDR "${cidr}"`];
        if (!ctx.onUpdateHost) return [bi('Host mutation callback unavailable.', '当前终端不支持写入路由。')];
        ctx.onUpdateHost(host.id, {
          routes: [
            ...host.routes.filter((r) => !(r.proto === 'S' && r.destinationCidr === cidr)),
            { destinationCidr: cidr, nextHop: gw, interfaceName: 'eth0', metric: 10, proto: 'S' },
          ],
        });
        return [`Added static route: ${cidr} via ${gw} dev eth0`];
      }
      if (op === 'del' && args[2]) {
        const cidr = args[2];
        if (!ctx.onUpdateHost) return [bi('Host mutation callback unavailable.', '当前终端不支持删除路由。')];
        ctx.onUpdateHost(host.id, {
          routes: host.routes.filter((r) => r.destinationCidr !== cidr),
        });
        return [`Deleted route: ${cidr}`];
      }
      return host.routes.map((r) =>
        r.nextHop === '0.0.0.0'
          ? `${r.destinationCidr} dev ${r.interfaceName} proto kernel scope link src ${host.ip}`
          : `${r.destinationCidr === '0.0.0.0/0' ? 'default' : r.destinationCidr} via ${r.nextHop} dev ${r.interfaceName} proto ${r.proto ?? 'static'} metric ${r.metric}`
      );
    }
    if (sub === 'n' || sub === 'neigh' || sub === 'neighbor') {
      if (host.arpTable.length === 0) return [bi('(neighbor cache empty)', '(ARP 邻居缓存为空)')];
      return host.arpTable.map(
        (a) =>
          `${a.ip} dev eth0 lladdr ${a.mac} ${a.type === 'poisoned' ? 'STALE [POISONED!]' : 'REACHABLE'}`
      );
    }
  }

  // 2. Real HTTP/HTTPS curl through the 9-stage packet pipeline
  if (cmd === 'curl') {
    let method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET';
    let verbose = false;
    const headers: Record<string, string> = {};
    let body = '';
    let urlArg = '';
    for (let i = 0; i < args.length; i++) {
      const tok = args[i] ?? '';
      if (tok === '-v' || tok === '--verbose') verbose = true;
      else if ((tok === '-X' || tok === '--request') && args[i + 1]) {
        const m = args[++i]!.toUpperCase();
        if (m === 'GET' || m === 'POST' || m === 'PUT' || m === 'DELETE') method = m;
      } else if ((tok === '-H' || tok === '--header') && args[i + 1]) {
        const rawHdr = args[++i]!.replace(/^['"]|['"]$/g, '');
        const idx = rawHdr.indexOf(':');
        if (idx > 0) headers[rawHdr.slice(0, idx).trim()] = rawHdr.slice(idx + 1).trim();
      } else if ((tok === '-d' || tok === '--data') && args[i + 1]) {
        body = args[++i]!.replace(/^['"]|['"]$/g, '');
        if (method === 'GET') method = 'POST';
      } else if (!tok.startsWith('-')) {
        urlArg = tok.replace(/^['"]|['"]$/g, '');
      }
    }
    if (!urlArg) return ['Usage: curl [-v] [-X GET|POST] [-H "Cookie: ..."] [-d body] http(s)://<ip|host>[:port][/path]'];
    const normalizedUrl = /^https?:\/\//i.test(urlArg) ? urlArg : `http://${urlArg}`;
    let parsedUrl: URL;
    try { parsedUrl = new URL(normalizedUrl); } catch { return [`curl: (3) URL rejected: ${urlArg}`]; }
    const target = findTargetHost(parsedUrl.hostname, allNodes);
    if (!target) return [`curl: (6) Could not resolve host: ${parsedUrl.hostname}`];
    const isHttps = parsedUrl.protocol === 'https:';
    const dstPort = parsedUrl.port ? Number(parsedUrl.port) : isHttps ? 443 : 80;
    const reqPath = `${parsedUrl.pathname || '/'}${parsedUrl.search}`;
    const hdrLines = Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\n');
    const payload = `${method} ${reqPath} HTTP/1.1\nHost: ${parsedUrl.hostname}${hdrLines ? `\n${hdrLines}` : ''}\n\n${body}`;
    const summary = await ctx.onSendPacket({
      sourceId: host.id,
      targetId: target.id,
      protocol: isHttps ? 'HTTPS' : 'HTTP',
      dstPort,
      payload,
      crypto: isHttps ? 'tls13-aes-256-gcm' : 'none',
      wirePacket: {
        l4: { srcPort: 49152 + Math.floor(Math.random() * 10000), dstPort },
        l7: { kind: 'http', http: { method, path: reqPath, headers, body } },
      },
    });
    const out = [`* Connected to ${target.name} (${target.ip}) port ${dstPort} (${isHttps ? 'TLS 1.3' : 'Plaintext'})`];
    if (verbose && isHttps) out.push(`* TLSv1.3 (OUT), TLS handshake, Client hello (SNI=${parsedUrl.hostname}):`, `* TLSv1.3 (IN), TLS handshake, Server hello (AEAD-AES256-GCM-SHA384)`);
    out.push(`> ${method} ${reqPath} HTTP/1.1`, ...(verbose ? [`> Host: ${parsedUrl.hostname}`, ...Object.entries(headers).map(([k, v]) => `> ${k}: ${v}`)] : []), `< ${summary}`);
    return out;
  }

  // 3. dig [+trace] <domain>
  if (cmd === 'dig') {
    const traceMode = args.includes('+trace');
    const domain = args.find((a) => !a.startsWith('+') && !a.startsWith('@')) || 'api.corp.internal';
    const tld = domain.split('.').pop() || 'internal';
    const traceLines = traceMode ? [`. 518400 IN NS a.root-servers.net.`, `${tld}. 172800 IN NS ns1.${tld}.`, `;; Received iterative referral -> authoritative ${domain}`] : [];
    if (ctx.onDnsLookup) {
      const out = await ctx.onDnsLookup(host.id, domain);
      return [`; <<>> DiG 9.18-NetSketch <<>> ${traceMode ? '+trace ' : ''}${domain}`, ...traceLines, ';; ANSWER SECTION:', ...out.split('\n')];
    }
    return [`; <<>> DiG 9.18-NetSketch <<>> ${domain}`, ...traceLines, ';; status: NXDOMAIN'];
  }

  // 4. ss -tulnp (socket statistics)
  if (cmd === 'ss') {
    const lines = ['Netid  State   Local Address:Port      Process'];
    for (const s of host.services) {
      if (s.state !== 'OPEN') continue;
      lines.push(
        `${s.protocol.toLowerCase().padEnd(7)}LISTEN  0.0.0.0:${String(s.port).padEnd(16)}users:(("${s.service}",pid=${1000 + s.port}))`
      );
    }
    return lines;
  }

  // 5. Real Linux iptables -L / -A INPUT / -F
  if (cmd === 'iptables' && args[0] && args[0].startsWith('-')) {
    const flag = args[0];
    if (flag === '-L' || flag === '-S') {
      if (host.firewallRules.length === 0) return ['Chain INPUT (policy ACCEPT)', '(no rules configured)'];
      return [
        'Chain INPUT (policy ACCEPT)',
        'num  target     prot opt source               destination          dport',
        ...host.firewallRules.map(
          (r, i) =>
            `${String(i + 1).padEnd(5)}${r.action.padEnd(11)}${String(r.protocol).padEnd(9)}${r.sourceIp.padEnd(21)}${(r.dstIp || '0.0.0.0/0').padEnd(21)}${String(r.port)}`
        ),
      ];
    }
    if (flag === '-F') {
      ctx.onUpdateHost?.(host.id, { firewallRules: [] });
      return ['iptables: flushed all rules in INPUT/OUTPUT chains.'];
    }
    if (flag === '-D') {
      const idxArg = args[1] === 'INPUT' || args[1] === 'OUTPUT' ? args[2] : args[1];
      const ruleNum = Number(idxArg);
      if (!Number.isInteger(ruleNum) || ruleNum < 1 || ruleNum > host.firewallRules.length) {
        return [`iptables: invalid rule number "${idxArg ?? ''}" (1..${host.firewallRules.length})`];
      }
      ctx.onUpdateHost?.(host.id, {
        firewallRules: host.firewallRules.filter((_, i) => i !== ruleNum - 1),
      });
      return [`iptables: deleted rule #${ruleNum}.`];
    }
    if (flag === '-A') {
      const dir = (args[1] ?? 'INPUT').toUpperCase() === 'OUTPUT' ? ('OUT' as const) : ('IN' as const);
      let sourceIp = 'ANY';
      let dstIp = 'ANY';
      let protocol: AppProtocol | 'ANY' = 'ANY';
      let port: number | 'ANY' = 'ANY';
      let action: 'DENY' | 'ALLOW' = 'DENY';
      for (let i = 2; i < args.length; i++) {
        const tok = args[i];
        if (tok === '-s' && args[i + 1]) sourceIp = args[++i]!;
        else if (tok === '-d' && args[i + 1]) dstIp = args[++i]!;
        else if (tok === '-p' && args[i + 1]) {
          const p = args[++i]!.toUpperCase();
          if (['TCP', 'UDP', 'ICMP', 'HTTP', 'HTTPS', 'SSH', 'DNS'].includes(p)) protocol = p as AppProtocol;
        } else if (tok === '--dport' && args[i + 1]) {
          const pn = Number(args[++i]);
          if (Number.isInteger(pn) && pn > 0 && pn <= 65535) port = pn;
        } else if (tok === '-j' && args[i + 1]) {
          action = args[++i]!.toUpperCase() === 'ACCEPT' ? 'ALLOW' : 'DENY';
        }
      }
      ctx.onUpdateHost?.(host.id, {
        firewallRules: [
          ...host.firewallRules,
          {
            id: `ipt-${Date.now()}`,
            action,
            direction: dir,
            sourceIp,
            dstIp,
            protocol,
            port,
            connState: 'ANY',
            enabled: true,
            comment: rawTrimmed.slice(0, 64),
          },
        ],
      });
      return [`iptables: appended ${action} ${dir} src=${sourceIp} dst=${dstIp} proto=${protocol} dport=${port}`];
    }
  }

  // 6. sysctl kernel tuning
  if (cmd === 'sysctl') {
    if (args[0] === '-w' && args[1]) {
      const [k, v] = args[1].split('=');
      if (k === 'net.ipv4.tcp_syncookies') {
        const on = v === '1';
        ctx.onUpdateHost?.(host.id, { synCookieEnabled: on });
        return [`net.ipv4.tcp_syncookies = ${on ? 1 : 0}`];
      }
      return [`${k} = ${v ?? ''}`];
    }
    return [
      `net.ipv4.ip_forward = ${host.type === 'router' || host.type === 'blue_firewall' || host.type === 'vpn_gateway' ? 1 : 0}`,
      `net.ipv4.tcp_syncookies = ${host.synCookieEnabled ? 1 : 0}`,
      `net.ipv4.conf.all.arp_ignore = ${host.daiEnabled ? 1 : 0}`,
      `kernel.hostname = ${host.name}`,
    ];
  }

  // 7. systemctl status|start|stop <service>
  if (cmd === 'systemctl') {
    const action = (args[0] ?? 'status').toLowerCase();
    const svcName = (args[1] ?? '').toLowerCase();
    if (!svcName) {
      return host.services.map(
        (s) => `● ${s.service}.service - ${s.state === 'OPEN' ? 'active (running)' : 'inactive (stopped)'} [:${s.port}/${s.protocol}]`
      );
    }
    const found = host.services.find((s) => s.service.toLowerCase().includes(svcName));
    if (!found) return [`Unit ${svcName}.service could not be found.`];
    if (action === 'stop' || action === 'start') {
      const nextState = action === 'start' ? ('OPEN' as const) : ('CLOSED' as const);
      ctx.onUpdateHost?.(host.id, {
        services: host.services.map((s) => (s.port === found.port ? { ...s, state: nextState } : s)),
      });
      return [`${found.service}.service -> ${action === 'start' ? 'active (running)' : 'inactive (stopped)'}`];
    }
    return [`● ${found.service}.service - ${found.state === 'OPEN' ? 'active (running)' : 'inactive'} (${found.banner || `port ${found.port}`})`];
  }

  // 8. Realistic filesystem cat /etc/* /var/log/syslog /root/flag.txt
  if (cmd === 'cat') {
    const file = args[0] ?? '';
    if (file === '/etc/hostname') return [host.name];
    if (file === '/etc/hosts') {
      return ['127.0.0.1 localhost', ...allNodes.slice(0, 12).map((n) => `${n.ip.padEnd(16)} ${n.name}`)];
    }
    if (file === '/etc/resolv.conf') {
      const dns = allNodes.find((n) => n.type === 'dns_root' || (n.dnsRecords && n.dnsRecords.length > 0));
      return [`nameserver ${dns?.ip ?? host.gateway}`, 'search corp.internal'];
    }
    if (file === '/var/log/syslog') {
      return host.logs.length > 0 ? host.logs.slice(-10) : [`${host.name} kernel: eth0 link up 1000Mbps full-duplex`];
    }
    if (file === '/root/flag.txt') {
      for (const rt of host.serviceConfig?.httpRoutes ?? []) {
        const m = /FLAG\{[A-Za-z0-9_-]+\}/.exec(rt.responseBody);
        if (m) return [m[0]];
      }
      if (host.id === 'blue-vault-flag') {
        return ['FLAG{NETSKETCH_CROWN_JEWEL_BREACHED}'];
      }
      return ['cat: /root/flag.txt: No such file or directory'];
    }
    return [`cat: ${file || '(missing operand)'}: No such file or directory`];
  }

  // 9. tcpdump / ssh / hostname / uptime / ps / free
  if (cmd === 'tcpdump') return formatTcpdump(host, ctx.recentPackets);
  if (cmd === 'ssh') {
    const rawDest = args[0] ?? '';
    const hostPart = rawDest.includes('@') ? rawDest.split('@')[1]! : rawDest;
    const target = findTargetHost(hostPart, allNodes);
    if (!target) return [`ssh: Could not resolve hostname ${hostPart || '<host>'}`];
    const summary = await ctx.onSendPacket({
      sourceId: host.id,
      targetId: target.id,
      protocol: 'SSH',
      dstPort: 22,
      payload: `SSH-2.0-OpenSSH_9.6 auth=${rawDest}`,
      crypto: 'tls13-aes-256-gcm',
    });
    const remoteCmd = args.slice(1).join(' ').trim();
    if (
      remoteCmd &&
      ctx.onRunRemoteCommand &&
      !summary.toLowerCase().includes('block') &&
      !summary.toLowerCase().includes('fail') &&
      !summary.includes('拦截') &&
      !summary.includes('失败')
    ) {
      const remoteOut = await ctx.onRunRemoteCommand(target.id, remoteCmd);
      if (remoteOut) {
        return [`Connecting to ${target.name} (${target.ip}:22) via SSH-2.0...`, summary, ...remoteOut];
      }
    }
    return [`Connecting to ${target.name} (${target.ip}:22) via SSH-2.0...`, summary];
  }
  if (cmd === 'hostname') {
    if (args[0] && ctx.onUpdateHost) {
      const nextName = args[0].slice(0, 24);
      ctx.onUpdateHost(host.id, { name: nextName });
      return [`Hostname updated to ${nextName}`];
    }
    return [host.name];
  }
  if (cmd === 'uptime') {
    const load1 = (host.cpuLoad / 100).toFixed(2);
    return [` up 4 days, 12:34,  1 user,  load average: ${load1}, ${load1}, 0.12`];
  }
  if (cmd === 'free') {
    const usedMb = Math.min(3600, 420 + host.cpuLoad * 18);
    return [
      '               total        used        free      shared  buff/cache   available',
      `Mem:           4.0Gi       ${(usedMb / 1024).toFixed(1)}Gi       ${((4096 - usedMb) / 1024).toFixed(1)}Gi       42Mi       512Mi       ${((4096 - usedMb + 380) / 1024).toFixed(1)}Gi`,
    ];
  }
  if (cmd === 'ps') {
    return [
      'USER       PID %CPU %MEM COMMAND',
      'root         1  0.0  0.1 /sbin/init',
      ...host.services
        .filter((s) => s.state === 'OPEN')
        .map((s) => `root      ${String(1000 + s.port).padEnd(4)}  0.4  1.2 /usr/sbin/${s.service} --port ${s.port}`),
    ];
  }

  return null;
}
