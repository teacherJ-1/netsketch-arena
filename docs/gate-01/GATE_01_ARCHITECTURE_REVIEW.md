# GATE-01-B：NetSketch Arena 核心架构、七大能力包与 OOP 边界复核报告
# GATE-01-B: Core Architecture, Package Matrix & OOP Boundary Review

- **审查门禁（Gate）**: `GATE-01-B` — 核心架构与 OOP 边界复核（Core Architecture & OOP Boundary Review）
- **前置依据（Upstream Evidence）**: [GATE_01_REPOSITORY_AUDIT.md](./GATE_01_REPOSITORY_AUDIT.md) · [BLUEPRINT_V3_V7.md](../BLUEPRINT_V3_V7.md) · [ADR-001](../adr/ADR-001-monorepo-oop.md)
- **审查日期（Review Date）**: 2026-12-27
- **执行边界（Scope Boundary）**: 仅执行架构复核、边界重构设计与契约论证，未修改任何业务源码；未经过实跑 PoC 的跨运行时能力一律明确标注 `UNVERIFIED`。

---

## 一、七大能力包总览与七维边界审查结论（7-Package Boundary Audit）

**核心定性**：保留既有七大能力包矩阵（`auth-kit`、`cloud-sync-kit`、`sketch-ui-kit`、`net-core`、`detection-kit`、`dataplane-kit`、`netsketch-cli`）的宏观设计**完全成立且具备商业复用价值**，无需推翻；但基于 `GATE-01-A` 源码取证，发现 **6 项必须先行纠偏的真实边界缺陷**，否则直接拆包必将导致后端被迫引入 React/Zustand、多租户状态串台、打包体积膨胀及 `IDataPlaneDriver` 里氏替换原则（LSP）崩溃。

### 1.1 七大审查重点实证清单（7 Mandatory Review Checkpoints）

