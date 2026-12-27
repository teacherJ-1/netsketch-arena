import { Locale } from './types';

const EN_FLOW_NAMES: Record<string, string> = {
  'flow-prod-https': 'Normal HTTPS Traffic (320 Mbps)',
  'flow-ecmp-demo': 'ECMP Active-Active Backbone Flow (800 Mbps Dual-Path)',
  '正常业务 HTTPS 流 (320 Mbps)': 'Normal HTTPS Traffic (320 Mbps)',
  'ECMP 双活骨干流 (800 Mbps 自动双线分摊)': 'ECMP Active-Active Backbone Flow (800 Mbps Dual-Path)',
};

const EN_TRIGGER_NAMES: Record<string, string> = {
  'trg-ddos-surge': 'T+50 Sudden DDoS Burst (780 Mbps)',
  'trg-congestion-alert': 'Link Load >85% Congestion Alert',
  'trg-cert-revoke': 'T+120 Simulate Certificate Leak Auto-Revocation (CRL/OCSP)',
  'T+50 突发 DDoS 洪峰 (780 Mbps)': 'T+50 Sudden DDoS Burst (780 Mbps)',
  '链路负载 >85% 触发拥塞告警': 'Link Load >85% Congestion Alert',
  'T+120 模拟证书泄露自动吊销 (CRL/OCSP)': 'T+120 Simulate Certificate Leak Auto-Revocation (CRL/OCSP)',
};

const EN_CALLOUT_TEXTS: Record<string, string> = {
  '🌊 780Mbps DDoS 洪峰爆发!': '🌊 780 Mbps DDoS Burst!',
  '🔥 骨干链路拥塞! 建议 RTBH': '🔥 Backbone Congested! Trigger RTBH',
  '🔓 TLS 证书已吊销!': '🔓 TLS Certificate Revoked!',
};

const EN_ASSERTION_LABELS: Record<string, string> = {
  'asrt-eu-origin': 'EU Client can reach Origin via HTTPS',
  'asrt-sla': 'Global SLA Delivery Rate >= 85%',
  'asrt-link-util': 'Cloud Edge Link rl5 Utilization < 90%',
  'asrt-lan-dmz': 'LAN Admin can reach DMZ Payment API via HTTPS',
  'asrt-wan-block-lan': 'Public Attacker cannot directly reach Corporate LAN',
  'asrt-zero-leak': 'Zero Plaintext Leaks Network-Wide',
  'EU 客户端可 HTTPS 访问源站': 'EU Client can reach Origin via HTTPS',
  '全网 SLA 交付率 ≥ 85%': 'Global SLA Delivery Rate >= 85%',
  '云边界链路 rl5 利用率 < 90%': 'Cloud Edge Link rl5 Utilization < 90%',
  '内网管理员可 HTTPS 访问 DMZ 支付接口': 'LAN Admin can reach DMZ Payment API via HTTPS',
  '公网攻击者无法直达企业内网': 'Public Attacker cannot directly reach Corporate LAN',
  '全网零明文泄露': 'Zero Plaintext Leaks Network-Wide',
};

