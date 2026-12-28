> **归档说明**：历史草稿归档（Pre-GATE-01 初版架构蓝图，已被统一后的 `docs/BLUEPRINT_V3_V7.md` 取代，已脱敏）

# NetSketch Arena v3.0.0 → v7.0.0 全景未来架构蓝图与开源全栈复用技术规格书

> **文档性质**：阶段一核心顶层设计蓝图（Architectural Master Bible）  
> **配套执行清单**：[master_rectification_plan.md](./artifacts/INITIAL_RECTIFICATION_PLAN_PRE_GATE01.md)（5 大阶段 × 200 个微阶段 `MS-001`～`MS-200` 逐条落地清单）  
> **三大不可动摇的工程宪章 + 三条强制执行补充铁律（六条最高原则，适用于所有人类与 AI Agent）**：
> 1. **深度 OOP 独立解耦宪章**：本地应用、云端控制面、云端 Web 平台、用户身份与云同步、真实容器靶场代理、检测工程内核、官网门户——**每一个子系统都以面向对象聚合根 + 抽象接口契约 + 依赖注入（DI）构建，物理隔离为可独立提取、零修改复用到贵司未来任意新项目的开箱即用包（Reusable OOP Packages）**；
> 2. **开源成熟现货第一原则（Mature OSS First）**：从宏观框架到协议、加密、X.509、终端、CRDT 协同、容器编排、IDS/NSM 检测、IaC、官网引擎，**一律优先采用开源社区与官方最成熟、经过大规模生产验证的现成技术栈**，绝不重复造轮子；排错调试时亦优先检索官方与社区成熟方案，绝不随意魔改底层成熟协议或技术参数；
> 3. **最小精修共存原则（Minimal-Delta Coexistence）**：当两个成熟开源体系存在边界差异时，**严禁大刀阔斧魔改源码**，而是通过经典 OOP **适配器（Adapter）/ 外观（Facade）/ 防腐层（Anti-Corruption Layer）** 让两个成熟体系在项目中优雅共存，仅做最小幅度的胶水精修；
> 4. **架构勘误透明铁律**：如发现架构中存在错误，允许修改，但修改后**必须详细说明修改原因、具体改动点及修改后达到的效果**；
> 5. **逐微阶段全方位复测与即改即停铁律**：每个小阶段完成后**必须自己仔细全方位复测一遍，有错立刻改正，通过后必须停止继续**，详细总结当前阶段做了什么、达到了什么效果、用了哪些东西、涉及哪些技术栈、以及双语化核查情况，审核通过后再继续下一阶段；
> 6. **实时彻底双语化铁律（Per-Stage Strict Bilingual i18n）**：本地应用、用户登录、云端 Web 及官网的所有展示型 UI 与功能文案**严禁后补，必须在当前微阶段同步完成**——英文版 100% 纯英文（0 中文残留），中文版以地道中文为主可保留必要专业缩写，且每步汇报必说明是否涉及双语化及 EN/ZH 双版本完成情况。

---

## 一、从现有 v2.0.0 架构向「可独立复用 OOP 包矩阵」的演进设计

### 1.1 现有架构盘点与保留资产

基于前期对 [netsketch-arena-main](../../../netsketch-arena-main) 的白盒全量审计，贵方现有架构具备极高的演进起点：
- **继续保留并全仓强化的优良基因**：
  - [eslint.config.mjs](../../../eslint.config.mjs) 的单向依赖锁与跨工作区物理隔离锁；
  - `tsconfig.json` 的 `strict: true` + `noUncheckedIndexedAccess: true` + 零 `any` + 单文件 ≤ 400 行红线；
  - `src/core/` 下的 5 个面向对象聚合根（`CryptoRuntime`、`DpiEngine`、`NetworkWorld`、`ArenaMatchSession`、`ComputeClusterRuntime`）+ `IDisposableRuntime` + `ArtifactExchangeBus`；
  - `src/engine/dpi/gfwUsenixEngine.ts` 的纯字节态 USENIX Security '23 引擎与 `src/engine/bgpEngine.ts` / `routingProtocolEngine.ts` 的控制面逻辑；
  - `electron/main.cjs` 的 `sandbox: true` + `app://netsketch/` 隔离协议 + 递归脱敏诊断日志与原子落盘。
- **v3.0–v7.0 结构升级关键动作**：
  - 将现有「单仓耦合在 `src/` 内」的功能逐步提炼为 **npm Workspaces / Turborepo Monorepo 独立 OOP 包（`packages/*`）** + 独立部署应用（`apps/*`、`cloud/*`、`website/`），保证每一个基础能力包都拥有独立的 `package.json`、公开 OOP Interface、单元测试、版本契约与零外部 UI 耦合，**未来贵司启动第 2 个、第 3 个安全产品时，直接 `import` 对应包即可开箱复用！**

### 1.2 终态 Monorepo 全景目录与包间依赖拓扑

