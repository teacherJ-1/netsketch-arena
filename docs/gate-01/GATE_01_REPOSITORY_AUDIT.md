# GATE-01-A：NetSketch Arena 仓库现有架构真实性白盒审计报告
# GATE-01-A: Repository Reality & White-Box Architecture Audit

- **审查门禁（Gate）**: `GATE-01-A` — 现有架构真实性复核（Repository Reality Audit）
- **审计对象（Repository Baseline）**: `netsketch-arena` v`2.0.0`（仅白盒只读审查，未修改任何业务代码）
- **审计日期（Audit Date）**: 2026-12-27
- **审计环境（Observed Toolchain）**: Node `v24.18.0` · npm `11.16.0` · Windows · 本机可用 CLI：`gcloud`, `gh`；本机缺失：`docker`, `containerlab`, `tshark`
- **证据纪律（Evidence Discipline）**: 本报告所有结论均来自对源码文件、依赖清单、静态导入图分析与实测命令的直接取证；任何未实跑或缺乏实证的项目均严格标记为 `UNVERIFIED`，严禁将规划文档中的目标描述为已实现能力。

> **基线校准提示（`GATE-01-H-R2` & `R-01`/`R-02` 勘误 · 2026-12-28）**：本报告第一至八节保留 `GATE-01-A` 原始审计记录；关于 `package-lock.json` 实际解析版本（`electron@34.5.8`、`vite@6.4.6`、`vitest@2.1.9`、`typescript@5.9.3`）、实时 `npm audit` **14 项受影响包告警条目**（4 Critical / 4 High / 6 Moderate，非 14 个独立 CVE）、两处 `'unsafe-eval'` CSP 责任拆分（`electron/appProtocol.cjs:23` 归 `MS-013`、`electron/lanNodeBridge.cjs:43` 归 `MS-019`、`MS-020` 联合回归）、`src/engine/` 精确静态/运行时循环依赖拆解（1 组真实运行时值环 + 6 组纯类型环）以及 `Microsoft/Windows/PowerShell/ModuleAnalysisCache` 实为未跟踪本地工作区残留（非 Git 误提交）的最新校准结论，请以文末 **第九节（校准附注）** 为准。

---

## 一、执行摘要与全局状态判定（Executive Summary）

NetSketch Arena 当前（`v2.0.0`）是一款**工程卫生度较高、密码学原语扎实、前端构建与单测稳定的单机/局域网纯内存网络协议与攻防仿真桌面/Web 应用（In-Memory Protocol & Cyber Sandbox）**，但距离 `BLUEPRINT_V3_V7.md` 中描述的「企业级混合云真机实战靶场（Live Cyber Range）+ 账号云同步平台」仍处于 **纯蓝图规划起点（0% 云端/认证/真机代码）**，且现网代码中存在 **4 项高危逻辑/安全缺陷、7 组真实循环依赖、3 个核心 OOP 聚合根生产未接线、以及 `electron@34.2.0` 运行时高危依赖告警与 `AGPL-3.0-only` 商业授权冲突**。

### 状态标签定义（Status Taxonomy）
| 状态标签 | 严格工程判定含义 |
| :---: | :--- |
| **`IMPLEMENTED`** | 仓库源码中已真实实现，且在本次审计中有代码证据和/或可复现测试证据支撑 |
| **`PARTIAL`** | 仅部分实现，或存在生产未接线、仿真失真、覆盖盲区、安全边界缺口 |
| **`PLANNED`** | 仅存在于规划/ADR 文档中，仓库业务源码中为 **0 行实现** |
| **`UNVERIFIED`** | 缺少本次实测证据（如未在本机启动实机进程或未构建跨平台安装包），无法确认可用性 |
| **`BLOCKED`** | 存在明确的安全破坏、功能失效或合规/结构性阻塞问题，实施升级前必须优先根治 |

---

## 二、全维度工程现状真相清单（Ground-Truth Capability Matrix）