| 审查维度 | 实证发现（Verified Findings） | 严重度 | 治理与调整要求 |
| :--- | :--- | :---: | :--- |
| **1. 职责过度集中（Over-Concentration）** | ① `net-core` 规划过度臃肿：将拓扑仿真、密码学、DPI、渗透、竞技场、持久化存储（`saveStorage.ts`）、13 个 UI 预设与文案本地化全部混装；② `sketch-ui-kit` 若单入口打包 `@xterm/xterm` + `ECharts` + `TanStack Table` + `Rough.js`，将导致官网 `website/` 静态页膨胀数 MB | **High** | `net-core` 拆清子路径导出并迁出存储与 UI 本地化；`sketch-ui-kit` 拆分为 5 个 `sideEffects: false` 子路径入口 + `peerDependencies` |
| **2. 循环依赖（Circular Dependencies）** | `GATE-01-A` 静态 Tarjan SCC 检出 `src/engine/` 存在 **7 组循环依赖**（2 组类型环 + 5 组值/重导出环，其中 `auditReport.ts ↔ missions.ts` 为真双向运行时值环）；且 `eslint.config.mjs` 未启用循环依赖门禁 | **High** | 在 `net-core` 抽离前必须 100% 解环（抽离 `contracts/` 纯类型层、删除双向 barrel re-export），并在 CI 引入 `eslint-plugin-import` (`no-cycle`) 或 `dpdm` 门禁 |
| **3. 领域逻辑依赖基础设施（Domain → Infra Leaks）** | **实证检出 3 类严重反向泄露**：① `src/engine/cryptoEngine.ts:48`、`cryptoOpen.ts:79,109`、`cryptoPrimitives.ts:281,307,352` 直接调用浏览器/Electron 全局 `window.netSketchBridge`；② `src/engine/saveStorage.ts:8-92` 直接读写 `localStorage` 与 `netSketchBridge`；③ **最隐蔽跨层穿透**：`src/engine/` 下 8 个纯引擎文件 `import { bi } from '../i18n'`，而 **`src/i18n/index.ts:1,6` 直接导入了 `react` 与 `useUiStore`（Zustand UI Store）**，导致纯引擎层在运行时传递耦合了 React 与 UI 状态库 | **Critical** | ① 密码原语抽象 `ICryptoPrimitiveProvider` 经构造函数注入；② `saveStorage.ts` 迁出 `net-core` 归入 `cloud-sync-kit`；③ `net-core` 彻底禁入 `src/i18n/index.ts`，只输出强类型领域事件/错误码，文案渲染完全留在 UI 层 |
| **4. 跨进程直接共享运行时对象（Cross-Process Leaks）** | 现行架构未明文禁止跨进程共享聚合根；`useLanArena.ts` 直接操作渲染层 `topologyStore` 承接 LAN 房主权威逻辑；未来若将 `NetworkWorld` / `IDataPlaneDriver` / `dockerode` 实例跨 Electron Renderer ↔ Main 或 Client ↔ Control Plane 透传将导致不可序列化与越权风险 | **Critical** | 确立 4 道物理进程边界（Renderer↔Worker、Renderer↔Main、Client↔Control Plane、Control Plane↔Range Agent），**跨边界只允许版本化、Zod 校验的纯 JSON/二进制 DTO 与事件信封** |
| **5. 机械化 OOP 与过度抽象（Over-Abstraction）** | `BLUEPRINT_V3_V7.md` 曾笼统要求“全线深度 OOP”，存在将 React UI、无状态协议解析器、静态配置表强行套类封装的风险 | **Medium** | 建立「六范式混合工程准则」（见第三节）：仅在有状态领域聚合根与基础设施端口用 OOP，UI 用 React Hooks，解析/计算用纯函数，跨边界用 DTO/Schema |
| **6. 名义独立实则高耦合（Pseudo-Isolation）** | **实证检出 11 处模块级可变全局状态**：`src/engine/crypto/cryptoPrimitives.ts:149-156` 含 8 个全局 `Map`（`CryptoRuntime` 虽声称实例隔离，但底层 `sealWireFrame()` 仍读写全局键表，多租户服务端同进程内不同房间同 `hostId` 将互相串台！）；`gfwUsenixEngine.ts:40` 的 `firewallStates`、`conntrackAclStage.ts:35` 的 `rateCounters`、`sealedVaultRuntime.ts:11-13` 的单实例闭包均破坏多租户隔离 | **Critical** | 所有领域引擎运行时状态必须收敛为实例私有成员或显式传入 `RuntimeStateBag`，**全仓 `packages/net-core` 禁止任何可变模块级全局变量** |
| **7. 缺乏版本管理的公共 API 与契约（Unversioned Contracts）** | 目前仅 `WorkspaceArtifact`（`ns-artifact/v1`）、`netsketch-pack/v1`、`SealedChallengePackage`（`version: 1`）显式版本化；`SavedScenarioSlot`、`AutosaveSnapshot`、`SimWorkerCommand`、Electron Preload 35 个 IPC 接口、`ArenaClientIntent` 均无版本字段与运行时 Schema 校验 | **High** | 为全部持久化文件、IPC 信封、WS 帧、REST API 与 `dataplane-kit` 事件建立强制 `schemaVersion` + Zod 运行时校验契约 |

---

## 二、七大能力包修订边界与无环依赖拓扑（Refined 7-Package Boundaries）

在不增删七大包名、不推翻 `ADR-001` 的前提下，对各包内部职责与依赖做**最小幅度精修**，并同步列出调整依据：

### 2.1 包间依赖优化（架构调整说明）