```text
netsketch-arena/                            # 国际标准扁平根结构 (npm workspaces + ESLint 全仓架构锁)
├── packages/                               # ★ 核心可独立抽离复用的 OOP 能力包（零业务锁死，未来新项目开箱即用）
│   ├── auth-kit/                           # [独立可复用] IIdentityProvider + Google/OIDC/Firebase + Keycloak/SAML 适配器 + SyncPolicyGuard
│   ├── cloud-sync-kit/                     # [独立可复用] ICloudSaveAdapter + 本地/云端双轨同步 + 内容哈希与三向冲突合并
│   ├── sketch-ui-kit/                      # [独立可复用] 手绘科技漫绘战术蓝图设计系统 (CSS Tokens + Rough.js 矢量图元 + 通用组件)
│   ├── net-core/                           # [独立可复用] NetworkWorld + CryptoRuntime + DpiEngine + ArenaMatchSession + HostSecurityModel
│   ├── detection-kit/                      # [独立可复用] DetectionEngine (Suricata 7 / Sigma / YARA-X 双模适配器 + ATT&CK STIX 2.1)
│   ├── dataplane-kit/                      # [独立可复用] IDataPlaneDriver (InMemorySimDriver / LocalContainerDriver / CloudRangeDriver)
│   └── netsketch-cli/                      # [独立可复用] 无头 DevSecOps CI 策略回归 CLI (输出 SARIF 2.1.0)
├── src/ & electron/                        # ★ 桌面旗舰客户端 (Electron 正规安装器 + 权限批准中心 + safeStorage + 5大工作台)
├── cloud/                                  # ★ Google Cloud 云端工程矩阵（同样执行严格 OOP + ESLint 锁 + ≤400 行红线）
│   ├── control-plane/                      # NestJS 深度 OOP 权威控制面 (Cloud Run · Scale-to-Zero · REST + Socket.IO + OpenAPI)
│   ├── web-portal/                         # 独立高颜值手绘科技漫绘 Cloud Web 平台 (复用 sketch-ui-kit + auth-kit + cloud-sync-kit)
│   ├── range-agent/                        # 真实容器靶场宿主机代理 (Containerlab + FRR + Suricata + Zeek + Samba4 AD + Kali + WebSocket PTY)
│   ├── infra/                              # OpenTofu / Terraform 声明式 GCP 基础设施 + 零外泄 VPC + Spot VM TTL 自毁模板
│   └── onprem/                             # 企业纯内网私有化交付编排 (Docker Compose + Helm + Keycloak 集成)
├── website/                                # ★ 公司首个旗舰商业产品官网 (Astro + Starlight 文档 + 复用 sketch-ui-kit · GCP CDN 托管)
├── docs/                                   # 架构决策记录 (ADR/) + 商业授权指南 + 安全白皮书
└── .github/workflows/                      # 分包 CI 门禁 + tshark 校验 + Electron 签名发版 + Cloud/Website 部署流水线
```

```mermaid
flowchart TB
  subgraph Reusable["packages/* 独立可复用 OOP 能力包 (任意新项目开箱即用)"]
    P_Auth["auth-kit\n(IIdentityProvider · SyncPolicyGuard)"]
    P_Sync["cloud-sync-kit\n(CloudVaultSyncEngine · 三向合并)"]
    P_UI["sketch-ui-kit\n(手绘科技漫绘组件与主题)"]
    P_Net["net-core\n(NetworkWorld · Crypto · DPI · Arena · Security)"]
    P_Det["detection-kit\n(Suricata · Sigma · YARA-X · ATT&CK STIX)"]
    P_DP["dataplane-kit\n(IDataPlaneDriver 策略抽象)"]
    P_CLI["netsketch-cli\n(无头 CI · SARIF 2.1.0)"]
  end

  subgraph Apps["四大交付形态"]
    Desktop["Electron 桌面端\n(正规安装包 · 权限中心 · 离线+联网双轨)"]
    WebPortal["Cloud Web 平台\n(Google Cloud 同源在线靶场与大厅)"]
    ControlPlane["GCP Cloud Run 控制面\n(NestJS OOP · Firestore · GCS · Spot编排)"]
    RangeAgent["真实容器宿主机代理\n(Containerlab · FRR · Suricata · Zeek · AD · Kali)"]
    Website["旗舰产品官网\n(Astro + Starlight · GCP Cloud CDN)"]
  end

  Desktop --> P_Auth & P_Sync & P_UI & P_Net & P_Det & P_DP
  WebPortal --> P_Auth & P_Sync & P_UI & P_Net & P_Det & P_DP
  ControlPlane --> P_Auth & P_Net & P_Det
  RangeAgent --> P_Det & P_DP
  P_CLI --> P_Net & P_Det
  Website --> P_UI

  Desktop <-->|"HTTPS/WSS (TLS 1.3)"| ControlPlane
  WebPortal <-->|"同源 HTTPS/WSS"| ControlPlane
  ControlPlane <-->|"mTLS + GCE API"| RangeAgent
```