| 能力域（Domain） | 现状状态 | 仓库实证与缺口详述（Verified Evidence & Gaps） |
| :--- | :---: | :--- |
| **Monorepo 多包治理** | `PLANNED` | 根目录仅单一 `package.json`，无 `workspaces` 字段；`packages/`、`cloud/`、`website/` 均不存在 |
| **前端构建与代码分层（Vite + React + Zustand）** | `IMPLEMENTED` | `npm run build` 6.21s 绿灯产出 `dist/`；`eslint.config.mjs` 实施 6 工作区跨模块隔离与单向依赖锁且 `lint` 0 错误 |
| **核心 OOP 聚合根体系（`src/core/`）** | `PARTIAL` | 5 个类已编写并通过单元测试，但仅 `CryptoRuntime`、`DpiEngine` 接入生产 UI；`NetworkWorld`、`ArenaMatchSession`、`ComputeClusterRuntime` **生产调用方为 0** |
| **模块依赖无环性（Acyclic Graph）** | `PARTIAL` | ESLint 未启用循环依赖检查；静态 Tarjan SCC 分析检出 **`src/engine/` 内存在 7 组循环依赖（含 5 组运行时值循环）** |
| **Electron 桌面安全沙盒边界** | `PARTIAL` | `sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`、外部导航/弹窗封禁已落实；但 `electron/appProtocol.cjs:24` 的 CSP 仍含 `'unsafe-eval'`，且 `electron@34.2.0` 存在 High CVE |
| **本地离线存档与原子落盘** | `IMPLEMENTED` | Electron 主进程实现 `tmp + fsync + rename` 原子写、16 MB 上限、Windows 保留文件名校验、autosave SHA-256 损坏检测与 `.bak` 回退；Web 端仅用明文 `localStorage` |
| **真密码学线协议与国密算法** | `IMPLEMENTED` | Electron `node:crypto` + WebCrypto/`@noble/*` + `sm-crypto`（SM2/SM3/SM4 通过 GB/T 32905 & 32907 标准向量测试），含防重放有界 LRU |
| **标准 X.509 / PKI 证书链与 JWT** | `PARTIAL` | `src/engine/pkiEngine.ts` 仅为基于 `tick` 与字符串字段的元数据模拟，**无真实 ASN.1/PEM X.509 签名验证**；无 `jose` / JWT 库 |
| **网络协议仿真与 Libpcap `.pcap` 导出** | `IMPLEMENTED` | 纯内存仿真涵盖 BGP/OSPF/STP/NAT/RPKI/USENIX-23 GFW DPI；Linux CI 已接入真实 `tshark` 校验 0 Malformed Packets；尚无 `.pcapng` 与 `SSLKEYLOGFILE` |
| **红蓝渗透引擎与行为检测（IPS/WAF/SSH）** | `PARTIAL` | 存在多处仿真失真：零鉴权 SSH（`terminalNetCommands.ts:352`）、FNV-1a 可预测 32-bit Session Token（`httpServiceHandler.ts:4`）、HTTPS 误修目录穿越与无口令模型的渗透判定（`pentestEngine.ts:191-297`）、上帝视角 `ctx.attackKind` IPS 与不校验 TLS 终结的 L7 检查（`ipsSpanStage.ts:62-132`） |
| **局域网红蓝对战（LAN PvP Arena）** | `BLOCKED` | 三重阻塞：① `PvpArenaWorkspace.tsx:20-26` 全部 **5/5 预设 ID 拼写错误**；② `useLanArena.ts` 未接入 `ArenaMatchSession`，房主存在全图透视作弊；③ `ProPentestSection.tsx:45-56` 封锁远程客户端；另 `lanArenaServer.cjs` 为明文 HTTP + URL `?t=` 传令牌 |
| **密封黑盒盲测包（`.nschallenge.json`）** | `BLOCKED` | **P0 致命漏洞**：`src/engine/arena/sealedChallenge.ts:106-108, 179-184` 使用文件自身明文 `challengeId + createdAt` 派生 `blackBoxCapsule` 密钥，任意人无需 Master Key 即可 5 行代码解密全部蓝方规则与 Flag |
| **用户认证系统（Google OAuth / PKCE / SSO）** | `PLANNED` | `src/` 与 `electron/` 内 **0 行** OAuth/OIDC/Firebase/Keycloak/RBAC 实现，无 `safeStorage` 凭据库 |
| **云端沙盘双轨同步（`cloud-sync-kit`）** | `PLANNED` | **0 行**云端同步、版本合并与 `SyncPolicyGuard` 代码实现 |
| **Google Cloud 权威控制面与 Cloud Web 平台** | `PLANNED` | **0 行** NestJS 控制面、Socket.IO 房间同步、Firestore/GCS/Redis 或 OpenTofu/Terraform 代码 |
| **真实容器实战靶场（Live Cyber Range）** | `PLANNED` | **0 行** Containerlab / Docker / FRR / Suricata / Zeek / Samba4 AD / `@xterm/xterm` 代码；且本机无 Docker/Containerlab/`tshark` |
| **正规跨平台签名安装器与权限中心** | `PARTIAL` | `electron-builder.yml` 与 `release.yml` 存在，但 `electron-builder` 未写入 `package.json`、CI 禁用签名（`CSC_IDENTITY_AUTO_DISCOVERY: 'false'`）、缺失 `.deb`/文件关联/协议注册/权限中心 UI；本机仅存未签名便携版 `release/NetSketch Arena/NetSketch Arena.exe` |
| **官方产品官网（`website/`）** | `PLANNED` | **0 行** Astro / Starlight 官网代码 |