const EN_SUBNET_DESCRIPTIONS: Record<string, string> = {
  '北美一级运营商骨干网，与 AS65200 互联并向客户 AS65300 提供 Transit。':
    'North America Tier-1 carrier backbone peered with AS65200 and providing transit to customer AS65300.',
  '欧洲一级运营商骨干网，支持 RTBH 社区 65535:666 自动黑洞清洗。':
    'European Tier-1 carrier backbone supporting RTBH community 65535:666 blackhole scrubbing.',
  '双宿主客户 ISP：初始关闭 Gao-Rexford 防泄漏（enforceValleyFree=false），将复现经典 Verizon 级路由泄漏！':
    'Dual-homed customer ISP with enforceValleyFree=false initially to reproduce a classic BGP route leak.',
  '源站集群 + DDoS 压力演练目标。开启链路热力图与 DVR 复盘观察拥塞尾丢包与 RTBH 清洗。':
    'Origin cluster and DDoS stress target. Enable link heatmap and DVR replay to observe tail drops and RTBH scrubbing.',
  '默认初始子网，可在子网面板中自由修改或新增多个 CIDR 子网。':
    'Default initial subnet. Customize or add multiple CIDR subnets in the Subnets tab.',
  '低功耗 Zigbee 3.0 与蓝牙 5.3 BLE 智能设备区。':
    'Low-power Zigbee 3.0 and Bluetooth 5.3 BLE IoT device zone.',
  '5G NR 宏基站、Wi-Fi 6 热点与云端 MQTT/HTTPS 服务器。':
    '5G NR macro gNodeB, Wi-Fi 6 access point, and cloud MQTT/HTTPS servers.',
  '直观对比明文、AES-256-GCM、ChaCha20、标准国密 SM2/SM3/SM4、RSA-2048 与 Ed25519。':
    'Compare plaintext, AES-256-GCM, ChaCha20, SM2/SM3/SM4, RSA-2048, and Ed25519 live.',
  '内部办公终端网段，允许单向访问 DMZ 与外网，禁止 WAN 主动反向穿透。':
    'Internal office LAN permitting outbound access to DMZ/WAN while blocking inbound WAN traversal.',
  '对外 API 网关与企业 Root CA，部署 TLS 证书链与 Certificate Pinning。':
    'External API gateway and enterprise Root CA enforcing TLS certificate chains and pinning.',
  '不可信公网接入区，红队尝试绕过状态防火墙或伪造流氓 CA 证书。':
    'Untrusted public WAN zone where Red Team attempts firewall bypass or rogue CA spoofing.',
  '员工有线/无线办公区，易受同网段 ARP 欺骗与开放热点嗅探威胁。':
    'Wired/wireless office LAN exposed to ARP spoofing and open hotspot sniffing.',
  '受蓝队防火墙与 IDS 守卫的业务服务器与数据库区域。':
    'Business server and database zone protected by Blue Team firewall and IDS.',
  '3 台管理型交换机组成二层冗余环，由 STP 自动选举根桥并阻塞冗余链路防广播风暴！':
    'Three managed switches forming an L2 redundant ring where STP elects a root bridge and blocks loops.',
  '三台核心路由器组成双路径容灾骨干，手动切断主光纤后 OSPF 自动收敛切换备用路径！':
    'Three core routers forming a dual-path failover backbone; cutting the primary fiber triggers OSPF convergence.',
  '承载企业核心应用与 DNS/TLS 1.3 集群。':
    'Hosts core enterprise applications and DNS / TLS 1.3 clusters.',
  '用户终端与红队会话劫持演练区，可体验 Anycast 1.1.1.1 就近接入与双活 ECMP 分流。':
    'Client endpoints and Red Team session hijack lab with 1.1.1.1 Anycast access and active-active ECMP.',
  'Core-A 与 Core-B 构成等价多路径 (ECMP)，大流量自动按五元组哈希均衡分摊到两条干线。':
    'Core-A and Core-B form equal-cost multi-path (ECMP), hashing heavy traffic across both trunks by 5-tuple.',
  '全球 Anycast 共享 IP 1.1.1.1 节点 A（最近接入点），内置登录发 Cookie 与 /admin 会话校验。':
    'Global Anycast 1.1.1.1 PoP A (nearest entry) with login Cookie issuance and /admin session validation.',
  '全球 Anycast 共享 IP 1.1.1.1 节点 B（美西 PoP 故障隔离时全球流量自动无缝灾备切换）。':
    'Global Anycast 1.1.1.1 PoP B taking over seamlessly when the US-West PoP is isolated.',
  '企业总部内网，通过 Site-to-Site WireGuard VPN 网关接入多运营商公网。':
    'Corporate HQ LAN connected to multi-ISP WAN through a Site-to-Site WireGuard VPN gateway.',
  '全球互联网 Tier-1 ISP 骨干交换中心，运行 eBGP-4 与 RPKI 源验证。':
    'Global Tier-1 ISP backbone exchange running eBGP-4 and RPKI origin validation.',
  '包含 CDN 边缘缓存、L7 负载均衡器、双活 Web 集群、多级 DNS 与云端 VPN 网关。':
    'Includes CDN edge cache, L7 load balancer, active-active web pods, multi-tier DNS, and cloud VPN gateway.',
  '红队流氓运营商 AS，可对全球路由表发起 BGP 前缀劫持与 DNS 投毒。':
    'Rogue Red Team AS capable of launching BGP prefix hijacks and DNS poisoning.',
  '包含中立竞赛裁判服务器（仅提供密文与验答）及一台空白公网云主机，供你自由决定是否部署调度器或中继。':
    'Hosts the neutral Contest Judge (ciphertext + verification only) and a blank public Cloud VPS for your own coordinator or relay.',
  '公网核心路由与潜在中间人窃听节点，用于检验你的通信加密与签名方案。':
    'Public core router and optional Red Team MITM sniffer to test your transport encryption and signing.',
  '你的普通上网电脑与家庭 NAT 志愿者节点，初始为空白可编程主机，等待你编写并部署方案。':
    'Your ordinary internet PC and home NAT volunteer host—both start blank for your own scripts.',
  '远程可征集的互联网志愿者主机，支持自由部署诚实节点、中继节点或模拟恶意投毒节点来验证你的方案。':
    'Remote internet volunteer hosts where you can deploy honest workers, relays, or custom malicious actors.',
  '蓝方自由架构区：可从左侧拖入防火墙、路由器、服务器、CDN、负载均衡与屏蔽墙自由布防。':
    'Blue free-build enterprise zone: drag firewalls, routers, servers, CDNs, load balancers, and RF walls to harden your network.',
  '红方公网攻击阵地：可在准备阶段部署跳板机、扫描节点与 MITM/组包策略，开战后全速渗透。':
    'Red external staging zone: deploy pivot hosts, scanners, and MITM/crafting payloads during Prep, then attack live.',
  '专业红队渗透起始阵地，配备多协议隧道与高级漏洞利用工具链。':
    'Red Team penetration-testing staging zone equipped with multi-protocol tunnels and exploit chains.',
  '对外暴露的 Edge CDN/WAF、DMZ Web/API 网关、堡垒机与诱捕高交互蜜罐。':
    'Public-facing Edge CDN/WAF, DMZ Web/API gateway, bastion host, and high-interaction deception honeypot.',
  '受核心 NGFW（DPI+IPS+微隔离）保护的内网 AD/Kerberos 域控、企业 PKI 与核心数据金库。':
    'Core production VPC protected by NGFW (Stateful DPI + IPS + micro-segmentation) hosting AD/Kerberos, PKI, and Vault KMS.',
  '协议研究员客户端与本地隧道入口，可切换 VLESS/TUIC/Mieru/AmneziaWG/自定义协议测试。':
    'Protocol researcher client testing VLESS-Reality, TUIC, Mieru, Hysteria2, AmneziaWG, DoH, or Custom Protocols.',
  '部署 GFW 级状态深度包检测集群：SNI RST、JA4、熵值检测、主动探测、WireGuard 特征阻断与 DNS 污染。':
    'Carrier/National-scale Stateful DPI gateway enforcing SNI RST, JA4, entropy classification, active probing, WireGuard sig block, and DNS poisoning.',
  '部署 Xray Reality / TUIC / Mieru / Hysteria2 服务端与伪装回落站点（Nginx HTTPS Decoy）。':
    'Overseas exit server hosting Xray Reality, TUIC, Mieru, Hysteria2, AmneziaWG, and HTTPS decoy fallback.',
};