---

## 二、全栈开源社区成熟技术选型总表（零重复造轮子清单）

下表涵盖本项目从底层密码学到云端官网的**全部 26 项核心技术栈**，明确标注**开源/官方现货名称、协议许可、业界标杆案例、在我们项目中的确切职责，以及最小精修共存方式**：

| 领域 | 选用成熟开源 / 官方现货 | 协议许可 | 业界标杆采用案例 | 在 NetSketch Arena 中的职责 | 最小精修共存方式（Adapter） |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **前端应用核心** | **React 18 + TypeScript 5.7 + Vite 6 + Zustand 5** | MIT | Meta, Vercel, Linear, Notion | 桌面端与 Cloud Web 平台 UI 框架与状态管理 | 沿用现有底座，仅抽离公共 UI 至 `packages/sketch-ui-kit` |
| **手绘科技矢量辅助** | **Rough.js** + **Lucide React** + **Gemini `gemini-nano-banana-3`** | MIT / ISC / Google API | Excalidraw, tldraw | `Rough.js` 渲染手绘科技感连线/分区框/微角标；Gemini 生成高颜值手绘科技漫绘横幅与等距硬件图标 | 封装为 `SketchPrimitiveCanvas` 组件，严控亮/暗双主题对比度 |
| **高密度表格与图表** | **TanStack Table v8** + **Apache ECharts 5** | MIT / Apache-2.0 | Grafana, Superset, 阿里/字节数据台 | 百万行级虚拟滚动抓包表/规则回归表；ATT&CK 14 战术热力图、Beacon IAT 频谱图与链路吞吐遥测 | 定制一套 `sketchTechEchartsTheme` 注册进 ECharts，零改源码 |
| **真机交互终端** | **`@xterm/xterm`** (+ `addon-fit` / `addon-webgl` / `addon-search`) | MIT | **VS Code**, Hyper, JupyterLab, Cloud Shell | 取代模拟 `<input>`，统一承载本地仿真终端与真容器 `docker exec` PTY 交互 Shell | 封装 `TerminalTransportAdapter`：无缝切换 `SimShellTransport` 与 `WsPtyTransport` |
| **实时多人协同画布** | **Yjs** (`yjs` + `y-protocols`) | MIT | JupyterLab, AFFiNE, Proton Docs, BlockSuite | v4.0+ 多红/多蓝大兵团实时协同编辑画布、标注与同步撤销，无锁防冲突 | 仅将画布拓扑子集映射至 `Y.Map`；权威裁判状态仍归 `ArenaMatchSession` 单写 |
| **桌面宿主与安装器** | **Electron 34** + **`electron-builder`** + **`electron-updater`** | MIT | VS Code, Slack, Figma, Discord, Postman | 正规多平台安装向导（NSIS / DMG / `.deb` / AppImage）、文件关联、自定义协议、差分签名更新与 `safeStorage` 钥匙串 | 封装 `PermissionCenter` IPC 门禁，统一管理敏感系统能力授权 |
| **云端后端框架** | **NestJS 11** (基于 Fastify 适配器) | MIT | Adidas, Roche, Capgemini, AutoZone, Autodesk | `cloud/control-plane/` 核心微服务框架——原生深度 OOP + 依赖注入 + 模块化边界 | 每个业务域对应独立 Nest Module，核心逻辑直接注入 `packages/net-core` 类 |
| **实时通信传输层** | **Socket.IO v4** (WebSocket + 自动重连 + Room 命名空间) | MIT | Microsoft Office Web, Trello, Zendesk | 云端红蓝房间实时投影推送、观战广播、WebTTY 双向流转发与心跳保活 | 复用官方 Room 鉴权中间件校验 Google JWT，不魔改协议帧 |
| **用户身份认证（云）** | **Google Identity Platform / Firebase Auth** + **`google-auth-library`** + **`openid-client`** | Apache-2.0 / MIT | Duolingo, NYTimes, Lyft, Alibaba | 正式云端用户注册/Google 登录/邮件登录（50,000 MAU 免费）与 OIDC ID Token 验签 | 封装在 `packages/auth-kit` 的 `GoogleIdentityProvider` 中 |
| **用户认证（桌面端）** | **RFC 8252 Loopback OAuth 2.0 + PKCE**（系统浏览器 + `127.0.0.1` 临时端口 + Electron `safeStorage`） | RFC 标准 | **VS Code, Postman, Slack, Linear, GitHub Desktop** | 桌面端安全调起系统浏览器完成 Google 登录，令牌经 OS DPAPI / Keychain 加密 | 独立 `electron/authOAuthLoopback.cjs`，零明文凭据落盘 |
| **企业私有化 IAM** | **Keycloak**（v6.0 企业扩展）/ **Better Auth**（开源 TS 备选） | Apache-2.0 / MIT | 银行/政府网安靶场、Red Hat OpenShift | 企业内网私有化版 SAML 2.0 / OIDC / LDAP / Kerberos 单点登录 | 实现同一个 `IIdentityProvider` 接口，零修改业务代码插拔 |
| **数据校验与契约** | **Zod** + **Ajv** + **`eemeli/yaml`** + **OpenAPI 3.1 (`@nestjs/swagger`)** | MIT / ISC | tRPC, Astro, Stripe SDK, Cloudflare | 全链路 DTO/拓扑/扩展包/Sigma YAML/Playbook 强类型 Schema 校验与自动 API 文档 | 替代手工字符串解析，杜绝畸形输入漏洞 |
| **结构化日志与观测** | **Pino** + **OpenTelemetry (`@opentelemetry/sdk-node`)** | MIT / Apache-2.0 | Fastify, Netflix, Shopify, GCP Cloud Trace | 云端高性能 JSON 日志（接入脱敏拦截器）+ 分布式链路追踪与性能指标 | 通过官方 OTLP Exporter 直连 Google Cloud Logging / Trace |
| **密码学原语与 JWT** | **Node `node:crypto`** + **`@noble/ciphers` / `curves` / `hashes`** + **`sm-crypto`** + **`jose`** | MIT | MetaMask, Signal 相关生态, Cloudflare Workers | 国际 AEAD/ECDH/Ed25519 + 国密 SM2/SM3/SM4 + 标准 RFC 7515/7519 JWT/JWS/JWE | `jose` 替代手工 Token/JWT 编解码；保留现有三阶段真实原语链路 |
| **真实 X.509 / PKI** | **`@peculiar/x509`** (+ WebCrypto / Node `crypto.webcrypto`) | MIT | 浏览器/Node 生态标准 X.509 签名与验证库 | 签发与密码学验证真实 ASN.1/PEM/DER X.509 v3 证书链（Root → Intermediate → Leaf SAN/EKU/CRL） | 封装进 `PkiX509Authority` 与现有 `pkiEngine.ts` 共存兼容旧存档 |
| **真机网络容器编排** | **Containerlab** (Nokia) + **Docker Engine** | BSD-3 / Apache-2.0 | Arista, Nokia, Cisco DevNet, 大厂网络实验室 | 声明式创建真实 Linux 命名空间容器与 `veth` 点对点物理链路拓扑 | `TopologyCompiler` 生成原生 `.clab.yml`，不魔改 Containerlab |
| **真实路由与防火墙** | **FRRouting (FRR)** + **Linux `nftables`** + **Open vSwitch (OVS)** | GPL-2.0 / Apache-2.0 | Cumulus/NVIDIA, AWS/Azure/GCP 网络实验室, SONiC | 真机模式下的真实 BGP/OSPF/RPKI 进程（`vtysh`）、真实内核包过滤/NAT 与 L2 交换镜像 | 通过容器镜像直接运行原版二进制，画布生成原生 `frr.conf` / `nftables.conf` |
| **真实 IDS 与流量取证** | **Suricata 7** + **Zeek** + **`tshark` (Wireshark CLI)** | GPL-2.0 / BSD-3 | 全球 90%+ SOC 与 NDR 商业平台核心 | 实时容器抓包、真实规则告警（`eve.json`）、全协议元数据日志与 `SSLKEYLOGFILE` 真 TLS 解密 | `LiveTelemetryPump` 仅消费原生 `eve.json`/`conn.log`/`tshark -T json` |
| **检测规则标准生态** | **SigmaHQ (`pySigma` / `sigma-cli`)** + **YARA-X** | LGPL-2.1 / BSD-3 | Elastic SIEM, Splunk, Microsoft Sentinel, VirusTotal | 蓝队检测工程工作台直接运行与回归校验标准 Sigma 规则与 YARA-X 规则 | 浏览器端提供轻量语法预检，后端/容器侧调用原生 `sigma`/`yara-x` 引擎 |
| **真实域控与靶机生态** | **Samba 4 AD DC** (GOAD 架构模式) + **OWASP Juice Shop / DVWA** + **OpenCanary / Cowrie** | GPL-3 / MIT / BSD | Orange Cyberdefense GOAD, OWASP, Thinkst | 真机模式下提供真实 Kerberos/LDAP/SMB 域控、现代 Web/API 漏洞靶机与高交互蜜罐 | 全部封锁在单台 VM 内部隔离 Containerlab 网桥，零公网外泄 |
| **真实隐蔽协议与抗审查** | **WireGuard / AmneziaWG** + **Xray-core / Sing-box** | GPL-2.0 / MPL-2.0 | 全球主流 VPN 与网络抗审查研究基准 | 真机 DPI 对抗场景下发射真实 WireGuard/Reality/TUIC/Hysteria2 流量供 Suricata/Zeek/USENIX-23 实测 | 容器化封装，零改造协议源码 |
| **红紫队标准知识库** | **MITRE ATT&CK STIX 2.1 (`attack-stix-data`)** + **Atomic Red Team** + **MITRE Caldera** | Apache-2.0 / MIT | CrowdStrike, Palo Alto, AttackIQ, 全球紫队 | 官方 14 战术 × 全部 Technique/Sub-Technique 权威数据源与标准化紫队剧本语义 | 定期同步官方 JSON 映射表，告别手工硬编码关键词正则 |
| **云端数据与存储** | **Google Cloud Firestore** + **Cloud Storage (GCS)** + **Cloud Run** + **Compute Engine Spot** | GCP 托管服务 | 全球云原生 SaaS 标准栈 | 控制面 Scale-to-Zero、文档数据库、`.pcap`/战报生命周期存储、按需 Spot 真机靶场算力 | 通过 OOP `IRepository` / `IArtifactStore` / `IRangeHostAdapter` 隔离云厂商依赖 |
| **云端基础设施 IaC** | **OpenTofu / Terraform (`hashicorp/google`)** | MPL-2.0 | HashiCorp / CNCF 基础设施即代码事实标准 | 声明式编排 VPC、防火墙、Cloud Run、Firestore、GCS、Artifact Registry 与预算告警 | 所有云端变更强制 `plan` 预演 + `gcloud help` 校验 + 书面授权 |
| **企业 CI 输出标准** | **SARIF 2.1.0 (OASIS Standard)** | OASIS Open | GitHub Code Scanning, GitLab SAST, VS Code | `netsketch-cli` 输出标准安全告警结果直连企业 CI/CD PR 门禁 | 严格遵循官方 SARIF 2.1.0 JSON Schema |
| **官方商业产品官网** | **Astro 5 + Starlight Docs + React Islands** | MIT | Google Firebase Blog, Cloudflare Docs, Netlify, Sentry | 公司首个旗舰产品官网与中英双语文档中心，极致 SEO 与秒开性能 | 复用 `packages/sketch-ui-kit` 手绘科技漫绘视觉组件，托管于 GCP Cloud CDN |

