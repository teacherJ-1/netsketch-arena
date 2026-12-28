# NetSketch Arena v3.0.0 → v7.0.0 权威系统架构蓝图与技术规格书
# NetSketch Arena Authoritative Architecture Blueprint (v2.1 · GATE-01-H-R2 Unified)

- **文档版本（Revision）**: `v2.1 (GATE-01-H-R2 Charter Closure · 2026-12-28)`
- **权威文档边界（Zero Duplication）**：
  - **本文档（`BLUEPRINT_V3_V7.md`）**：唯一权威定义**产品定位与受众矩阵、双重验收标准、仓库真实基线、系统架构与状态归属、七大包边界、统一十身份 IAM 与安全模型、云端与同步架构、检测工程模型、成本治理架构与勘误表**。
  - **治理规则与执行红线**：见 [AGENTS.md](../AGENTS.md)。
  - **200 微阶段 DAG 与验收计划**：见 [ROADMAP_V3_V7_200_MICROSTAGES.md](./ROADMAP_V3_V7_200_MICROSTAGES.md)。
  - **10 字段正式架构决策记录**：见 [architecture/ADR/README.md](./architecture/ADR/README.md)（全仓统一 `ADR-001`～`ADR-020`）。
  - **GATE-01 独立复核全套报告**：见 [GATE_01_FINAL_REPORT.md](./gate-01/GATE_01_FINAL_REPORT.md)（索引 A～G 分报告）。

---

## 一、产品定位、受众矩阵、滚动战略与双重验收标准

### 1.1 正式产品定位与受众优先级
> **NetSketch Arena 是一款面向专业网络安全团队的可视化网络安全仿真、红蓝紫协同训练、检测工程与取证复盘平台。通过轻量级内存仿真与受控实验环境，为专业安全人员提供可重复、可观测、可量化、可审计的训练与评估能力。**

| 用户群体 | 优先级 | 核心产品价值 |
| :--- | :---: | :--- |
| **Elite Red Team** | **`P0`** | 授权环境中的专业对抗训练、攻击链组织与复盘 |
| **Elite Blue Team** | **`P0`** | 检测工程、事件分析、抓包取证与响应评估 |
| **Purple Team** | **`P0`** | 红蓝行为关联、检测覆盖实证与盲区改进 |
| **企业安全教官** | **`P0`** | 专业场景编排、训练监督、实时观战与能力考核 |
| **SOC / 安全运营团队** | `P1` | 检测规则质量验证、误报/漏报分析与 CI 回归测试 |
| **企业安全负责人（CISO）** | `P1` | 团队能力评估、训练成果度量与云资源成本治理 |
| **高校及入门学习者** | `P3` | 衍生应用场景，**绝不主导核心产品设计与验收基准** |

- **专业竞品对标矩阵**：**Hack The Box Enterprise**（专业训练与团队评估）、**Immersive Labs**（持续能力建设）、**SimSpace**（企业训练环境）、**Cyberbit**（SOC 事件响应）、**CyberDefenders**（取证复盘）、**DetectionLab**（检测工程实验理念）、**Wireshark**（协议分析与取证专业性）、**MITRE ATT&CK Navigator**（覆盖可视化）、**GNS3 / EVE-NG**（拓扑与实验交互）。（注：Packet Tracer 仅作早期交互参考，不作核心定位对标。）
- **视觉定位**：彻底替换旧卡通红狐狸 / 蓝猫头鹰，保留手绘工程美学并强化专业工具气质——工程设计稿式画布、克制信息层级、手绘科技设备线稿、深色战术蓝图与浅色工程稿纸双主题、专业红蓝阵营徽记、全界面随步双语化（`en-US` 纯英文 0 中文残留 + `zh-CN` 极客友好中文）。

