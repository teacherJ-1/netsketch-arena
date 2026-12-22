import {
  CustomMissionRule,
  CustomMissionSpec,
  HostNode,
  MitmSession,
  NetworkLink,
  RfWall,
  ScoreState,
  SimPacket,
  StpSummary,
  SubnetZone,
  TcpSession,
} from './types';
import { discoverVpnTunnels } from './cloudInfraEngine';

export interface MissionContext {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  mitmSessions: MitmSession[];
  packets: SimPacket[];
  tcpSessions: TcpSession[];
  scores: ScoreState;
  stp: StpSummary;
}

export interface MissionObjective {
  id: string;
  label: string;
  done: boolean;
  hint: string;
}

export interface CyberMission {
  id: string;
  title: string;
  difficulty: '入门' | '进阶' | '专家';
  presetId: string;
  briefing: string;
  evaluate: (ctx: MissionContext) => MissionObjective[];
}

export const CYBER_MISSIONS: CyberMission[] = [
  {
    id: 'mission-arp-hardening',
    title: '任务 1 · 蓝队应急：斩断内网 ARP 投毒与明文泄露',
    difficulty: '入门',
    presetId: 'enterprise-arena',
    briefing:
      '红狐狸已潜入办公子网 192.168.10.0/24！请你为全网启用 DAI 防 ARP 欺骗、升级加密协议，并成功完成至少 1 次加密传输（无明文泄露）。',
    evaluate: (ctx) => {
      const noPoison =
        ctx.mitmSessions.every((m) => !m.active) &&
        ctx.nodes.every((n) => n.arpTable.every((a) => a.type !== 'poisoned'));
      const daiReady = ctx.nodes.filter((n) => n.daiEnabled).length >= 2;
      const hardened = ctx.nodes.filter((n) => n.type === 'pc' && n.defaultCrypto !== 'none').length >= 1;
      const encryptedSent =
        ctx.packets.filter((p) => p.crypto.algorithm !== 'none' && p.status === 'delivered').length >= 1;
      return [
        {
          id: 'o1',
          label: '全网开启 DAI 防 ARP 欺骗并清零中毒缓存',
          done: daiReady && noPoison,
          hint: '在「红蓝对抗」点击「启用 DAI 清毒防欺骗」',
        },
        {
          id: 'o2',
          label: '升级办公主机加密套件至 TLS 1.3 / AES-GCM / SM4',
          done: hardened,
          hint: '在「红蓝对抗」点击「全网 TLS1.3+WPA3 加固」',
        },
        {
          id: 'o3',
          label: '成功完成至少 1 次端到端加密报文投递',
          done: encryptedSent,
          hint: '在「发信协议」选择任意加密算法发送报文到核心服务器',
        },
      ];
    },
  },
  {
    id: 'mission-ospf-tcp',
    title: '任务 2 · 骨干容灾：OSPF 动态切换 + TCP 完整握手重传',
    difficulty: '进阶',
    presetId: 'ospf-stp-backbone',
    briefing:
      '验证企业骨干网高可用性：确认二层 STP 防环生效，主动中断主光纤链路触发 OSPF 自动收敛至备用路径，并执行一次完整的 TCP+TLS 分步握手演示！',
    evaluate: (ctx) => {
      const stpActive = ctx.stp.blockedLinkIds.length > 0;
      const primaryDown = ctx.links.some((l) => l.jammed || !l.active);
      const ospfConverged = ctx.scores.ospfConvergences >= 1;
      const tcpDone = ctx.tcpSessions.some((s) => s.state === 'CLOSED' || s.segmentsAcked > 0);
      return [
        {
          id: 'o1',
          label: '验证二层 STP 根桥选举并实际阻塞至少 1 条冗余环路链路',
          done: stpActive,
          hint: '加载「OSPF 容灾骨干 + STP 防环」场景即可观察 ⛔ STP BLK 阻塞标记',
        },
        {
          id: 'o2',
          label: '中断任意主干链路并触发 OSPF LSA 重新收敛',
          done: primaryDown && ospfConverged,
          hint: '单击画布中的主光纤链路 → 点击「模拟干扰/中断」再点 OSPF 收敛',
        },
        {
          id: 'o3',
          label: '完成至少 1 次完整 TCP 三次握手/滑动窗口数据确认会话',
          done: tcpDone,
          hint: '在「发信」点击「分步握手演示 (TCP+TLS)」',
        },
      ];
    },
  },
  {
    id: 'mission-rf-shield',
    title: '任务 3 · 物理电磁屏蔽：用墙体与加密保卫 5G/Zigbee 物联网',
    difficulty: '进阶',
    presetId: 'all-protocol-iot',
    briefing:
      '红狐狸嗅探车正停在智能物联网区域下方窃听无线频段！请绘制一面混凝土或法拉第金属屏蔽墙阻挡无线穿透，同时保持 IoT 到云端加密通信正常。',
    evaluate: (ctx) => {
      const hasStrongWall = ctx.walls.some((w) => w.material === 'concrete' || w.material === 'metal_shield');
      const wallBlockedReal = ctx.scores.wallBlocks >= 1;
      const iotEncrypted = ctx.packets.some(
        (p) =>
          (p.medium === 'zigbee' ||
            p.medium === 'wifi_6' ||
            p.medium === 'cellular_5g' ||
            p.medium === 'lorawan') &&
          p.crypto.algorithm !== 'none'
      );
      const zeroLeak = ctx.scores.plaintextLeaked === 0 && ctx.scores.packetsSent > 0;
      return [
        {
          id: 'o1',
          label: '用混凝土/法拉第金属屏蔽墙实际阻断至少 1 次红队无线窃听',
          done: hasStrongWall && wallBlockedReal,
          hint: '在物联网与下方红狐狸之间绘制混凝土/金属墙，然后发送无线报文触发阻断',
        },
        {
          id: 'o2',
          label: '经无线介质完成至少 1 次加密 IoT 遥测上报',
          done: iotEncrypted,
          hint: '从 Zigbee 门锁或 IoT 网关发送加密报文到 Cloud-MQTT/API',
        },
        {
          id: 'o3',
          label: '保持全过程零明文敏感信息泄露',
          done: zeroLeak,
          hint: '切勿发送未加密的明文无线帧',
        },
      ];
    },
  },
  {
    id: 'mission-honeypot-trap',
    title: '任务 4 · 主动诱捕：蜜罐反杀与 IPS 隔离红队',
    difficulty: '专家',
    presetId: 'enterprise-arena',
    briefing:
      '不仅要被动防守，更要主动出击！请在核心服务器上开启蜜罐诱捕模式，并启用 IPS 或防火墙封禁红队攻击源，最终隔离红队主机。',
    evaluate: (ctx) => {
      const hasHoneypot = ctx.nodes.some((n) => n.honeypot);
      const hasAclOrIps =
        ctx.nodes.some((n) => n.ipsAutoBlock) ||
        ctx.nodes.some((n) => n.firewallRules.some((r) => r.enabled && r.action === 'DENY'));
      const redQuarantined = ctx.nodes.some((n) => n.type === 'red_attacker' && n.status === 'quarantined');
      return [
        {
          id: 'o1',
          label: '将任意一台服务器配置为 🍯 蓝队蜜罐',
          done: hasHoneypot,
          hint: '点击 Web-API-Srv 或 Vault-DB-Srv → 主机终端 → 勾选「蜜罐诱捕」',
        },
        {
          id: 'o2',
          label: '开启 IPS 自动封禁或下发防火墙 DENY ACL',
          done: hasAclOrIps,
          hint: '在「红蓝对抗」点击「开启 IPS 自动拦截」或封禁红队 IP',
        },
        {
          id: 'o3',
          label: '隔离红队攻击机彻底清除内网威胁',
          done: redQuarantined,
          hint: '在「红蓝对抗」点击「一键隔离红队主机」',
        },
      ];
    },
  },
  {
    id: 'mission-bgp-cloud',
    title: '任务 5 · 互联网级攻防：RPKI 反制 BGP 劫持 + VPN 隧道 + CDN',
    difficulty: '专家',
    presetId: 'global-isp-cloud',
    briefing:
      '跨运营商骨干网正面临流氓 AS65666 的 BGP 前缀劫持威胁！请开启 RPKI 源验证并触发 BGP 收敛、确认 Site-to-Site VPN 加密隧道在线，并经 CDN 命中至少 1 次边缘缓存。',
    evaluate: (ctx) => {
      const rpkiOn = ctx.nodes.some((n) => n.rpkiEnabled);
      const noHijack = ctx.nodes.every((n) => !n.bgpTable?.some((b) => b.hijacked && n.team !== 'red'));
      const rpkiDefended = ctx.scores.rpkiBlocks >= 1;
      const hasVpn = discoverVpnTunnels(ctx.nodes).length > 0;
      const cdnHit = ctx.scores.cdnHits >= 1;
      return [
        {
          id: 'o1',
          label: '模拟 BGP 前缀劫持后，通过 RPKI ROV 实际拦截非法通告并清除劫持',
          done: rpkiOn && noHijack && rpkiDefended,
          hint: '在「靶场」先点「发起 BGP 前缀劫持」，再点「开启全网 RPKI 防劫持」完成真实反制',
        },
        {
          id: 'o2',
          label: '保持总部 ↔ 云端 Site-to-Site WireGuard VPN 加密隧道在线',
          done: hasVpn,
          hint: '确保两端 VPN 网关均处于在线状态（绿/青色加密隧道拱门相连）',
        },
        {
          id: 'o3',
          label: '触发至少 1 次 CDN 边缘缓存命中 (HIT) 加速',
          done: cdnHit,
          hint: '连续两次向 CDN 边缘或云端发送相同内容请求即可观察 MISS → HIT',
        },
      ];
    },
  },
];

