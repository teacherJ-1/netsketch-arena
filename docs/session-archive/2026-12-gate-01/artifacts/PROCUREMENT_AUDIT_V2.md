> **归档说明**：2026-12-27 初始 CISO 采购视角从 0 测评报告（v2.0.0 起点审计，已脱敏）

# NetSketch Arena (v2.0.0) 高水平网络安全团队采购级全面技术测评报告

> **评审角色**：首席信息安全官（CISO / 安全研发 VP）× 首席红蓝攻防与网络靶场架构师  
> **受评对象**：`netsketch-arena` v2.0.0（源码目录：[netsketch-arena-main](../../../netsketch-arena-main)）  
> **采购定位假设**：面向**高水平实战安全队员**（高级渗透/红队、SOC/检测工程/蓝队、网络协议/抗审查研究人员、应急响应与安全架构师）的日常训练与演练平台选型  
> **测评方法**：0 基础全源码白盒审计（覆盖 `electron/`、`src/core/`、`src/engine/`、`src/worker/`、`src/hooks/`、`src/workspaces/`、`tests/`、CI 与许可证）+ 实机运行全量静态护栏与测试套件

---

## 一、高管采购结论总览（Executive Verdict）

> [!IMPORTANT]
> **最终采购结论：NO-GO（不予作为高水平队员主力实战训练靶场采购）；CONDITIONAL NICHE BUY（可低成本定向引入作为「网络协议 / DPI 抗审查研究沙盘 + 架构桌面推演 + 新人孵化」辅助工具）。**

**一句话定性**：  
NetSketch Arena v2.0.0 是开源社区里**工程纪律极高、网络控制面（BGP/OSPF/RPKI）与字节态 DPI（USENIX Security '23）完成度惊艳的纯前端/Electron 桌面仿真沙盘**；但它的本质仍是**内存级协议与状态机模拟器（In-Memory Simulator）**，而非面向精英攻防队员的**真实操作系统/内核/域控/容器化实战靶场（Live Cyber Range）**。与此同时，本次白盒代码审计在其「加密挑战包零知识承诺」「v2.0 双世界防房主透视」「局域网联机传输安全」「渗透引擎逻辑真实性」以及「AGPL-3.0 + 商业美术版权分离」五个方面发现了**明确的 P0/P1 级硬伤**，在未完成整改与商业授权前不具备直接纳入企业核心训练栈的条件。

### 1.1 实机工程基线验证（Live Verification）

在未修改任何源码的前提下，于当前环境（Node v24.18.0）实跑全部质量门禁：

