# NetSketch Arena v2.0 企业级重构架构蓝图

> **架构定位**：`1 个主入口大厅（Hub）` + `5 个物理隔离的独立业务工作台（Workspaces）` + `1 套面向对象封装的共享领域内核（Core）` + `1 套宿主适配层（Platform）` + `1 套受控可插拔 UI 底座（Shared UI）`
> **目标**：彻底终结功能堆砌导致的界面拥挤、状态串台、安全边界击穿与维护泥潭，建立可长期演进、可无限水平扩展新工作台与新协议的企业级产品架构。

---

## 第 1 章 · 重构背景与核心架构哲学

### 1.1 现网架构（v1.x）的 5 大结构性病灶

基于对现有代码库的全量静态审查与实机体验，当前单体架构的根源问题集中在以下 5 点：

1. **多产品强塞单界面，上帝组件失控**：网络仿真器、密码学实验室、GFW DPI 靶场、局域网 PVP 竞技场、JS 分布式算力平台共用同一个 `App.tsx` 与 `useAppOrchestrator.ts`（单 Hook 订阅 39 个高频 Store 字段），导致任何局部改动引发全树重渲染、拖拽节点触发 60Hz `SYNC_WORLD` 风暴，且首屏单 Chunk（`engine-runtime`）高达 `462 kB`。
2. **模块级全局可变单例到处串台**：`wireKeyStore`、`receiverSeenNonces`、`rateCounters`、`firewallStates`、`defaultPipelineRegistry`、`terminalSessionCache` 均为模块级全局状态，切换场景/退出对战/跑 Dry-Run 断言时互相污染。
3. **跨子系统契约打架、安全防线被旁路**：
   - `natPatStage`（优先级 15）跑在 `conntrackAclStage`（20）与 `ipsSpanStage`（52）之前；
   - `registry.ts` 漏挂 `ips_span`/`vpn_crypto` 导致 LB/CDN/Router/FW 能力空转；
   - `fogOfWar` 漏脱敏加密包明文，房主 UI 直接读取权威 Store 零迷雾透视；
   - 大量快捷键与面板操作绕过 `useArenaActionRouter`。
4. **“快乐路径测试”掩盖致命缺陷**：单测多覆盖正常流程，遗漏单字符 `=` 死循环、正则字面量沙箱逃逸、Electron `file://` Worker `SecurityError`、LAN 手机算力页 CSP 拦截 `new Function` 等真实生产事故。
5. **扩展性靠 `if/else` 与硬编码堆叠**：新增工作台、设备模板、加密套件或蓝图格式需要改动多处 UI 与 Store，扩展包 Schema 与运行时存在 `presets` vs `scenarios` 死锁。

### 1.2 面向对象的正确使用姿势（封装隔离 + 内部组合）

面向对象的最大价值不是“多层继承树”，而是**状态封装（Encapsulation）、实例隔离（Instance Isolation）、显式生命周期（Lifecycle）与依赖倒置（Dependency Inversion）**：

| 原则 | 具体落地要求 | 明确反模式（严禁） |
| --- | --- | --- |
| **实例封装取代全局单例** | 每个工作台启动时 `new` 自己的领域引擎实例，退出时统一 `dispose()` 释放内存、Timer、Worker、SSE 与缓存。 | 禁止任何模块顶层可变 `Map`/`Set`/数组缓存（除只读静态常量表外）。 |
| **组合管线取代深继承树** | 外层引擎采用 OOP 类封装状态（如 `NetworkWorld`、`CryptoRuntime`、`DpiEngine`）；设备转发能力保持组合式 `PipelineStage` 注册。 | 禁止 `BaseNode → Router → Firewall → VpnFirewall → DpiFirewall` 深继承树。 |
| **依赖倒置屏蔽宿主差异** | 内核只依赖 `ICryptoProvider`、`IStorageProvider`、`ILanTransport` 等抽象接口，由 `platform/` 注入 Electron 或 Web 实现。 | 禁止在引擎或工作台业务里散落 `if (window.netSketchBridge)` 分支判断。 |
| **权威状态与视图投影分离** | PVP 竞技场内部维护 `AuthoritativeWorld`，所有玩家（**含房主自身**）的 UI 只能消费 `FogProjector.project(role)` 产出的只读视图。 | 禁止房主 UI 直接绑定未脱敏的权威 Store。 |
| **工作台物理隔离 + 资产单向交换** | 5 个工作台严禁互相 `import`，跨工作台复用成果通过不可变 JSON 资产（`WorkspaceArtifact`）导入导出。 | 禁止工作台 A 直接读取或修改工作台 B 的 Store。 |

### 1.3 企业级 5 道不可突破的自动护栏

1. **ESLint 分层与跨工作台隔离锁**：用 `no-restricted-imports` 在编译前物理禁止反向依赖和工作台间横向引用。
2. **TypeScript 严格契约**：全仓（含 `src/`、`tests/`）保持 `strict: true`、`noUncheckedIndexedAccess: true`、`@typescript-eslint/no-explicit-any: error`。
3. **单文件体积红线（300–400 行）**：组件与领域模块按单一职责拆分，拒绝千行大文件。
4. **单一事实来源（SSOT）**：版本号只写 `package.json`；配置常量统一收口 `src/config/constants.ts`；Schema 与运行时校验共享同一份类型与校验规则。
5. **零假绿门禁**：CI 强制 `set -euo pipefail`，测试金字塔覆盖对抗单测 + Parser/VM Fuzz 测试 + 打包态多入口 Playwright E2E。

---

## 第 2 章 · 全局分层架构与目录蓝图

### 2.1 五层架构依赖流向图

```mermaid
flowchart TB
  subgraph Shell["L5 · App Shell (src/app/)"]
    Router["WorkspaceRouter & Lifecycle Manager"]
    GlobalPrefs["Theme / Locale / Global Toast / Diagnostics Entry"]
  end

  subgraph Workspaces["L4 · 1 Hub + 5 物理隔离工作台 (src/workspaces/) — 彼此严禁互引"]
    Hub["hub<br/>主入口大厅"]
    W1["net-sim<br/>① 网络架构仿真器"]
    W2["crypto-lab<br/>② 密码学与 PKI 实验室"]
    W3["dpi-range<br/>③ GFW DPI & 协议工坊"]
    W4["pvp-arena<br/>④ 红蓝实时 PVP 竞技场"]
    W5["compute-grid<br/>⑤ JS 分布式算力平台"]
  end

  subgraph SharedUI["L3 · 受控可插拔 UI 底座 (src/shared-ui/)"]
    Canvas["NetworkCanvas<br/>(Capabilities 驱动)"]
    Wireshark["MiniWiresharkDrawer<br/>(Decode / Hex / Filter)"]
    Term["HostTerminal"]
    Primitives["Design System / BaseModal / SafeNumberInput"]
  end

  subgraph Platform["L2 · 宿主适配层 (src/platform/)"]
    PCrypto["CryptoProvider<br/>(Electron OpenSSL / WebCrypto)"]
    PStore["StorageProvider<br/>(按工作台命名空间隔离)"]
    PLan["LanTransportProvider<br/>(Electron HTTP+SSE / Web)"]
    PDiag["Diagnostics & Updater Adapter"]
  end

  subgraph Core["L1 · 纯 TS 面向对象领域内核 (src/core/) — 零 React / 零 Zustand"]
    CNet["NetworkWorld<br/>(L1-L7 / 10阶段管线 / BGP / OSPF / STP / NAT / RF)"]
    CCrypto["CryptoRuntime<br/>(3阶段信封 / 15套件 / PKI / DES)"]
    CDpi["DpiEngine<br/>(USENIX-23 / WireCodec / DpiVM / ProtocolForge)"]
    CPcap["PcapCodec & DisplayFilterEngine"]
    CArena["ArenaMatchSession<br/>(权威世界 / FogProjector / 权限白名单)"]
    CCompute["ComputeClusterRuntime<br/>(AST沙箱 / Worker调度)"]
  end

  subgraph Host["宿主进程与后台线程"]
    Electron["Electron Main (app:// 协议 / Sandbox / IPC / LAN Server)"]
    Workers["Web Workers (SimWorker / ComputeWorker)"]
  end

  Shell --> Workspaces
  Workspaces --> SharedUI
  Workspaces --> Platform
  Workspaces --> Core
  SharedUI --> Core
  Platform --> Core
  Platform --> Electron
  Core --> Workers
```

### 2.2 严格依赖矩阵（ESLint 强制执行）