---

## 三、六大子系统精细化功能、组件与跨端联动蓝图

### 3.1 子系统一：手绘科技漫绘视觉设计系统（`packages/sketch-ui-kit`）

- **美学定位**：**彻底淘汰卡通红狐狸 / 蓝猫头鹰与绘本贴纸风**；坚守作者钟爱的**手绘 / 漫画基因**，进化为高颜值 **「手绘科技漫绘战术蓝图风（Cyber-Tech Hand-Drawn Graphic Blueprint）」**：
  - **线条语言**：0.3mm 精密钢笔墨线（`1.5px`）+ 利落漫绘排线斜纹阴影（Cross-Hatching）+ `Rough.js` 轻微手工抖动 SVG 边框 + 工程图纸定位角标刻度；
  - **色彩体系**：
    - **暗夜蓝图黑板（专业默认）**：深石板蓝黑 `#0E131D` 底板 + 极细工程坐标点阵 `#263248` + 高辨识赛博朱红（RED OPS `#F05252`）、战术钴蓝（BLUE SOC `#4F9CF9`）、情报荧光青（CRYPTO/DPI `#2DD4BF`）、警告琥珀（ALERT `#F59E0B`）；
    - **复古工程手绘稿纸（亮色主题）**：温润硫酸纸米白 `#F7F3E8` + 深炭钢笔墨线 `#1C2331` + 淡雅蓝图水彩洗色，长时间盯盘不刺眼；
  - **Gemini API 定制资产清单（全部 `gemini-nano-banana-3`, `1K`）**：
    - `tactical_blueprint_banner.png`（16:9 精密手绘科技漫绘红蓝攻防态势全景图）；
    - `red_ops_crest.png` & `blue_soc_crest.png`（红队精密钢笔渗透准星徽记 / 蓝队六边形纵深防御盾徽）；
    - 13 枚风格 100% 统一的等距手绘科技硬件图标（攻击机终端机架、NGFW/DPI 硬件机柜、核心路由器、交换机、服务器机柜、VPN 网关、负载均衡、CDN 边缘、DNS 根服、工作站、Wi-Fi AP、5G 基站、IoT 网关）。