### 1.2 五代滚动发展战略（Rolling-Wave Planning）
| 版本 | 战略定位 | 规划精度（滚动规划） | 核心用户价值 |
| :---: | :--- | :---: | :--- |
| **`v3.0`** | **Professional Security Simulation Workstation** | 详细文件级实施（当前焦点，`HK$0` 云开销） | 独立可用的专业离线仿真、对抗公平性、真实协议/X.509/JWT、取证复盘、正规安装器 |
| **`v4.0`** | **Collaborative Cybersecurity Platform** | 明确架构与接口契约 | 跨端身份认证、离线优先双轨云同步、权威协作房间与零泄露云盲测 |
| **`v5.0`** | **Hybrid Cyber Range** | 风险与 PoC 驱动（`PoC-01/02` + `MS-118` 门控） | 经安全实测的零 SA/零 NAT 受控真机容器实验环境与混合训练 |
| **`v6.0`** | **Detection Engineering & Purple Team Platform** | 战略方向（随 `PoC-03/04` 与用户反馈动态调整） | 4 引擎真实 PCAP 盲测检测台、STIX 2.1 紫队关联、双 VM 隔离、企业私有化 |
| **`v7.0`** | **Enterprise Cybersecurity Training Platform** | 战略方向（按商业验证动态调整） | 旗舰官网、预发安全门禁先于公开放量、灾备演练、商业化交付与运维 |

- **每代结束必须回答的 3 个产品价值门禁问题**：① 当前版本为专业安全团队真实解决了什么问题？② 哪些能力有真实安全人员持续复用的证据？③ 下一代基础设施投入是否已获得充分价值与成本证明？

### 1.3 v3.0.0 专业产品六大核心能力与双重验收指标（`DESIGNED / UNVERIFIED`）
即使暂不启用 v4–v7 云端设施，v3.0.0 必须作为独立专业工具在六大维度成立：① **对抗公平性**（角色信息边界、独立状态视图、防越权泄露、可验证裁决、诚实区分 UI 信息隔离与宿主机可信隔离）；② **网络与协议仿真可信度**（符合规范、路由转发可解释、确定性可复现、明示真实实现/简化模型/未支持项）；③ **密码学与身份标准符合性**（X.509 证书链、JWT 验签、标准测试向量与异常拒收）；④ **检测工程可信度**（可解释行为 IPS、明示 DPI 范围与局限、可量化误报/漏报与可复现证据）；⑤ **专业取证与复盘**（标准 PCAP/Wireshark 互操作、授权实验环境 `SSLKEYLOGFILE`、时间线关联、可重加载快照与结构化报告）；⑥ **专业工具级交互**（高信息密度、快捷键/命令面板、多面板、大拓扑流畅、长时稳定、专业双语一致）。

**专业用户价值验收目标（均标 `DESIGNED / UNVERIFIED`，待首轮专业团队试用校准）**：

| 验收维度 | 建议指标 | 初步目标 | 版本范围澄清（严防 v3 范围蔓延） |
| :--- | :--- | :---: | :--- |
| 对抗公平性 | 已定义测试范围内的未授权信息泄露 | `0` | v3.0（含房主双世界投影与盲测 v2） |
| 状态隔离 | 多实例并行运行时状态污染 | `0` | v3.0（`MS-018` 去单例/去环实测） |
| 仿真确定性 | 同输入/配置/随机种子的结果一致率 | `100%` | v3.0 内存仿真核心 |
| X.509 / JWT | 已声明支持范围的标准符合性测试 | `100%` 通过 | v3.0（`@peculiar/x509` + `jose`） |
| 协议可信度 | 已声明支持的协议测试矩阵 | `100%` 通过 | v3.0 路由/ACL/渗透/TLS 边界 |
| PCAP 与取证互操作 | 标准样本非预期 Malformed Packet / Wireshark 互操作 | `0` / `100%` 通过 | v3.0 导出 + `SSLKEYLOGFILE` |
| 检测工程基准 | Precision、Recall、F1、FPR | 建立独立基准 | **v3.0 限于内置 `BehaviorAnomalyTracker` 与 USENIX-23 内存合成基线**；真实 4 引擎 `.pcapng` 与 Dev/Held-Out 盲测归属 **v6.0（`MS-126`–`133`）** |
| 复盘完整性与效率 | 关键事件与时间线关联完整率 / 定位中位耗时 | `100%` / 建立基线 | v3.0 复盘时间线 → v6.0 STIX 升级 |
| 运行稳定性 | 连续运行 8 小时（`MS-040` 自动化 Soak Test 监测内存/句柄/定时器） | `0` 崩溃 | v3.0 封板门禁 |
| 专业用户认可与留存 | 企业安全队员试用满意度 / 7日与30日复训率 / 教官备课耗时 / 试用后主动再次组织训练 | `≥ 4/5` + 真实复训 | **核心北极星**：网安公司试用结束后仍主动用 NetSketch 组织下一次训练 |

