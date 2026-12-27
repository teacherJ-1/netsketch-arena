import type { WorkspaceArtifact, WorkspaceId } from '../platform';

export interface WorkspaceProps {
  onBackToHub: () => void;
  onSwitchWorkspace: (id: WorkspaceId, artifact?: WorkspaceArtifact) => void;
  onOpenDiagnostics: () => void;
  pendingArtifact: WorkspaceArtifact | null;
  onConsumeArtifact: () => void;
  pendingSaveSlotId?: string | null;
  onConsumeSaveSlotId?: () => void;
}

export interface WorkspaceMeta {
  readonly id: Exclude<WorkspaceId, 'hub'>;
  readonly order: number;
  readonly titleEn: string;
  readonly titleZh: string;
  readonly subtitleEn: string;
  readonly subtitleZh: string;
  readonly descriptionEn: string;
  readonly descriptionZh: string;
  readonly badgeEn: string;
  readonly badgeZh: string;
  readonly accentTone: 'blue' | 'amber' | 'plum' | 'red' | 'teal';
  readonly tagsEn: readonly string[];
  readonly tagsZh: readonly string[];
}

export const WORKSPACE_CATALOG: readonly WorkspaceMeta[] = [
  {
    id: 'net-sim',
    order: 1,
    titleEn: 'Network Architecture Simulator',
    titleZh: 'L1–L7 网络架构仿真器',
    subtitleEn: 'Full-Stack Topology · Routing · Wireshark · DVR',
    subtitleZh: '全栈拓扑设计 · 路由协议 · 抓包审计 · DVR 复盘',
    descriptionEn:
      'Design L1–L7 networks with OSPF/BGP/RPKI, VLAN/STP, NAT/PAT, IPsec/WireGuard, PCAP I/O, and deterministic Scenario Studio.',
    descriptionZh:
      '构建企业级 L1–L7 网络拓扑，支持 OSPF/BGP/RPKI、VLAN/STP、NAT/PAT、隧道加密、真实 PCAP 抓包导出与规则工坊。',
    badgeEn: 'CORE SIM',
    badgeZh: '核心仿真',
    accentTone: 'blue',
    tagsEn: ['OSPF / BGP', '10-Stage Pipeline', 'PCAP / Wireshark', 'Subnet CIDR'],
    tagsZh: ['OSPF / BGP 路由', '10 阶段管道', 'PCAP 抓包', 'CIDR 子网规划'],
  },
  {
    id: 'crypto-lab',
    order: 2,
    titleEn: 'Cryptography & PKI Lab',
    titleZh: '真实密码学与 PKI 实验室',
    subtitleEn: 'Seal · Byte-Tamper · Replay · X.509 · DES-56',
    subtitleZh: '真实封包 · 字节级篡改 · 抗重放 · 证书链 · DES 破译',
    descriptionEn:
      'Test 15 real cipher suites (AES-GCM, ChaCha20, SM2/SM3/SM4, PQ-Hybrid), flip wire bytes, audit X.509/PKI pinning, and benchmark DES.',
    descriptionZh:
      '独立运行 15 套真实加密/国密/后量子原语，支持三阶段封包篡改验签、滑动窗口重放测试、PKI 证书链校验与 DES 破译解剖。',
    badgeEn: 'CRYPTO',
    badgeZh: '密码实验',
    accentTone: 'amber',
    tagsEn: ['15 Cipher Suites', 'Tamper & Replay', 'RFC 6125 PKI', 'FIPS 46-3 DES'],
    tagsZh: ['15 套真实原语', '篡改与抗重放', 'PKI 证书链', 'DES-56 破译'],
  },
  {
    id: 'dpi-range',
    order: 3,
    titleEn: 'GFW DPI & Protocol Forge Range',
    titleZh: 'GFW DPI 靶场与协议工坊',
    subtitleEn: 'USENIX-23 · Active Probing · Custom Protocol · PCAP Replay',
    subtitleZh: 'USENIX-23 豁免规则 · 主动探测 · 自定义协议 · PCAP 回放',
    descriptionEn:
      'Forge custom circumvention protocols, author byte-level DPI rules & sandboxed JS inspectors, and replay real .pcap captures offline.',
    descriptionZh:
      '自由锻造自定义隐蔽协议，编写字节偏移/JA4/熵值规则与沙盒 JS 检测脚本，并对真实 .pcap 抓包进行离线 DPI 审计回放。',
    badgeEn: 'DPI LAB',
    badgeZh: 'DPI 靶场',
    accentTone: 'plum',
    tagsEn: ['USENIX-23 5-Rule', 'Protocol Forge', 'Sandboxed DPI VM', 'PCAP Replay'],
    tagsZh: ['USENIX-23 规则', '协议锻造', '沙盒 DPI 脚本', 'PCAP 回放'],
  },
  {
    id: 'pvp-arena',
    order: 4,
    titleEn: 'Red vs Blue LAN Cyber Arena',
    titleZh: '局域网实时红蓝对抗竞技场',
    subtitleEn: 'Dual-World Fog of War · Pentest · Sealed CTF · Post-Mortem',
    subtitleZh: '双世界战争迷雾 · 渗透攻防 · 零知识挑战包 · 战报复盘',
    descriptionEn:
      'Host or join real-time LAN Red-vs-Blue matches with server-projected Fog of War, pentest kill-chains, and zero-knowledge sealed challenges.',
    descriptionZh:
      '支持局域网多人 1v1 与阵营战，严格执行双世界战争迷雾、MITRE 渗透杀伤链、零知识加密蓝防挑战包与赛后复盘。',
    badgeEn: 'PVP ARENA',
    badgeZh: '红蓝竞技',
    accentTone: 'red',
    tagsEn: ['LAN Real-Time', 'Fog of War', 'Sealed CTF', 'ATT&CK Report'],
    tagsZh: ['局域网实时联机', '双世界迷雾', '零知识挑战包', 'ATT&CK 战报'],
  },
  {
    id: 'compute-grid',
    order: 5,
    titleEn: 'JS Distributed Compute Grid',
    titleZh: 'JS 分布式节点算力平台',
    subtitleEn: 'Multi-Node Sandbox IDE · DES Cluster · Mobile/LAN Volunteers',
    subtitleZh: '多节点沙盒 IDE · 分布式集群 · 局域网真机扫码接入',
    descriptionEn:
      'Write sandboxed onInit/onTick/onPacket JavaScript across virtual nodes and real LAN phones/PCs to orchestrate distributed computing tasks.',
    descriptionZh:
      '分屏编写与批量部署沙盒 JS 节点程序，支持真实网络发包协同、KV 状态监控与局域网手机/电脑扫码作为真实算力节点接入。',
    badgeEn: 'COMPUTE',
    badgeZh: '分布式算力',
    accentTone: 'teal',
    tagsEn: ['Split-Screen IDE', 'Batch Deploy', 'LAN QR Bridge', 'DES Challenge'],
    tagsZh: ['分屏代码工坊', '集群批量部署', '真机扫码桥接', 'DES 算力挑战'],
  },
];

export const VALID_WORKSPACE_IDS: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  'hub',
  'net-sim',
  'crypto-lab',
  'dpi-range',
  'pvp-arena',
  'compute-grid',
]);