| 当前层 | 允许依赖 | 严格禁止依赖 |
| --- | --- | --- |
| `src/core/**` | 仅限 `src/core/**`、`src/config/**`、纯算法库（`@noble/*`, `sm-crypto`） | `react`、`react-dom`、`zustand`、`src/platform/**`、`src/shared-ui/**`、`src/workspaces/**`、`src/app/**` |
| `src/worker/**` | 仅限 `src/core/**`、`src/config/**` | `react`、`zustand`、`src/shared-ui/**`、`src/workspaces/**`、`src/platform/**` |
| `src/platform/**` | `src/core/**`、`src/config/**`、`src/types/**` | `react`、`src/shared-ui/**`、`src/workspaces/**`、`src/app/**` |
| `src/shared-ui/**` | `src/core/**`、`src/i18n/**`、`src/config/**`、`react`、`lucide-react` | `src/workspaces/**`、`src/app/**`、任意业务 Store（必须纯 props 受控） |
| `src/workspaces/<A>/**` | `src/core/**`、`src/platform/**`、`src/shared-ui/**`、`src/i18n/**`、自身内部模块 | **任何其他 `src/workspaces/<B>/**`**、`src/app/**` |
| `src/app/**` | `src/workspaces/**`（仅懒加载路由注册）、`src/platform/**`、`src/shared-ui/**`、`src/i18n/**` | 禁止包含任何工作台核心业务逻辑 |

### 2.3 目标国际标准扁平目录结构

```text
netsketch-arena/
├── .github/workflows/                 # CI (含 pipefail + 全协议 tshark + Fuzz) / Release (含签名与更新清单) / Pages
├── electron/                          # Electron 主进程（app:// 特权协议 + 安全加固 IPC + LAN 服务端）
│   ├── main.cjs                       # 窗口、app:// 协议注册、安全导航锁、生命周期
│   ├── preload.cjs                    # 最小化 contextBridge API
│   ├── crypto/                        # cryptoBackend.cjs, cryptoCcm.cjs, cryptoKeys.cjs, cryptoSignatures.cjs
│   ├── storage/                       # atomicFs.cjs (统一 fsync+retry), ipcSaves.cjs, ipcFiles.cjs
│   ├── lan/                           # lanArenaServer.cjs, lanNodeBridge.cjs, lanNodePage.cjs, lanHttpUtils.cjs
│   └── ops/                           # diagnostics.cjs, updater.cjs
├── schemas/                           # netsketch-pack.v2.schema.json, workspace-artifact.v1.schema.json
├── scripts/                           # build_standalone_exe.mjs, sign_release.ps1
├── src/
│   ├── config/
│   │   └── constants.ts               # 单一事实来源：限额、端口、窗口边界、LRU 容量、默认参数
│   ├── core/                          # 【L1 · 纯 TS 面向对象领域内核】
│   │   ├── lifecycle.ts               # IDisposableRuntime, IResettable, TypedEventBus<Events>
│   │   ├── types/                     # topology.ts, packet.ts, routing.ts, security.ts, scenario.ts, artifact.ts
│   │   ├── catalog/                   # deviceCatalog.ts, mediumCatalog.ts, cryptoCatalog.ts, protocolCatalog.ts
│   │   ├── network/                   # NetworkWorld 类 + 子控制器
│   │   │   ├── NetworkWorld.ts        # 核心聚合根：管理节点/链路/子网/墙体/路由/转发/时钟
│   │   │   ├── PipelineRegistry.ts    # 可实例化的 10 阶段管线注册表（非全局单例）
│   │   │   ├── PacketDispatchService.ts # 原子发包、重定向、验签后提交、自动回包调度
│   │   │   ├── HandshakeService.ts    # TCP/TLS/DHCP/DNS 序列控制器
│   │   │   ├── stages/                # l2VlanDai, dnatPrerouting, conntrackAcl, lpmRouting, vpnCrypto,
│   │   │   │                          # appService, httpService, ipsSpan, snatPostrouting, sandboxScript, linkQueue
│   │   │   ├── routing/               # routerEngine, bgpEngine, ospfEngine, stpEngine, interceptionEngine, linkDiscovery, l3RouteHelpers
│   │   │   ├── nat/                   # natEngine, overlayEngine, cloudInfraEngine
│   │   │   ├── physics/               # rfPhysicsEngine, tcpCongestion, tcpReactiveEngine
│   │   │   ├── terminal/              # TerminalSession 类 + terminalEngine, netCommands, showCommands, pipeline
│   │   │   ├── scenario/              # assertionEngine (强制 stateless), triggerEngine, missions, postMortem, auditReport
│   │   │   └── io/                    # topologyDsl, blueprintExporter, topologyValidation, migrations, prefab, extensionPack
│   │   ├── crypto/                    # CryptoRuntime 类
│   │   │   ├── CryptoRuntime.ts       # 持有独立 KeyStore(500) + NonceWindow(512) + PkiValidator
│   │   │   ├── CryptoPrimitives.ts    # 严格 Hex 校验、HMAC-SM3、AEAD AAD、Web/Noble 实现
│   │   │   ├── PkiValidator.ts        # 严格证书链/CN/RFC6125/Pinning/有效期校验
│   │   │   └── DesEngine.ts           # desCore, desTables, plaintextScorer
│   │   ├── dpi/                       # DpiEngine 类
│   │   │   ├── DpiEngine.ts           # 实例化的流表(真LRU)与黑洞表 + stateless 模式
│   │   │   ├── gfwUsenixModel.ts      # USENIX-23 / ActiveProbe / JA4 / SNI 检测引擎
│   │   │   ├── wireCodec.ts           # wireSynthesizer + wireParser (修复 tls_record_mimic & JA4)
│   │   │   ├── dpiScriptVm.ts         # dpiScriptParser + dpiScriptVm (补齐 includes/赋值/安全正则)
│   │   │   └── ProtocolForge.ts       # customProtocolEngine + classicProtocolSpecs
│   │   ├── pcap/                      # PcapCodec & DisplayFilterEngine
│   │   │   ├── PcapExporter.ts        # pcapExporter + pcapIpv6 + pcapPayloads
│   │   │   ├── PcapImporter.ts        # L2-L4 剥离 + 顺序 ACL + PCAPNG if_tsresol
│   │   │   └── DisplayFilterEngine.ts # 零死循环词法器 + AST 缓存 + null-safe 比较
│   │   ├── arena/                     # ArenaMatchSession 类
│   │   │   ├── ArenaMatchSession.ts   # 权威世界 + 比赛状态机 + 异步夺旗裁判
│   │   │   ├── FogProjector.ts        # 严格按角色与 attackerReadable 脱敏的投影器
│   │   │   ├── PermissionPolicy.ts    # 字段白名单制权限校验器 + Tokenize 终端预检
│   │   │   ├── PentestEngine.ts       # 真实载荷校验 + 按协议选端口的渗透引擎
│   │   │   ├── SealedChallenge.ts     # 明确区分在线黑盒与离线封装，禁向 UI 回写规则
│   │   │   └── ArenaWireCrypto.ts     # 严格 48-hex nonce + 禁止明文降级
│   │   └── compute/                   # ComputeClusterRuntime 类
│   │       ├── ComputeClusterRuntime.ts # 节点脚本生命周期、超时单节点隔离、KV 管理
│   │       ├── AstSandboxValidator.ts # 真 JS AST 静态校验（替代正则剥离）
│   │       ├── SandboxExecutor.ts     # 原型链冻结、构造器封锁、独立执行上下文
│   │       ├── CryptoToolkit.ts       # 严格 56-bit DES 工具包
│   │       └── skeletons.ts           # 内置竞赛与教学脚本模板
│   ├── platform/                      # 【L2 · 宿主抽象层】
│   │   ├── types.ts                   # IPlatformServices, ICryptoProvider, IStorageProvider, ILanTransport
│   │   ├── createPlatform.ts          # 启动期自动装配 ElectronPlatform 或 WebPlatform
│   │   ├── electronPlatform.ts        # Electron IPC 适配实现
│   │   ├── webPlatform.ts             # 纯浏览器降级实现（带诚实能力标记）
│   │   └── artifactExchange.ts        # 跨工作台不可变 JSON 资产交换仓（协议/拓扑/密文/PCAP）
│   ├── shared-ui/                     # 【L3 · 受控可插拔 UI 底座】
│   │   ├── canvas/                    # NetworkCanvas (按 CanvasCapabilities 装配图层与交互)
│   │   ├── wireshark/                 # MiniWiresharkDrawer, DecodeTree, HexDump, FilterBar
│   │   ├── terminal/                  # HostTerminal
│   │   ├── primitives/                # BaseModal(内置修复版FocusTrap), SafeNumberInput, ValidatedInput, ErrorBoundary, QrCodeSvg
│   │   └── styles/                    # tokens.css -> primitives.css -> layout.css -> utilities.css (修正级联顺序)
│   ├── workspaces/                    # 【L4 · 1 Hub + 5 独立工作台，彼此零 import】
│   │   ├── registry.ts                # IWorkspaceModule 注册中心（新增第 6 个工作台只在此注册）
│   │   ├── hub/                       # 主入口大厅（5 大入口卡片、最近工程、资产库、全局设置）
│   │   ├── net-sim/                   # ① 网络架构与协议仿真器（独立 store + presets + panels + studio）
│   │   ├── crypto-lab/                # ② 密码学与 PKI 攻防实验室（独立 store + 3阶段工作台 + PKI沙盘 + DES单机台）
│   │   ├── dpi-range/                 # ③ GFW DPI & 协议工坊靶场（独立 store + 简图 + 协议工坊 + DPI调试 + PCAP回放）
│   │   ├── pvp-arena/                 # ④ 局域网红蓝 PVP 竞技场（独立 store + 大厅 + 迷雾实战 + 密封挑战 + 复盘）
│   │   └── compute-grid/              # ⑤ JS 分布式算力平台（独立 store + 代码IDE + 集群画布 + LAN手机算力桥）
│   ├── i18n/                          # 按需分包的中英双语字典（消除未用 key 与硬编码残留）
│   ├── worker/                        # simWorker.ts (discreteClock/flowCongestion/replayRecorder), nodeComputeWorker.ts
│   └── app/                           # 【L5 · 极薄壳层】
│       ├── App.tsx                    # 仅负责路由切换、工作台生命周期挂载/卸载、全局 Theme/Locale/Toast
│       ├── WorkspaceShell.tsx         # 顶栏公共壳（返回大厅、当前工作台标题、主题/语言/诊断）
│       └── globalPrefsStore.ts        # 仅保存 theme、locale、activeWorkspaceId、recentProjects
├── tests/
│   ├── unit/                          # 与 src/core/* 一一镜像 + 对抗性安全回归测试
│   ├── fuzz/                          # DisplayFilter / DPI VM / Terminal / DSL / PCAP / AST Sandbox 模糊测试
│   ├── component/                     # shared-ui 与 5 大工作台 RTL 测试
│   └── e2e/                           # Electron 打包态（含 Hub + 5 工作台 + LAN 联机）Playwright E2E
├── docs/
│   ├── ARCHITECTURE.md                # 对外架构说明（与代码同步更新）
│   └── REFACTOR_ARCHITECTURE_BLUEPRINT.md # 本文档
└── package.json / tsconfig.json / eslint.config.mjs / vite.config.ts / electron-builder.yml
```

