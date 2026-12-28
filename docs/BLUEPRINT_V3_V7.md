# NetSketch Arena v3.0.0 → v7.0.0 权威系统架构蓝图与技术规格书
# NetSketch Arena Authoritative Architecture Blueprint (Post-GATE-01 Unified Edition)

- **文档版本（Revision）**: `v2.0 (GATE-01 Unified Baseline · 2026-12-28)`
- **权威文档边界（Zero Duplication）**：
  - **本文档（`BLUEPRINT_V3_V7.md`）**：唯一权威定义**产品定位、现状基线、系统架构、七大能力包边界、安全模型、云端与身份同步架构、红蓝紫检测工程模型、成本治理架构与勘误表**。
  - **工程治理与执行红线**：见 [AGENTS.md](../AGENTS.md)（本文不重复规则条文）。
  - **200 微阶段 DAG 与验收计划**：见 [ROADMAP_V3_V7_200_MICROSTAGES.md](./ROADMAP_V3_V7_200_MICROSTAGES.md)。
  - **10 字段正式架构决策记录**：见 [architecture/ADR/README.md](./architecture/ADR/README.md)。
  - **GATE-01 独立复核全套报告**：见 [GATE_01_FINAL_REPORT.md](./gate-01/GATE_01_FINAL_REPORT.md)（索引 A～G 分报告）。
- **当前仓库真实成熟度声明（源自 `GATE-01-A` 实测）**：
  - 当前代码基线仍为 `v2.0.0` 本地内存协议仿真器（`license: AGPL-3.0-only`；`27/27` 单元测试文件、`204/204` 用例仅覆盖 `src/engine/` 与 `src/worker/`）；存在 4 项已知 P0 功能/安全缺陷、14 项 `npm audit` 漏洞（含运行时 `electron@34.2.0` High CVE）、`electron/appProtocol.cjs:24` `'unsafe-eval'` CSP、7 组引擎循环依赖、11 个模块级可变单例、`src/engine/` 反向依赖 React/Store 以及 3/5 个未接线的 `src/core/` 聚合根。
  - **v3.0–v7.0 全部新增云端控制面、认证同步、真机靶场、检测工程与官网能力当前代码量均为 0 行，在本文中全部标为 `DESIGNED / UNVERIFIED`（除非显式注明 `IMPLEMENTED` 于 v2.0.0 基线）**。

---

## 一、产品定位与五代渐进演进蓝图

- **核心定位**：将 NetSketch Arena 从 `v2.0.0` 单机内存协议仿真沙盘，以**安全边界先行、开源现货优先、可独立复用模块化**的方式，渐进演进为面向高水平攻防队员与企业安全团队的**混合双模（轻量内存仿真 + 真实容器/OS/域控 Live Cyber Range）攻防训练与检测工程平台**。
- **视觉主题定调**：彻底替换旧卡通红狐狸 / 蓝猫头鹰形象，坚守手绘 / 漫绘美学基因，升级为高颜值**「手绘科技漫绘战术蓝图风（Cyber-Tech Hand-Drawn Graphic Blueprint）」**（暗夜蓝图黑板 / 复古工程手绘稿纸双主题，全部展示界面随步双语化 `en-US` 纯英文 + `zh-CN` 极客友好中文）。
- **版本边界（绝不向 v3.0.0 塞入云端/企业重型功能）**：
  - **`v3.0.0`**：P0 止血（CVE/CSP/去 7 环与 11 单例/修复 `sealedChallenge`/房主透视/远程渗透）、真实单机内核（`HostSecurityModel`/行为 IPS/`@peculiar/x509`/`jose`/`SSLKEYLOGFILE`）、手绘科技视觉重塑、Monorepo 工作区与 `sketch-ui-kit`、应用内权限中心、`safeStorage` 与正规桌面安装器（`HK$0` 云开销）。
  - **`v4.0.0`**：独立认证包 `auth-kit`（Web BFF + Electron RFC 8252 PKCE + 解耦三态 `SyncPolicyGuard`）、Layer 0 零依赖双轨同步包 `cloud-sync-kit`、NestJS 权威控制面 + Cloud Web 平台（共享 `net-core`）、双命名 Firestore + 业务/WORM 分离 GCS 首次上云（Stage 2 上限 `HK$150`）。
  - **`v5.0.0`**：混合数据面 `dataplane-kit`、`@xterm/xterm` 真终端、零 SA/零 NAT/零公网 IP Packer 黄金镜像 + `range-agent`（Containerlab/FRR/Suricata 7/Zeek/Samba4 AD/Juice Shop/OpenCanary）、控制面发起 mTLS + 12 步 GCS `412` + `netsketch-audit-db` CAS + 4 阶段 Kill Switch、`MS-118` 实测 `SEC-V01`～`V26` 后开展**同组织受信任双人云端真机对抗实测**（Stage 3+4 上限 `HK$550`）。
  - **`v6.0.0`**：蓝队检测工程平台 `detection-kit`（4 引擎物理输入域分离 + Dev/Held-Out 盲测）、`UnifiedPurpleEventV1` + 官方 MITRE ATT&CK STIX 2.1 + Navigator `4.5`、`netsketch-cli`（OASIS SARIF 2.1.0）、企业 Org/Team/Cohort、**v6.0 双 VM `Independent VM Isolation Boundary`（互不信任高对抗模式）** 与纯离线私有化 Keycloak 套件（Stage 5 上限 `HK$200`）。
  - **`v7.0.0`**：公司首个旗舰商业产品官网（Astro 5 + Starlight · GCP 托管）、生产切 `CLOUD_SYNC_POLICY=prod_auth_required`、灾备还原演练（`TRAIN-V14`）、SBOM/红队自测渗透、多平台正式安装器与商业交接（独立生产月度 OPEX 另行审批）。