export const CUSTOM_RULE_TEMPLATES: {
  type: CustomMissionRule['type'];
  defaultLabel: string;
  defaultThreshold?: number;
}[] = [
  { type: 'enc_rate_min', defaultLabel: '全网加密流量占比达到 80% 以上', defaultThreshold: 80 },
  { type: 'zero_plaintext_leak', defaultLabel: '至少发送 1 个报文且全程零明文泄露' },
  { type: 'dai_nodes_min', defaultLabel: '至少 2 台设备开启 DAI 防 ARP 欺骗', defaultThreshold: 2 },
  { type: 'no_active_mitm', defaultLabel: '清除所有活跃 ARP 中间人劫持会话' },
  { type: 'rpki_enabled', defaultLabel: '启用 BGP RPKI 源验证防止前缀劫持' },
  { type: 'vpn_tunnel_active', defaultLabel: '建立至少 1 条 Site-to-Site VPN 加密隧道' },
  { type: 'rf_wall_placed', defaultLabel: '在画布部署至少 1 面物理 RF 衰减墙体' },
  { type: 'red_quarantined', defaultLabel: '成功隔离至少 1 台红队攻击主机' },
  { type: 'tcp_handshake_done', defaultLabel: '完成至少 1 次完整 TCP/TLS 状态机握手' },
  { type: 'ospf_converged', defaultLabel: '触发至少 1 次 OSPF 动态路由收敛' },
  { type: 'cdn_hit_done', defaultLabel: '触发至少 1 次 CDN 边缘节点缓存命中' },
];