| 调整项 | 原设计（`ADR-001` / `BLUEPRINT`） | 发现的问题 | 调整理由与新设计 | 替代方案与影响 |
| :--- | :--- | :--- | :--- | :--- |
| **ADJ-B01：`cloud-sync-kit` 领域解耦** | `cloud-sync-kit` 依赖 `auth-kit` 且隐含直接处理 NetSketch 拓扑结构 | 若硬绑定 `net-core` 拓扑类型，`cloud-sync-kit` 无法开箱复用到未来其他非网络类商业产品 | 将 `CloudVaultSyncEngine<TDocument>` 设计为泛型核心，通过 `ISyncDocumentCodec<T>` 与 `ISemanticDiffStrategy<T>` 注入业务模型；`cloud-sync-kit` **仅依赖 `auth-kit` 的策略类型接口，零依赖 `net-core`** | 替代方案：直接依赖 `net-core`（会降低跨产品复用度）。影响：跨项目复用度 100%，新增 1 个极薄适配文件 `NetSketchSyncAdapter` |
| **ADJ-B02：`net-core` 子路径拆解与零全局态** | `net-core` 作为单入口聚合全部模拟引擎与存储工具 | 含 7 组循环依赖、传递引入 React/Zustand、含 11 处可变全局单态、夹带 `saveStorage.ts` | ① 迁出 `saveStorage.ts` 至 `cloud-sync-kit`；② 彻底移除对 `src/i18n` 与 `window.netSketchBridge` 的直接访问；③ 拆清内部子路径导出：`@netsketch/net-core/contracts`（纯 DTO/Zod）、`/topology`、`/crypto`、`/dpi`、`/security`、`/arena`、`/pcap`、`/presets`；④ 消除 11 处模块全局可变态 | 替代方案：拆成 12+ 个独立 npm 包（维护过重）。影响：既保持 7 包简洁结构，又让 NestJS 与 CLI 仅按需引入无 UI 负担的子路径 |
| **ADJ-B03：`sketch-ui-kit` 分入口防膨胀** | 单入口导出全部主题、Rough.js、表格、ECharts、Xterm | 官网 `website/` 仅需手绘主题与基础按钮，若单入口打包会强带数 MB 图表与终端代码 | 拆分为 5 个 `sideEffects: false` 子路径：`/tokens`、`/primitives`、`/table`、`/charts`、`/terminal`，重型库列为可选 `peerDependencies` | 替代方案：拆分为 2 个 UI 包（打破 7 包矩阵）。影响：官网首屏 bundle 可控制在轻量级，桌面/Web 仍同源复用 |
| **ADJ-B04：`detection-kit` 便携核与宿主机适配器分离** | 统一封装 Suricata / Sigma / YARA-X / ATT&CK | 浏览器/Web 端无法运行原生 Suricata/YARA-X 二进制，混在同一入口将破坏浏览器打包 | 分为纯 TS 便携核 `@netsketch/detection-kit`（规则语法校验、ATT&CK STIX 2.1 映射、Precision/Recall/F1 基准评判）与 Node/Linux 专属子路径 `@netsketch/detection-kit/runners`（`SuricataCliRunner`、`SigmaCliRunner`、`YaraXRunner`） | 替代方案：全在浏览器用 WASM 运行（Suricata 7 无成熟官方 WASM，属过度创新）。影响：浏览器安全预检 + 服务端/容器真机执行自然共存 |

### 2.2 修订后的严格无环包依赖图（Acyclic Package DAG）

```mermaid
flowchart BT
  subgraph L0["Layer 0 · 零内部依赖基础包 (100% 跨项目开箱即用)"]
    Auth["@netsketch/auth-kit\n(IIdentityProvider · ITokenVault · SyncPolicyGuard)"]
    Ui["@netsketch/sketch-ui-kit\n(/tokens · /primitives · /table · /charts · /terminal)"]
    NetContracts["@netsketch/net-core/contracts\n(版本化 DTO · Zod Schema · 错误码)"]
    NetCore["@netsketch/net-core\n(NetworkWorld · CryptoRuntime · DpiEngine · ArenaMatchSession · Security)"]
  end

  subgraph L1["Layer 1 · 领域扩展与运行时抽象包"]
    Sync["@netsketch/cloud-sync-kit\n(泛型 CloudVaultSyncEngine<T> · 三向冲突合并 · ILocalSaveStore)"]
    Det["@netsketch/detection-kit\n(纯TS规则/STIX/F1核 + /runners 宿主机真引擎适配)"]
    DP["@netsketch/dataplane-kit\n(IDataPlaneDriver 统一契约 + 能力扩展接口 + 3大驱动/代理)"]
  end

  subgraph L2["Layer 2 · 独立无头命令行包"]
    CLI["@netsketch/netsketch-cli\n(无头策略回归 · 检测评测 · SARIF 2.1.0)"]
  end

  NetCore --> NetContracts
  Sync --> Auth
  Det --> NetContracts
  DP --> NetContracts
  DP -. "仅 InMemorySimDriver 子路径" .-> NetCore
  CLI --> NetCore & Det & DP
```