- **包内可复用组件清单**：`SketchCard`、`SketchButton`、`SketchBadge`、`SketchDataTable`（包装 TanStack Table）、`SketchChartFrame`（包装 ECharts）、`TacticalHeader`、`SketchModal`、`SketchTopologyMiniPreview`——**本地桌面端、云端 Web 平台、未来产品官网三端共享同一套视觉语言**！

---

### 3.2 子系统二：独立可复用用户身份与云端双轨同步系统（`packages/auth-kit` + `packages/cloud-sync-kit`）

#### 组件与 OOP 类设计
1. **`IIdentityProvider`（接口契约）**：`signIn()`、`signOut()`、`getSession()`、`refreshToken()`、`verifyAccessToken(jwt)`、`onAuthStateChanged(cb)`。
   - 实现 1：`WebFirebaseGoogleProvider`（Web 端 Google 一键登录 + Email/Password）；
   - 实现 2：`ElectronLoopbackPkceProvider`（Electron 桌面端调用 `electron/authOAuthLoopback.cjs` 拉起系统浏览器走 RFC 8252 PKCE → 令牌交由 `electron/secureVault.cjs` 调 Electron `safeStorage` 加密存系统钥匙串）；
   - 实现 3：`EnterpriseOidcSamlProvider`（v6.0 对接企业 Keycloak / ADFS / Okta）。