### 2.4 ESLint 跨工作台物理隔离锁（直接可落地）

在 `eslint.config.mjs` 中新增工作台双向隔离规则，确保未来新增第 6、第 7 个工作台时也绝不会产生网状耦合：

```js
const WORKSPACES = ['hub', 'net-sim', 'crypto-lab', 'dpi-range', 'pvp-arena', 'compute-grid'];

// 每个工作台严禁 import 其他任何工作台或 app 壳层
const workspaceIsolationRules = WORKSPACES.map((ws) => ({
  files: [`src/workspaces/${ws}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          ...WORKSPACES.filter((other) => other !== ws).map((other) => ({
            group: [`**/workspaces/${other}/**`, `../${other}/**`, `../../${other}/**`],
            message: `Workspace "${ws}" must NOT import from sibling workspace "${other}". Share via src/core, src/platform, or src/shared-ui.`,
          })),
          {
            group: ['**/app/**', '../../app/**'],
            message: 'Workspaces must not depend on src/app shell.',
          },
        ],
      },
    ],
  },
}));
```

---

## 第 3 章 · 面向对象领域内核设计（`src/core/`）

### 3.1 核心内核类图与统一生命周期契约

```mermaid
classDiagram
  class IDisposableRuntime {
    <<interface>>
    +readonly runtimeId: string
    +reset() void
    +dispose() void
  }

  class TypedEventBus~T~ {
    -listeners: Map
    +on(event, handler) Unsubscribe
    +emit(event, payload) void
    +clear() void
  }

  class CryptoRuntime {
    -keyStore: LruMap~500~
    -nonceWindows: LruMap~512~
    -provider: ICryptoProvider
    -pki: PkiValidator
    +seal(req) Promise~SealedWireEnvelope~
    +tamper(env, mutation) SealedWireEnvelope
    +open(env, opts) Promise~OpenVerifyOutcome~
    +verifyCertificate(req) PkiVerifyResult
    +reset() void
    +dispose() void
  }

  class DpiEngine {
    -flowTable: LruMap~1024~
    -blackholes: Map~string, number~
    +inspect(req, opts) DpiVerdict
    +inspectStateless(req) DpiVerdict
    +benchmarkProtocol(spec) ProtocolBenchmarkReport
    +validateScript(code) ValidationResult
    +reset() void
    +dispose() void
  }

  class NetworkWorld {
    -nodes: HostNode[]
    -links: NetworkLink[]
    -subnets: SubnetZone[]
    -walls: RfWall[]
    -pipeline: PipelineRegistry
    -rateCounters: LruMap~512~
    -crypto: CryptoRuntime
    -dpi: DpiEngine
    +events: TypedEventBus
    +dispatchPacket(req) Promise~DispatchResult~
    +convergeRouting(mode) ConvergenceReport
    +runDryRunAssertions() AssertionEvalResult[]
    +executeTerminal(nodeId, cmd) Promise~TerminalResult~
    +snapshot() WorldSnapshot
    +restore(snap) void
    +dispose() void
  }

  class ArenaMatchSession {
    -authoritativeWorld: NetworkWorld
    -room: ArenaRoomState
    -projector: FogProjector
    -policy: PermissionPolicy
    -pentest: PentestEngine
    +submitIntent(playerId, intent) Promise~IntentResult~
    +getProjectedSnapshot(playerId) ArenaWorldSnapshot
    +tickOneSecond() ArenaRoomState
    +dispose() void
  }

  class ComputeClusterRuntime {
    -validator: AstSandboxValidator
    -worker: Worker
    -programs: Map~string, NodeProgramSpec~
    -states: Map~string, NodeExecutionState~
    +deploy(nodeId, spec) Promise~void~
    +removeNode(nodeId) void
    +resetKv(nodeId?) void
    +deliverPacket(pkt) void
    +tick() void
    +dispose() void
  }

  IDisposableRuntime <|.. CryptoRuntime
  IDisposableRuntime <|.. DpiEngine
  IDisposableRuntime <|.. NetworkWorld
  IDisposableRuntime <|.. ArenaMatchSession
  IDisposableRuntime <|.. ComputeClusterRuntime
  NetworkWorld *-- CryptoRuntime
  NetworkWorld *-- DpiEngine
  NetworkWorld *-- TypedEventBus
  ArenaMatchSession *-- NetworkWorld