> **关键亮点**：`dataplane-kit` 的主契约入口仅依赖 `@netsketch/net-core/contracts`（纯 DTO/Schema），**不强依赖完整的仿真引擎实现**；仅当消费方引入 `@netsketch/dataplane-kit/in-memory` 时才加载 `net-core` 运行时，而云端 `range-agent` 引入 `@netsketch/dataplane-kit/contracts` 完全零仿真冗余！

---

## 三、反机械化 OOP 工程准则（Pragmatic OOP & Paradigm Matrix）

本项目坚持高水准面向对象设计，但**严禁“为了 OOP 而写空壳类”的机械化教条**。所有 7 大能力包与 5 大交付端统一执行以下六层范式映射：

| 代码层次（Layer） | 强制首选编程范式 | 适用场景示例（本仓真实对象） | 严禁的反模式（Anti-Patterns） |
| :--- | :--- | :--- | :--- |
| **1. 领域聚合根 / 实体 / 有状态领域服务** | **标准 OOP 类**（私有不变式 + 显式 `IDisposableRuntime` + 构造函数 DI） | `NetworkWorld`、`CryptoRuntime`、`DpiEngine`、`ArenaMatchSession`、`ComputeClusterRuntime`、`AuthSessionManager`、`CloudVaultSyncEngine`、`RangeLeaseController` | 把状态泄漏到模块级全局 `Map`；跳过聚合根直接在 React Hook 中篡改权威状态 |
| **2. 基础设施与外部系统边界** | **接口（Interface）+ 依赖注入（DI）+ Adapter / Facade** | `ICryptoPrimitiveProvider`、`IIdentityProvider`、`ITokenVault`、`ILocalSaveStore`、`ICloudSaveAdapter`、`IDataPlaneDriver`、`IDetectionRunner`、`IRangeHostAdapter` | 领域代码直接探测 `window.netSketchBridge`、`localStorage`、`process.env` 或硬编码 GCP SDK |
| **3. UI 展示与前端交互状态** | **React 函数式组件组合 + Hooks + Zustand 声明式 Store** | 5 大工作台、`NetworkCanvas`、`TacticalTerminal`、`useDataPlaneSession`、`useAuthSession` | 用 React Class Component 或把 Zustand Store 强行二次套成冗余 OOP Wrapper 类 |
| **4. 协议解析、算法计算与数据转换** | **纯函数（Pure Functions，零副作用、输入确定则输出确定）** | `parseCidr`、`convergeBgpInternet`、`convergeOspfNetwork`、`exportPacketsToPcap`、`ScenarioSemanticDiffEngine` 纯差异核、`computeDetectionMetrics` (Precision/Recall/F1/FPR) | 把无状态数学/报文编解码封装成带隐藏可变成员的有状态类 |
| **5. 跨进程与跨网络通信** | **版本化纯 DTO + 事件信封 + Zod Runtime Schema** | `ScenarioBlueprintDTO` (`v2`)、`DataPlaneEventV1`、`ArenaIntentV2`、`AuthSessionSummaryDTO`、`RangeProvisionSpecDTO` | 跨 Electron IPC、Web Worker、WebSocket 或 HTTP 传递类实例、闭包、Socket/Docker 句柄 |
| **6. 静态配置、目录与常量** | **只读字面量 `as const` 与不可变结构** | `CRYPTO_CATALOG`、`LAYOUT_BOUNDS`、`ATTACK_TACTIC_CATALOG`、CSS 主题 Token | 为纯静态常量表编写无意义的 `ConfigService` / `CatalogManager` 单例类 |

