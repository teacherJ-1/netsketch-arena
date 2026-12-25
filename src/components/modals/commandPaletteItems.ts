import { HostNode, SubnetZone } from '../../engine/types';
import { DEVICE_CATALOG } from '../../engine/catalog';
import { Locale } from '../../i18n';
import { getLocalizedSubnetName } from '../../i18n/detectLocale';
import { ThemeMode } from '../../store/uiStore';

export interface PaletteItem {
  id: string;
  category: 'node' | 'subnet' | 'action';
  title: string;
  subtitle: string;
  badge?: string;
  keywords: string;
  run: () => void;
}

export interface PaletteBuilderInput {
  nodes: HostNode[];
  subnets: SubnetZone[];
  uiMode: 'standard' | 'architect';
  canvasViewMode: 'flat' | 'as_macro';
  theme: ThemeMode;
  locale: Locale;
  query: string;
  toggleTheme: () => void;
  toggleLocale: () => void;
  onFocusNode: (nodeId: string) => void;
  onDrillDownSubnet: (subnetId: string) => void;
  onToggleUiMode: () => void;
  onToggleMacroView: () => void;
  onFitView: () => void;
  onEnableRpkiAll: () => void;
  onTriggerOspf: () => void;
  onTriggerBgp: () => void;
  onOpenStudio: () => void;
  onExportPcap: () => void;
  onExportDiagnostics: () => void;
  onResetLayout: () => void;
  onClearPackets: () => void;
  onLoadBlankPreset: () => void;
}