| 门禁检查项 | 执行命令 | 实测结果 | 评价 |
| :--- | :--- | :--- | :--- |
| 静态规范与架构锁 | `npm run lint` | **PASS（0 Error / 0 Warning）** | ESLint 9 强制锁死单向分层与跨工作区隔离 |
| 严格类型检查 | `npm run typecheck` | **PASS（0 Error）** | `strict: true` + `noUncheckedIndexedAccess: true`，含 `tests/` |
| 单元/组件/模糊测试 | `npm test` | **PASS（27 Suites / 204 Tests / 6.91s）** | 覆盖加密、BGP/OSPF、DPI、沙盒、安全回归与 1000+ Fuzz |
| PCAP 标准兼容性（CI 校验） | `tshark -r ... -V` | 已集成于 [ci.yml](../../../.github/workflows/ci.yml#L34-L66) | 强制 0 `Malformed Packet`，真实可用 Wireshark 解包 |

### 1.2 六维加权采购评分矩阵（面向高水平实战队员）

```xychart-beta
    title "NetSketch Arena v2.0 采购六维评分（满分 100，红线基准 80）"
    x-axis ["工程质量与护栏", "L1-L3网络控制面", "DPI与抗审查实验", "密码学与PKI深度", "红蓝实战攻防真实性", "企业治理与合规"]
    y-axis "得分 (0-100)" 0 --> 100
    bar [90, 78, 84, 66, 36, 48]
    line [80, 80, 80, 80, 80, 80]
```

| 评估维度 | 权重 | 得分 | 面向「高水平队员」的核心评语 |
| :--- | :---: | :---: | :--- |
| **1. 软件工程质量与宿主架构卫生** | 15% | **90 / 100** | 罕见的高标准工程纪律（单向依赖锁、400 行红线、原子落盘、递归脱敏、Worker 熔断）。主要扣分项为 v2.0 三个 OOP 内核未接入生产 UI 与 `ARENA_PRESET_IDS` 全错 |
| **2. 网络 L1–L3 控制面与流量仿真** | 20% | **78 / 100** | Multi-Area OSPF、eBGP/iBGP RR、RPKI ROV、Gao-Rexford Valley-Free、RTBH `65535:666`、5-Tuple ECMP、802.1Q/STP 与标准 `.pcap` 导出超出同类图形工具一个量级；但缺乏真实异步控制面报文交互、IPsec/GRE 真隧道加密协商与内核协议栈边界行为 |
| **3. DPI / 抗审查协议实验能力** | 15% | **84 / 100** | **全场最大黑马资产**。纯字节态解析 TLS SNI/ALPN/JA4、QUIC Long Header、WireGuard 148B 魔数、Wu et al. USENIX '23 Popcount + 5 条豁免规则、零 `eval` AST 限步脚本与离线 PCAP 回放审计，具备真实研究/演示价值 |
| **4. 密码学与 PKI 实战深度** | 15% | **66 / 100** | 真正跑 OpenSSL/`@noble/*`/`sm-crypto` 原语 + 恒定时间比对 + 失败关闭 LRU 是硬核加分项；但对称密钥靠共享 `wireKeyStore` 传递、WPA3/TLS1.3/WireGuard 缺失真实握手状态机、PKI 仅为 JSON 字段比对、无 `SSLKEYLOGFILE` 真 TLS 解密取证 |
| **5. 红蓝攻防与渗透/检测真实性** | 25% | **36 / 100** | **采购一票否决区**。无真实 OS/内核/AD/K8s/Web/二进制环境；渗透仅 6 个脚本化按钮且存在违背安全常识的判定逻辑；IPS 靠上帝视角 `attackKind` 标签封禁；无 Suricata/Zeek/Sigma/SIEM/EDR 闭环；离线加密挑战包存在致命静态密钥泄露 |
| **6. 多人运营、安全与法务合规** | 10% | **48 / 100** | AGPL-3.0-only 传染性风险 + 美术品牌 `All Rights Reserved` 分离；LAN 联机明文 HTTP 裸传 Token；无 SSO/RBAC/审计合规与集中式 Headless 裁判服务端 |
| **加权综合得分** | **100%** | **63.6 / 100** | **优秀协议/DPI 教学与推演沙盘，但远未达到高水平安全战队实战训练门槛（≥80）** |

---

## 二、系统架构解剖：宣称架构 vs. 真实运行态

文档 [ARCHITECTURE.md](../../../docs/ARCHITECTURE.md#L7-L44) 与主入口 [HubWorkspace.tsx](../../../src/workspaces/hub/HubWorkspace.tsx#L176-L177) 宣称 v2.0 完成了「1 Hub + 5 物理隔离工作台 + 5 套 OOP 共享内核（含双世界防房主透视 `ArenaMatchSession`）」重构。**但白盒全仓静态追踪揭示了真实接线状态**：

```mermaid
flowchart TB
  Hub["HubWorkspace (主启动台)"]
  W1["net-sim (网络仿真)"]
  W2["crypto-lab (密码学实验室)"]
  W3["dpi-range (GFW DPI 靶场)"]
  W4["pvp-arena (红蓝联机竞技场)"]
  W5["compute-grid (JS 分布式算力网格)"]

  C_Crypto["src/core: CryptoRuntime (已真实接入)"]
  C_Dpi["src/core: DpiEngine (已真实接入)"]
  C_Orphan["src/core 孤岛内核: NetworkWorld / ArenaMatchSession / ComputeClusterRuntime (仅单测调用, 生产UI零引用)"]
  Legacy["传统全局单实例 Zustand Stores (useTopologyStore / useSessionStore / useArenaStore)"]
  LAN["Electron LAN HTTP+SSE 明文服务器 (0.0.0.0)"]

  Hub --> W1 & W2 & W3 & W4 & W5
  W2 --> C_Crypto
  W3 --> C_Dpi
  W1 --> Legacy
  W4 --> Legacy
  W5 --> Legacy
  W4 -.->|"未接入双世界隔离"| C_Orphan
  Legacy <-->|"Renderer 充当权威裁判"| LAN
```

### 2.1 值得高级工程师认可的五大真正亮点

1. **极高的工程护栏与代码可维护性**：
   - [eslint.config.mjs](../../../eslint.config.mjs#L42-L148) 明确通过 `no-restricted-imports` 锁死了 `src/core/**`、`src/engine/**`、`src/worker/**` 禁止引入 React/Zustand，且 6 个工作区禁止横向互引，同时强制单文件不超过 400 行、`@typescript-eslint/no-explicit-any: error`。在二次开发评估中，这意味着**代码底子干净、无泥球重构成本**。
2. **国内开源项目中极为罕见的「纯字节态 USENIX '23 DPI 引擎」**：
   - [gfwUsenixEngine.ts](../../../src/engine/dpi/gfwUsenixEngine.ts#L218-L454) 与 [wireParser.ts](../../../src/engine/dpi/wireParser.ts#L53-L264) 严格遵守「只看原始字节、不读协议名」原则：真实计算字节汉明权重（Popcount LUT）、香农熵、Wu et al. USENIX Security '23 的 5 条豁免规则、真实解析 TLS ClientHello 二进制扩展提取 SNI/ALPN 并计算 JA4 指纹、匹配 RFC 9000 QUIC Long Header 与 WireGuard 148 字节 Type-1 `01 00 00 00` 魔数，并内置零 `eval` 限步（1024 步）自定义 DPI AST 虚拟机 [dpiScriptVm.ts](../../../src/engine/dpi/dpiScriptVm.ts#L12-L176) 与 `.pcap/.pcapng` 导入回放 [pcapImporter.ts](../../../src/engine/pcapImporter.ts#L247-L428)。
3. **扎实的路由控制面仿真（BGP / OSPF / ECMP / Anycast / STP）**：
   - [bgpEngine.ts](../../../src/engine/bgpEngine.ts#L45-L399) 实现了 RFC 4271 选路（含不跨 eBGP 泄露 `LOCAL_PREF`、同邻居 AS 比较 MED、iBGP Route Reflector `clusterList` 与 `originatorId` 防环）、子前缀劫持（`/25` 压过 `/24`）、RFC 6811 RPKI ROA 校验、Gao-Rexford Valley-Free 路由泄露检测与 `65535:666` RTBH 黑洞社区。
   - [routingProtocolEngine.ts](../../../src/engine/routingProtocolEngine.ts#L26-L351) 实现了 100 Gbps 参考带宽多区域 OSPF（Area 0 强制中转、`O` 优先于 `O IA`、Stub 默认路由汇总、等代价多路径收集）与 5 元组哈希 ECMP 转发 [routerEngine.ts](../../../src/engine/routerEngine.ts#L168-L195)。
4. **桌面宿主安全基线与生产级防御细节**：
   - [main.cjs](../../../electron/main.cjs#L285-L347) 强制 `sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`、自定义 `app://netsketch/` 隔离协议、外链弹窗与导航拦截、全局拒绝摄像头/定位等浏览器权限；
   - [diagnostics.cjs](../../../electron/diagnostics.cjs#L50-L92) 实现了递归对象/数组脱敏（安全处理循环引用、`BigInt`、`Error`、Windows 路径与令牌）与轮转 JSONL 日志；
   - [updater.cjs](../../../electron/updater.cjs#L238-L295) 强制 SHA-256/512 恒定时间校验且绑定清单 URL 防 IPC SSRF；
   - [useNodeRuntimeEngine.ts](../../../src/hooks/useNodeRuntimeEngine.ts#L221-L295) 为算力沙盒 Worker 配置了 2500ms 死循环看门狗超时强杀与自动重建。
5. **前瞻性的「沙盘 → 生产配置」导出雏形**：
   - [blueprintExporter.ts](../../../src/engine/blueprintExporter.ts#L45-L319) 支持将画布拓扑导出为 `nftables`、`Suricata 7`、`Nginx`、`FRRouting`、`WireGuard/AmneziaWG`、`Xray VLESS-Reality` 以及 `Containerlab YAML`——这为后续向「真实容器靶场」演进埋下了极好的接口伏笔。

---

## 三、白盒代码审计实锤缺陷与红旗清单（P0 / P1 / P2）

以下所有问题均直接定位于源码文件与行号，是采购决策与后续整改验收的**硬依据**。

### 🔴 P0 级（致命缺陷 / 虚假安全保证 / 核心功能断链）

> [!CAUTION]
> **P0-1：离线加密挑战包（`.nschallenge.json`）存在致命静态密钥派生漏洞——「零知识加密防偷看」完全失效**
> - **源码证据**：UI 承诺见 [SealedChallengePanel.tsx](../../../src/components/arena/SealedChallengePanel.tsx#L60-L61)（明确宣称*「无主密钥时任何人（包括开发者）均无法解密查看蓝方配置」*）；实际实现见 [sealedChallenge.ts](../../../src/engine/arena/sealedChallenge.ts#L106-L108)、[sealedChallenge.ts](../../../src/engine/arena/sealedChallenge.ts#L196-L201) 与 [sealedChallenge.ts](../../../src/engine/arena/sealedChallenge.ts#L284-L294)。
> - **漏洞原理**：虽然 `masterEncryptedBlueprint` 确实用了 Scrypt + XChaCha20-Poly1305，但为了离线运行黑盒评测，同一 JSON 文件内附带了 `blackBoxCapsule`（包含全部蓝方节点的 ACL、WAF、DPI、蜜罐、路由及**明文 `FLAG{...}`**），而解密它的密钥为：
>   ```text
>   capKey = SHA256("netsketch-sealed-eval-v1|" + pkg.challengeId + "|" + pkg.createdAt)
>   ```
>   `challengeId`、`createdAt`、`nonceHex`、`ciphertextB64` **全部以明文写在同一个 JSON 文件里**。
> - **高水平队员影响**：任何红队成员用 5 行 Python/Node 脚本即可在 **50ms 内零密钥解出蓝方全部布防与明文 Flag**。该机制用于高水平红蓝盲测考核属于典型的「Security by Obscurity」，必须改为服务端权威评测或彻底下线该虚假安全承诺。

> [!CAUTION]
> **P0-2：v2.0 宣称的「双世界战争迷雾消除房主透视」未接入生产 UI（架构空转）**
> - **源码证据**：[ArenaMatchSession.ts](../../../src/core/arena/ArenaMatchSession.ts#L37-L168) 的注释宣称严格分离 `authoritativeWorld` 与 `getProjectedSnapshot(playerId)` 消除房主透视，但全仓检索证实 `ArenaMatchSession`、`NetworkWorld`、`ComputeClusterRuntime` 在 `src/workspaces/**` 与 `src/hooks/**` 中 **0 处调用**（仅在 `HubWorkspace.tsx` 文案字符串与单元测试中出现）。
> - **实际运行逻辑**：[PvpArenaWorkspace.tsx](../../../src/workspaces/pvp-arena/PvpArenaWorkspace.tsx#L68) 与 [useLanArena.ts](../../../src/hooks/useLanArena.ts#L50-L68) 仍直接读写单一全局 `useTopologyStore`。房主只要参战（扮演红或蓝方），本机 UI 内存直接持有全量未脱敏拓扑与配置（且打开 DevTools 即可读取全部对手状态）。

> [!CAUTION]
> **P0-3：竞技场工作台地图白名单 5/5 全部拼错 + 联机红队客户端被彻底禁掉「渗透武器库」**
> - **源码证据 1**：[PvpArenaWorkspace.tsx](../../../src/workspaces/pvp-arena/PvpArenaWorkspace.tsx#L20-L26) 定义的 `ARENA_PRESET_IDS`（`'enterprise-zero-trust'`、`'blank-red-blue-arena'`、`'enterprise-soc-dmz'`、`'global-isp-bgp'`、`'campus-wifi-roaming'`）与 `src/engine/presets/*.ts` 中实际注册 ID（`'enterprise-zero-trust-cyberrange'`、`'blank-redblue-arena'`、`'enterprise-arena'`、`'global-isp-cloud'`、`'all-protocol-iot'`）**无一命中**，导致过滤器返回空数组并静默回退到 `SCENARIO_PRESETS.slice(0, 4)`。
> - **源码证据 2**：[ProPentestSection.tsx](../../../src/components/panels/ProPentestSection.tsx#L42-L54) 在 `arena.sessionMode === 'client'` 时直接拦截拒绝所有远程红队队员执行高级渗透；即便是房主本地执行 `executePentestOperation`，也**完全不产生 `SimPacket`/PCAP 抓包记录**（蓝方 SOC 零流量可见性），且**不会回写 `room.flagCaptured = true`** 触发竞技场胜利判定。

---

### 🟠 P1 级（高水平训练不可接受的攻防失真、网络安全缺陷与法务红旗）

| 编号 | 类别 | 代码定位 | 问题实质与对高水平队员的负面影响 |
| :--- | :--- | :--- | :--- |
| **P1-1** | **联机传输安全** | [lanArenaServer.cjs](../../../electron/lanArenaServer.cjs#L155-L303)<br>[lanNodeBridge.cjs](../../../electron/lanNodeBridge.cjs#L102-L127) | 监听 `0.0.0.0` 全明文 HTTP（无 TLS/WSS），房间 Token 直接拼在 URL `?t=` 中，Cookie 无 `Secure` 标志。尽管快照包体有应用层 E2EE，但**入房 `POST /api/arena/join` 返回的 `playerSecret` 与 `t` 均以明文 HTTP 传输**——在安全公司内网训练 VLAN 中，任何队员抓包即可劫持他人或对手会话 |
| **P1-2** | **零鉴权伪 SSH** | [terminalNetCommands.ts](../../../src/engine/terminalNetCommands.ts#L352-L380)<br>[appServiceStage.ts](../../../src/engine/pipeline/appServiceStage.ts#L26-L65) | `ssh user@target <cmd>` **无口令校验、无 SSH 公钥鉴权、甚至未发 `SYN` 标志检查 22 端口是否开放**，只要发包结果摘要不含 `"block"/"fail"` 即直接透传调用 `onRunRemoteCommand`。实战训练中完全失真 |
| **P1-3** | **渗透逻辑违背安全常识** | [pentestEngine.ts](../../../src/engine/pentestEngine.ts#L191-L280)<br>[pentestPolicy.ts](../../../src/engine/pentestPolicy.ts#L95-L125) | 仅 6 种固化技法且判定极其粗糙：① **路径穿越把「开 80 端口或未启用加密」等同于存在任意文件读取，开启 HTTPS 即可「修复」目录穿越**（L191）；② **凭据喷洒只要 22/3389/88/389/636 任一开放且未开 `ipsAutoBlock` 即 100% 必成**（L226–257）；③ **内网横向移动只要跳板激活且目标存在任意开放端口即 100% 必成**（L276），且 ACL 检查竟统一写死按 `HTTP:80` 匹配（`pentestPolicy.ts:125`） |
| **P1-4** | **上帝视角 IPS & 破墙 TLS 透视** | [ipsSpanStage.ts](../../../src/engine/pipeline/ipsSpanStage.ts#L63-L127)<br>[httpServiceHandler.ts](../../../src/engine/pipeline/httpServiceHandler.ts#L4-L195) | ① `ipsAutoBlock` 直接读取引擎内部标签 `ctx.attackKind !== 'none'` 封禁（L112），而非真实特征/行为检测；② `canInspectL7`（L63–69）赋予所有 `blue_firewall` 无需配置 TLS 解密代理证书/私钥即可直接窥探 TLS 1.3 明文 L7 载荷的特权，误导蓝队边界认知；③ HTTP Session Token 用 32 位确定性 FNV-1a 哈希生成，SQLi 为 4 条固定正则返回硬编码假库 `$2b$10$demo_leaked` |
| **P1-5** | **密码学/PCAP 协议层缺口** | [cryptoBackend.cjs](../../../electron/cryptoBackend.cjs#L25-L35)<br>[cryptoBackend.cjs](../../../electron/cryptoBackend.cjs#L207)<br>[pkiEngine.ts](../../../src/engine/pkiEngine.ts#L16-L114)<br>[pcapExporter.ts](../../../src/engine/pcapExporter.ts#L190-L203) | ① 对称密钥靠进程全局 `wireKeyStore.get(envelopeId)` 跨主机共享，而非真实密钥协商；② `wpa3-sae` 实为裸 AES-256-GCM（无 Dragonfly PAKE）；`tls13`/`wireguard` 仅为单次 ECDH+HKDF 封装（无真实状态机与 Record Layer）；③ PKI 验签仅校验 JSON 字段（`validFromTick`/`revoked`/`issuerCaId`），无真实 X.509 ASN.1 证书链、OCSP/CRL 签名校验；④ `.pcap` 的 IPsec ESP ICV 为固定 XOR 填充，且缺少真实 TLS 握手记录与 `SSLKEYLOGFILE` 导出 |
| **P1-6** | **ATT&CK 与 MTTD/MTTR 浅层化** | [postMortemEngine.ts](../../../src/engine/postMortemEngine.ts#L31-L110) | 仅映射 7 个战术（缺少 Execution / Persistence / Privilege Escalation / Defense Evasion / Discovery / Collection 等核心战术），无任何 Technique ID（如 `T1558.003`）；分类靠中英文关键词正则；MTTD/MTTR 仅计算全局第一条红队日志与第一条蓝队日志的时间差，无法用于严肃的 SOC 复盘评估 |
| **P1-7** | **AGPL-3.0 + 资产版权分离法律风险** | [LICENSE](../../../LICENSE)<br>[ASSETS_LICENSE.md](../../../ASSETS_LICENSE.md#L1-L26) | 源码为强传染性 `AGPL-3.0-only`（企业若部署内网 Web 靶场或二开闭源模块，依法触发 AGPL 第 13 条源码披露义务）；且 `public/assets/` 与品牌视觉为 `All Rights Reserved`，任何二次定制分发必须另购商业授权或重做全部美术资源 |

---

### 🟡 P2 级（工程边界与运营运维瑕疵）

1. **JS 分布式算力沙盒仍依赖 `new Function` + 黑名单词法过滤**：[sandboxExecutor.ts](../../../src/engine/nodeRuntime/sandboxExecutor.ts#L85-L123) 与 [sandboxValidator.ts](../../../src/engine/nodeRuntime/sandboxValidator.ts#L16-L181) 虽然做了 Worker 全局变量抹除、原型链冻结与 2500ms 强杀，但黑名单无法从理论上杜绝动态属性拼接（如 `['con','struc','tor'].join('')`），也无法防止单次同步分配超大 TypedArray 触发内存炸弹 OOM，且 [lanNodeBridge.cjs](../../../electron/lanNodeBridge.cjs#L40) 被迫在浏览器端放开 `script-src 'unsafe-inline' 'unsafe-eval'`。
2. **模拟终端与真实渗透工具生态完全割裂**：[terminalEngine.ts](../../../src/engine/terminalEngine.ts#L17-L24) 仅内置 40 条模拟命令（且 `/etc/*`、`ps`、`free`、`nmap` 均为前端合成字符串），队员无法使用真实的 `impacket`、`BloodHound`、`nmap -sV --script`、`sqlmap`、`mitmproxy`、`scapy`、`tshark`、`metasploit`、`sliver` 或 `gdb`。
3. **版本文档与仓库卫生小瑕疵**：[SECURITY.md](../../../SECURITY.md#L5-L8) 支持版本仍停留在 `1.0.x` 未更新至 `2.0.0`；仓库根目录遗留了 Windows PowerShell 系统缓存文件 `Microsoft/Windows/PowerShell/ModuleAnalysisCache`。

---

## 四、对标行业顶级专业工具的差距矩阵

作为顶级网络安全公司的高管与技术负责人，我们的**高水平队员**日常真正在用什么工具训练？以下是 **NetSketch Arena v2.0** 与专业工具栈的逐项硬核对标：

| 训练领域 | 精英团队现役专业工具栈 | NetSketch Arena v2.0 现状 | 核心差距判定 |
| :--- | :--- | :--- | :--- |
| **网络拓扑与路由仿真** | **Containerlab**、**EVE-NG Pro**、GNS3、FRR/Bird/SONiC 真实容器镜像 | 纯内存 L1–L7 引擎（BGP/OSPF/RPKI/ECMP/STP/NAT/VLAN）+ 静态导出 `.clab.yml`/`frr.conf` | **速度与直观性完胜（3 秒零 VM 启动）**，但缺少真实路由进程交互、TCP 拥塞/分片边界行为与真实硬件/NOS CLI（Cisco IOS-XR / Junos / Arista EOS / FRR `vtysh`） |
| **红队渗透与内网域控** | **Ludus + GOAD**（真实 Active Directory）、Hack The Box Pro Labs、Sliver/Cobalt Strike、Impacket、BloodHound | 6 个按钮的 `pentestEngine.ts` + 模拟 `curl`/`ssh` | **代差悬殊（不可替代）**。完全没有真实 Windows/Linux 内核、AD/Kerberos/NTLM、提权、免杀、横向凭证窃取、Web/中间件 CVE 利用链与云/K8s 逃逸 |
| **蓝队检测工程与 SOC** | **Suricata 7 + Zeek + Arkime**、Elastic SIEM / Splunk / Wazuh、**Sigma / YARA**、Velociraptor、OSQuery | 简易正则 WAF + `ctx.attackKind` 标签 IPS + 300 条内存日志 | **代差悬殊（不可替代）**。蓝队无法编写并回归验证真实 Suricata/Sigma/YARA 规则，无主机侧 EDR/Sysmon/Auditd 遥测，无真实告警降噪与溯源调查流 |
| **协议取证与抓包分析** | **Wireshark / tshark**（真网卡抓包 + `SSLKEYLOGFILE` 解密 + TCP 流重组）、Scapy、Moloch | 合成 Libpcap 2.4 导出 + 网页版 Mini-Wireshark + 16MB `.pcapng` 导入 | **教学演示优秀，实战取证不足**。缺乏真实分片重组、真实 TLS 握手解密、HTTP/2-HTTP/3 多路复用帧解码与大流量 PCAP（GB 级）威胁狩猎能力 |
| **DPI 抗审查与隐蔽信道** | 自建 VM + **GFW 规则实验床** + Sing-box / Xray / AmneziaWG + Scapy + eBPF XDP | **内置 USENIX '23 字节态 DPI + Protocol Forge + 自定义 AST 规则 + 离线 PCAP 审计** | **差异化优势最强项！** 虽仍为合成首包为主（缺真实多包流时序/IAT/包长分布与内核 XDP 实测），但做「协议混淆原理推演与规则快速原验证」效率极高 |
| **紫队演练与靶场治理** | **MITRE Caldera**、AttackIQ / Picus（BAS）、Cyberbit、RangeForce（含 SSO/LMS/多租户集群） | 单机 Electron 宿主承载 ≤24 人 LAN 房间、无 SSO/RBAC/数据库/持久化战报库 | **企业运营能力缺失**。无法支撑百人级安全团队常态化排课、考核防作弊、个人能力画像与跨地域安全协作 |

---

## 五、高管与顶尖技术员的「期望功能清单（采购准入与演进 PRD）」

如果原作者团队或我司研发团队愿意将该项目的**优秀骨架（低延迟画布 + 严密工程结构 + USENIX DPI + 蓝图导出）**升级为真正能进入高水平安全团队日常训练栈的专业产品，我们提出如下分三级需求清单（PRD）：

### 🥇 Tier 1：采购准入前置门禁（Must-Have Blockers — 不解决不予采购）

1. **真·服务端权威裁判架构（Headless Cyber Range Server + TLS/mTLS）**
   - 将仿真引擎与裁判状态机抽离为独立无头服务端（Node/Go + Docker 化部署），彻底消灭「房主浏览器即服务端」带来的房主透视（真落地 `ArenaMatchSession` 双世界投影）与离线 `.nschallenge.json` 静态密钥泄露问题。
   - 所有 LAN/WAN 联机通信强制 **HTTPS + WSS / mTLS**，移除 URL 明文 Token 传递，支持 `HttpOnly; Secure; SameSite=Strict` 会话票据与短期 JWT。
   - 立即修复 `PvpArenaWorkspace` 的 5 个失效 preset ID 映射，并打通联机客户端的完整攻防指令与实时 PCAP 同步。
2. **混合真实容器数据面桥接（Hybrid Real-Container Data Plane — 最关键的质变功能！）**
   - 将现有的单向 [blueprintExporter.ts](../../../src/engine/blueprintExporter.ts) 升级为**双向实时编排控制面**：
     - 队员在 NetSketch 画布拖拽设计拓扑、路由、防火墙与蜜罐；
     - 后端通过 **Containerlab / Docker / Firecracker API** 一键拉起真实容器集群（FRR 路由器、Linux `nftables` 防火墙、真实 Suricata/Zeek 探针、真实靶机容器如 DVWA / Juice Shop / Active Directory Samba4 / K8s Kind / Kali 攻击机）；
     - 节点内置真实 **WebSocket PTY（xterm.js）直连容器 Bash / `vtysh`**，允许队员运行真实的 `nmap`、`impacket`、`sqlmap`、`sliver`、`tshark`；
     - 容器间 `veth` 通过轻量级 **eBPF / NetFlow / Zeek Telemetry Agent** 将真实流量、拦截事件与实时 `.pcap` 反向映射回 NetSketch 可视化画布（保留 60 FPS 态势感知动画 + DVR 时间轴回放）。
3. **企业商业授权与专业去卡通化 SOC 视图**
   - 提供清晰的**闭源企业商业许可（解除 AGPL-3.0 传染性 + 明确资产商用权限）**与纯内网离线安装包。
   - 提供独立的「SOC Tactical / Enterprise Pro」主题模式：去除红狐狸/蓝猫头鹰手绘卡通元素，替换为符合军工/大厂 SOC 审美的高密度暗黑矢量拓扑符号（标准 RFC/Cisco/NIST 图标）。

### 🥈 Tier 2：高水平红蓝队员真正会高频使用的专业内核能力

4. **真实检测工程工作台（Detection Engineering & Rule Regression Bench）**
   - 淘汰标签式 `ctx.attackKind` IPS 与简单正则 WAF；内嵌或对接真实 **Suricata 7 规则校验引擎 + Sigma 规则转译/测试器 + YARA 扫描器**。
   - 允许蓝队导入企业真实流量 PCAP（或红队实打流量）批量跑规则回归，自动输出 **TP / FP / TN / FN、精确率、召回率、规则耗时（性能剖析）**，并支持红队针对性地做规则绕过（分块传输、HTTP 走私、编码变异、协议混淆）形成真正的紫队攻防闭环。
5. **高保真企业内网与云原生攻防协议栈**
   - **Active Directory & 身份认证模块**：真实建模 Kerberos（AS-REQ/TGS-REQ、Kerberoasting、AS-REP Roasting、委派攻击、Golden/Silver Ticket）、NTLM Relay、SMB Signing、LDAP/LDAPS、OAuth2/OIDC 与 JWT 验签缺陷。
   - **真实 TLS/mTLS 与 PKI 实验室**：接入真实 ASN.1/X.509 证书生成与链路校验（支持自建 Root/Intermediate CA、CRL/OCSP Stapling、SNI/SAN 通配符、双向 mTLS 认证、真正的 TLS Inspection MITM 代理证书注入逻辑），并支持导出配套 `SSLKEYLOGFILE` 供队员在 Wireshark 中练习真解密。
   - **云原生与微隔离建模**：增加 AWS/GCP/K8s 元数据服务（IMDSv1 vs IMDSv2 SSRF 真实差异）、K8s NetworkPolicy、Ingress WAF、Service Mesh（Istio mTLS）东西向微隔离演练模板。
6. **把 USENIX '23 DPI 实验室升级为「C2 隐蔽信道与高级抗检测对抗场」**
   - 在现有极佳的字节态 DPI 内核基础上，补齐**多包流级行为特征**：包长分布直方图（Packet Length Distribution）、包到达时间间隔（IAT / Beacon Jitter 周期性 FFT 检测）、上下行字节比、TLS Encrypted Client Hello (ECH)、真实 QUIC Initial 密钥派生解密、以及 **Malleable C2 Profile / DNS Tunneling / DoH C2 流量特征对抗**。
   - 支持**双向 PCAP 差量对比（Diff）**与真实 `tshark` 过滤器语法（而非子集模拟）。
7. **标准 MITRE ATT&CK v16 紫队编排与真实攻防复盘引擎**
   - 将复盘报告从 7 战术关键词匹配升级为完整的 **14 战术 × Technique / Sub-Technique ID（如 `T1190`、`T1558.003`、`T1071.004`）**矩阵；
   - 支持用 YAML/JSON 编写**紫队自动化攻击剧本（兼容 Atomic Red Team 原子测试语义）**，自动生成「蓝队检测覆盖率热力图（Detection Coverage Matrix）」与按每条攻击链单独精确计算的 MTTD / MTTR / Dwell Time。

### 🥉 Tier 3：企业级靶场治理、协同与 DevSecOps 集成

8. **企业身份治理与全链路审计（IAM / LMS / Multi-Team Collaboration）**
   - 对接企业 **OIDC / SAML 2.0 / LDAP SSO**；提供讲师/裁判/红队队长/红队队员/蓝队队长/SOC 分析师/高管审计员的多级 RBAC；
   - 支持多红/多蓝大兵团并发协同（持久化后端存储 + 战报数据库 + 导出 PDF/HTML 高管复盘报告 + 学员 ATT&CK 个人技能雷达图与历史成长曲线）。
9. **反向导入生产配置 + CI/CD 策略变更预演（Digital Twin NetSec CI）**
   - 提供无头命令行工具 `netsketch-cli`，支持把企业现网真实的 **FRR / Cisco / `nftables` / Suricata / AWS Security Group / K8s NetworkPolicy** 反向解析进沙盘，在变更上线前跑自动化 Reachability & Security Assertion 断言（如「确认 DMZ 永不可直达核心库」「确认某 BGP 策略变更不触发 Valley-Free 泄露」），让工具从「训练玩具」跃升为「生产级安全架构数字孪生」。

---

## 六、采购落地策略建议（给管理层的三种选项）

| 落地选项 | 适用场景 | 预算与周期 | 建议评级 |
| :--- | :--- | :--- | :---: |
| **方案 A：暂不采购，主力训练仍采用专业实机栈** | 高水平红蓝队员日常实战考核（主力用 **Containerlab + Ludus/GOAD + HTB Enterprise / Cyberbit + Suricata/Zeek/Elastic**） | 维持现有专业靶场预算 | ⭐⭐⭐⭐⭐ **（主力训练首选）** |
| **方案 B：低成本定向引入（辅助工具定位）** | 仅在**商业授权合规前提下**，将其作为：① BGP/OSPF/RPKI 故障与劫持桌面推演白板；② USENIX '23 DPI 与隐蔽协议研究沙盘；③ 校招/初级安全工程师网络与密码学入门教具；④ 售前/客户侧攻防架构演示工具 | 极低（谈一次性企业内部使用商业授权 + 要求先修 P0） | ⭐⭐⭐⭐ **（最具性价比的补充位）** |
| **方案 C：战略合作 / 联合定制「Hybrid Containerlab 混合靶场版」** | 看中其极佳的前端交互体验、工程代码质量与 DPI 内核，由我司出资或与作者联合推进 **Tier 1 + Tier 2（Headless 服务端 + Containerlab 真实容器双向桥接 + 检测工程工作台）**，打造公司自有旗舰紫队可视化靶场 | 中等（需签署闭源商业源码授权 + 分里程碑验收） | ⭐⭐⭐ **（中长期高潜力选项）** |

> [!TIP]
> **商务谈判与验收底线提示**：若进入方案 B 或方案 C 商务洽谈，务必在合同中明确四项前置验收条款：① 签署排除 AGPL-3.0 传染性的企业商业授权（含二次开发权与视觉资产授权或去卡通专业皮肤）；② 彻底重构离线加密挑战包为服务端权威黑盒评测；③ 将 `ArenaMatchSession` 真接入生产工作区并升级联机协议为 HTTPS/WSS；④ 补齐联机红队渗透能力与完整 PCAP/事件联动，修复 `ARENA_PRESET_IDS` 失效 Bug。
