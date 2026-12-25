import { SubnetZone } from './types';
import { CYBER_MISSIONS, MissionContext } from './missions';
import { localizeMission, localizeMissionObjective } from '../i18n/catalogLabels';
import { getLocalizedSubnetName } from '../i18n/detectLocale';

export function generateAuditReportMarkdown(params: {
  presetName: string;
  subnets: SubnetZone[];
  ctx: MissionContext;
  locale?: 'en-US' | 'zh-CN';
}): string {
  const { presetName, subnets, ctx, locale = 'en-US' } = params;
  const isZh = locale === 'zh-CN';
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
  let grade = isZh ? '待演练（尚未产生仿真流量）' : 'Pending (no simulated traffic yet)';
  if (hasTraffic) {
    scoreTotal = 50;
    scoreTotal += Math.round(encRate * 0.25);
    scoreTotal += poisonedCount === 0 ? 15 : -15;
    scoreTotal += ctx.scores.plaintextLeaked === 0 ? 10 : -Math.min(20, ctx.scores.plaintextLeaked * 5);
    scoreTotal = Math.max(0, Math.min(100, scoreTotal));
    grade = isZh
      ? scoreTotal >= 90
        ? 'S (企业卓越)'
        : scoreTotal >= 75
          ? 'A (安全稳健)'
          : scoreTotal >= 60
            ? 'B (存在风险)'
            : 'C (高危预警)'
      : scoreTotal >= 90
        ? 'S (Enterprise Grade)'
        : scoreTotal >= 75
          ? 'A (Hardened)'
          : scoreTotal >= 60
            ? 'B (At Risk)'
            : 'C (Critical Exposure)';
  }

  const missionLines = CYBER_MISSIONS.map((m) => {
    const objs = m.evaluate(ctx);
    const doneCount = objs.filter((o) => o.done).length;
    const locM = localizeMission(m.id, { title: m.title, briefing: m.briefing }, locale);
    return (
      `- **${locM.title}** (${doneCount}/${objs.length})\n` +
      objs
        .map((o) => {
          const locObj = localizeMissionObjective(m.id, o.id, { label: o.label, hint: o.hint }, locale);
          return `  - [${o.done ? 'x' : ' '}] ${locObj.label}`;
        })
        .join('\n')
    );
  }).join('\n');

  const natEntries = ctx.nodes.flatMap((n) =>
    (n.natTable || []).map(
      (e) => `| ${n.name} | ${e.insideLocal} | ${e.insideGlobal} | ${e.outsideDst} | ${e.protocol} |`
    )
  );

  if (!isZh) {
    return `# NetSketch Arena Network Security & Topology Audit Report

- **Generated**: ${new Date().toLocaleString('en-US')}
- **Scenario**: ${presetName}
- **Security Grade**: **${grade} (${scoreTotal} / 100)**

## 1. Red/Blue & Traffic Metrics
| Metric | Value |
| :--- | :--- |
| Red Team Score (RED FOX) | ${ctx.scores.redScore} |
| Blue Team Score (BLUE OWL) | ${ctx.scores.blueScore} |
| Total Packets Sent | ${ctx.scores.packetsSent} |
| Encrypted Traffic Ratio | ${encRate}% |
| Plaintext Leak Events | ${ctx.scores.plaintextLeaked} |
| Blue Policy Blocks / Tamper Rejections | ${ctx.scores.attacksBlocked} / ${ctx.scores.tamperCaught} |
| TCP Retransmissions | ${ctx.scores.tcpRetransmits} |
| OSPF Convergences | ${ctx.scores.ospfConvergences} |
| DAI Anti-Spoofing Coverage | ${daiRatio}% |

## 2. Topology, L2 STP & L3 Subnet Health
- **Nodes**: ${ctx.nodes.length} | **Active Links**: ${ctx.links.length} | **RF Shield Walls**: ${ctx.walls.length}
- **STP Root Bridge**: ${ctx.stp.rootBridgeName} (Blocked Loop Links: ${ctx.stp.blockedLinkIds.length})
- **Residual Poisoned ARP Entries**: ${poisonedCount}

### Subnet Plan
| Subnet Name | CIDR | Gateway | VLAN |
| :--- | :--- | :--- | :--- |
${subnets.map((s) => `| ${getLocalizedSubnetName(s.name, locale)} | \`${s.cidr}\` | \`${s.gateway}\` | ${s.vlanId} |`).join('\n')}

## 3. TCP Sessions & NAT Translations
- **Established / Completed TCP Sessions**: ${ctx.tcpSessions.length}
${natEntries.length > 0 ? `\n| Edge Router | Inside Local | Inside Global (NAT) | Outside Dst | Protocol |\n| :--- | :--- | :--- | :--- | :--- |\n${natEntries.join('\n')}` : '- No NAT translations recorded yet (send cross-subnet traffic through a NAT router).'}

## 4. Lab Mission Completion
${missionLines}

## 5. Blue Team Hardening Recommendations
${ctx.scores.plaintextLeaked > 0 ? '- **[HIGH]** Plaintext payload leakage detected. Enforce `TLS 1.3 (AES-256-GCM)`, `ChaCha20-Poly1305`, or `SM2/SM4` with `Ed25519` / `SM2` signatures.\n' : '- **[PASS]** No plaintext leakage detected during this session.\n'}${poisonedCount > 0 ? '- **[HIGH]** Poisoned ARP entries remain active. Enable DAI across switches and hosts immediately.\n' : '- **[PASS]** ARP tables across the network are clean.\n'}${ctx.walls.length === 0 ? '- **[INFO]** Consider placing concrete or Faraday shield walls around wireless zones to limit RF eavesdropping.\n' : '- **[PASS]** Physical RF attenuation walls are deployed.\n'}
`;
  }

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
${subnets.map((s) => `| ${getLocalizedSubnetName(s.name, locale)} | \`${s.cidr}\` | \`${s.gateway}\` | ${s.vlanId} |`).join('\n')}

## 3. TCP 状态机与 NAT 地址转换记录
- **已建立/完成 TCP 会话数**：${ctx.tcpSessions.length}
${natEntries.length > 0 ? `\n| 边缘路由器 | 内网源地址 | NAT 公网映射 | 外部目标 | 协议 |\n| :--- | :--- | :--- | :--- | :--- |\n${natEntries.join('\n')}` : '- 暂无 NAT 转换记录（跨子网经 NAT 路由器发送流量后自动记录）。'}

## 4. 靶场闯关任务完成度
${missionLines}

## 5. 蓝队加固建议
${ctx.scores.plaintextLeaked > 0 ? '- **[高危]** 检测到明文载荷泄露，请立即全网切换至 `TLS 1.3 (AES-256-GCM)`、`ChaCha20-Poly1305` 或国密 `SM2/SM4` 并开启 `Ed25519` / `SM2` 签名。\n' : '- **[通过]** 本次演练未检测到明文敏感泄露。\n'}${poisonedCount > 0 ? '- **[高危]** 内网仍存在被 ARP 投毒的主机，请立即在交换机与终端启用 DAI。\n' : '- **[通过]** 全网 ARP 缓存状态正常。\n'}${ctx.walls.length === 0 ? '- **[建议]** 可在无线传感区与外部区域之间布设混凝土/法拉第金属屏蔽墙降低无线越界泄密风险。\n' : '- **[通过]** 已部署物理 RF 墙体衰减防护。\n'}
`;
}