export function evaluateCustomMission(spec: CustomMissionSpec, ctx: MissionContext): MissionObjective[] {
  const encRate =
    ctx.scores.packetsSent > 0 ? Math.round((ctx.scores.packetsEncrypted / ctx.scores.packetsSent) * 100) : 0;
  return spec.rules.map((r) => {
    let done = false;
    switch (r.type) {
      case 'enc_rate_min':
        done = ctx.scores.packetsSent > 0 && encRate >= (r.threshold ?? 80);
        break;
      case 'zero_plaintext_leak':
        done = ctx.scores.packetsSent > 0 && ctx.scores.plaintextLeaked === 0;
        break;
      case 'dai_nodes_min':
        done = ctx.nodes.filter((n) => n.daiEnabled).length >= (r.threshold ?? 2);
        break;
      case 'no_active_mitm':
        done = ctx.mitmSessions.every((m) => !m.active);
        break;
      case 'rpki_enabled':
        done = ctx.nodes.some((n) => n.rpkiEnabled);
        break;
      case 'vpn_tunnel_active':
        done = discoverVpnTunnels(ctx.nodes).length > 0;
        break;
      case 'rf_wall_placed':
        done = ctx.walls.length > 0;
        break;
      case 'red_quarantined':
        done = ctx.nodes.some((n) => n.type === 'red_attacker' && n.status === 'quarantined');
        break;
      case 'tcp_handshake_done':
        done = ctx.tcpSessions.length > 0;
        break;
      case 'ospf_converged':
        done = ctx.scores.ospfConvergences > 0;
        break;
      case 'cdn_hit_done':
        done = ctx.scores.cdnHits > 0;
        break;
    }
    return {
      id: r.id,
      label: r.label,
      done,
      hint: '用户自定义闯关目标（随存档 JSON 自动保存分享）',
    };
  });
}