---

## 三、目录结构、代码体积与依赖审计（Repository Layout & Dependencies）

### 3.1 实际项目目录与文件分布
当前仓库实际根目录位于嵌套路径 `netsketch-arena-main/netsketch-arena-main/` 下，核心目录分布如下：
- `src/`：**279 个文件**，分布于 14 个子目录：`engine` (116)、`components` (76)、`hooks` (24)、`workspaces` (15)、`i18n` (8)、`store` (8)、`core` (7)、`shared-ui` (5)、`worker` (5)、`platform` (4)、`styles` (4)、`app` (2)、`types` (2)、`config` (1)。其中 **`src/engine/` 根目录平铺 45 个零散源码文件**，已出现中度扁平膨胀。
- `electron/`：**15 个 `.cjs` 模块**（`main.cjs` 383 行、`lanArenaServer.cjs` 376 行、`cryptoBackend.cjs` 366 行、`updater.cjs` 308 行、`lanNodeBridge.cjs` 258 行、`diagnostics.cjs` 250 行、`lanNodePage.cjs` 227 行、`cryptoKeys.cjs` 210 行、`ipcSaves.cjs` 142 行、`cryptoCcm.cjs` 106 行、`appProtocol.cjs` 88 行、`ipcFiles.cjs` 86 行、`lanHttpUtils.cjs` 86 行、`preload.cjs` 54 行、`cryptoSignatures.cjs` 30 行）。
- `tests/`：**29 个文件**（20 份 `unit/` 测试 + `testHelpers.ts`、7 份 `component/` RTL 测试、1 份 `fuzz/parsers.fuzz.test.ts`、1 份 `e2e/e2e.electron.mjs`）。
- `schemas/`：`netsketch-pack.v1.schema.json`、`example-waf.netsketch-pack.json`。
- `scripts/`：`build_standalone_exe.mjs` (121 行)、`sign_release.ps1` (66 行)。
- **污染垃圾目录**：仓库根目录存在误残留的 `Microsoft/Windows/PowerShell/ModuleAnalysisCache`（1 文件）。
- **超 400 物理行文件（共 12 个）**：尽管 ESLint 规则 `max-lines: 400` 忽略空行与注释得以通过，但以下文件已超 400 物理行，特别是两份未纳入 ESLint 门禁的 CSS 文件：
  - `src/styles/primitives.css` (**586 行**)、`src/styles/layout.css` (**532 行**)；
  - `src/engine/dpi/gfwUsenixEngine.ts` (454)、`src/worker/discreteClock.ts` (431)、`src/engine/pcapImporter.ts` (428)、`src/hooks/useLanArena.ts` (424)、`src/workspaces/crypto-lab/CryptoWireLabTab.tsx` (417)、`src/engine/protocolStateEngine.ts` (414)、`src/engine/terminalNetCommands.ts` (411)、`src/components/panels/ComposePanel.tsx` (407)、`src/components/layout/RightDockPanel.tsx` (407)、`src/hooks/useNodeRuntimeEngine.ts` (402)。