2. **`SyncPolicyGuard`（独立解耦策略开关）**：
   - `mode = 'offline_only' | 'debug_anon_cloud' | 'prod_auth_required'`；
   - **本地存档历史读写永远返回 `allow: true`**；
   - 云端上传/下载按策略校验：v3.0–v4.0 调试期默认 `debug_anon_cloud`（免登录也可快速测通云上传下载）；上线发布时只需将云端环境变量与客户端构建宏切至 `prod_auth_required`，即刻锁死「必须 Google/SSO 登录才允许传云」且服务端返回 `401 AUTH_REQUIRED`。
3. **`CloudVaultSyncEngine`（本地 + 云端双轨同步）**：
   - 依赖注入 `ILocalSaveStore`（Electron 原子落盘 JSON / Web IndexedDB）与 `ICloudSaveAdapter`（HTTP REST 对接 Cloud Run `VaultModule`）；
   - 每个沙盘携带 `schemaVersion`、`contentSha256`、`revision`、`updatedAt`、`originDeviceId`；
   - 异地新设备登录后拉取个人云端清单，按需下载到本地，若双端同时修改同一沙盘，弹出**三向冲突解决对话框**（保留本地并覆盖云端 / 拉取云端覆盖本地 / 另存为新副本），绝不静默丢数据。

#### 登录与异地同步端到端联动时序

```mermaid
sequenceDiagram
  participant User as 安全队员 (桌面端/Web)
  participant App as NetSketch Client (auth-kit + cloud-sync-kit)
  participant Browser as 系统浏览器 (Google OAuth / Identity Platform)
  participant API as GCP Cloud Run Control Plane (NestJS AuthModule + VaultModule)
  participant Store as Firestore + Cloud Storage

  User->>App: 点击「使用 Google 账号登录」
  alt Electron 桌面端 (RFC 8252 PKCE)
    App->>Browser: 打开系统浏览器 OAuth 授权页 (带 PKCE code_challenge)
    Browser-->>App: 回调 http://127.0.0.1:<port>/callback?code=...
    App->>API: POST /api/v1/auth/exchange (code + code_verifier)
  else Cloud Web 平台 (同源)
    App->>Browser: Google Sign-In Popup / Redirect
    Browser-->>App: 返回 Google ID Token
    App->>API: POST /api/v1/auth/session (idToken)
  end
  API->>API: google-auth-library 验签 + 颁发 HttpOnly Secure 会话
  API-->>App: 返回用户档案 + 角色 RBAC + 短期令牌
  App->>App: Electron safeStorage 加密存盘 Refresh Token
  User->>App: 点击「同步云端历史沙盘」
  App->>App: SyncPolicyGuard.assertCloudAllowed(session, policy)
  App->>API: GET /api/v1/vault/scenarios (附本地 SHA-256 摘要清单)
  API->>Store: 查询该用户(及所属战队)云端拓扑元数据与加密对象
  Store-->>API: 返回差异列表与签名下载流
  API-->>App: 返回变更集 → 本地与云端双向合并落盘
```

---

### 3.3 子系统三：本地正规桌面应用（Electron + 权限批准中心 + 五大工作台）

- **五大独立工作台全面升维**：
  1. **`net-sim`（网络架构与混合仿真主工作台）**：新增顶部数据面模式切换器（`[SIM 3s 内存仿真]` / `[LOCAL DOCKER 本机容器]` / `[GCP LIVE 云端真机靶场]`）、`@xterm/xterm` 真终端与分屏对照、`SSLKEYLOGFILE` 导出、生产配置双向导入/导出；
  2. **`crypto-lab`（真实密码学与 PKI 实验室）**：集成 `@peculiar/x509` 真证书链签发/吊销/OCSP 模拟与 `jose` JWT 攻防实验；
  3. **`dpi-range`（DPI 抗审查与蓝队检测工程台）**：原有 USENIX-23 + Protocol Forge + 离线 PCAP 审计升级，新增 **Detection Bench（Suricata 7 / Sigma / YARA-X 回归评测台）** 与 **C2 Beacon IAT / DNS 隧道分析面板**；
  4. **`pvp-arena`（红蓝实战对抗竞技场）**：真接入 `ArenaMatchSession` 双世界消除房主透视、支持「局域网 HTTPS 房间」与「GCP 云端权威房间 / 真机容器对抗」一键切换、全员可用真实渗透工具链、完整 14 战术 ATT&CK v16 战报；
  5. **`compute-grid`（分布式算力与 SDN 编排网格）**：接入 `ComputeClusterRuntime`，升级 HTTPS 安全扫码桥接。