---

## 二、现行 v2.0.0 仓库实态基线（`GATE-01-H-R2` 按锁文件校准）

- **经实机校准的 `package-lock.json` 解析版本**：`react@18.3.1`、`zustand@5.1.0`、`vite@6.4.6`、`vitest@2.1.9`、`@vitest/coverage-v8@2.1.9`、`typescript@5.9.3`、`eslint@10.17.0`、`electron@34.5.8`（注：此前 `GATE-01-A` 误引了 `package.json` 范围下界 `^34.2.0`/`^6.0.7`，现以锁文件实际解析版本为准；`MS-013` 执行前将重跑实时 `npm audit` 校准精确补丁目标）。
- **循环依赖与缓存实态校准**：
  - `src/engine/` 静态导入图存在 **7 组 Tarjan SCC**，但按 TypeScript 类型擦除过滤 `import type` 后，**仅 1 组为真实 ESM 运行时值循环**（`src/engine/auditReport.ts <-> src/engine/missions.ts`），其余 6 组为类型引用环（`MS-018` 按「先断运行时值循环与 UI 反向泄漏，再整理类型环」分优先级根治）；
  - `Microsoft/Windows/PowerShell/ModuleAnalysisCache` **未被 Git 跟踪**（`git ls-files` 为空），仅作为本机工作目录未跟踪残留文件存在，将在 `MS-013` 从本机目录清理并加固 `.gitignore`。
- **其余实锤技术债**：4 项 P0 缺陷（`sealedChallenge.ts` 确定性密钥泄漏、`PvpArenaWorkspace.tsx` 5/5 失效预设、`ProPentestSection.tsx` 远程客户端禁用锁、`useLanArena.ts` 房主透视）、两处 `'unsafe-eval'` CSP（`electron/appProtocol.cjs:23` 归 `MS-013`、`electron/lanNodeBridge.cjs:43` 归 `MS-019`、`MS-020` 联合回归）、`npm audit` 14 项受影响包告警条目（4 Critical / 4 High / 6 Moderate，非 14 个独立 CVE）、11 个模块级可变单例、`src/engine/` 经 `src/i18n` 反向引入 React/Store、3/5 个未接线 `src/core/` 聚合根、`license: AGPL-3.0-only`；**v3–v7 全部新增业务代码当前 = 0 行（`DESIGNED / UNVERIFIED`）**。

---

## 三、运行时状态归属、务实架构与七大独立能力包

### 3.1 运行时状态唯一归属数据流（解决跨层状态耦合）
```text
React 工作台 ──(用户操作/界面事件)──► Application Service ──► 独立领域运行时实例 (NetworkWorld / ArenaMatchSession 等)
                                                                       │ (领域事件 / 脱敏状态快照)
React 渲染 ◄───────────(声明式订阅)─────────── Zustand 界面状态 ◄────────┘
```