### 3.2 `package.json` 依赖、安全漏洞与许可证审计数
- **许可证风险（高优先级合规项）**：`package.json:7` 声明 `"license": "AGPL-3.0-only"`，且根目录 `LICENSE` 为 34,523 字节 AGPL-3.0 全文。若未来演进为闭源商业 SaaS（GCP Cloud Web）或商业授权版桌面软件，AGPL-3.0 强传染条款将对企业采购与闭源组件构成重大法务约束，必须在商业化前由项目负责人明确双协议（Dual-Licensing）或核心库协议变更策略。
- **生产依赖（8 项 · 0 漏洞）**：`@noble/ciphers`、`@noble/curves`、`@noble/hashes`、`lucide-react`、`react`、`react-dom`、`sm-crypto`、`zustand`。实跑 `npm audit --omit=dev` 结果：**`0` 漏洞**。
- **全量依赖漏洞（`npm audit` 实测：14 项，含 4 Critical + 4 High + 6 Moderate）**：
  - **CRITICAL (4)**：`vitest`、`@vitest/coverage-v8`、`vite`（嵌套于 `vitest`）、`tinypool`（修复需 SemVer Major 升级）；
  - **HIGH (4)**：**`electron@34.2.0`**（直接依赖！虽列在 `devDependencies`，但**实际作为最终桌面可执行运行时分发给终端用户**，存在真实安全暴露面）、`extract-zip`（`electron` 传递依赖）、`jsdom`、`parse5`。
- **打包依赖缺失**：`electron-builder` 未写入 `package.json` 的 `devDependencies`，CI（`.github/workflows/release.yml:37,60,76`）通过 `npx --yes electron-builder@25.1.8` 运行时拉取，违背锁文件确定性构建原则。

---

## 四、Electron 跨进程边界审计（Main / Preload / Renderer）

1. **已落实的安全隔离（`IMPLEMENTED`）**：
   - `BrowserWindow` 强制 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`（`electron/main.cjs:267-271`）；
   - `electron/preload.cjs` 通过 `contextBridge.exposeInMainWorld('netSketchBridge', ...)` 显式暴露 **35 个受控 IPC 接口**，未泄露 `ipcRenderer` 原生对象或 Node API；
   - `main.cjs:280-298` 拒绝全部 `window.open` 与非 `app://netsketch` 外部跳转；`main.cjs:346-347` 默认拒绝全部浏览器权限（摄像头/麦克风/定位等）；
   - `appProtocol.cjs:40-69` 通过 `path.resolve` 前缀校验防目录穿越，附加 `X-Content-Type-Options: nosniff`；
   - `main.cjs:58-82` 实现 `tmp + fsync + rename` 原子写盘（含 Windows `EPERM/EACCES/EEXIST` 兼容回退）。