- **正规桌面软件工程规范**：
  - **安装与卸载**：`electron-builder` 输出正规 Windows **NSIS 安装向导**（许可协议页、自定义安装目录、开始菜单/桌面图标、注册表卸载项）、macOS **Universal `.dmg`**（`entitlements.mac.plist`）、Linux **`.deb` + `.AppImage`**；
  - **系统级集成**：注册 `.netsketch`（拓扑存档）与 `.nschallenge`（加密盲测包）操作系统文件关联（双击直接拉起对应工作台），注册 `netsketch://join?room=...` 深度链接；
  - **应用内权限批准中心（`electron/permissionCenter.cjs` + `PermissionCenterModal.tsx`）**：任何涉及宿主机敏感边界的能力（① 本地自定义目录读写、② 局域网 `0.0.0.0` HTTPS 服务开启、③ 本机 Docker/Containerlab 命令调用、④ 云端账号与沙盘联网同步）首次触发必弹出明确的风险与权限范围审批卡，记录审批时间与范围，随时可一键撤销。

---

### 3.4 子系统四：实时双模数据面与真实容器实战靶场引擎（`packages/dataplane-kit` + `cloud/range-agent/`）

- **核心设计（完美共存，绝不割裂）**：
  - 统一接口 `IDataPlaneDriver` 下挂三种驱动：
    - `InMemorySimDriver`：包装 `NetworkWorld`，零安装、离线 3 秒秒开，用于快速拓扑推演、算法教学与 CI 毫秒级断言；
    - `LocalContainerDriver`：本机已装 Docker/WSL2 Containerlab 时本地一键拉起真实容器；
    - `CloudRangeDriver`：连接 GCP Cloud Run 控制面，按需在云端拉起隔离 Spot GCE 真机容器靶场。
- **真实容器靶场内部架构（单台隔离 GCE Spot `e2-standard-4` / 本机 Linux Docker）**：
  - `TopologyCompiler` 将画布节点精准映射为**真实生产镜像**：
    - `router` → `frrouting/frr`（真 BGP/OSPF/RPKI，终端跑真 `vtysh`）；
    - `blue_firewall` → `alpine` + 真 `nftables` + `jasonish/suricata:7` + `zeek/zeek`（真内核包过滤 + 真 IDS/NSM）；
    - `dns_root` / 域控角色 → **Samba 4 AD DC** 容器（真 Kerberos KDC/LDAP/SMB，真实可跑 `impacket` Kerberoasting / AS-REP Roasting / NTLM Relay）；
    - `server`（Web/API 靶机）→ **Nginx + OWASP Juice Shop / 定制真实可利用容器**（真 SQLi / SSRF / JWT / 目录穿越，非前端假正则！）；
    - `honeypot` → **OpenCanary / Cowrie** 真蜜罐容器；
    - `red_attacker` → **精简实战红队容器（Kali Rolling 工具集：`nmap`、`impacket`、`curl`、`sqlmap`、`Responder`、`tshark`、`xray`/`wireguard-tools`）**。
  - **防外泄零信任网络边界**：所有容器链路通过 Containerlab 内部 `veth` 与无默认公网路由的隔离网桥互联，宿主机 `iptables FORWARD` 强制 DROP 靶机子网任何发往公网及 GCP Metadata (`169.254.169.254`) 的报文，100% 保障 GCP AUP 合规与宿主机安全！
  - **实时遥测回灌闭环**：`LiveTelemetryPump` 实时尾读 `Suricata eve.json`、`Zeek conn/dns/http/kerberos.log` 与 `tcpdump` 元数据，经 mTLS WebSocket 推送回 Cloud Run 再投影给红蓝双方画布——**红队在真 Kali PTY 敲下 `nmap -sS 172.16.10.20`，200ms 内手绘科技画布上飞出真实扫描包轨迹、蓝方 Suricata 节点弹出真实 SID 告警、Mini-Wireshark 同步落盘真实 `.pcap`！**

---

### 3.5 子系统五：Google Cloud 权威控制面与独立手绘科技 Web 平台（`cloud/control-plane/` + `cloud/web-portal/`）