| 状态类别 | 唯一归属所有者 | 架构硬约束 |
| :--- | :--- | :--- |
| 网络拓扑与运行状态 | 领域运行时实例（`NetworkWorld` 等） | 禁止组件直接修改共享拓扑全局态 |
| 仿真时钟与执行队列 | 独立仿真实例（带 `dispose()`） | 0 模块级可变单例，多实例并行 0 串态 |
| 界面选区、弹窗、主题、面板布局 | Zustand / React UI 状态 | 不承载权威裁决或协议计算 |
| 文件读写、容器执行、OS 钥匙串 | Platform Adapter（Preload IPC / 主进程） | 引擎层零 `window`/`localStorage` 泄漏 |
| 翻译与面向用户展示文本 | UI 层 i18n 模块 | 引擎仅返回结构化错误码/事件码 |
| 跨进程 / 跨网络通信载荷 | 版本化不可变 DTO + Zod Schema | 严禁跨边界传递类实例或非序列化对象 |

### 3.2 七大独立可复用能力包（遵循“先证明可独立运行，再抽离跨产品发布”）

```mermaid
flowchart TB
  subgraph L0["Layer 0 · 零内部包依赖"]
    P_UI["@netsketch/sketch-ui-kit\n(手绘科技设计系统 · sideEffects: ['**/*.css'])"]
    P_Auth["@netsketch/auth-kit\n(IIdentityProvider · App RT Family · SyncPolicyGuard)"]
    P_Sync["@netsketch/cloud-sync-kit\n(4大同步服务 · Allowlist · JCS · 注入 ISyncAuthorizationPolicy)"]
    P_Net["@netsketch/net-core\n(纯引擎内核 · 0 DOM · 0 单例 · 0 运行时环)"]
  end
  subgraph L1["Layer 1 · 领域扩展包"]
    P_Det["@netsketch/detection-kit\n(4引擎分域 · STIX 2.1 · UnifiedPurpleEvent)"]
    P_DP["@netsketch/dataplane-kit\n(8方法 IDataPlaneDriver + 3 ISP · 禁普通用户 emergencyKill)"]
  end
  subgraph L2["Layer 2 · CLI 与五大交付形态"]
    P_CLI["@netsketch/netsketch-cli\n(无头 DevSecOps CI · OASIS SARIF 2.1.0)"]
    Desktop["Electron 桌面端 (React 18.3 + 安装器 + 权限中心)"]
    Web["Cloud Web 平台 (同源 BFF + 观战 + 检测台)"]
    CP["GCP Cloud Run 控制面 (NestJS 11 + 双命名 Firestore)"]
    Agent["Range Agent (Packer 零 SA/零 NAT · 控制面发起 mTLS)"]
    Site["旗舰官网 (Astro 5 + Starlight)"]
  end
  P_DP --> P_Net
  P_CLI --> P_Net & P_Det
  Desktop --> P_UI & P_Auth & P_Sync & P_Net & P_Det & P_DP
  Web --> P_UI & P_Auth & P_Sync & P_Net & P_Det & P_DP
  CP --> P_Auth & P_Net & P_Det
  Agent --> P_Det & P_DP
  Site --> P_UI & P_Net
```

- **已闭合 `GATE-01-B` 五条强制约束**：① `IDataPlaneDriver` 8 通用方法 + 3 ISP 扩展接口（`emergencyKill` 严限服务端特权扩展，普通用户不可调用）；② `teamScope`/`resourceQuota`/`leaseTtlSeconds` 一律视作不可信输入由服务端独立计算；③ `cloud-sync-kit` 经 `ISyncAuthorizationPolicy` 解耦实现 Layer 0 零依赖 `auth-kit`；④ `sketch-ui-kit` 声明 `sideEffects: ["**/*.css"]`；⑤ 四条跨进程边界仅传版本化 Zod DTO。

---

## 四、Live Cyber Range 安全模型与统一十身份 IAM 矩阵（闭合问题 C · `DESIGNED / UNVERIFIED`）