2. **已发现的跨进程与边界缺陷（`PARTIAL`）**：
   - **CSP 放行 `'unsafe-eval'`**（`electron/appProtocol.cjs:24`）：`script-src 'self' app: blob: 'unsafe-eval'` 削弱了渲染层 XSS 防线；
   - **LAN Node Bridge 明文 HTTP + 宽松 CSP**（`electron/lanNodeBridge.cjs:40, 110`）：`script-src 'unsafe-inline' 'unsafe-eval'` 且通过 `http://<ip>:<port>/?t=<token>` 明文传输凭证；
   - **LAN Arena Server 明文 HTTP + URL Query Token**（`electron/lanArenaServer.cjs:153`）：房间加入链接 `http://<ip>:<port>/?arena=1&t=<token>` 为明文 HTTP（尽管 SSE 快照层叠加了 `sealArenaWirePayload` 应用层加密，但首屏静态资源下发与令牌加入阶段缺乏传输层 TLS 保护，易受局域网 ARP/中间人注入静态 JS 攻击）；
   - **自动更新器未验代码签名**（`electron/updater.cjs`）：仅校验下载文件 SHA-256/SHA-512，不具备原生差分安装与操作系统签名校验（Authenticode / Notarization）。

---

## 五、OOP 架构、模块依赖与循环依赖实证（OOP & Dependency Graph）

### 5.1 `src/core/` 聚合根真实接入度核查
静态扫描全仓 `src/`（279 文件）与 `tests/`（29 文件）对 `src/core/` 的全部引用结果如下：

| OOP 聚合根 / 核心类 | 文件行数 | 生产代码调用方数量 | 真实状态 | 说明 |
| :--- | :---: | :---: | :---: | :--- |
| `CryptoRuntime` (`src/core/crypto/CryptoRuntime.ts`) | 193 | **3** (`crypto-lab` 工作台) | `IMPLEMENTED` | 已真实驱动 Crypto Lab 与 PKI 沙盒实例隔离与防重放 LRU |
| `DpiEngine` (`src/core/dpi/DpiEngine.ts`) | 159 | **3** (`dpi-range` 工作台) | `IMPLEMENTED` | 已真实驱动 DPI 靶场有状态流表与动态黑洞 |
| `TypedEventBus` / `LruMap` (`src/core/lifecycle.ts`) | 109 | **1** (`artifactExchange.ts`) + 6 core | `IMPLEMENTED` | 已支撑跨工作台产物总线与核心有界缓存 |
| `NetworkWorld` (`src/core/network/NetworkWorld.ts`) | 235 | **0**（仅单测调用） | `PARTIAL` | **孤岛类**：`NetSimWorkspace` 与 `useAppOrchestrator` 仍直接读写 `topologyStore`/`sessionStore` |
| `ArenaMatchSession` (`src/core/arena/ArenaMatchSession.ts`) | 168 | **0**（仅单测调用） | `PARTIAL` | **孤岛类**：`useLanArena.ts` 未接入它，导致房主直接读写完整权威世界（透视漏洞根因） |
| `ComputeClusterRuntime` (`src/core/compute/ComputeClusterRuntime.ts`) | 145 | **0**（仅单测调用） | `PARTIAL` | **孤岛类**：`ComputeGridWorkspace` 仍通过 `useNodeRuntimeEngine.ts` 独立管理状态 |

### 5.2 静态导入图循环依赖分析（Tarjan SCC 实测）
尽管 `eslint.config.mjs` 的单向分层锁与 6 工作区隔离锁均通过检查，但全仓静态导入图检出 **`7` 组循环依赖（Strong Connected Components > 1）**，全部位于 `src/engine/` 内：
1. **类型环 1**：`src/engine/types/routing.ts` ↔ `types/packet.ts` ↔ `types/security.ts` ↔ `types/topology.ts`
2. **类型环 2**：`src/engine/nodeRuntime/types.ts` ↔ `types/scenario.ts` ↔ `types/index.ts` ↔ `types.ts`
3. **运行时值环 3**：`src/engine/dispatch/packetBuilder.ts` ↔ `src/engine/dispatch/packetPipelineRunner.ts`
4. **运行时值环 4**：`src/engine/dispatch/packetStateCommit.ts` ↔ `src/engine/dispatch/packetDispatchCore.ts`
5. **运行时值环 5**：`src/engine/auditReport.ts` ↔ `src/engine/missions.ts`
6. **运行时值环 6**：`src/engine/terminalNetCommands.ts` ↔ `src/engine/terminalEngine.ts`
7. **运行时值环 7**：`src/engine/protocols/classicProtocolSpecs.ts` ↔ `src/engine/protocols/protocolCatalog.ts`