---

## 二、核心架构、务实 OOP 边界与七大独立能力包（承接 `GATE-01-B` + 5 条强制约束）

### 2.1 六范式务实架构矩阵（替代机械化 OOP）
| 代码分层 | 选定工程范式 | 典型落点 |
| :--- | :--- | :--- |
| **领域模型 / 聚合根 / 有状态编排服务** | 面向对象 OOP（封装不变式 + `IDisposableRuntime`） | `NetworkWorld`, `ArenaMatchSession`, `CloudVaultSyncEngine`, `KillSwitchOrchestrator` |
| **外部基础设施与运行时边界** | 接口抽象 + 依赖注入 + Adapter | `IIdentityProvider`, `IRepository`, `IRealtimeBroker`, `IDataPlaneDriver`, `ISyncAuthorizationPolicy` |
| **展示与交互 UI 层** | React 18.3 函数式组件组合 + Hooks + Zustand | `sketch-ui-kit`, `src/workspaces/*`, `cloud/web-portal/*` |
| **协议解析 / 统计计算 / 数据变换** | 纯函数（无副作用、确定性可单测） | `ConfusionMatrixCalculator`, RFC 8785 JCS 规范化, `SyncRedactionPipeline`, 现网配置解析 |
| **跨进程（IPC）/ 跨网络通信** | 带 `schemaVersion` 的不可变 DTO + Zod 强校验 | Electron Preload IPC, REST OpenAPI 3.1, Socket.IO 帧, mTLS RPC（严禁跨边界共享运行时对象） |
| **配置常量 / 预设目录 / 静态查表** | 冻结只读对象 / 声明式配置表 | `src/config/constants.ts`, `deviceCatalog.ts`, `TrainingScenarioSpecV2` |

### 2.2 七大可独立复用能力包（`packages/*` · 严格有向无环依赖）