---

## 四、四道跨进程通信边界契约（Process Isolation Boundaries）

严禁 Electron Renderer、Electron Main、Web Worker、Cloud Control Plane 与 Range Agent 之间共享运行时对象。系统只允许以下 4 道受控数据通道：

| 进程边界 | 传输协议 | 允许通过的数据形态 | 严禁跨越边界的对象 |
| :--- | :--- | :--- | :--- |
| **1. Renderer ↔ Web Worker** | `postMessage`（结构化克隆） | `SimWorkerCommandV1` / `TickTelemetryV1`（带 `schemaVersion`） | DOM 节点、Zustand Store、函数回调、类实例 |
| **2. Renderer ↔ Electron Main** | Preload `contextBridge` 显式白名单 IPC | 经 Zod 校验的请求/响应 DTO（如 `CryptoSealReqV1`、`SaveSlotV2`、`AuthSummaryV1`、`DataPlaneRpcReqV1`） | 明文 OAuth `RefreshToken`、`ipcRenderer` 原生对象、`dockerode` 实例、原始文件系统路径句柄 |
| **3. Desktop/Web Client ↔ Cloud Control Plane** | TLS 1.3 HTTPS REST (`/api/v1/...`) + Socket.IO WSS | 带 `seq` 单调序号与 `idempotencyKey` 的指令 DTO、按阵营脱敏的 Fog-of-War 快照 DTO、受 RBAC 作用域限制的 PTY 字节帧 | 完整未脱敏权威世界、其他租户凭据、原始 Docker/GCE API 参数 |
| **4. Cloud Control Plane ↔ Range Agent (GCE VM)** | 双向 mTLS HTTPS / gRPC（私有内网） | 声明式 `RangeProvisionSpecV1`（已剥离危险参数）、白名单操作 `RangeAgentOpV1`、归一化遥测 `LiveTelemetryEventV1` | 任意透传的 `docker` CLI 命令、宿主机 root shell、云端 IAM 主凭据 |

---

## 五、核心专项论证：`@netsketch/dataplane-kit` 与 `IDataPlaneDriver` 契约成立性审查

### 5.1 为什么朴素的“大一统 `IDataPlaneDriver`”不成立？（诚实工程诊断）

对比三大目标数据面驱动的本质物理属性，存在**不可强行抹平的语义鸿沟**：

| 物理特性 | `InMemorySimDriver`（纯内存仿真） | `LocalContainerDriver`（本机容器） | `CloudRangeDriver`（GCP 云端真机） |
| :--- | :--- | :--- | :--- |
| **宿主运行位置** | 浏览器 / Web Worker / Node 同进程 | **仅 Electron Main / 本机 Daemon**（浏览器不可直接运行） | **双段式**：客户端仅为远程 Proxy；真编排在 Cloud Control Plane + 远端 VM `RangeAgent` |
| **启动延迟（Cold Start）** | `< 50 ms`（同步确定性） | `5 – 30 s`（`UNVERIFIED`：本机无 Docker/Containerlab 实测） | `45 – 120 s`（VM 启动 + 镜像拉取 + Containerlab 部署，`UNVERIFIED`） |
| **时间模型** | 离散虚拟 `tick` + 可任意步进/快进/DVR 时光倒流 | 真实挂钟时间（Wall-Clock），**不可步进、不可时光倒流** | 真实挂钟时间 + 分布式时钟偏移，**不可步进、不可倒流** |
| **终端与流量能力** | 虚拟终端解析器 + 合成 `.pcap` | 真实 Linux PTY (`docker exec`) + 真实 `tshark`/Suricata `.pcapng` | 远程 WSS 透传 PTY + 远端 `LiveTelemetryPump` 归一化流 + GCS 签发 `.pcapng` |
| **计费与生命周期风险** | `$0`，进程退出自动归零 | `$0`，但异常崩溃可能遗留孤儿 Docker 容器与 `veth` 网卡 | **真实云端计费**，断网/崩溃必依赖服务端硬 TTL 自毁与孤儿清道夫 |