> **工程影响**：若直接将 `src/engine/` 抽离为独立打包的 `@netsketch/net-core`（ESM + CJS 双格式产出），上述 5 组运行时值环在 CJS/bundler 初始化顺序下极易触发 `undefined` 导出或不可预测的初始化故障，必须在拆分前通过接口倒置/共享类型层解环。

---

## 六、测试体系、覆盖率盲区与 CI / 构建 / 打包现状

### 6.1 实测命令验证结果（2026-12-27 可复现记录）
| 验证命令 | 实测结果 | 详细指标与客观观察 |
| :--- | :---: | :--- |
| `npm run lint` | ✅ **PASS** (`Exit 0`) | 0 error, 0 warning（检查 `src`、`tests`、`electron`，不含 CSS 与循环依赖检查） |
| `npm run typecheck` | ✅ **PASS** (`Exit 0`) | `tsc --noEmit` 0 error（开启 `strict: true` + `noUncheckedIndexedAccess: true`，覆盖 `src` + `tests`，不含 `electron/*.cjs`） |
| `npm run test:coverage` | ✅ **PASS** (`Exit 0`) | **27/27 测试文件、204/204 用例全通过**（8.96s）；V8 覆盖率：**Lines 84.31% (14,235/16,884)**、**Stmts 84.31%**、**Funcs 93.64% (457/488)**、**Branches 69.86% (4,321/6,185)** |
| `npm run build` | ✅ **PASS** (`Exit 0`) | Vite 6.0.7 耗时 **6.21s** 产出完整分包 `dist/`（最大 chunk `engine-runtime` 477.27 kB / gzip 164.82 kB） |
| `npm audit --omit=dev` | ✅ **PASS** | 8 个生产依赖 **0 漏洞** |
| `npm audit`（全量） | ⚠️ **14 漏洞** | 4 Critical (`vitest`/`@vitest/coverage-v8`/`vite`/`tinypool`) + 4 High (**`electron@34.2.0`**/`extract-zip`/`jsdom`/`parse5`) + 6 Moderate |
| `npm run test:e2e`（Electron Playwright） | **`UNVERIFIED`** | 本次只读审计未在本机拉起 GUI Electron E2E（CI `windows-latest` 配置了该任务，`tests/e2e/e2e.electron.mjs` 存在 510 行） |
| `npm run pack:portable` / `electron-builder` 安装包 | **`UNVERIFIED`** | 本次未执行打包；磁盘已有历史便携产物 `release/NetSketch Arena/NetSketch Arena.exe` (190.6 MB，含本地 `logs/` 与 `saves/` 残留)；`release/installers/` 不存在 |
| Linux `tshark` PCAP 校验 | **`UNVERIFIED` (本机)** | 本机未安装 `tshark`；仅 `.github/workflows/ci.yml:36-62` 在 `ubuntu-latest` 配置并执行 |