### 4.1 全仓唯一权威服务身份权限矩阵（与 `GATE-01-C-R3` `SEC-V22` 与 `GATE-01-D-R2` 100% 一致）

| 规范服务身份名称（唯一标准） | 核心职责 | 允许权限范围 | 明确禁止权限（负向红线） |
| :--- | :--- | :--- | :--- |
| **`cp-api-sa`** | Cloud Run 业务 HTTP/WS API | `netsketch-app-db` R/W、业务 GCS 桶 R/W | **禁写/禁删 `netsketch-audit-db`、禁碰 WORM 审计桶、禁 KMS 审计签名、禁删 GCE VM** |
| **`cp-orchestrator-sa`** | 按需靶场 VM 生命周期编排 | 专用靶场项目 `compute.instances.create`（强制零 SA/零公网 IP/`autoDelete: true`） | **禁写 `netsketch-audit-db`、禁碰 WORM 桶、禁 KMS 审计签名** |
| **`cp-reaper-sa`**（拆分双角色绑定） | 四阶段 Kill Switch 与 15m 孤儿清道夫 | 角色 1：项目级无条件 `compute.*.list`；角色 2：受归属条件（专用项目/受控 Tag + `ns-range-` 前缀 + 数值 ID 核验）约束的 `get/delete` | **禁删非 NetSketch 资源（`SEC-V18`/`V23`）、禁写 `netsketch-audit-db`、禁碰 WORM 桶** |
| **`cp-audit-signer`** | 审计记录非对称签名 | Cloud KMS `ECDSA_NIST_P256_SHA_256` 签名/验签（支持历史 `cpKeyId` 轮换） | **禁写 `netsketch-audit-db`、禁写/禁删任何 GCS 桶** |
| **`cp-audit-writer`** | WORM 审计对象写入与 `412` 读回 | WORM 审计桶 `storage.objects.create`（`ifGenerationMatch=0`）与 `get` 读回校验 | **禁写 `netsketch-audit-db`（严格与 Checkpoint 写身份分离！）、禁删 WORM 对象** |
| **`cp-checkpoint-writer`** | **唯一授权更新 Remote Checkpoint** | **`netsketch-audit-db` 6 条不变量事务 CAS 写入与 `audit_orphan_ledger` 登记**（`SEC-V22`） | **禁持有 KMS 签名权、禁直接写/删 WORM 审计桶对象** |
| **`cp-audit-reconciler`** | 审计链路只读对账与孤儿识别 | 只读 WORM 审计桶、`netsketch-audit-db` 与 `audit_orphan_ledger` 核对差异 | **零写入、零删除、零签名权限** |
| **`cp-audit-retention-gc`** | WORM 保留期满孤儿清理 | 仅在保留期届满且经对账确认后执行孤儿审计对象清理 | **禁删保留期内对象、禁改 `netsketch-audit-db` Checkpoint** |
| **`cp-blob-gc-sa`** | 业务沙盘孤儿 Blob 回收 | 仅清理业务 GCS 桶中超宽限期且经 5 源引用全查无引用的 `ORPHAN_CANDIDATE` | **禁碰 WORM 审计桶与 `netsketch-audit-db`** |
| **`cp-inquiry-sa`**（v7 辅助） | 官网商务咨询表单接收 | 仅写独立低权限表单队列/通知通道 | **零业务库、零审计库、零靶场权限** |
| **Range VM 宿主机（`NONE`）** | 隔离靶场无状态数据面 | **`--no-service-account --no-scopes`**（无公网 IP、无 NAT、无 PGA、Packer 离线预烘焙镜像） | **零 GCP IAM 凭据、零直写 GCS/Firestore、零出网公网、零向用户暴露 Docker API** |