```

### 3.2 六大内核类职责与 P0 缺陷根治契约

#### 1. `NetworkWorld`（`src/core/network/NetworkWorld.ts`）
- **核心职责**：封装完整拓扑图、10 阶段转发管线、路由控制面（LPM / OSPF / BGP / STP / Anycast / ECMP）、NAT/VPN/Overlay、RF 物理仿真、终端引擎与 Dry-Run 断言。
- **彻底解决的架构缺陷**：
  1. **管线顺序重构（10 阶段清晰划分 PREROUTING 与 POSTROUTING）**：
     ```text
     [10] l2_vlan_dai      -> 物理口/VLAN Access&Trunk 双向检查 + 真实 IP-MAC 绑定 DAI + 出口 MTU
     [12] dnat_prerouting  -> 入站 DNAT 仅改写 dstIp/dstPort（不提前 return 'redirect'，继续接受本机安全检查！）
     [20] conntrack_acl    -> 有状态连接追踪 + 端口区间/IPv6 CIDR/L4-L7 协议映射 + 严格回包校验 + 私有 rateCounters LRU
     [30] lpm_routing      -> 逐跳 LPM（显式读取 b.learnedVia 区分 eBGP AD=20 / iBGP AD=200）+ 递归 IGP 下一跳（修好 BGP RR）
     [40] vpn_crypto       -> VPN 双向配对与算法一致校验 + PKI 校验（补齐 router/blue_firewall/load_balancer/cdn_edge/dns_root）
     [50] app_service      -> HTTP/DNS/CDN/LB（CDN 改为源站回包状态码 2xx 后才写入缓存，封堵 401 误缓存绕过）
     [52] ips_span         -> WAF/IDS/SPAN（补挂到 load_balancer/cdn_edge；自动封禁 unshift 到队列头部；支持原始 HTTP 头解析）
     [56] snat_postrouting -> 出站 SNAT/PAT（跑在 ACL/IPS 之后！既保住源 IP ACL 与 IPS 溯源，又能正确写入 ct.natMapped 完成回包 De-NAT）
     [60] custom_script    -> 128 步微脚本（前置或支持丢包状态提交，不再丢失 rate-limiter 计数）
     [70] link_queue       -> 队列拥塞、带宽上限、TTL、PMTU（触发真实 ICMP Type 3 Code 4）
     ```
  2. **原子提交契约（`PacketDispatchService`）**：
     - 发包流程固定为：`预路由/拦截规划 → 加密封包 → 逐跳管线 + DPI（受 `stateless` 控制）→ 接收端 `CryptoRuntime.open()` 验签/防重放 → 仅当 `!wasDropped && openOutcome.ok` 时一次性提交状态`。
     - **突发发包（`burstCount > 1`）**逐包刷新最新世界状态，杜绝绕过首包 IPS 封禁与 PAT 端口碰撞。
  3. **连续 DDoS 流量真实受防火墙约束**：`evaluatePathSecurityAndInterceptions` 真实运行无状态 ACL/IPS/DPI 预检并填充 `blockedBy`，使蓝队边界拦截能真实缓解下游链路 `TAIL_DROP` 与 SLA。
  4. **RF 物理真实性**：`isJammedByAttacker` 计算射线穿墙衰减（法拉第金属屏蔽墙真实挡住干扰器）并按频段匹配；禁用手动无线链路写入 `disabledPairs` 防止被 `auto-` 链路复活。
  5. **路由控制面修复**：OSPF 严格按 RFC 2328 隔离区域与区域内优先；BGP 实现路由撤销、禁止 learned RTBH 永生重播、ROA 校验不再因红队同 ASN 擦除蓝队 ROA；ARP MITM 强制验证同 L2 广播域且按真实拓扑位置插入（绝不插进 VPN 隧道中间）。

#### 2. `CryptoRuntime`（`src/core/crypto/CryptoRuntime.ts`）
- **核心职责**：管理密码学三阶段流水线（Seal / Tamper / Open）、独立有界缓存、PKI 证书校验与 DES 密码学原语。
- **核心接口与安全不变式**：
  ```ts
  export interface StrictHexValidation {
    assertHex(value: string, expectedBytes?: number, fieldName?: string): Uint8Array;
  }
  ```
  1. **严格 Hex 解析取代 `Buffer.from(..., 'hex')`**：任何包含非 `[0-9a-fA-F]` 字符、奇数长度或非预期字节数（如 IV 非 12/16B、AEAD Tag 非 16B）立即返回 `INVALID_WIRE_ENCODING`，彻底堵死 Electron 重放截断绕过与 Web AEAD Tag 拆分绕过。
  2. **容量不变式**：`MAX_TRACKED_HOSTS (512) >= MAX_KEY_STORE (500)`，且仅在验签与防重放通过**之后**刷新 KeyStore LRU，杜绝 257 包冲刷防重放窗口。
  3. **消除 `env-clr-` 伪造降级**：去掉信任线上传入前缀的放行逻辑；所有带签名或加密策略的信道强制校验真实密钥元数据。
  4. **完整 AAD 与签名绑定**：全部 AEAD 套件绑定 `envelopeId | algorithm | senderId | receiverId | ivHex` 作为 AAD；签名载荷包含 `envelopeId | signatureMode | hashAlgo | digestHex`。
  5. **算法诚实与合规升级**：
     - SM4-CBC EtM 升级为 `sm-crypto` 原生 RFC 2104 `sm3(data, { mode: 'hmac', key })`；
     - SM2 空明文强制校验 C3 不可跳过；
     - `strip_tls` 改为在途降级标记（绝不回溯改写发件端签名内容）；
     - `CryptoCatalog` 增加 `fidelityNote` 字段，对无法在纯 WebCrypto 原生实现的套件（如 Web 端 Zigbee CCM / BLE SC）或教学抽象（如 WPA3 Dragonfly 握手）做到 UI 显式透明标注，绝不虚标；同时可在纯 JS/Noble 上落地真正跨端一致的 AES-128-CCM。
  6. **PKI 修复**：所有签发证书强制生成真实 `fingerprint`；`verifyTlsCertificate` 强制传 `expectedHost` 并按 RFC 6125 单级通配符匹配；跳过回包对客户端证书的反向误检；开放客户端信任根 CA 管理 UI。

#### 3. `DpiEngine`（`src/core/dpi/DpiEngine.ts`）
- **核心职责**：统一托管 USENIX-23 全加密流量识别、真实字节流合成/解析、JA4/SNI、主动探测、自定义 DPI 规则与微脚本 VM，以及协议工坊（Protocol Forge）。
- **核心修复**：
  1. 显式区分 `inspect(req)`（更新实例私有 LRU 流表与分协议 `tcp:/udp:` 黑洞表）与 `inspectStateless(req)`（供 Dry-Run 断言、PCAP 导入批量预览、DPI 规则调试台使用，**零副作用**）。
  2. 修复 `tls_record_mimic` 写入合法 `17 03 03` Application Data；修复 `detectTlsInTls` 改为基于记录边界解析检测真正的双层 ClientHello 握手而非盲扫前 256 字节误杀正常 HTTPS。
  3. `ACTIVE_PROBE` 自定义规则真正调用 `runRealActiveProbe()`；`customScript` 返回 `ALLOW` 支持显式短路放行；修复 `GFW_CLASS_DPI_PROFILE` 误杀 IPsec 与 `gfwDpiLab` 预设中 `MIERU`/`AMNEZIAWG`/`DOT` 的匹配参数。
  4. 完善 `DpiScriptVm`（支持 `bytes.includes`/`indexOf`、字符串下标、变量赋值、按位取反 `~`）与安全正则检查器（拦截 `(a|aa)+$` 等回溯型 ReDoS）。

#### 4. `PcapCodec` & `DisplayFilterEngine`（`src/core/pcap/`）
- **核心职责**：标准 Libpcap 2.4 导出、PCAP/PCAPNG 导入解析、Wireshark 风格显示过滤。
- **核心修复**：
  1. `DisplayFilterEngine` 词法器遇到未识别字符（如单 `=`、`&`、`|`）立即 `throw new FilterSyntaxError(...)`，绝不进入 `j === i` 死循环；非匹配协议字段返回 `null`，所有比较运算对 `null` 一律返回 `false`；AST 由 `PacketFilterBar` `useMemo` 缓存编译结果，避免每次渲染重复解析 300 次。
  2. `PcapExporter` 修复中文 DNS TXT 超 255 字节分段、IPv6 GRE 内层头与 ICMPv6 Time Exceeded 规范封装。
  3. `PcapImporter` 提取纯 L7 字节切片传给 `DpiEngine.inspectStateless()`，严格按序评估 `ALLOW`/`DENY` ACL（`alert` IDS 不阻断），解析 PCAPNG `if_tsresol` 纳秒时间戳。

#### 5. `ArenaMatchSession`（`src/core/arena/ArenaMatchSession.ts`）
- **核心职责**：LAN 红蓝实时 PVP 的唯一权威大脑——统一管理房间状态机、玩家权限白名单、战争迷雾双世界投影、渗透引擎、计分防刷与夺旗/SLA 胜负裁判。
- **架构核心：双世界投影模型（根治房主透视与越权）**：
  ```ts
  export class ArenaMatchSession implements IDisposableRuntime {
    private readonly authoritativeWorld: NetworkWorld; // 永不直接暴露给任何 UI！
    private readonly projector = new FogProjector();
    private readonly policy = new PermissionPolicy();

    // 无论远端客户端还是房主本人，UI 渲染统一只能调用此方法拿投影快照！
    public getProjectedSnapshot(playerId: string): ArenaWorldSnapshot {
      const player = this.findPlayer(playerId);
      return this.projector.project(this.authoritativeWorld.snapshot(), this.room, player);
    }

    // 所有操作（含房主参战操作）统一走此唯一入口，经白名单校验后提交权威世界
    public async submitIntent(playerId: string, intent: ArenaClientIntent): Promise<IntentResult> {
      this.policy.assertAllowed(this.room, playerId, intent, this.authoritativeWorld);
      return this.executeOnAuthoritativeWorld(playerId, intent);
    }
  }
  ```
- **核心修复**：
  - `FogProjector`：红队视角对 `!pkt.attackerReadable` 的蓝队加密包彻底抹除 `plaintext`/`deliveredText`/`decryptedPreview`/`wirePacket`/`blockedBy`/`pathNodeIds`；同时脱敏 `subnets`（隐藏蓝队 VLAN/ASN）与 `links`（隐藏 `wallLossDb`/隐藏墙体/VLAN）。
  - `PermissionPolicy`：**改黑名单为严格角色字段白名单**；`add_node` 全字段 Schema 校验与合法坐标/半径钳制；准备期终端命令先经 `splitShellChainWithOps` + `tokenizeShellArgs` 剥引号后再校验，封死 `"nmap"`/`\curl` 绕过；禁止蓝队删除 `neutral` 骨干路由或修改红队节点。
  - **夺旗判定挂载到回包事件**：监听 `authoritativeWorld.events.on('packet:delivered', ...)`，无论 `send_packet` 异步自动回包（150ms 后）还是终端 `curl` 还是渗透引擎提取到验证通过的 Flag，即时触发胜利。
  - **计分防刷**：加固/DAI/OSPF/RPKI 仅按实际改变的节点数/实际阻止的攻击数计分（幂等操作 +0 分）；蓝队自身配置失误导致的 `TAIL_DROP`/`NO_ROUTE` 不奖防守分。
  - **渗透引擎真实化**：`sqli_dump`/`ssrf_pivot`/`path_traversal` 强制校验载荷语义特征；按技术类型映射真实协议与端口（SSH 22 / RDP 3389 / DNS 53 / WG 51820）。
  - **密封挑战诚实分层**：分为「在线权威裁判模式（蓝队蓝图永不离开服务端，真保密）」与「离线加密演练包（显式提示本地执行边界，且 `PacketDispatchService` 禁止将临时还原的密封防火墙规则写回可见视图）」，并接入 `getSealedHiddenWallsForEval()`。

#### 6. `ComputeClusterRuntime`（`src/core/compute/ComputeClusterRuntime.ts`）
- **核心职责**：管理可编程节点 JS 脚本沙箱、分布式 Worker 调度、超时熔断、KV/指标/产物/日志状态与 LAN 手机算力接入。
- **核心修复**：
  1. **真 AST 校验取代正则剥离**：引入轻量 JS 解析器（如 `acorn`，仅 ~45 kB）在 AST 层白名单检查节点类型与标识符，封死正则字面量逃逸、`obj["constructor"]`、`String.fromCharCode`、异步定时器逃逸；Worker 启动时冻结 `Object/Array/String/Uint8Array` 原型并锁死 `Function/AsyncFunction/GeneratorFunction` 构造器；长期演进可一键替换为 `QuickJS-WASM` 独立实例隔离（接口已预留 `ISandboxEngine`）。
  2. **干净生命周期与单节点熔断**：`resetKv()` 与 `removeNode()` 显式发指令同步清理 Worker 内部 `instances`；单节点超时后持久化保留其他健康节点的 KV 快照再重建 Worker，不再连坐清空裁判 `solved` 状态；LAN 外部手机节点仅限 `send`/`log`/`metric`/`artifact` 安全动作，**严禁调用 `net_set_quarantine` 或 `net_announce_bgp` 破坏主拓扑**。
  3. **`onPacket` 收到真实线上传达结果**：传 `deliveredText`、`effectiveCrypto`、`actualTargetId`，让 MITM 篡改、加密状态与负载均衡重定向真实影响节点脚本。

---

## 第 4 章 · 宿主适配层（`src/platform/`）与 Electron 生产加固

### 4.1 统一宿主服务接口（`src/platform/types.ts`）

所有上层工作台仅通过 React Context 获取 `IPlatformServices`，彻底消除业务层对 `window.netSketchBridge` 的散落依赖：

```ts
export interface IPlatformServices {
  readonly kind: 'electron' | 'web';
  readonly capabilities: {
    nativeOpenSslCrypto: boolean;
    lanArenaServer: boolean;
    lanNodeBridge: boolean;
    autoUpdater: boolean;
    nativeFileSystem: boolean;
  };
  crypto: ICryptoProvider;
  storage: IStorageProvider;        // 所有存档强制携带 workspaceId 命名空间
  lan: ILanTransportProvider;
  diagnostics: IDiagnosticsProvider;
  updater: IUpdaterProvider;
}
```

### 4.2 Electron 主进程 6 项企业级加固

1. **注册特权协议 `app://netsketch/` 取代 `file://`**：
   - 在 `electron/main.cjs` 启动早期调用 `protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])`，生产构建通过 `app://netsketch/index.html` 加载。
   - **直接收益**：彻底消除 `file://` 透明源限制，打包版 `nodeComputeWorker` 与 `simWorker` 100% 原生稳定运行，不再静音抛出 `SecurityError` 或回退卡顿主线程；同时支持设置真实 HTTP 响应头 CSP（含 `frame-ancestors 'none'`）。