> **审查结论**：如果强行把 `stepTick()`、`seekDvr()`、`openRealPty()`、`extendCloudLease()` 全部塞进同一个扁平 `IDataPlaneDriver` 接口，必然导致每个实现里充斥大量 `throw new Error('Not supported')`，**严重违背里氏替换原则（LSP）与接口隔离原则（ISP）**。

### 5.2 架构精修方案：最小公共核心契约 + 能力声明 + 分离式扩展接口（Validated Architecture）

**结论：在满足以下四项约束重构后，`IDataPlaneDriver` 统一契约在工程上完全成立！**

#### 1) 调整原设计与影响说明（`ADJ-B05`）
- **原设计**：单一 `IDataPlaneDriver` 覆盖仿真、本地容器与云端真机全部方法，且未区分进程归属。
- **发现的问题**：跨进程不可直连（Electron Renderer 绝不可直持 `LocalContainerDriver` 的 Docker Socket）；仿真与真机时间/终端/计费模型不兼容导致 LSP 破产。
- **调整方案**：
  1. **前端消费统一会话门面（`DataPlaneSessionClient`）**：UI 工作台永远只与客户端侧 `IDataPlaneDriver` 会话契约交互；其中 `InMemorySimDriver` 就地运行于 Worker，而 `LocalContainerDriver` 与 `CloudRangeDriver` 在渲染层对应**轻量 RPC 代理（`ElectronIpcDataPlaneProxy` / `CloudWssDataPlaneProxy`）**，真实驱动分别运行于 Electron Main/Daemon 与 GCP Control Plane；
  2. **核心接口仅保留三大驱动 100% 共同具备的 7 项生命周期与事件原语**；
  3. **差异能力通过不可变 `DataPlaneCapabilities` 声明 + 可选扩展子接口（ISP）暴露**。

#### 2) 修订后的统一核心契约定义（Versioned `dataplane/v1`）