const EN_ACL_COMMENTS: Record<string, string> = {
  '禁止公网直接探测内网与未授权端口': 'Block direct public probing of LAN and unauthorized ports',
};

export function getLocalizedFlowName(id: string, fallback: string, locale: Locale): string {
  if (locale !== 'en-US') return fallback;
  return EN_FLOW_NAMES[id] ?? EN_FLOW_NAMES[fallback] ?? fallback;
}

export function getLocalizedTriggerName(id: string, fallback: string, locale: Locale): string {
  if (locale !== 'en-US') return fallback;
  return EN_TRIGGER_NAMES[id] ?? EN_TRIGGER_NAMES[fallback] ?? fallback;
}

export function getLocalizedCalloutText(text: string, locale: Locale): string {
  if (locale !== 'en-US') return text;
  return EN_CALLOUT_TEXTS[text] ?? text;
}

export function getLocalizedAssertionLabel(id: string, fallback: string, locale: Locale): string {
  if (locale !== 'en-US') return fallback;
  return EN_ASSERTION_LABELS[id] ?? EN_ASSERTION_LABELS[fallback] ?? fallback;
}

export function getLocalizedSubnetDescription(desc: string, locale: Locale): string {
  if (locale !== 'en-US') return desc;
  return EN_SUBNET_DESCRIPTIONS[desc] ?? desc;
}

export function getLocalizedAclComment(comment: string, locale: Locale): string {
  if (locale !== 'en-US') return comment;
  return EN_ACL_COMMENTS[comment] ?? comment;
}

/** Localizes Worker DVR event summaries (which embed preset trigger/assertion/flow names). */
export function localizeDvrSummary(summary: string, locale: Locale): string {
  let out = summary;
  if (locale === 'en-US') {
    for (const [zh, en] of Object.entries(EN_TRIGGER_NAMES)) {
      if (out.includes(zh)) out = out.replaceAll(zh, en);
    }
    for (const [zh, en] of Object.entries(EN_ASSERTION_LABELS)) {
      if (out.includes(zh)) out = out.replaceAll(zh, en);
    }
    for (const [zh, en] of Object.entries(EN_FLOW_NAMES)) {
      if (out.includes(zh)) out = out.replaceAll(zh, en);
    }
    for (const [zh, en] of Object.entries(EN_CALLOUT_TEXTS)) {
      if (out.includes(zh)) out = out.replaceAll(zh, en);
    }
    return out;
  }
  return out
    .replace('Chaos trigger fired:', '混沌触发器生效:')
    .replace('Assertion "', '断言「')
    .replace('" changed:', '」状态变更:');
}
