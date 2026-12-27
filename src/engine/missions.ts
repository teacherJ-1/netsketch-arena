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
      const failoverDelivered = ctx.packets.some((p) => p.status === 'delivered');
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
          label: '中断任意主干链路并触发 OSPF LSA 重新收敛且业务可达',
          done: primaryDown && ospfConverged && failoverDelivered,
          hint: '单击画布中的主光纤链路 → 点击「模拟干扰/中断」再点 OSPF 收敛并验证通信可达',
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
          p.status === 'delivered' &&
          (p.medium === 'zigbee' ||
            p.medium === 'wifi_6' ||
            p.medium === 'cellular_5g' ||
            p.medium === 'lorawan') &&
          p.crypto.algorithm !== 'none'
      );
      const recentDelivered = ctx.packets.filter((p) => p.status === 'delivered').slice(0, 3);
      const zeroLeak =
        (ctx.scores.plaintextLeaked === 0 && ctx.scores.packetsSent > 0) ||
        (recentDelivered.length >= 2 && recentDelivered.every((p) => p.crypto.algorithm !== 'none' && !p.attackerReadable));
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
      const honeypotCaught =
        ctx.scores.attacksBlocked >= 1 ||
        ctx.packets.some(
          (p) =>
            Boolean(p.blockReason?.toLowerCase().includes('honeypot')) ||
            Boolean(p.phaseLabel?.includes('🍯')) ||
            Boolean(ctx.nodes.find((n) => n.id === p.targetId)?.honeypot)
        );
      const hasAclOrIps =
        ctx.nodes.some((n) => n.ipsAutoBlock) ||
        ctx.nodes.some((n) => n.firewallRules.some((r) => r.enabled && r.action === 'DENY'));
      const redQuarantined = ctx.nodes.some((n) => n.type === 'red_attacker' && n.status === 'quarantined');
      return [
        {
          id: 'o1',
          label: '将服务器配置为 🍯 蓝队蜜罐并实际诱捕红队探测',
          done: hasHoneypot && honeypotCaught,
          hint: '点击服务器 → 主机终端 → 勾选「蜜罐诱捕」，并诱导红队向该节点发包触发告警',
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
        done = ctx.tcpSessions.some((s) => s.state === 'ESTABLISHED' || s.state === 'CLOSED' || s.segmentsAcked > 0);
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
      hint: 'Custom mission objective (saved and shared with topology JSON)',
    };
  });
}

export { generateAuditReportMarkdown } from './auditReport';