- **后端工程 `cloud/control-plane/`（NestJS 11 深度 OOP 模块化，部署于 Cloud Run Scale-to-Zero）**：
  - `AuthModule`：集成 `packages/auth-kit`，校验 Google OAuth / Firebase ID Token 与 `SyncPolicyGuard`，颁发同源安全 Cookie 与短期 WS Token；
  - `VaultModule`：个人与战队云沙盘 CRUD、SHA-256 去重、Firestore 元数据 + GCS 加密存储对象（支持 30 天证据自动回收）；
  - `ArenaModule`：托管真实权威 `ArenaMatchSession`（双世界投影）、Socket.IO 分阵营房间隔离、防作弊 Intent 校验与赛后复盘落库；
  - `BlindChallengeModule`：蓝方上传架构存入加密 Firestore/Secret，红队仅通过权威接口攻打，**蓝方策略与 Flag 永不下发至任何红队客户端**；
  - `RangeOrchestratorModule`：调用官方 `@google-cloud/compute` SDK 按需创建/销毁隔离 Spot GCE 靶场 VM、强绑定 **90 分钟硬 TTL + 20 分钟无活跃连接自动销毁 + 单项目并发上限熔断 + 一键急停 Kill Switch**；
  - `DetectionModule`：云端批量回归评测接口，调用真实 Suricata/Sigma/ATT&CK STIX 2.1 生成覆盖率报告；
  - `AuditModule`：全量不可篡改结构化审计日志接入 Pino + Cloud Logging + OpenTelemetry。
- **独立 Cloud Web 平台 `cloud/web-portal/`（与 Control Plane 同源部署，不仅仅是本地附庸！）**：
  - 完整继承「手绘科技漫绘战术蓝图」高颜值视觉风格（复用 `packages/sketch-ui-kit`）；
  - 具备五大独立 Web 体验模块：① **在线零安装全功能沙盘与真机 WebTTY 控制台**；② **Google 账号中心与异地云端沙盘库**；③ **跨网多人红蓝对抗大厅 + 实时大屏观战席**；④ **全球/企业内部真·零泄露盲测挑战排行榜**；⑤ **战队 ATT&CK v16 技能矩阵与 Live Range 资源/预算实时监控面板**。

---

### 3.6 子系统六：公司首个旗舰产品官网与商业化门户（`website/` → Google Cloud 托管）

- **定位与时机**：待核心应用与真实容器实战靶场完全落地验证后（代际五 `v7.0.0`），以 **NetSketch Arena 作为公司第一个正式商业产品**，建设对标 Hack The Box Enterprise / Tailscale / Fly.io 水准的官方品牌网站。
- **技术栈**：**Astro 5 + `@astrojs/starlight`（中英双语文档中心）+ React Islands（复用 `packages/sketch-ui-kit`）**，部署于 **Google Cloud（Firebase Hosting / Cloud Storage + Cloud CDN + Cloud Armor WAF + 自定义域名）**。
- **核心页面矩阵**：
  1. **品牌首页（`/`）**：手绘科技漫绘风高冲击力 Hero + 内嵌交互式微型拓扑/DPI 实时演示画布 + 核心能力矩阵（真实容器实战靶场 / USENIX-23 DPI / 真密码学 / ATT&CK v16 / 现网数字孪生 CI）；
  2. **架构与安全白皮书页（`/architecture`）**：交互式架构图、GCP AUP 隔离安全边界、零泄露盲测原理与开源合规声明；
  3. **多平台正式下载中心（`/download`）**：Windows 签名 NSIS 安装包、macOS Universal DMG、Linux `.deb`/AppImage、自动同步最新 Release 的 `SHA256SUMS.txt` 与安装校验指引；
  4. **在线体验入口（`/app` → 跳转同品牌域名 `app.*`）**：一键进入 Google Cloud 托管的正式联网 Web 平台；
  5. **商业授权与企业私有化方案页（`/enterprise`）**：个人开源版 / 团队云端版 / 企业私有化离线版（含 Keycloak SSO + 专属定制靶场 + 商业授权许可）对比表与商务联系表单；
  6. **开发者与管理员文档中心（`/docs`）**：基于 Astro Starlight，覆盖快速上手、容器靶场编排指南、Suricata/Sigma 规则编写、CLI CI 集成与 OpenAPI 参考。

---

## 四、网页版托管与 Google Cloud 调试预算治理摘要

1. **网页版托管决策**：
   - **主生产 Web 平台（`app.*`）与未来官网（`www.*`）统一部署在 Google Cloud**：享有与 Control Plane 同源免 CORS、`HttpOnly; Secure; SameSite=Strict` 安全 Cookie、完整 CSP/HSTS/COOP 安全头、Cloud Armor WAF、亚太低延迟 CDN 与统一商业品牌域名；
   - **GitHub Pages（可选保留）**：仅作为零后端纯离线轻体验入口，向 Google Cloud 正式版与桌面签名安装器导流。
2. **HK\$1,000 调试经费与赠金治理**：
   - GCP 结算账号内的有效赠金（2,000+ HKD）由系统自动 100% 优先抵扣；
   - 进入云端部署微阶段时，严格按 `gcloud` CLI 四步安全规范（`gcloud help` 校验 → 参数与 `--dry-run` 核查 → 预演 → 逐项授权），首步配置 **HK\$1,000 预算告警**，配合 Cloud Run Scale-to-Zero（空闲 \$0）与 Spot GCE 90 分钟硬 TTL 自毁（约 HK\$0.30/小时），全力支撑**多次真实的双用户走 Google Cloud 红蓝容器对抗实机联调**且稳控在预算红线之内！