### 6.2 测试覆盖率与 CI 的结构性盲区
1. **覆盖率统计范围严重偏窄**：`vite.config.ts:47-66` 仅将 `src/engine/**/*.ts` 与 `src/worker/**/*.ts` 纳入 V8 覆盖率统计，导致 **`src/core/**`、`src/platform/**`、`src/store/**`、`src/hooks/**`、`src/workspaces/**`、`src/components/**` 以及全部 15 个 `electron/*.cjs` 主进程安全模块的真实覆盖率处于黑盒盲区**。
2. **CI 缺失安全与结构门禁**：`.github/workflows/ci.yml` 未包含 `npm audit` 依赖漏洞检查、未包含循环依赖门禁、未对 `electron/*.cjs` 做类型/JSDoc 校验。
3. **发版流水线无代码签名**：`.github/workflows/release.yml:18,48` 显式设置 `CSC_IDENTITY_AUTO_DISCOVERY: 'false'`，Windows NSIS 与 macOS DMG 均无真实代码签名与公证（Notarization），且 macOS 任务引用 `macos-26` runner（该 runner 标签可用性当前标记为 `UNVERIFIED`）。

---

## 七、安全缺陷与技术债务分级总账（Prioritized Security & Tech Debt Ledger）

| 编号 | 级别 | 现状状态 | 精确代码位置 | 缺陷与真实工程影响 |
| :--- | :---: | :---: | :--- | :--- |
| **AUD-01** | **P0** | `BLOCKED` | `src/engine/arena/sealedChallenge.ts:106-108, 179-184` | `blackBoxCapsule` 密钥由同一文件明文 `challengeId + createdAt` 经 SHA-256 确定性派生，零知识黑盒挑战包可被任意人秒级无密钥解密 |
| **AUD-02** | **P0** | `BLOCKED` | `src/hooks/useLanArena.ts:53-74`；`src/core/arena/ArenaMatchSession.ts` | `ArenaMatchSession` 生产未接入，LAN 对战房主直接持有完整权威拓扑（房主全图透视作弊） |
| **AUD-03** | **P0** | `BLOCKED` | `src/workspaces/pvp-arena/PvpArenaWorkspace.tsx:20-26` | 5/5 `ARENA_PRESET_IDS`（如 `enterprise-zero-trust`、`blank-red-blue-arena`）与 `src/engine/presets/` 实际 ID（`enterprise-zero-trust-cyberrange`、`blank-redblue-arena` 等）全部失配，竞技场地图过滤永久失效 |
| **AUD-04** | **P0** | `PARTIAL` | `src/components/panels/ProPentestSection.tsx:45-56` | 远程 LAN 客户端被硬编码禁止执行全部 6 项专业渗透动作，缺失权威 `pentest_op` Intent |
| **AUD-05** | **P1** | `PARTIAL` | `electron/lanArenaServer.cjs:153`；`electron/lanNodeBridge.cjs:110` | 局域网联机与算力桥接走明文 HTTP 且通过 URL `?t=<token>` 泄露令牌 |
| **AUD-06** | **P1** | `PARTIAL` | `electron/appProtocol.cjs:24`；`electron/lanNodeBridge.cjs:40` | Electron `app://` HTML CSP 放行 `'unsafe-eval'`；LAN Node Bridge CSP 放行 `'unsafe-inline' 'unsafe-eval'` |
| **AUD-07** | **P1** | `PARTIAL` | `package.json`（`electron@34.2.0` 等） | 分发给用户的 `electron@34.2.0` 存在 High CVE；测试链 `vitest`/`vite` 存在 Critical CVE |
| **AUD-08** | **P1** | `PARTIAL` | `src/engine/terminalNetCommands.ts:352-377`；`httpServiceHandler.ts:4-12`；`pentestEngine.ts:191-297`；`ipsSpanStage.ts:62-132`；`pkiEngine.ts` | 攻防底座仿真失真：零鉴权 SSH、FNV-1a 可预测 Session Cookie、HTTPS 误防目录穿越、无口令模型、上帝视角 `attackKind` IPS、未验 TLS 终结的 L7 检查、纯元数据模拟 PKI |
| **AUD-09** | **P1** | `PARTIAL` | `package.json:7`；`SECURITY.md:5-20`；`.github/workflows/release.yml` | 仓库根协议为 `AGPL-3.0-only`（商业化策略冲突待决）；`SECURITY.md` 版本停留在 `1.0.x` 且暴露个人邮箱；发布包无签名且 `electron-builder` 未锁定依赖 |
| **AUD-10** | **P2** | `PARTIAL` | `src/core/`；`src/engine/`；`src/styles/`；`Microsoft/` | 3 个 OOP 聚合根生产未接线；`src/engine/` 7 组循环依赖 + 45 个根平铺文件；CSS 超 500 行未受限；根残留 `Microsoft/Windows/PowerShell/ModuleAnalysisCache`；V8 覆盖率排除 `core`/`store`/`electron` |