### 4.2 隔离边界、遥测诚信与 Kill Switch 要点（详见 `ADR-003` / `ADR-004`）
- **纵深隔离**：核心防护为靶场 VM 零 SA/零静默凭据 + Packer 离线黄金镜像；宿主机 `inet` 双栈 `nftables`（带 `counter`）同时阻断容器出网、IPv4 `169.254.169.254/32` 与 IPv6 ULA `fd20:ce::254/128`（`disable-legacy-endpoints=TRUE` 不代表关闭 `v1` Metadata）；控制面经 Cloud Run Direct VPC Egress（`--vpc-egress=private-ranges-only`，Egress-Only，不支持 Firewall Rules Logging）主动发起双向 mTLS。
- **遥测可信度分级**：Tier 1 为 **`Control-Plane Attested Audit Record`**（`cp-audit-signer` 签名 → `cp-audit-writer` 12 步 GCS `412` 读回校验 → `cp-checkpoint-writer` 6 不变量事务 CAS → ACK；**明确 Receipt Integrity ≠ Event Authenticity**）；Tier 2 为 `LOCAL_UNSYNCED`；Tier 3 为 `UNTRUSTED_POST_COMPROMISE`（`AGENT_COMPROMISED` 自动废除成绩）。
- **训练隔离演进**：v5.0 单场次单 VM 仅用于**同组织受信任切磋**；v6.0 互不信任高对抗升级为双 VM **`Independent VM Isolation Boundary`**（独立 GCE VM / Guest OS / Guest Kernel，明确非物理宿主机/裸机隔离）；Kata/Firecracker（GCE E2 不支持嵌套虚拟化）保持候选与 `UNVERIFIED`。
- **Kill Switch**：四阶段 `REVOKE → ISOLATE → DELETE → VERIFY`（轮询 GCE 异步删除 Operation + `autoDelete: true` 磁盘 + 归属核验，未经实测不承诺秒级销毁 SLA）。

---

## 五、云端架构、身份认证、数据同步与成本治理（详见 `ADR-002` / `ADR-005`）

- **区域与计费实情**：默认部署 **`asia-east1`（台湾 · Tier 1）** 较 `asia-east2`（香港 · Tier 2）省 ~40% Cloud Run 计算费；双命名 Firestore（`netsketch-app-db`/`netsketch-audit-db`）保守按**均无免费层从第 1 笔全额计费**建模；Cloud Run 活跃 WebSocket 持续计费（单场 60m 双人真机预估 `~HK$1.40–2.10`，`UNVERIFIED`），强制 **20m 空闲主动断连**；`IRealtimeBroker` 在 v4–v5 单实例期延迟引入 Memorystore Redis（省 `~$35.77/月`），多实例启用 `@socket.io/redis-streams-adapter` 时强制 **`skipMiddlewares: false`** + 3 层 `roomSeq` 恢复；3 级房间写入防 Firestore 事务热点。
- **认证与同步**：区分 **Google Provider Token** 与 **NetSketch App Session Token**（15m AT + 14d RT Family 轮换重放吊销）；Web BFF 具备 Cookie + CSRF Token + `Origin`/`Referer` + 严格 CORS + Session 轮换；Electron 采用 RFC 8252 `127.0.0.1` PKCE + `safeStorage`；Step-Up 拆分 Freshness（$now - auth\_time \le 900\text{ s}$）/Assurance/Step-Up；同步采用 4 大服务 + **Zod Schema Allowlist `SyncRedactionPipeline`** + **RFC 8785 JCS** + 业务 GCS 5 源引用 GC；保留三态 `SyncPolicyGuard`（**生产公开放量前必须于预发环境完成 `prod_auth_required` 锁死与渗透验收**）。
- **私有化持久化演进诚实边界（闭合问题 G）**：v4.0 `IRepository` 在接口设计期即规避绑定 Firestore 专有语法，但 v6.0 企业离线私有化替换 PostgreSQL + MinIO + Keycloak 涉及完整存储适配器、CAS/ACID 与 WORM/Object-Lock 语义对齐、Schema 迁移与灾备恢复验证，按滚动规划在 `MS-163` 明确纳入适配器与语义兼容验证范围（必要时按商业需求拆分为独立企业交付支线）。
- **成本治理（`HK$1,000` 确定调试基线 · `UNVERIFIED` 模型）**：五阶段精确分配（`Stage 1 HK$0` + `Stage 2 HK$150` + `Stage 3 HK$250` + `Stage 4 HK$300` + `Stage 5 HK$200` + `储备 HK$100`）；未核实 `HK$2,000+` 赠金彻底隔离在基线之外；五道真实控制防线（Service Quotas 硬顶 + 20m WS 断连 + 15m 外部清道夫 + 存储/镜像/日志生命周期 + Budget Pub/Sub 90% 软熔断与 Dev/Prod 分项目）；v7.0 商业生产月度 OPEX 独立审批。