```ts
// packages/dataplane-kit/src/contracts/v1.ts (设计规格，GATE-01 阶段仅文档论证)
export type DataPlaneKind = 'in-memory' | 'local-container' | 'cloud-range';

export type DataPlaneLifecycleState =
  | 'IDLE' | 'VALIDATING' | 'PROVISIONING' | 'RUNNING'
  | 'DEGRADED' | 'STOPPING' | 'STOPPED' | 'FAILED' | 'EXPIRED';

export interface DataPlaneCapabilities {
  readonly schemaVersion: 'dataplane-cap/v1';
  readonly kind: DataPlaneKind;
  readonly supportsDiscreteTick: boolean;      // true: in-memory; false: container/cloud
  readonly supportsDvrRewind: boolean;         // true: in-memory; false: container/cloud
  readonly supportsRealOsPty: boolean;         // false: in-memory (virtual shell only); true: container/cloud
  readonly supportsLivePcapng: boolean;        // false: in-memory (synthetic .pcap); true: container/cloud
  readonly requiresLeaseHeartbeat: boolean;    // false: in-memory; true: cloud-range (and optional local)
  readonly maxNodesPerRange: number;
  readonly provisionTimeoutMs: number;         // e.g. 5_000 | 45_000 | 180_000
}

export interface DataPlaneProvisionRequestV1 {
  readonly schemaVersion: 'dataplane-provision/v1';
  readonly idempotencyKey: string;
  readonly blueprint: ScenarioBlueprintV2;     // 纯声明式拓扑，剥离运行时对象
  readonly teamScope: 'solo' | 'red' | 'blue' | 'instructor';
  readonly leaseTtlSeconds: number;            // 云端硬上限 ≤ 5400s (90m)
  readonly resourceQuota: { maxCpuCores: number; maxMemoryMb: number; maxNodes: number };
}

export interface DataPlaneStatusV1 {
  readonly sessionId: string;
  readonly state: DataPlaneLifecycleState;
  readonly revision: number;
  readonly lastEventSeq: number;               // 用于断线重连增量补齐
  readonly leaseExpiresAt?: number;            // epoch ms
  readonly nodeHealth: ReadonlyArray<{ nodeId: string; status: 'starting' | 'ready' | 'degraded' | 'stopped' }>;
  readonly lastError?: DataPlaneErrorV1;
}

export interface IDataPlaneDriver {
  readonly driverId: string;
  readonly capabilities: DataPlaneCapabilities;

  /** 1. 前置环境与配额预检（如检查 Docker/WSL2 连通性或云端配额），不产生副作用 */
  preflight(req: DataPlaneProvisionRequestV1, signal?: AbortSignal): Promise<PreflightResultV1>;
  /** 2. 幂等拉起演练环境（支持 AbortSignal 取消与硬超时保护） */
  provision(req: DataPlaneProvisionRequestV1, signal?: AbortSignal): Promise<DataPlaneStatusV1>;
  /** 3. 查询权威状态快照（含节点健康度、租约倒计时与最新事件序号） */
  getStatus(sessionId: string): Promise<DataPlaneStatusV1>;
  /** 4. 执行受白名单约束的统一运行请求（带幂等键与显式超时） */
  executeAction(sessionId: string, action: DataPlaneActionV1, signal?: AbortSignal): Promise<DataPlaneActionResultV1>;
  /** 5. 订阅单调递增序号的事件流，支持 fromSeq 断线续传 */
  subscribeEvents(sessionId: string, fromSeq: number, handler: (evt: DataPlaneEventV1) => void): () => void;
  /** 6. 幂等优雅销毁（允许重复调用；失败返回 TEARDOWN_PARTIAL_LEAK 触发告警与清道夫） */
  teardown(sessionId: string, reason: TeardownReason): Promise<TeardownReceiptV1>;
  /** 7. 紧急急停（Kill Switch）：跳过优雅等待立即终止计算与网络资源 */
  emergencyKill(sessionId: string, reason: string): Promise<TeardownReceiptV1>;
  /** 8. 释放客户端订阅与本地句柄 */
  dispose(): Promise<void>;
}

/** 可选扩展接口（按能力标志通过类型守卫获取，绝不污染基础契约） */
export interface IDiscreteTickExtension {
  stepTick(sessionId: string, count?: number): Promise<void>;
  setTimeScale(sessionId: string, speed: number): Promise<void>;
}
export interface IInteractiveTerminalExtension {
  openTerminal(sessionId: string, req: OpenTerminalReqV1): Promise<TerminalStreamHandleV1>;
  resizeTerminal(handleId: string, cols: number, rows: number): Promise<void>;
  writeTerminal(handleId: string, data: Uint8Array): Promise<void>;
  closeTerminal(handleId: string): Promise<void>;
}
export interface ILiveCaptureExtension {
  exportCapture(sessionId: string, filter: CaptureExportReqV1): Promise<CaptureArtifactRefV1>;
}
```

#### 3) 生命周期状态机、异常、超时与资源释放硬约束

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> VALIDATING: preflight() / provision()
  VALIDATING --> PROVISIONING: Schema与配额通过
  VALIDATING --> FAILED: PREFLIGHT_FAILED / QUOTA_EXCEEDED
  PROVISIONING --> RUNNING: 全部目标节点 Ready
  PROVISIONING --> STOPPING: AbortSignal / PROVISION_TIMEOUT
  RUNNING --> DEGRADED: 节点崩溃 / WSS断连 / 心跳抖动
  DEGRADED --> RUNNING: 断线重连 + resync(fromSeq)成功
  RUNNING --> EXPIRED: 到达硬 TTL (leaseExpiresAt)
  DEGRADED --> EXPIRED: 心跳超时 / 到达硬 TTL
  RUNNING --> STOPPING: teardown() / emergencyKill()
  DEGRADED --> STOPPING: teardown() / emergencyKill()
  EXPIRED --> STOPPING: 服务端自动自毁触发
  STOPPING --> STOPPED: 资源100%释放确认
  STOPPING --> FAILED: TEARDOWN_PARTIAL_LEAK (移交孤儿清道夫)
  STOPPED --> [*]
  FAILED --> [*]