2. **修复 `lanNodeBridge` 浏览器 Worker CSP**：
   - 将算力 Worker 脚本作为独立同源端点 `/worker.js` 提供，或改用内置 AST/WASM 解释器执行节点代码，避免 `blob:` Worker 继承页面不含 `'unsafe-eval'` 的 CSP 而在所有真实手机/桌面浏览器抛出 `EvalError`；同时限制单 IP 注册速率与最大并发设备数（防注册 DoS）。
3. **修复 Windows `Program Files` 权限陷阱**：
   - `resolvePortableSubdir()` 改用创建并删除临时探针文件实测写权限，不再信任 Node Windows 下不查 NTFS ACL 的 `fs.accessSync(W_OK)`；无写权限时平滑回退 `%APPDATA%\NetSketch Arena`。
4. **统一原子写与严格存档错误透传**：
   - 抽离 `electron/storage/atomicFs.cjs`（随机临时后缀 + `fsyncSync` + Windows 重试退避 + `finally` 清理 `.tmp`）；
   - `saves:write`/`saves:saveAutosave` 强制校验 `<= 16 MB` 与写入前校验原文件 SHA-256 再轮转 `.bak`；`StorageProvider` 检查 `res.ok` 失败必抛异常，杜绝“写盘失败却弹绿勾”。
5. **加固 `updater.cjs`**：
   - Base64 SHA-512 与 Hex SHA-256 统一解码为原始字节 `Buffer` 再走 `timingSafeEqual`（禁止 `.toLowerCase()` 破坏 Base64）；
   - 仅当 `compareSemver(latest, current) > 0` 且 `status === 'update_available'` 允许下载，禁止降级；移除 `overrideUrl` 任意拉取；允许安全 HTTPS 302 重定向（适配 GitHub Releases）；UI 同时支持 SHA-256 与 `latest.yml` SHA-512。
6. **加固 `lanArenaServer.cjs` 与 `diagnostics.cjs`**：
   - `serveStatic` 为 `fs.createReadStream` 绑定 `.on('error')` 防主进程崩溃；`stop()` 调用 `server.closeAllConnections()` 防挂起；多标签改用每标签独立 `X-Arena-Secret` 头取代互踩的共享 Cookie；增加 `Host`/`Origin` 检查、定时清理断连会话、`sync_request` 恢复 `connected = true`；
   - `diagnostics.cjs` 与 Web 脱敏器共用同一套白名单脱敏规则（补齐 `ns_arena_t/ps`、JWT、URL 凭据、`scope`、Flag 路由体、日志跨轮转读取）。

---

## 第 5 章 · 受控可插拔 UI 底座（`src/shared-ui/`）

### 5.1 插件化 `NetworkCanvas`（一套画布，五种形态）

```ts
export interface CanvasCapabilities {
  editable: boolean;                // 拖拽/删改/连线/框选
  allowAddDevices: boolean;         // 从调色板拖放/右键新建
  allowManualLinks: boolean;        // 连线工具
  showSubnets: boolean;             // 子网 VPC 框
  showRfWalls: boolean;             // RF 墙绘制与衰减显示
  showMacroAs: boolean;             // 宏观 AS 视图与下钻
  showSecurityOverlays: boolean;    // VPN 隧道 / MITM 弧 / 攻击动画
  showCongestionHeat: boolean;      // 实时链路负载热力色
  showComputeBadges: boolean;       // 节点脚本状态 / KV / 算力吞吐徽章
  fogMode: 'none' | 'red' | 'blue'; // 竞技场战争迷雾渲染样式
}
```

- **同时根治已发现的所有画布与 UI 顽疾**：
  1. **拖拽性能隔离**：节点拖拽期间仅更新画布局部 transient transform ref，松手 `mouseup` 一次性提交 `onCommitNodePositions`（彻底消灭 60 FPS 全量 `SYNC_WORLD` 与 O(N²) RF+STP 重算）。
  2. **修复单选/多选分离**：提供独立 `selectSingle(id)`、`setMultiSelection(ids, primaryId)`、`toggleSelection(id)`（支持 `Shift+Click`/`Ctrl+Click`），框选/粘贴/Prefab 多选 100% 正常工作。
  3. **修复反向平行链路重叠**：计算法向量时统一按字典序规范化端点 `(minId -> maxId)`，确保 `A->B` 与 `B->A` 向两侧对称弯开。
  4. **统一 `SafeNumberInput` 与表单校验组件**：所有数字字段（MTU、黑洞时长、丢包率、端口、VLAN 列表、带宽、RTT）采用本地字符串草稿 + `blur`/`Enter` 解析校验，**彻底终结 `onChange` 吃逗号和强钳制无法输入目标值的问题**。
  5. **统一 `BaseModal` 与设计系统**：
     - `BaseModal` 内置修复版 `useFocusTrap`（监听 `document`、支持 `fixed` 元素、管理模态栈禁止 `Ctrl+K`/`Ctrl+S` 弹窗叠加）；
     - 修正 CSS 加载顺序为 `tokens.css → primitives.css → layout.css → utilities.css`，暗夜模式为以太网线/法拉第墙/Welcome 卡片/滚动条提供独立高对比度 Token，删除未定义类 `row-gap-sm`/`mono`，修好 `HostInspector` 6 列网格、TopBar 记分牌单行不换行、Studio 7 标签不换行、悬浮栏避让 VPC 标题与中英文全量国际化。

---

## 第 6 章 · 「1 个主入口大厅 + 5 个独立工作台」详细产品与 UI 蓝图

### 6.0 主入口大厅（`src/workspaces/hub/`）