---

## 六、红蓝紫训练闭环与检测工程平台（详见 `ADR-006`）

1. **红队 11 维闭环**：`TrainingScenarioSpecV2` + Objective DAG + `L1`–`L4` 难度 + 控制面独占 `serverSessionSecret` 派生每场次动态 `HMAC-SHA256` Flag + 多维隐蔽/效率/违规加权分 + 教官 `cohortId` RBAC + 只读镜像 PTY 观战。
2. **蓝队 10 维检测工程（4 引擎物理输入域分离）**：Suricata 7（`-T` / `-k none -r` + 核验 `suricata --build-info` 含 `PROFILING` 产出 `rule_perf.log` Ticks）｜ Zeek（`-C -r` + `extract_files`）｜ Sigma（`sigma check` + `sigma convert` 仅面向结构化日志，离线后端待 `MS-126` PoC 选型 `UNVERIFIED`）｜ YARA-X（`yr compile`/`yr fmt --check`/`yr scan --profiling --timeout` 仅面向雕刻文件/载荷）；强制 `evalUnit` + 去重窗 + 零除 `N/A` + 良性背景流量（`FP+TN=0` 时 `FPR` 与 `Precision` 标 `UNMEASURABLE`）+ **Dev Split vs Held-Out Blind Split 盲测** + `Declared` vs `Replay-Verified Coverage` + OASIS SARIF 2.1.0。
3. **紫队关联与企业分期**：`UnifiedPurpleEventV1` + 官方 `mitre-attack/attack-stix-data`（过滤 `revoked`/`x_mitre_deprecated`、锁 `attackSpecVersion`、导出 Navigator `4.5`）+ `AGENT_COMPROMISED` 自动作废成绩；12 项企业运营分期 v4→v7（0 塞入 v3.0.0），业务擦除与伪匿名 WORM 审计分离。

---

## 七、架构变更与勘误登记表（Architecture Errata & Change Log）