```mermaid
flowchart TB
  subgraph L0["Layer 0 · 零内部包依赖 (可独立抽离至任意新项目)"]
    P_UI["@netsketch/sketch-ui-kit\n(手绘科技设计系统 · sideEffects: ['**/*.css'])"]
    P_Auth["@netsketch/auth-kit\n(IIdentityProvider · App RT Family · SyncPolicyGuard)"]
    P_Sync["@netsketch/cloud-sync-kit\n(4大同步服务 · Allowlist · JCS · 注入 ISyncAuthorizationPolicy)"]
    P_Net["@netsketch/net-core\n(纯引擎内核 · 0 DOM · 0 单例 · 0 循环依赖)"]
  end

  subgraph L1["Layer 1 · 领域能力扩展包"]
    P_Det["@netsketch/detection-kit\n(Suricata/Zeek/Sigma/YARA-X · STIX 2.1 · UnifiedPurpleEvent)"]
    P_DP["@netsketch/dataplane-kit\n(8方法 IDataPlaneDriver + 3 ISP 扩展 · 禁普通用户 emergencyKill)"]
  end

  subgraph L2["Layer 2 · 无头 CLI 与五大交付形态"]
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

- **落实 `GATE-01-B` 五条强制约束**：
  1. **`IDataPlaneDriver` 契约收敛（8+3 ISP）**：基础接口精确定义 **8 个通用方法**（`getCapabilities`/`deploy`/`getStatus`/`streamEvents`/`teardown`/`pause`/`resume`/`dispose`），高危能力拆分至 3 个可选扩展接口（`IPtyCapableDriver`、`IPcapCapableDriver`、`IPrivilegedKillCapableDriver`），**普通用户客户端绝对不可直接调用 `emergencyKill`**；
  2. **客户端入参一律不可信**：`teamScope`、`resourceQuota`、`leaseTtlSeconds`、难度与评分权重全部由服务端依据已验签身份与策略独立计算；
  3. **`@netsketch/cloud-sync-kit` Layer 0 零依赖 `@netsketch/auth-kit`**：通过极简策略接口 `ISyncAuthorizationPolicy` 注入，在应用装配层桥接 `SyncPolicyGuard`；
  4. **`@netsketch/sketch-ui-kit` 副作用精确声明**：按真实 CSS 文件声明 `"sideEffects": ["**/*.css"]`，经生产打包验证零样式误删；
  5. **四条严格进程边界**：Electron Main ↔ Renderer（窄 Preload IPC）、Client ↔ Control Plane（HTTPS/WSS + Zod DTO）、Control Plane ↔ Range Agent（Control-Plane-initiated mTLS 窄 RPC）、Control Plane ↔ Storage/Audit（专用服务身份独立库/桶）。

---

## 三、Live Cyber Range 安全架构模型（承接 `GATE-01-C-R3` · `DESIGNED / UNVERIFIED`）

### 3.1 隔离边界与信任分级（严禁误称“物理隔离”）
- **控制平面 vs 数据平面绝对分离**：控制面负责身份、授权、配额、调度、KMS 签名与审计；数据面（靶场 VM）为**无状态“牲畜”计算节点**，运行于独立靶场 GCP 项目（或经 PoC 核实的受控 Tag）内隔离双栈 VPC（`netsketch-range-vpc`）。
- **核心防凭据盗取与零外泄基线**：
  - 靶场 VM 强制 **`--no-service-account --no-scopes`**、**0 公网 IP**、**0 Cloud NAT**、**0 Private Google Access**；
  - 采用 **Packer 离线预烘焙黄金镜像**（`@sha256:` 锁定容器镜像与 `range-agent`），运行时无需任何公网拉取或向 Cloud Run 主动外联回调；
  - 宿主机 `inet` 双栈 `nftables`（带 `counter`）作为无 SA 之上的纵深防御，同时阻断容器出网、宿主机非授权端口、**IPv4 `169.254.169.254/32` 与 IPv6 ULA `fd20:ce::254/128`**（注：`disable-legacy-endpoints=TRUE` 不代表关闭整个 `v1` Metadata Server）；
  - Range Agent 仅暴露窄操作白名单（`/deploy`/`/teardown`/`/pty`/`/telemetry/drain`/`/pcap`），**严禁向训练用户暴露原始 Docker Socket 或任意容器操作 API**。
- **训练模式信任模型**：
  - **v5.0 单场次单 VM 模式**：明确仅适用于**同组织、受信任人员切磋或单人演练**（不得依赖同一 VM 内容器命名空间隔离互不信任的红蓝双方）；
  - **v6.0 红蓝双 VM 模式**：确立统一术语 **`Independent VM Isolation Boundary`**（独立 GCE VM、独立 Guest OS、独立 Guest Kernel；明确不代表专用物理宿主机或裸机隔离），用于互不信任高对抗模式；Kata Containers / Firecracker（注：GCE E2 不支持嵌套虚拟化，需 N2/C3）维持候选与 `UNVERIFIED` 状态。

### 3.2 通信闭合、遥测可信度分级、GCS `412` 恢复与 Kill Switch
- **控制面发起双向 mTLS 通道**：由 Cloud Run 经 **Direct VPC Egress（`--vpc-egress=private-ranges-only`，Egress-Only，不支持 Firewall Rules Logging）** 主动向私网 Range Agent 发起控制与遥测拉取双通道 mTLS 长连接（含心跳、退避重连与断线状态同步）；Range VM 零直写 GCS/Firestore 权限。
- **三层遥测可信度模型（`R3-01` 核心诚实宣言）**：
  - **Tier 1 — `Control-Plane Attested Audit Record`**：经控制面 `cp-kms-signer-sa`（Cloud KMS `ECDSA_NIST_P256_SHA_256`，支持历史 `cpKeyId` 轮换验签）签收并写入保留期锁定 WORM 审计桶（仅保留期内防删/防覆盖，绝不宣称“永久不可篡改”）及 `netsketch-audit-db` checkpoint。**明确：控制面签署的审计记录仅证明 Receipt Integrity（接收与存储完整），绝不等同于独立可信的 Event Authenticity（事件在被攻陷宿主上真实发生）**；
  - **Tier 2 — `LOCAL_UNSYNCED`**：宿主机本地有界缓冲（宿主机 root 失陷可整体重写未同步链，不作真实性承诺）；
  - **Tier 3 — `UNTRUSTED_POST_COMPROMISE`**：一旦探测到 `AGENT_COMPROMISED` 自动废除场次正式成绩。
- **GCS `412` 12 步幂等恢复 + `netsketch-audit-db` 6 条不变量 CAS + 孤儿审计账本**：上传采用确定性对象名 + `ifGenerationMatch=0`（至少一次交付+幂等去重，不宣称 `exactly-once`）；遇 `412` 强制获取 `generation` 并读回对象主体校验 `payloadHash`/`seqStart`/`seqEnd`/`prevCheckpointHash`/`cpSignature` 全一致后，方可由专用 `cp-audit-writer-sa` 推进 Firestore 6 条不变量事务 CAS，仅 CAS 成功后向 Agent 返 ACK；并发失败遗留的 WORM 孤儿对象登记至 `audit_orphan_ledger`（严禁简单删除）。
- **四阶段权威 Kill Switch（`REVOKE → ISOLATE → DELETE → VERIFY`）**：由外部控制面与 15m Cloud Scheduler 触发，绑定 **`cp-reaper-sa` 拆分双角色**（项目级无条件 `list` + 条件受限 `get/delete`），强制核验归属（专用项目/受控 Tag + `ns-range-` 前缀 + 数值 GCE Instance ID，绝不单凭前缀删除），轮询 GCE 异步删除 Operation 并核验 `autoDelete: true` 磁盘与快照零残留（未经实测不承诺秒级销毁 SLA）。

---

## 四、云端架构、身份认证、数据同步与成本治理（承接 `GATE-01-D-R2` & `GATE-01-G`）

### 4.1 九身份最小权限 IAM 与数据面基础设施（`asia-east1` Tier 1 优先）
- **区域策略（`DEC-COST-01`）**：默认部署于 **`asia-east1`（台湾 · Cloud Run Tier 1）**，较 `asia-east2`（香港 · Tier 2）节省约 40% Cloud Run 活跃计算单价与 ~9% PD 费用。
- **双命名 Firestore 与双 GCS 桶**：
  - 业务库 `netsketch-app-db` 与审计库 `netsketch-audit-db` 彻底分离权限；**保守预算按双命名库均无免费层、从第 1 笔操作全额计费测算**；房间写入按 3 级分类防止单文档事务热点；
  - 业务 GCS 桶（`STAGED`/`COMMITTED`/`ORPHAN_CANDIDATE` + 5 源引用全查 `cp-blob-gc-sa`）与 WORM 审计桶（均采用 **Standard** 存储类杜绝早删惩罚；调试期 1 天测试锁，绝不自动锁生产长保留期）分离。
- **实时通信与跨实例一致性**：控制面通过 `IRealtimeBroker` 解耦；v4–v5 单实例调试期用内存实现（延迟引入 `~$35.77/月` Memorystore Redis 闲置底租），多实例生产期按需切换 `@socket.io/redis-streams-adapter` 并坚持**三层边界（Firestore 权威态 + Redis 短暂转发 + 客户端 `roomSeq` `RESYNC`）** 与 **强制 `skipMiddlewares: false` 恢复连接重验权限**；Cloud Run 活跃 WebSocket 持续计费（单场双人 60m 真机约 `HK$1.40–2.10`），强制 **20m 空闲断连**防忘关标签页烧干预算。
- **9 身份 IAM 分离**：`cp-api-sa`、`cp-orchestrator-sa`、`cp-reaper-list-sa`/`cp-reaper-delete-sa`（或 `cp-reaper-sa` 拆分双角色）、`cp-audit-writer-sa`、`cp-kms-signer-sa`、`cp-blob-gc-sa`、`cp-inquiry-sa`（v7 表单独立低权），以及 Range VM 零 SA（`NONE`）。

### 4.2 跨端身份认证与双轨同步引擎
- **令牌与会话边界**：清晰区分 **Google Provider Token** 与 **NetSketch Application Session Token**（服务端签发 15m Access Token + 14d Refresh Token Family 轮换与重放整族吊销）；Step-Up 拆分为 **Authentication Freshness**（$now - auth\_time \le 900\text{ s}$）、**Authentication Assurance**（`AAL2`/TOTP/Passkey）与 **Application Step-Up**。
- **Web BFF vs Electron 桌面端**：
  - Web BFF：`HttpOnly; Secure; SameSite=Lax` Cookie + **CSRF Token + `Origin`/`Referer` + 严格 CORS + 登录/提权 Session Fixation 轮换 + 即时撤销**；
  - Electron：RFC 8252 系统浏览器 + `127.0.0.1` 一次性回调 + PKCE `S256` + `safeStorage`（仅防静态盘泄漏，不等同整机可信）。
- **双轨同步（`packages/cloud-sync-kit`）**：`ScenarioVersioningService` + `ScenarioSemanticDiffEngine` + `ScenarioConflictResolver` + `ScenarioMigrationService` + **基于 Zod Schema Allowlist 的 `SyncRedactionPipeline`**（未知与敏感字段默认不入同步 DTO）+ **RFC 8785 JCS** `canonicalDigestSha256`（仅内容寻址/完整性，绝非加密或防篡改存储）；保留解耦三态 `SyncPolicyGuard`（本地历史永久开放，上线切 `prod_auth_required` 锁死仅登录可传云）。

### 4.3 成本治理与五道真实止损防线（详见 [GATE_01_GCP_COST_GOVERNANCE.md](./gate-01/GATE_01_GCP_COST_GOVERNANCE.md)）
- **确定调试基线**：**`HK$1,000`**（五阶段精确拆分：`Stage 1 HK$0` + `Stage 2 HK$150` + `Stage 3 HK$250` + `Stage 4 HK$300` + `Stage 5 HK$200` + `储备 HK$100`）；额外约 `HK$2,000+` 赠金标 **`UNVERIFIED`** 不计入保底资金；v7.0 生产月费 OPEX 独立审批。
- **五道真实控制（Budget 告警非硬上限）**：① GCP Service Quotas 硬顶（`CPUS ≤ 8`、`DISKS_TOTAL_GB ≤ 200 GB`、`IN_USE_ADDRESSES = 0`）；② 应用层配额 + 20m WS 空闲断连；③ 宿主机 90m/20m 自毁 + 15m 外部 `cp-reaper-sa` + `autoDelete: true`；④ Artifact Registry/Packer 镜像/GCS/Logging 生命周期自动清理；⑤ Budget 阶梯告警 + Pub/Sub 90% 软熔断 + Dev/Prod 独立 GCP 项目隔离。

---

## 五、红蓝紫对抗训练闭环与检测工程平台（承接 `GATE-01-E` · `DESIGNED / UNVERIFIED`）

1. **红队 11 维闭环**：`TrainingScenarioSpecV2` + 多路径 Objective DAG + `L1`–`L4` 渐进难度 + 控制面独占 `serverSessionSecret` 派生的每场次动态 `HMAC-SHA256` Flag（经 mTLS 注入目标容器，单宿主失陷无法推导出他场 Flag）+ 多维隐蔽/效率/违规加权分 + 教官 `cohortId` RBAC + 只读镜像 PTY 观战。
2. **蓝队 10 维检测工程平台（四大引擎物理输入域分离）**：
   - **Suricata 7**：原始 `.pcap`/`.pcapng` 离线确定性回放（`-T`、`-k none -r`）+ `rule_perf.log` Ticks 性能剖析（须验证 `suricata --build-info` 含 `PROFILING`）；
   - **Zeek**：`-C -r` 结构化协议日志 + `extract_files/` 文件雕刻；
   - **Sigma（`pySigma`/`sigma-cli`）**：结构化日志（`sigma check` + `sigma convert`；具体轻量离线执行后端待 `MS-126` PoC 选型，当前 `UNVERIFIED`）；
   - **YARA-X（Rust `yr`）**：雕刻文件/载荷样本（`yr compile`、`yr fmt --check`、`yr scan --profiling --timeout`）；
   - **统计与防过拟合标准**：强制 `evalUnit` + 去重窗 + Precision/Recall/$F_1$/FPR 零除 `N/A` 守卫 + **必含良性背景流量（`FP+TN=0` 时 `FPR` 与 `Precision` 标 `UNMEASURABLE`）** + **Dev Split vs Held-Out Blind Split 盲测隔离** + 区分 `Declared` vs `Replay-Verified Coverage` + OASIS SARIF 2.1.0 CI 回归。
3. **紫队关联与企业运营分期**：`UnifiedPurpleEventV1` 贯通红队动作→遥测→规则→告警→评分，消费官方 `mitre-attack/attack-stix-data`（过滤 `revoked`/`x_mitre_deprecated`、锁定 `attackSpecVersion`、导出 Navigator Layer `4.5`），`AGENT_COMPROMISED` 自动废除成绩；12 项企业运营能力严控分期落位 v4→v7（0 塞入 v3.0.0），业务数据擦除与 WORM 伪匿名审计保留期彻底分离。

---

## 六、开源技术栈选型总表（核心成熟现货 · 均标验证状态）

| 能力域 | 选定成熟开源 / 官方技术 | 许可 | 落地代际 | 兼容与验证状态 |
| :--- | :--- | :---: | :---: | :---: |
| 桌面/Web 前端 | React 18.3 + TypeScript 5.7 + Vite 6 + Zustand 5 + Rough.js + TanStack Table + ECharts | MIT / Apache-2.0 | v2→v4 | React/TS/Vite `IMPLEMENTED`；其余 `DESIGNED` |
| 桌面宿主与安全 | Electron（待 `MS-013` 升级修复 `34.2.0` CVE）+ `electron-builder` + `electron-updater` + `safeStorage` | MIT | v3.0 | 运行基线 `PARTIAL`；安装器/权限中心 `DESIGNED` |
| 标准密码与认证 | `@noble/*` + `sm-crypto` + `@peculiar/x509` + `jose` + `google-auth-library` + `openid-client` + Keycloak | MIT / Apache-2.0 | v3→v6 | `@noble`/`sm-crypto` `IMPLEMENTED`；其余 `DESIGNED` |
| 云端控制面与协同 | NestJS 11 (`@nestjs/platform-fastify`) + Socket.IO v4（`redis-streams-adapter` 延迟启用）+ Yjs + Zod + Pino + OTel | MIT | v4→v6 | `DESIGNED` / `UNVERIFIED` |
| 真机靶场生态 | Packer + Nokia Containerlab + FRR + `nftables` + Suricata 7 + Zeek + `tshark` + Samba4 AD + OWASP Juice Shop + OpenCanary + `@xterm/xterm` | BSD/GPL/MIT/MPL | v5.0 | `DESIGNED` / `UNVERIFIED`（待 `PoC-01/02`） |
| 检测工程与紫队 | Suricata 7 (`--enable-profiling`) + Zeek + SigmaHQ (`pySigma`/`sigma-cli`) + YARA-X (`yr`) + `attack-stix-data` + SARIF 2.1.0 + `commander` | GPL/BSD/LGPL/Apache | v6.0 | `DESIGNED` / `UNVERIFIED`（待 `PoC-03`） |
| 官网与 IaC | Astro 5 + `@astrojs/starlight` + OpenTofu/Terraform (`hashicorp/google`) | MIT / MPL-2.0 | v4→v7 | `DESIGNED` / `UNVERIFIED` |

---

## 七、架构变更与勘误登记表（Architecture Errata & Change Log）

| 变更编号 | 日期 | 触发阶段 | 原设计问题与修改原因（Why） | 具体变更内容 | 改后效果与权衡 |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `ERR-000` | 2026-12-27 | `MS-001` | 初始全景蓝图建立 | 确立 v3–v7 总体框架与开源技术栈初版 | 形成全仓统一架构蓝图起点 |
| `ERR-001` | 2026-12-27 | `MS-001` | 防止后期补翻译产生漏翻或英文混中文 | 追加实时彻底双语化铁律 | 确保 EN 0 中文残留与 ZH 极客可读 |
| `ERR-002` | 2026-12-28 | `GATE-01-A/B` | 初版未披露 v2 真实技术债，且 OOP 机械化、`cloud-sync-kit` 直接耦合 `auth-kit`、`IDataPlaneDriver` 接口数不一致且暴露 `emergencyKill` | 补齐真实基线、建立六范式务实 OOP 矩阵、收敛 `IDataPlaneDriver` 8+3 ISP、解耦 `cloud-sync-kit` 至 Layer 0、明确 `sketch-ui-kit` CSS `sideEffects` 与客户端参数不可信原则 | 消除循环/隐性耦合，确保架构清晰可落地 |
| `ERR-003` | 2026-12-28 | `GATE-01-C-R3` | 初版靶场含 Cloud NAT、VM SA、VM 主动回调 Cloud Run、漏 IPv6 Metadata、混称“物理隔离”、弱化 GCS `412` 校验与单靠前缀删资源 | 改用 Packer 黄金镜像 + 0 NAT/0 SA + 控制面发起 mTLS + 双栈 IPv4/IPv6 Metadata + 12 步 GCS `412` + `netsketch-audit-db` 6 不变量 CAS + `cp-reaper-sa` 双角色 + `Control-Plane Attested Audit Record` + 统一术语 `Independent VM Isolation Boundary` | 建立经得起渗透审计的纵深安全模型并明确 v5/v6 信任边界 |
| `ERR-004` | 2026-12-28 | `GATE-01-D-R2` | 误判双命名 Firestore 免费层与 Cloud Run WS 空闲零费；漏 Web BFF CSRF、Provider/App Token 拆分、Socket.IO `skipMiddlewares: false` 与 Allowlist 脱敏 | 修正双命名库与 Active WS 计费事实；补全 CSRF/Session 轮换、15m AT + 14d RT Family、Step-Up 三拆分、3 层实时恢复、Schema Allowlist 脱敏与业务 GCS 孤儿 GC | 补齐认证/实时一致性/同步完整安全与成本边界 |
| `ERR-005` | 2026-12-28 | `GATE-01-E` | 蓝队检测未区分 4 引擎物理输入域、缺防过拟合盲测与零除守卫；未定义动态 Flag 密钥托管与失陷成绩作废 | 确立 4 引擎分域 + Suricata `PROFILING` Ticks + YARA-X `yr` + `evalUnit`/良性基线/Dev-HeldOut + `UnifiedPurpleEventV1`/`AGENT_COMPROMISED` 作废 + 控制面独占 Flag 密钥 + 企业能力分期 | 将检测与训练体系从“计数玩具”升级为可量化专业工程平台 |
| `ERR-006` | 2026-12-28 | `GATE-01-F/G` | 原计划仅靠序号暗含顺序且将未核实 `HK$2,000+` 赠金当作保证资金、把 Budget Alert 当硬上限 | 升级 200 微阶段为 15 字段 426 边无环 DAG（10/10 安全不变量）；确立 `asia-east1` Tier 1、`HK$1,000` 五阶段硬封顶、隔离未核实赠金与五道真实止损机制 | 路线图可机检、成本边界诚实可控 |
| `ERR-007` | 2026-12-28 | `GATE-01-H` | 三份核心文档存在规则重复与跨文档残留旧表述 | 清理 `AGENTS.md`（仅留治理规则）、重写本蓝图（仅留系统架构）、对齐 `ROADMAP` 与新建 `docs/architecture/ADR/` 10 字段正式记录 | 达成全仓文档零矛盾单一事实来源 |