- **定位**：干净、大气的产品总控台，像 JetBrains Toolbox / Unreal Launcher 一样清晰引导用户直达目标场景。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  |  [Logo] NetSketch Arena v2.0                 [资产交换箱(3)] [EN/中文] [浅/暗] [诊断] |
  +------------------------------------------------------------------------------------+
  |  欢迎回来 · 选择你要进入的独立工作台                                                  |
  |                                                                                    |
  |  +--------------------------+  +--------------------------+  +-------------------+ |
  |  | ① 网络架构仿真器          |  | ② 密码学与 PKI 实验室     |  | ③ GFW DPI 靶场    | |
  |  | L1-L7 路由/交换/NAT/VPN  |  | 3阶段实操/15算法/国密/PKI |  | 协议工坊/USENIX/  | |
  |  | OSPF/BGP/ECMP/DVR/PCAP   |  | 逐字节篡改 & 重放对抗     |  | 主动探测/PCAP回放 | |
  |  |         [ 进入工作台 -> ] |  |         [ 进入工作台 -> ] |  |  [ 进入工作台 -> ] | |
  |  +--------------------------+  +--------------------------+  +-------------------+ |
  |                                                                                    |
  |  +----------------------------------------+  +-----------------------------------+ |
  |  | ④ 红蓝局域网实时 PVP 竞技场              |  | ⑤ JS 分布式节点算力平台            | |
  |  | 建房/参战/战争迷雾/渗透防御/密封挑战/复盘 |  | 节点代码 IDE/集群监控/手机扫码算力  | |
  |  |                         [ 进入竞技场 -> ] |  |                    [ 进入算力台 -> ] | |
  |  +----------------------------------------+  +-----------------------------------+ |
  |                                                                                    |
  |  最近工程（按工作台标签分类，一键直达对应工作台，互不覆盖存档槽位）                     |
  |  [NetSim] 企业多区域 OSPF · 2小时前   [DPI] 自定义Reality协议 · 昨天   [Arena] ...  |
  +------------------------------------------------------------------------------------+
  ```

---

### 6.1 工作台 ①：网络架构与协议仿真器（`src/workspaces/net-sim/`）

- **定位**：给网络工程师、高校计算机网络课程、架构师使用的专业 L1–L7 交互式网络仿真器。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  | [← 大厅] 网络仿真器 | 预设/存档选择(宽版不截断) | 撤销/重做 | DVR | 编排器 | 蓝图导出 |
  +--------------+---------------------------------------------------+-----------------+
  | 设备与连线箱  |            全功能 NetworkCanvas                   | 右侧属性与发包栏 |
  | (含扩展包    |  - 子网 VPC / 宏观 AS 下钻 / RF 墙 / 无线热区      | [发包][主机][子网]|
  |  自定义设备) |  - 实时链路拥塞热力 & 双向飞包动画                 | [拥塞][任务]     |
  |              |  - 智能避让悬浮条 & 缩放/对齐/自动布局             | - 主机6格单行Tab |
  |              |                                                   |   含修复版 CLI   |
  +--------------+---------------------------------------------------+-----------------+
  | 可折叠 Mini-Wireshark（单行不截断表格 / 零死循环过滤 / Decode树 / Hex / 按过滤导出PCAP）|
  +------------------------------------------------------------------------------------+
  ```
- **复用内核**：`NetworkWorld`、`CryptoRuntime`（仅基础链路/端到端加密）、`PcapCodec`、`DisplayFilterEngine`、`simWorker`（DVR & 拥塞）。
- **明确不包含（减法克制）**：不包含 LAN PVP 建房/迷雾、不包含渗透攻击面板、不包含 GFW USENIX 参数大盘、不包含 JS 分布式算力竞赛 IDE。
- **独有亮点**：接入自定义扩展包设备到左侧 `DevicePalette`；修复后的 `BlueprintExport`（6 种有效生产配置）与 `TopologyDSL`；内置预设聚焦纯网络工程（空白沙盘、企业网、多 ISP、BGP 路由泄漏、Anycast+ECMP、校园 Wi-Fi+RF 墙、多 NIC DMZ+PKI）。

---

### 6.2 工作台 ②：密码学与 PKI 攻防实验室（`src/workspaces/crypto-lab/`）

- **定位**：无需先画 10 台路由器，开箱即玩的真密码学、国密、PKI 与 DES 原理交互实验室。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  | [← 大厅] 密码学与 PKI 实验室 | [3阶段攻防台] [算法对比矩阵] [PKI证书链沙盘] [DES原理] |
  +------------------------------------------------------------------------------------+
  |  阶段 1：发送端 Seal          阶段 2：在途字节级 Tamper       阶段 3：接收端 Open    |
  |  +----------------------+   +------------------------+   +-----------------------+ |
  |  | 15 算法(含实装标注)   |   | 完整 Hex 字节交互编辑器 |   | 独立验签 / AEAD认证   | |
  |  | 签名模式 & 哈希算法   |-->| [翻转1 bit][改IV][改Tag]|-->| 防重放滑动窗口状态    | |
  |  | 明文输入 & 密钥派生   |   | [发起重放][模拟LRU淘汰] |   | 实时解码结果 / 报错码 | |
  |  +----------------------+   +------------------------+   +-----------------------+ |
  |  底层字节结构解剖条：[ EnvelopeId | IV/Nonce | WrappedKey | Ciphertext | AuthTag | Sig ] |
  +------------------------------------------------------------------------------------+
  ```
- **复用内核**：纯 `CryptoRuntime` + `PkiValidator` + `DesEngine`（**零拓扑依赖、秒开秒玩**）。
- **明确不包含**：不包含画布、不包含路由/BGP/OSPF、不包含防火墙/WAF/DPI。
- **高玩升级**：直接把我们在审计里重点关心的 **Tamper 1 bit / 改 IV / 拆 Tag / 触发重放 / 触发 LRU `KEY_EXPIRED_OR_UNKNOWN` / 伪造 CA 证书触发 `PKI_PIN_MISMATCH`** 做成一键可视实验按钮；支持将生成的真实封包导出 `.pcap` 或发送到资产交换箱。

---

### 6.3 工作台 ③：GFW DPI 与协议工坊靶场（`src/workspaces/dpi-range/`）

- **定位**：专注协议指纹识别、审查对抗、自定义传输协议基准评测与真实 PCAP DPI 回归测试的硬核实验室。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  | [← 大厅] GFW DPI & 协议工坊 | [协议工坊与评测] [DPI规则与脚本台] [PCAP真实回放]        |
  +-------------------------------------------+----------------------------------------+
  | 精简端到端审查流向画布 (高度占 30%)         | 右侧协议工坊 / DPI 规则配置区           |
  | [客户端] ===> [国家级 DPI 节点] ===> [目标] | - 协议参数(传输/加密/伪装/填充/探测回落)|
  +-------------------------------------------+ - 一键保存为可复用协议资产              |
  | 实时字节级取证仪表盘 (高度占 70%)           | - USENIX-23 5大豁免阈值可视化滑块       |
  | - 真实线缆字节十六进制 + 高亮分段(TLS/SNI) | - 自定义字节偏移/JA4/熵规则表           |
  | - Shannon 熵值仪表 + Popcount 分布直方图   | - 沙箱化 DPI JS 脚本编辑器 + 实时单步测试|
  | - JA4 指纹解剖 + 主动探测往返过程日志       |                                        |
  +-------------------------------------------+----------------------------------------+
  ```
- **复用内核**：`DpiEngine`、`ProtocolForge`、`PcapCodec`（导入真实 `.pcap`/`.pcapng` 剥离 L2–L4 后逐帧跑 DPI 策略）、精简 `NetworkWorld`（仅 3–5 节点流向视图）。
- **明确不包含**：不包含 BGP/OSPF/STP/子网划分/LAN PVP/JS 分布式算力。
- **一键联动**：在协议工坊调通且评测 `PRODUCTION_READY` 的自定义协议，可一键保存到「资产交换箱」，直接给网络仿真器或 PVP 竞技场发包使用。

---

### 6.4 工作台 ④：局域网红蓝实时 PVP 竞技场（`src/workspaces/pvp-arena/`）