export function generateAuditReportMarkdown(params: {
  presetName: string;
  subnets: SubnetZone[];
  ctx: MissionContext;
}): string {
  const { presetName, subnets, ctx } = params;
  const hasTraffic = ctx.scores.packetsSent > 0;
  const encRate = hasTraffic ? Math.round((ctx.scores.packetsEncrypted / ctx.scores.packetsSent) * 100) : 0;
  const poisonedCount = ctx.nodes.reduce(
    (acc, n) => acc + n.arpTable.filter((a) => a.type === 'poisoned').length,
    0
  );
  const daiRatio = ctx.nodes.length
    ? Math.round((ctx.nodes.filter((n) => n.daiEnabled).length / ctx.nodes.length) * 100)
    : 0;

  let scoreTotal = 0;
  let grade = '待演练（尚未产生仿真流量）';
  if (hasTraffic) {
    scoreTotal = 50;
    scoreTotal += Math.round(encRate * 0.25);
    scoreTotal += poisonedCount === 0 ? 15 : -15;
    scoreTotal += ctx.scores.plaintextLeaked === 0 ? 10 : -Math.min(20, ctx.scores.plaintextLeaked * 5);
    scoreTotal = Math.max(0, Math.min(100, scoreTotal));
    grade =
      scoreTotal >= 90
        ? 'S (企业卓越)'
        : scoreTotal >= 75
          ? 'A (安全稳健)'
          : scoreTotal >= 60
            ? 'B (存在风险)'
            : 'C (高危预警)';
  }

  const missionLines = CYBER_MISSIONS.map((m) => {
    const objs = m.evaluate(ctx);
    const doneCount = objs.filter((o) => o.done).length;
    return (
      `- **${m.title}** (${doneCount}/${objs.length})\n` +
      objs.map((o) => `  - [${o.done ? 'x' : ' '}] ${o.label}`).join('\n')
    );
  }).join('\n');

  const natEntries = ctx.nodes.flatMap((n) =>
    (n.natTable || []).map(
      (e) => `| ${n.name} | ${e.insideLocal} | ${e.insideGlobal} | ${e.outsideDst} | ${e.protocol} |`
    )
  );

  return `# NetSketch Arena 企业级网络安全与拓扑审计报告

- **生成时间**：${new Date().toLocaleString('zh-CN')}
- **演练场景**：${presetName}
- **综合安全评级**：**${grade}（${scoreTotal} / 100 分）**

## 1. 核心对抗与流量指标
| 指标 | 数值 |
| :--- | :--- |
| 红队总得分 (RED FOX) | ${ctx.scores.redScore} |
| 蓝队总得分 (BLUE OWL) | ${ctx.scores.blueScore} |
| 累计发送报文 | ${ctx.scores.packetsSent} |
| 加密传输占比 | ${encRate}% |
| 明文泄露事件数 | ${ctx.scores.plaintextLeaked} |
| 蓝队策略拦截 / 防篡改拒收 | ${ctx.scores.attacksBlocked} / ${ctx.scores.tamperCaught} |
| TCP 丢包自动重传次数 | ${ctx.scores.tcpRetransmits} |
| OSPF 动态收敛次数 | ${ctx.scores.ospfConvergences} |
| DAI 防欺骗覆盖率 | ${daiRatio}% |

## 2. 拓扑、二层 STP 与三层子网健康度
- **节点总数**：${ctx.nodes.length} 台 | **活跃链路**：${ctx.links.length} 条 | **物理 RF 墙体**：${ctx.walls.length} 面
- **STP 根桥**：${ctx.stp.rootBridgeName}（阻塞防环链路数：${ctx.stp.blockedLinkIds.length}）
- **当前残留中毒 ARP 条目**：${poisonedCount} 条

### 子网规划表
| 子网名称 | CIDR | 网关 | VLAN |
| :--- | :--- | :--- | :--- |
${subnets.map((s) => `| ${s.name} | \`${s.cidr}\` | \`${s.gateway}\` | ${s.vlanId} |`).join('\n')}

## 3. TCP 状态机与 NAT 地址转换记录
- **已建立/完成 TCP 会话数**：${ctx.tcpSessions.length}
${natEntries.length > 0 ? `\n| 边缘路由器 | 内网源地址 | NAT 公网映射 | 外部目标 | 协议 |\n| :--- | :--- | :--- | :--- | :--- |\n${natEntries.join('\n')}` : '- 暂无 NAT 转换记录（跨子网经 NAT 路由器发送流量后自动记录）。'}

## 4. 靶场闯关任务完成度
${missionLines}

## 5. 蓝队加固建议
${ctx.scores.plaintextLeaked > 0 ? '- **[高危]** 检测到明文载荷泄露，请立即全网切换至 `TLS 1.3 (AES-256-GCM)`、`ChaCha20-Poly1305` 或国密 `SM2/SM4` 并开启 `Ed25519` / `SM2` 签名。\n' : '- **[通过]** 本次演练未检测到明文敏感泄露。\n'}${poisonedCount > 0 ? '- **[高危]** 内网仍存在被 ARP 投毒的主机，请立即在交换机与终端启用 DAI。\n' : '- **[通过]** 全网 ARP 缓存状态正常。\n'}${ctx.walls.length === 0 ? '- **[建议]** 可在无线传感区与外部区域之间布设混凝土/法拉第金属屏蔽墙降低无线越界泄密风险。\n' : '- **[通过]** 已部署物理 RF 墙体衰减防护。\n'}
`;
}