---

## 八、面向后续 GATE-01 子审查的关键输入结论（Handoff to GATE-01-B ~ H）

1. **禁止在当前地基上直接“叠新功能”**：在拆出 `@netsketch/net-core`（`GATE-01-B`）与进入 v3.0.0 实施前，必须先通过路线图明确排序解决 **AUD-01 ～ AUD-04**、解开 **`src/engine/` 的循环依赖与跨层状态耦合**、接通 3 个孤岛 OOP 聚合根，并明确 `AGPL-3.0-only` 授权策略与 `electron` 安全版本基线。
2. **所有云端、认证、同步、真机容器与官网能力均处于 0% 起点（`PLANNED`）**：这反而是一次宝贵窗口——我们可以趁 `GATE-01-B`～`GATE-01-H` 在零历史云端债务的前提下，彻底纠正架构蓝图中的安全边界盲点（如 GCE Metadata 隔离、Cloud Run 多实例状态一致性、容器 vs VM 隔离边界与预算硬控制）。

---

## 九、`GATE-01-H-R2` 实态基线校准补充（2026-12-28 · 闭合独立审查问题 F）

在 `GATE-01-H-R2` 中依据独立审查（基线 `63e0be4`）重新实测校准了以下 3 项统计口径（保留上文原始审计记录，以下为精确校准基线）：
1. **锁文件实际解析版本（`package-lock.json`，优于此前误引的 `package.json` 范围下界）**：`electron@34.5.8`（`<=42.11.15` High 告警）、`vite@6.4.6`、`vitest@2.1.9`（Critical）、`@vitest/coverage-v8@2.1.9`（Critical）、`typescript@5.9.3`、`react@18.3.1`、`zustand@5.1.0`、`eslint@10.17.0`；实时 `npm audit --json` 汇总：`total: 14` **项受影响包告警条目**（`critical: 4`、`high: 4`、`moderate: 6`，系受影响包条目数而非 14 个独立 CVE；含 `electron`、`extract-zip`、`jsdom`、`parse5`、`tinypool`、`vite` 传递依赖、`vitest`、`@vitest/coverage-v8`）。`MS-013` 动工前将再次实跑刷新补丁目标；同时确认现行仓库两处 `'unsafe-eval'` CSP（`electron/appProtocol.cjs:23` 与 `electron/lanNodeBridge.cjs:43`）分别由 `MS-013` 与 `MS-019` 清理并在 `MS-020` 联合回归。
2. **静态循环依赖 vs TypeScript 类型擦除后的真实运行时循环**：`src/engine/` 静态导入图共 `7` 组 Tarjan SCC，剔除纯 `import type` 后**仅 `1` 组构成真实 ESM 运行时值循环**（`src/engine/auditReport.ts <-> src/engine/missions.ts`），其余 `6` 组为类型引用环。`MS-018` 按先断运行时值循环与 UI 反向泄漏、再整理类型环的优先级拆分执行。
3. **`Microsoft/Windows/PowerShell/ModuleAnalysisCache` 跟踪状态校准**：`git ls-files Microsoft` 输出为空（**未被 Git 跟踪提交至远端**），仅作为本机工作目录未跟踪残留文件存在；`MS-013` 将其从本机清理并加固 `.gitignore`。