- **定位**：专为攻防演练、课堂实训、CTF 红蓝对抗设计的公平、反作弊、沉浸式联机竞技场。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  | [← 大厅] 红蓝竞技场 | 房间状态 / 倒计时 08:42 | 迷雾:ON | 夺旗:0/1 | SLA:96% | 投降 |
  +------------------------------------------------------------------+-----------------+
  |                  迷雾投影画布 (RoleProjectedView)                  | 角色专属战术面板 |
  |  - 红队视角：仅见已探测资产/自身节点/可读流量（加密包明文严锁）      | [红队模式]       |
  |  - 蓝队视角：见己方全资产/WAF/IPS/蜜罐/RF屏蔽墙（看不到红队隐身）   |  渗透/MITM/扫描/ |
  |  - 裁判/观战视角：上帝视角 + 暂停/延时/广播/踢人/切边控制          |  DDoS/红队终端   |
  |  - 房主参战时同样严格走对应阵营投影视图！                          | [蓝队模式]       |
  |                                                                  |  ACL/WAF/IPS/    |
  |  (赛前在大厅阶段显示：创建房间 / 局域网扫码加入 / 密封挑战入口)     |  蜜罐/隔离/加固  |
  |  (赛后弹出：MITRE ATT&CK 战后复盘 + 双方自主决定是否公开配置)       | [队伍/全局聊天]  |
  +------------------------------------------------------------------+-----------------+
  | 角色隔离 Mini-Wireshark（按角色脱敏后的实时流量监控）                                 |
  +------------------------------------------------------------------------------------+
  ```
- **复用内核**：`ArenaMatchSession`（内部持有 `NetworkWorld` + `FogProjector` + `PermissionPolicy` + `PentestEngine` + `SealedChallenge`）+ `ILanTransportProvider`。
- **明确不包含**：不包含通用拓扑编排器、子网计算器、DES 暴力破解、协议工坊编辑、蓝图导出（彻底封死任何越权修改通道）。
- **存档完全隔离**：竞技场对战快照永不污染用户的个人存档槽位和 `autosave.json`。

---

### 6.5 工作台 ⑤：JS 分布式节点算力平台（`src/workspaces/compute-grid/`）

- **定位**：面向编程教学、分布式协作计算、算法竞赛（如 128B DES 协同破解 / 自定义 SDN 控制器）的专用开发与算力集群工作台。
- **页面布局**：
  ```text
  +------------------------------------------------------------------------------------+
  | [← 大厅] JS 分布式算力平台 | 模板选择(DES 128B协作/SDN防卫/空白) | ▶ 运行全部 | 重置KV|
  +---------------------------------------+--------------------------------------------+
  | 精简集群消息流画布 (占左 42%)          | 多标签节点代码 IDE (占右 58%)               |
  | - 展示裁判机 / 算力节点 / 手机外接节点 | [contest-judge.js][pc-worker-1.js][+批量下发]|
  | - 节点气泡显示实时速率(keys/s)与进度   | ------------------------------------------ |
  | - 消息粒子展示节点间加密/明文通信      |  function onInit(host) { ... }             |
  |                                       |  function onTick(host) { ... }             |
  | ------------------------------------- |  function onPacket(host, pkt) { ... }      |
  | 局域网手机/多机扫码算力桥              | ------------------------------------------ |
  | [启动桥接] [高清4模块静区QR码]         | 底部实时控制台：[KV状态][指标][产物][日志]   |
  | 在线外接设备列表 & 实时吞吐统计        | (修复 Reset KV / 单节点超时隔离 / 错误提示) |
  +---------------------------------------+--------------------------------------------+
  ```
- **复用内核**：`ComputeClusterRuntime`、`AstSandboxValidator`、`CryptoToolkit`、精简 `NetworkWorld`（负责节点间路由、加密与真实的 MITM 链路）、`ILanTransportProvider`（修复 CSP 后的 LAN Node Bridge）。
- **明确不包含**：不包含 OSPF/BGP/VLAN/NAT/RF 墙/WAF/PCAP 导入/DVR 拥塞等无关复杂表单。

---

## 第 7 章 · 工作台间低耦合互通机制（Artifact Exchange Bus）

5 个工作台相互独立，但企业级用户天然有“跨工作台联动”的合理需求（例如：在「网络仿真器」画好的公司网直接当「PVP 竞技场」的比赛地图；在「协议工坊」设计的自定义协议直接拿去「网络仿真器」或「PVP」实战）。

采用**不可变快照资产交换机制（`src/platform/artifactExchange.ts`）**实现零耦合联动：

```ts
export type WorkspaceArtifact =
  | { kind: 'topology-map'; schema: 'ns-artifact/v1'; id: string; name: string; sourceWorkspace: string; createdAt: number; payload: ScenarioPreset }
  | { kind: 'custom-protocol'; schema: 'ns-artifact/v1'; id: string; name: string; sourceWorkspace: string; createdAt: number; payload: CustomProtocolSpec }
  | { kind: 'dpi-profile'; schema: 'ns-artifact/v1'; id: string; name: string; sourceWorkspace: string; createdAt: number; payload: DpiFirewallConfig }
  | { kind: 'pcap-capture'; schema: 'ns-artifact/v1'; id: string; name: string; sourceWorkspace: string; createdAt: number; payload: { framesBase64: string; packetCount: number } }
  | { kind: 'crypto-envelope'; schema: 'ns-artifact/v1'; id: string; name: string; sourceWorkspace: string; createdAt: number; payload: SealedWireEnvelope };