| 变更编号 | 日期 | 触发阶段 | 原设计问题与修改原因（Why） | 具体变更内容 | 改后效果与权衡 |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `ERR-000`～`001` | 2026-12-27 | `MS-001` | 初始蓝图确立并补全实时双语化铁律 | 建立全景框架与 EN 0 CJK / ZH 极客友好规则 | 奠定项目演进基线 |
| `ERR-002`～`007` | 2026-12-28 | `GATE-01-A`～`H` | 解决机械 OOP、Cloud NAT/VM SA/IPv6/412/CAS/Kill Switch、双命名 Firestore 与 Active WS 计费、4 引擎分域、200 阶段 DAG 与文档重复 | 落地 8 份审查报告、`ROADMAP v2.0`、`ADR-001`～`006` 与精简 `AGENTS.md` | 构建完整安全/云/检测/成本设计基线 |
| **`ERR-008`** | 2026-12-28 | **`GATE-01-H-R2`** | 独立审查（Codex，基线 `63e0be4`）实锤 7 项跨文档/顺序/基线问题（A～G），且需固化精英攻防团队定位、双重验收标准与非碰撞 ADR 编号 | ① 闭合问题 C 统一十身份矩阵（彻底恢复 `cp-checkpoint-writer` vs `cp-audit-writer` vs `cp-audit-signer` 三权分离，清除 `cp-audit-writer-sa`/`cp-kms-signer-sa`）；② 闭合问题 D 将 `MS-192`/`193`/`194` 预发安全收口前移至公开放量 `MS-189` 之前；③ 闭合问题 A/B/E/F/G（补齐 `MS-040` 全 39 项 v3 祖先、解耦 `MS-036` 脱离 `MS-028`/`035`、拆分 `MS-018` 三子步、明确 v6 验 `TRAIN-V01`～`V13` 与 v7 验 `V14`、按 `package-lock.json` 刷新基线并区分 1 组运行时环与 6 组类型环、扩实 `MS-163` PG/MinIO 适配器范围与滚动规划）；④ 精简 `AGENTS.md` 冗余云实现细节并写入 `Product Positioning Guardrail` 与单步 Hard Stop 下的风险分级审查深度；⑤ 统一 `ADR-001`～`ADR-020` 编号并补入专业安全用户价值验收体系 | 消除全部已识别跨文档冲突，确立工程质量 + 专业安全价值双重验收闭环，为终审批准 v3 奠定零漂移宪章 |
| **`ERR-009`** | 2026-12-28 | **治理勘误（`R-01`/`R-02`）** | Codex 对 `e113b59` 复核发现 `R-01`～`R-06` 六项剩余边界问题（其中 `R-01`/`R-02` 为 `MS-013` 开工前硬前置） | ① 在 `GATE_01_FINAL_REPORT.md` 正式登记 `R-01`～`R-06` 全量整改台账；② **闭合 `R-01`**：明确 `QA-DESKTOP-SEC` 分阶段适用并拆分两处 `'unsafe-eval'` CSP（`appProtocol.cjs:23` → `MS-013`、`lanNodeBridge.cjs:43` → `MS-019`、联合回归 → `MS-020`、`safeStorage` → `MS-038`、安装器 → `MS-039`/`040`）；③ **闭合 `R-02`**：统一 `ROADMAP` DoD 400 行仅约束手写源码并补列 5 处 `package-lock.json` 合法更新范围；④ 校准 `QA-DETECTION` 按阶段适用（v6 `V01`～`V13`/v7 `V14`）及 `npm audit` 14 项受影响包告警条目术语 | 清零 `MS-013` 全部前置治理障碍，`R-03`～`R-06` 诚实保持 `OPEN` 按对应责任阶段前闭合 |
| **`ERR-010`** | 2026-12-28 | **`MS-004` 勘误（`0b5a797`）** | Codex 对 `0b5a797` 复核认可 `ADR-007` 总体选型，同时检出依赖清单误差、API/RFC/JWT 声明细节、`MS-019` LAN 节点回归风险与跨文档审批状态不一致 | ① 在 `ADR-007` 修正精确 19 包依赖树（`1,630,844 B` / 排除 `jose` `1,404,752 B`、`tslib@1.14.1`、补齐 4 个 ASN.1 传递包、剔除 `pvtsutils`/`pvutils`）、修正 `X509Certificate.verify()` 默认日期检查、升级引用 `RFC 9525` 并明确 JWT `requiredClaims`/`maxTokenAge`/`clockTolerance`；② 在 `MS-019` 纳入 `electron/lanNodePage.cjs` 与真实浏览器普通节点初始化回归测试（登记 `3/3 → 0/3` 风险）；③ 同步完善 `MS-031`/`MS-033` 修改范围；④ 全仓统一总门禁、微阶段交付与技术成熟度三维度独立状态 | 补全 `MS-004` 最终签收全部证据准确性与跨文档一致性，保留 `R-03`～`R-06` 原定责任阶段与单步 Hard Stop |