```

- **统一错误码枚举（无硬编码 UI 文本，天然适配彻底双语化）**：`PREFLIGHT_FAILED`、`QUOTA_EXCEEDED`、`UNSUPPORTED_CAPABILITY`、`PROVISION_TIMEOUT`、`ACTION_TIMEOUT`、`AGENT_UNREACHABLE`、`UNAUTHORIZED_TEAM_SCOPE`、`LEASE_EXPIRED`、`TEARDOWN_PARTIAL_LEAK`。
- **资源防泄漏三保险**：
  1. **构造期取消即回滚**：`provision()` 过程中一旦 `AbortSignal` 触发或超 `provisionTimeoutMs`，驱动必须立即对已创建的部分容器/VM 执行补偿清理；
  2. **幂等 `teardown()`**：同一 `sessionId` 连续调用多次 `teardown()` 均返回成功回执，不抛异常；
  3. **服务端独立兜底**：`LocalContainerDriver` 在 Electron `before-quit` 钩子中同步清理带 `netsketch.session=<id>` 标签的容器与网桥；`CloudRangeDriver` 绝不信任客户端退出信号，必须依赖云端 `RangeOrchestrator` 独立硬 TTL 自毁与定时孤儿清道夫（详见 `GATE-01-C` 与 `GATE-01-G`）。

---

## 六、待验证项清单（Explicit `UNVERIFIED` PoC Register）

严格遵守 `GATE-01` 第 7、8 条铁律，以下跨运行时集成项目前均无本机实测证据，明确标为 **`UNVERIFIED`**，进入实施前必须在对应前置微阶段先跑通最小 PoC：

1. **`UNVERIFIED` · `LocalContainerDriver` 在 Windows + WSL2 下的 Containerlab 兼容性**：本机未安装 Docker 与 Containerlab；Nokia Containerlab 原生要求 Linux 内核命名空间与 `veth` 权限，在 Windows 上必须运行于 WSL2 Linux 发行版内，Electron 主进程如何通过受控 WSL2 守护进程安全通信尚未实测。
2. **`UNVERIFIED` · `net-core` 解环后 `tsup` 双格式（ESM + CJS）产出在 Electron CJS 主进程与 NestJS 11 的实际加载**：须在 `MS-036` 后执行最小导入验证。
3. **`UNVERIFIED` · `@xterm/xterm` 经 Socket.IO WSS 透传高吞吐真实容器输出（如 `tcpdump` / `nmap` 刷屏）时的背压与帧率表现**：须在 v5.0 单用户真机阶段实测流控阈值。

---

## 七、向后续子审查移交的关键约束（Handoff）

- **`GATE-01-C`（安全专项）**：基于本文确定的 4 道进程边界与 `IDataPlaneDriver` 生命周期状态机，深入审计 `RangeAgent` 权限白名单、容器 vs 独立 VM / Kata / Firecracker 隔离选型与 GCP Metadata Server 阻断验证方案。
- **`GATE-01-D`（云端/认证/同步）**：基于 `ADJ-B01`（泛型 `cloud-sync-kit`）与事件序号 `fromSeq` 契约，设计 Cloud Run 多实例权威状态同步机制与语义冲突合并引擎。
- **`GATE-01-F`（200 微阶段工程化）**：必须在 `MS-036` 抽离 `@netsketch/net-core` 之前插入明确的前置验收约束——**先消除 `src/engine/` 7 组循环依赖、11 处模块全局可变态与 `src/i18n/index.ts` → React/Zustand 传递污染**。