```

- **核心保障**：所有资产在写入与导入时强制深拷贝 + Schema 校验，**只传值、不共享内存引用**；工作台之间依然 0 `import`。

---

## 第 8 章 · 超高拓展性机制（面向未来持续迭代）

为保证后续新增功能、协议、设备乃至“第 6 个工作台”时**只新增文件、几乎不改老代码（开闭原则 OCP）**，底层确立 4 大注册表扩展点：

1. **工作台插件注册表（`src/workspaces/registry.ts`）**：
   ```ts
   export interface IWorkspaceModule {
     readonly id: string;
     readonly order: number;
     readonly titleKey: string;
     readonly subtitleKey: string;
     readonly icon: string;
     readonly accentColor: string;
     readonly requiredPlatformCapabilities?: Array<keyof IPlatformServices['capabilities']>;
     readonly component: React.LazyExoticComponent<React.ComponentType<WorkspaceProps>>;
   }
   ```
   未来新增第 6 个工作台（如「K8s Service Mesh 排障台」或「SCADA 工控靶场」），只需在 `src/workspaces/k8s-mesh/` 下写完代码并在 `registry.ts` 追加 1 行注册——主大厅卡片、路由、懒加载分包、存档命名空间、返回与卸载生命周期**全自动生效**。
2. **管线阶段与自定义设备注册表（`PipelineRegistry` + Extension Pack v2）**：
   - 修复 `netsketch-pack.v2.schema.json`：统一字段为 `scenarios`（兼容读取旧 `presets`）、补全 `prefabs[]` 完整 Schema 与安全校验、修正 `id` 正则 `^[a-z0-9][a-z0-9_-]{1,63}$`、统一图标格式校验；
   - `DevicePalette` 动态读取当前 `NetworkWorld` 的注册表，任何第三方 JSON 扩展包里的自定义设备自动出现在左侧设备栏并支持拖拽放置。
3. **加密套件与协议编解码注册表**：
   - 新增算法（如后量子 `ML-KEM-768 + AES-256-GCM`）只需向 `CryptoRuntime` 注册一个实现 `ICipherSuiteDriver` 的驱动类，自动同步到 5 个工作台的下拉框、CryptoLab 解剖视图和 PCAP 导出。
4. **蓝图导出器策略注册表（`IBlueprintExporter`）**：
   - 每种生产格式（`nftables` / `Suricata` / `Nginx` / `FRR` / `WireGuard` / `Xray` / 未来新增 `Cisco IOS` / `Envoy`）独立一个策略类，统一经过严格参数转义与语法自检（CI 中可附加配置校验）。

---

## 第 9 章 · 现有代码到目标架构的迁移对照表

| 现有路径 | 迁移目标 | 处理方式（保留 / 重构 / 拆分 / 淘汰） |
| --- | --- | --- |
| `src/App.tsx` + `src/hooks/useAppOrchestrator.ts` + `src/hooks/useAppStores.ts` | `src/app/App.tsx` + 各工作台独立 `use*Controller.ts` | **彻底拆解淘汰**（消灭 39 字段上帝 Hook 与全局级联重渲染） |
| `src/store/topologyStore.ts`, `sessionStore.ts`, `simRuntimeStore.ts`, `uiStore.ts` | 拆分为各工作台私有 Store + `src/app/globalPrefsStore.ts` | **重构拆解**（`uiStore` 分离单选/多选；清空全局串台状态） |
| `src/store/arenaStore.ts`, `nodeRuntimeStore.ts`, `protocolStore.ts` | 分别迁入 `workspaces/pvp-arena/store/`, `compute-grid/store/`, `dpi-range/store/` | **归位隔离**（`protocolStore` 接入持久化与资产交换） |
| `src/engine/cryptoEngine.ts`, `src/engine/crypto/*`, `src/engine/pkiEngine.ts` | `src/core/crypto/CryptoRuntime.ts` + `PkiValidator.ts` + `DesEngine.ts` | **OOP 封装 + 修复全部密码学 P0/P1 漏洞** |
| `src/engine/routerEngine.ts`, `bgpEngine.ts`, `routingProtocolEngine.ts`, `stpEngine.ts`, `natEngine.ts`, `rfPhysicsEngine.ts`, `pipeline/*`, `dispatch/*` | `src/core/network/NetworkWorld.ts` 及其子模块 | **OOP 聚合 + 10 阶段管线重排 + 原子提交修复** |
| `src/engine/dpiEngine.ts`, `src/engine/dpi/*`, `src/engine/protocols/*` | `src/core/dpi/DpiEngine.ts` + `ProtocolForge.ts` | **实例隔离 + `stateless` 模式 + 修复 `tls_record_mimic`/`detectTlsInTls`** |
| `src/engine/pcap*.ts`, `src/engine/displayFilterEngine.ts` | `src/core/pcap/` | **修复单字符死循环、`-1` 比较、L2 剥离与 IPv6/CJK 导出** |
| `src/engine/arena/*`, `src/engine/pentest*.ts` | `src/core/arena/ArenaMatchSession.ts` | **双世界投影 + 字段白名单 + 异步夺旗 + 渗透语义校验** |
| `src/engine/nodeRuntime/*` | `src/core/compute/ComputeClusterRuntime.ts` | **AST 沙箱替代正则 + 单节点熔断 + KV 完整同步** |
| `src/components/canvas/*` | `src/shared-ui/canvas/` | **改造为 `CanvasCapabilities` 受控底座 + 拖拽性能优化 + 修反向链路重合** |
| `src/components/panels/PacketDrawer*.tsx`, `WiresharkDecodeTree.tsx`, `PacketHexDump.tsx`, `src/components/inspector/HostTerminal.tsx` | `src/shared-ui/wireshark/` + `src/shared-ui/terminal/` | **改造成纯受控通用组件 + 修复排版/过滤/终端管道** |
| `src/components/inspector/*`, `src/components/studio/*`, `src/components/panels/Compose*`, `SubnetPanel`, `TopologyDslPanel`, `MissionsPanel` | `src/workspaces/net-sim/`（协议工坊迁入 `dpi-range/`） | **瘦身归位 + 修复 6 列网格/逗号吃字/钳制输入/排序死按钮** |
| `src/components/panels/CryptoLabPanel.tsx` | `src/workspaces/crypto-lab/` | **升级为独立三阶段交互攻防与 PKI/DES 实验室** |
| `src/components/studio/ProtocolForgeTab.tsx`, `HostDpiSection.tsx`, `DpiRuleWorkbenchModal.tsx` | `src/workspaces/dpi-range/` | **整合为独立 GFW DPI & 协议工坊靶场** |
| `src/components/arena/*`, `WarfarePanel.tsx`, `ProPentestSection.tsx`, `BlueDefenseCard.tsx`, `PostMortemModal.tsx` | `src/workspaces/pvp-arena/` | **整合为独立 PVP 竞技场 + 修复下拉框弹回与权限旁路** |
| `src/components/panels/NodeComputeHubPanel.tsx`, `HostComputeTab.tsx` | `src/workspaces/compute-grid/` | **整合为独立 JS 分布式算力平台** |
| `electron/*.cjs` | `electron/{main,preload}.cjs` + `crypto/` + `storage/` + `lan/` + `ops/` | **分目录模块化 + `app://` 协议 + 6 项生产加固** |

---

## 第 10 章 · 企业级质量门禁、测试金字塔与 CI/CD 升级

### 10.1 四层测试金字塔

1. **L1 · 核心领域与安全对抗单测（Vitest · 覆盖 `src/core/**`、`src/worker/**`、`src/platform/**`、`electron/**`）**
   - 必须把本次审计发现的所有 P0/P1 漏洞固化为永久回归测试（每修 1 个漏洞至少补 1 条对抗用例，覆盖率红线：行覆盖 `>= 85%`、分支覆盖 `>= 75%`，消除 `nodeComputeWorker.ts` 等 `0%` 盲区）。
2. **L2 · Parser / VM 模糊测试（`tests/fuzz/`）**
   - 针对 6 大手写解析器/虚拟机（`DisplayFilterEngine`、`DpiScriptVm`、`AstSandboxValidator`、`TerminalPipeline`、`TopologyDsl`、`PcapImporter`）运行千级随机变异输入测试，断言：**永不死循环（单次 `< 20ms`）、永不未捕获崩溃、永不绕过沙箱逃逸**。
3. **L3 · 受控组件与多工作台 RTL 集成测试（`tests/component/`）**
   - 验证框选多选、逗号输入、数字输入、暗夜高对比度、EN/ZH 零英文残留、FocusTrap、各工作台进入/退出 `dispose()` 零泄漏。
4. **L4 · 打包态多入口 Playwright Electron E2E（`tests/e2e/`）**
   - 直接测试 **打包后的 `app://` 产物**（而非仅源码 dev 模式），覆盖：Hub 大厅切换全部 5 个工作台 + 各自核心闭环 + 资产跨工作台导入 + 真实 LAN Arena 双端联机与迷雾验证 + `lanNodeBridge` 真实浏览器执行验证。

### 10.2 CI / Release / 仓库卫生升级清单

- **仓库结构清理**：消除外层双层嵌套目录 `netsketch-arena-main/netsketch-arena-main`，清理根目录 `Microsoft/` 残留，补充 `.gitignore` 屏蔽 `plugins/`、`.env*`、`*.pfx`/`*.pem`/`*.key`、`dist-release/`、`*.tmp`。
- **CI 修复（`.github/workflows/ci.yml`）**：
  - `tshark` 校验步骤开启 `set -euo pipefail`，验证帧数 `>= N`，覆盖 IPv4/IPv6/VLAN/DNS(含中文TXT)/HTTP/QUIC/GRE/ESP/OSPF/ICMPv6 全部帧类型零 `Malformed Packet`；
  - 将 `tsx` 钉死在 `devDependencies`，禁止裸跑 `npx tsx`；
  - 增加 `npm run pack:portable` 构建验证与 `tests/fuzz` 门禁。
- **Release 修复（`.github/workflows/release.yml`）**：
  - Windows / macOS / Linux 三端均先跑 `npm run check`；
  - 自动生成并上传标准更新清单（`latest.yml` / `update-manifest.json`）与 `SHA256SUMS.txt`；
  - 修复 `scripts/sign_release.ps1`（停止覆盖 `$args`、改用安全方式处理 PFX 密码与 Base64 `CSC_LINK`、按 `[version]` 排序 SDK）并接入正式发版；
  - `pages.yml` 部署前强制执行 `npm run check`。

---

## 第 11 章 · 分阶段安全落地路线图（Milestone 0 → 5）

为确保重构全程**可随时编译、CI 每阶段全绿、零烂尾风险**，严格按以下 6 个里程碑推进：

```mermaid
flowchart LR
  M0["M0 · 底座止血<br/>修通所有 P0 漏洞<br/>补齐对抗回归单测"] --> M1["M1 · 内核封装<br/>建 src/core + platform<br/>立 ESLint 物理隔离锁"]
  M1 --> M2["M2 · 大厅与底座<br/>建 Hub + 受控 Canvas<br/>Electron 切 app:// 协议"]
  M2 --> M3["M3 · 首批 2 工作台<br/>crypto-lab<br/>compute-grid"]
  M3 --> M4["M4 · 核心 3 工作台<br/>dpi-range<br/>pvp-arena & net-sim"]
  M4 --> M5["M5 · 商业级收口<br/>Fuzz + 打包态 E2E<br/>文档/CI/发布全同步"]
```

| 里程碑 | 核心交付内容 | 硬性验收标准（Definition of Done） |
| --- | --- | --- |
| **M0 · 底座止血与测试加厚** | 修复 `displayFilter` 死循环、10 阶段管线顺序、`pkiEngine` Pinning、密码学严格 Hex/LRU/HMAC-SM3、`fogOfWar` 加密明文泄露、`assertionEngine` stateless、UI 多选/RF 干扰/逗号/钳制输入等全部 P0。 | 全量 `npm run check` + 新增 P0 对抗回归套件全绿；所有原 P0 复现脚本 100% 失效。 |
| **M1 · 面向对象内核与适配层** | 建立 `src/core/` 6 大可实例化类（消灭全局可变单例）与 `src/platform/` 宿主接口；落地 ESLint 跨工作台隔离规则；建立 `WorkspaceArtifact` 资产交换格式。 | `src/core/**` 零 React/Zustand 依赖；实例化 2 个 `NetworkWorld`/`CryptoRuntime` 并行测试零互相干扰。 |
| **M2 · 主入口大厅 + 受控 UI 底座 + Electron 加固** | 上线 `hub` 主界面与 `WorkspaceRouter`；将 `NetworkCanvas`、`MiniWiresharkDrawer`、`HostTerminal`、`BaseModal`、`SafeNumberInput` 抽离为 `shared-ui`；Electron 落地 `app://` 协议、原子写、`updater`/`lanNodeBridge`/`Program Files` 修复。 | 打包版 Electron 内 Web Worker 100% 启动成功（无 `SecurityError`）；暗夜/浅色、EN/ZH、1280×800 与 1440×900 零截断重叠。 |
| **M3 · 独立工作台首批迁出（轻拓扑组）** | 完整交付 **② `crypto-lab`** 与 **⑤ `compute-grid`**（含 AST 沙箱 + 修复后 LAN 手机算力桥），验证路由懒加载与退出 `dispose()` 零泄漏。 | 两工作台独立运行、独立存档、各自单测+组件测试全绿；真手机浏览器实测跑通 LAN 算力桥。 |
| **M4 · 独立工作台重型组迁出（强拓扑组）** | 依次交付 **③ `dpi-range`** → **④ `pvp-arena`**（落地双世界投影，房主参战严格受迷雾与权限白名单约束）→ **① `net-sim`**（接入自定义扩展包设备，彻底瘦身）；删除旧上帝 `App.tsx` / `useAppOrchestrator.ts`。 | 5 个工作台相互 0 `import`；首屏主包体积较 v1.0 下降 `>= 40%`；拖拽 100 节点稳态流畅；双机局域网实测完赛一整局 PVP 夺旗与复盘。 |
| **M5 · 商业级收口与发布上线** | 上线 `tests/fuzz/` 模糊测试、打包态 5 工作台全量 E2E、CI/Release 流水线与 `netsketch-pack.v2.schema.json`、同步更新 `README.md` / `ARCHITECTURE.md` / `CHANGELOG.md`。 | 三平台 CI 全绿、覆盖率达标、Fuzz 零崩溃、`tshark` 全协议零畸形帧、产出带签名与更新清单的 v2.0.0 正式版。 |