export function buildCommandPaletteItems(input: PaletteBuilderInput): PaletteItem[] {
  const {
    nodes,
    subnets,
    uiMode,
    canvasViewMode,
    theme,
    locale,
    query,
    toggleTheme,
    toggleLocale,
    onFocusNode,
    onDrillDownSubnet,
    onToggleUiMode,
    onToggleMacroView,
    onFitView,
    onEnableRpkiAll,
    onTriggerOspf,
    onTriggerBgp,
    onOpenStudio,
    onExportPcap,
    onExportDiagnostics,
    onResetLayout,
    onClearPackets,
    onLoadBlankPreset,
  } = input;

  const isEn = locale === 'en-US';
  const actions: PaletteItem[] = [
    {
      id: 'act-theme',
      category: 'action',
      title: isEn
        ? theme === 'dark'
          ? 'Switch to Light Sketchbook Theme'
          : 'Switch to Dark Chalkboard Theme'
        : theme === 'dark'
          ? '切换到手绘米纸浅色主题 (Light Sketch)'
          : '切换到暗夜黑板深色主题 (Dark Sketch)',
      subtitle: isEn
        ? 'Instant toggle between warm paper and dark chalkboard palette'
        : '手绘米纸与深灰粉笔黑板纸双主题实时切换',
      badge: isEn ? 'Theme' : '主题',
      keywords: 'theme dark light chalk 主题 暗夜 深色 浅色 黑板',
      run: toggleTheme,
    },
    {
      id: 'act-locale',
      category: 'action',
      title: locale === 'zh-CN' ? 'Switch UI Language to English (en-US)' : 'Switch UI Language to Chinese (zh-CN)',
      subtitle: isEn
        ? 'Toggle between English and Simplified Chinese UI'
        : 'Bilingual EN / 中文 interface toggle',
      badge: 'i18n',
      keywords: 'language locale english chinese i18n 语言 英文 中文',
      run: toggleLocale,
    },
    {
      id: 'act-mode',
      category: 'action',
      title: isEn
        ? uiMode === 'architect'
          ? 'Switch to Standard Mode'
          : 'Switch to Architect Mode'
        : uiMode === 'architect'
          ? '切换到标准模式 (Standard)'
          : '切换到架构师模式 (Architect)',
      subtitle: isEn
        ? 'Compact header scoreboard, multi-NIC & expert packet crafter layout'
        : '控制顶栏精简记分牌、多网卡与高阶组包布局',
      badge: isEn ? 'View' : '视图',
      keywords: 'mode architect standard 模式 架构师 标准',
      run: onToggleUiMode,
    },
    {
      id: 'act-macro',
      category: 'action',
      title: isEn
        ? canvasViewMode === 'as_macro'
          ? 'Switch back to Flat Topology View'
          : 'Switch to Global AS Macro View'
        : canvasViewMode === 'as_macro'
          ? '切回平面拓扑视图 (Flat)'
          : '切换到全球 AS 宏观分层视图',
      subtitle: isEn
        ? 'Aggregate cross-AS backbone load; double-click an AS to drill down'
        : '聚合跨 AS 骨干带宽，双击钻入自治域子画布',
      badge: isEn ? 'View' : '视图',
      keywords: 'macro as drilldown view 宏观 分层 钻取',
      run: onToggleMacroView,
    },
    {
      id: 'act-fit',
      category: 'action',
      title: isEn ? 'Fit All Nodes to Canvas (Ctrl+0)' : '适应画布居中显示全部节点 (Ctrl+0)',
      subtitle: isEn
        ? 'Reset zoom and camera pan to frame the entire topology'
        : '重置缩放与相机视角覆盖全部拓扑',
      badge: isEn ? 'Canvas' : '画布',
      keywords: 'fit zoom center reset 适配 居中 缩放',
      run: onFitView,
    },
    {
      id: 'act-rpki',
      category: 'action',
      title: isEn ? 'Enable RPKI ROA on All BGP Routers' : '全网 BGP 节点一键开启 RPKI ROA 防劫持',
      subtitle: isEn
        ? 'Drop unauthorized sub-prefix hijacks and invalid origin ASNs'
        : '拦截未授权子前缀劫持与非法源 AS',
      badge: isEn ? 'Security' : '安全',
      keywords: 'rpki roa bgp hijack 防劫持 安全',
      run: onEnableRpkiAll,
    },
    {
      id: 'act-ospf',
      category: 'action',
      title: isEn ? 'Reconverge Multi-Area OSPF & ECMP' : '立即重算 OSPF 多区域与 ECMP 路由收敛',
      subtitle: isEn
        ? 'Refresh Area 0 / O IA / Stub summaries and equal-cost next hops'
        : '更新 Area 0 / O IA / Stub 与多路径下一跳',
      badge: isEn ? 'Routing' : '路由',
      keywords: 'ospf ecmp converge route 路由 收敛',
      run: onTriggerOspf,
    },
    {
      id: 'act-bgp',
      category: 'action',
      title: isEn ? 'Reconverge Global eBGP-4 Commercial Policy' : '立即重算全球 eBGP-4 商业策略收敛',
      subtitle: isEn
        ? 'Apply Gao-Rexford Valley-Free filtering and RTBH 65535:666'
        : '应用 Gao-Rexford Valley-Free 与 RTBH 黑洞',
      badge: isEn ? 'Routing' : '路由',
      keywords: 'bgp rtbh valley converge 路由 收敛',
      run: onTriggerBgp,
    },
    {
      id: 'act-studio',
      category: 'action',
      title: isEn
        ? 'Open Scenario & Rules Studio (Scripts / Chaos / Prefabs)'
        : '打开场景与规则工坊（微脚本沙盒 / 混沌剧本 / 断言 / 蓝图）',
      subtitle: isEn
        ? 'Author sandboxed micro-scripts, chaos triggers and assertions'
        : '编写隔离微脚本、编排 Kill Chain 与蓝队 SOAR',
      badge: isEn ? 'Studio' : '工坊',
      keywords: 'studio script chaos prefab ddos 工坊 微脚本 蓝图',
      run: onOpenStudio,
    },
    {
      id: 'act-pcap',
      category: 'action',
      title: isEn
        ? 'Export Standard Libpcap (.pcap) for Wireshark'
        : '导出标准 Libpcap (.pcap) 文件到 Wireshark',
      subtitle: isEn
        ? 'Dump all captured L2-L7 binary frames with real crypto payloads'
        : '导出所有已捕获报文的真实 L2-L7 二进制帧',
      badge: isEn ? 'Export' : '导出',
      keywords: 'pcap wireshark export 导出 抓包',
      run: onExportPcap,
    },
    {
      id: 'act-diag',
      category: 'action',
      title: isEn ? 'Export Sanitized Diagnostic Bundle' : '一键导出脱敏系统诊断包',
      subtitle: isEn
        ? 'Bundle redacted topology snapshot and structured rotating logs'
        : '打包脱敏拓扑快照与结构化轮转日志',
      badge: isEn ? 'Diag' : '诊断',
      keywords: 'diagnostics log export 诊断 日志',
      run: onExportDiagnostics,
    },
    {
      id: 'act-reset-layout',
      category: 'action',
      title: isEn ? 'Reset Panel Splitters & Drawer Height' : '恢复默认面板宽度与抽屉高度',
      subtitle: isEn
        ? 'Restore default widths for sidebars and bottom packet drawer'
        : '重置左右侧栏与抓包抽屉的拖拽分割比例',
      badge: isEn ? 'Layout' : '布局',
      keywords: 'layout reset splitter width 恢复 布局 宽度',
      run: onResetLayout,
    },
    {
      id: 'act-clear-pkt',
      category: 'action',
      title: isEn ? 'Clear Captured Packets & Event Timeline' : '清空抓包列表与战报时间轴',
      subtitle: isEn
        ? 'Flush all captured frames and session records in memory'
        : '清除当前内存中的所有捕获帧与会话记录',
      badge: isEn ? 'Clear' : '清理',
      keywords: 'clear packets reset 清空 抓包',
      run: onClearPackets,
    },
    {
      id: 'act-blank',
      category: 'action',
      title: isEn ? 'New Blank Internet Sandbox (Build from Scratch)' : '新建空白互联网沙盘（从 0 构建）',
      subtitle: isEn
        ? 'Start on an empty canvas and design custom ASNs, subnets & hosts'
        : '进入干净空画布，自由规划 AS、子网与设备',
      badge: isEn ? 'New' : '新建',
      keywords: 'blank new empty 空白 新建',
      run: onLoadBlankPreset,
    },
  ];

  const nodeItems: PaletteItem[] = nodes.map((n) => ({
    id: `node-${n.id}`,
    category: 'node',
    title: `${n.name} (${n.ip})`,
    subtitle: `${isEn ? n.type.toUpperCase() : DEVICE_CATALOG[n.type].label}${n.anycastIp ? ` · Anycast ${n.anycastIp}` : ''}${n.asNumber ? ` · AS${n.asNumber}` : ''} · ${n.cidr}`,
    badge: isEn
      ? n.team === 'red'
        ? 'Red'
        : n.team === 'blue'
          ? 'Blue'
          : 'Node'
      : n.team === 'red'
        ? '红队'
        : n.team === 'blue'
          ? '蓝队'
          : '节点',
    keywords:
      `${n.name} ${n.ip} ${n.anycastIp || ''} ${n.cidr} ${n.asNumber ? `as${n.asNumber}` : ''} ${n.type} ${DEVICE_CATALOG[n.type].label}`.toLowerCase(),
    run: () => onFocusNode(n.id),
  }));

  const subnetItems: PaletteItem[] = subnets.map((s) => {
    const subName = getLocalizedSubnetName(s.name, locale);
    return {
      id: `sub-${s.id}`,
      category: 'subnet',
      title: isEn ? `Drill into Sub-Canvas: ${subName} (${s.cidr})` : `钻入子画布：${subName} (${s.cidr})`,
      subtitle: `${s.asNumber ? `AS${s.asNumber} · ` : ''}VLAN ${s.vlanId} · ${isEn ? 'GW' : '网关'} ${s.gateway}`,
      badge: s.asNumber ? `AS${s.asNumber}` : isEn ? 'Subnet' : '子网',
      keywords:
        `${subName} ${s.name} ${s.cidr} ${s.asNumber ? `as${s.asNumber}` : ''} vlan${s.vlanId} subnet drill`.toLowerCase(),
      run: () => onDrillDownSubnet(s.id),
    };
  });

  const all = [...nodeItems, ...subnetItems, ...actions];
  const q = query.trim().toLowerCase();
  if (!q) return [...actions.slice(0, 5), ...nodeItems.slice(0, 8), ...subnetItems.slice(0, 4)];
  const tokens = q.split(/\s+/).filter(Boolean);
  return all.filter((item) => {
    const hay = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase();
    return tokens.every((tk) => hay.includes(tk));
  });
}
