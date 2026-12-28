# ADR-001: Monorepo 包治理与独立可复用 OOP 包矩阵选型

- **状态**: Accepted
- **对应微阶段**: `MS-002`（阶段一 · v3.0.0）
- **日期**: 2026-12-27
- **遵循宪章**: [AGENTS.md](../../AGENTS.md) · [BLUEPRINT_V3_V7.md](../BLUEPRINT_V3_V7.md)（深度 OOP 独立解耦 · 开源成熟现货第一 · 最小幅度精修共存）

---

## 一、背景与工程约束

NetSketch Arena 正从单一仓库的 v2.0.0 桌面/Web 仿真应用，向 `v3.0.0 → v7.0.0` 多端商业产品矩阵演进，未来同一仓库需要长期和谐共存 **5 种截然不同的运行时与构建链**：

1. **Electron 34 桌面旗舰客户端**（`src/` + `electron/`，含 Windows NSIS 安装包、macOS Universal DMG、Linux `.deb`/AppImage、`asar: true`、Vite 6 渲染层 + esbuild/CJS 主进程）；
2. **7 个独立可复用 OOP 基础能力包**（`@netsketch/auth-kit`、`@netsketch/cloud-sync-kit`、`@netsketch/sketch-ui-kit`、`@netsketch/net-core`、`@netsketch/detection-kit`、`@netsketch/dataplane-kit`、`@netsketch/cli`），**必须满足可单独打包/抽离至贵司未来新项目开箱即用**；
3. **Google Cloud 权威控制面**（`cloud/control-plane/`，NestJS 11 + Fastify + Socket.IO + Docker 多阶段构建）；
4. **独立手绘科技 Cloud Web 平台**（`cloud/web-portal/`，Vite + React）与 **真实容器宿主机代理**（`cloud/range-agent/`，Fastify + `dockerode` + Containerlab）；
5. **官方旗舰商业产品官网**（`website/`，Astro 5 + `@astrojs/starlight`）。

### 现有仓库硬约束基线
- 当前运行环境与 CI（[.github/workflows/ci.yml](../../.github/workflows/ci.yml)、[release.yml](../../.github/workflows/release.yml)）全线基于 **Node 22/24 + `npm ci` + `package-lock.json`**；
- 当前已具备 [electron-builder.yml](../../electron-builder.yml)（`asar: true` + Windows NSIS）与 [build_standalone_exe.mjs](../../scripts/build_standalone_exe.mjs)（`esbuild` 打包主进程）；
- 当前 [eslint.config.mjs](../../eslint.config.mjs) 已实施严格的 `no-restricted-imports` 单向依赖锁与单文件 ≤ 400 行红线。

---

## 二、开源社区成熟候选方案与真实案例对比

调研对比了当前 TypeScript / Node / Electron 生态最成熟的 4 套方案（结合开源社区真实 Electron + Windows 打包排坑案例与 NestJS/Vite/Astro 多栈共存实践）：

| 对比维度 | **方案 A：`npm workspaces`（原生）** | **方案 B：`pnpm workspaces`** | **方案 C：`npm workspaces` + `Turborepo`（渐进叠加）** | **方案 D：`Nx`** |
| :--- | :--- | :--- | :--- | :--- |
| **定位与协议** | npm 官方内置包管理（Artistic-2.0 / Node 自带） | 独立包管理器，硬链接 + `.pnpm` 虚拟存储（MIT） | 原生 `npm workspaces` 管依赖 + Turborepo 管任务编排与增量缓存（MPL-2.0 / Vercel） | 重型全生命周期 Monorepo 平台（MIT） |
| **业界标杆案例** | Node.js 官方生态、Electron 官方模板、大量开源 SDK | Vue 3、Vite、Nuxt、Astro 官方仓库 | **Vercel 生态、Cloudflare、Linear 衍生栈、混合 Electron + 云端 TS 仓库** | Angular、大型超百人企业前端集群 |
| **Electron + Windows NSIS / ASAR 兼容性** | ✅ **极佳**。依赖扁平提升（hoisted）至根 `node_modules`，无跨目录符号链接冲突 | ❌ **社区高频踩坑点**。`.pnpm/` 虚拟存储大量依赖符号链接/Windows Junction，极易触发 `ERR_ELECTRON_BUILDER_FILE_OUTSIDE_WORKSPACE` 及原生 `.node` 模块（如未来 `node-pty`）ASAR 解包失败；往往被迫开 `node-linker=hoisted` 或 `allowExternalLinks: true` 削弱安全性 | ✅ **极佳**。底层仍为标准 `npm` 扁平树，零破坏 `electron-builder` 与 Windows 打包 | ⚠️ 插件配置侵入性强，需维护专属 executor 适配 Electron |
| **现有 CI / 锁文件改造成本** | ✅ **几乎为零**（保留 `package-lock.json` 与全部 `npm ci` 流水线） | ❌ 需迁移 `pnpm-lock.yaml` 并改写 3 个 GitHub Workflows + husky + 开发者本机工具链 | ✅ **零破坏**（仅增加单个 `turbo.json`，v3.0 先不引入，v4.0 多云工程落地时再无缝叠加） | ❌ 学习与迁移成本最高，过度设计 |
| **幻影依赖防护（Phantom Dependencies）** | ⚠️ 扁平提升本身不拦截未声明依赖 | ✅ 默认严格非提升隔离 | ✅ **通过 ESLint 规则 + 包级独立 `tsc` 校验弥补**，既防幻影依赖又免去 Windows 符号链接灾难 | ✅ 内置依赖图校验 |
| **NestJS / Vite / Astro / Docker 裁剪支持** | ⚠️ 无增量任务缓存与 Docker 裁剪 | ⚠️ 需搭配 Turborepo 或 `pnpm deploy` | ✅ **完美**：`turbo run build --filter=...` 增量缓存 + **`turbo prune <app> --docker`** 一键裁出极简 Cloud Run Docker 构建上下文 | ✅ 支持，但配置复杂度远高于 Turborepo |

---

## 三、最终架构决策（Accepted）

依据「**开源成熟现货第一**」与「**最小幅度精修共存**」原则，采取 **两阶段零侵入渐进演进方案**：

### 决策 1（v3.0.0 阶段一 · `MS-036` 落地）：原生 `npm workspaces` + 严格包导出契约
- 在根 `package.json` 启用原生 `"workspaces": ["packages/*"]`（v4.0/v7.0 再平滑追加 `"cloud/*"`, `"website"`），**零替换包管理器、零破坏 `package-lock.json` 与 `electron-builder` Windows NSIS/ASAR 构建链**；
- 引入根 `tsconfig.base.json`（统一 `strict: true`、`noUncheckedIndexedAccess: true`、`target: "ES2022"`），派生两份专用预设以解决框架差异（最小共存，绝不互相污染）：
  - `tsconfig.browser.json`（供 Vite / React / Astro：`moduleResolution: "bundler"`、`jsx: "react-jsx"`）；
  - `tsconfig.node.json`（供 NestJS / `range-agent` / `netsketch-cli`：`module: "NodeNext"`、NestJS 侧按需开启 `emitDecoratorMetadata` + `experimentalDecorators`）。

### 决策 2（v4.0.0 阶段二 · `MS-057` 引入）：在 `npm workspaces` 之上叠加 `Turborepo` 任务编排层
- 当 `cloud/control-plane`、`cloud/web-portal`、`cloud/range-agent`、`website` 陆续落地后，仅新增零侵入的根 `turbo.json` 与 `"packageManager": "npm@11.x"`；
- 获得三大成熟红利而不更换底层 `npm`：
  1. **拓扑任务依赖图（`^build`）**：改动 `packages/net-core` 自动只重编受影响包，改动 `website` 绝不触发 `cloud/control-plane` 与 Electron 重建；
  2. **极简 Docker 构建裁剪（`turbo prune @netsketch/control-plane --docker`）**：Cloud Run 镜像仅包含控制面及其直接依赖的 OOP 包（`@netsketch/net-core`、`@netsketch/auth-kit`、`@netsketch/detection-kit`），彻底剥离 Electron 与前端静态资产，大幅缩短构建耗时与镜像体积；
  3. **本地/CI 增量缓存**：重复执行 `lint` / `typecheck` / `test` 命中缓存毫秒级返回。

---

## 四、7 大独立可复用 OOP 包分层 DAG 与开箱复用契约

### 4.1 严禁循环依赖的单向分层拓扑（ESLint 强制锁死）

```mermaid
flowchart BT
  subgraph L0["Layer 0 · 零内部依赖基础内核包"]
    NetCore["@netsketch/net-core\n(NetworkWorld · Crypto · DPI · Arena · HostSecurity)"]
    AuthKit["@netsketch/auth-kit\n(IIdentityProvider · SyncPolicyGuard)"]
    UiKit["@netsketch/sketch-ui-kit\n(手绘科技漫绘 Token · Rough.js · TacticalTerminal)"]
  end

  subgraph L1["Layer 1 · 领域能力扩展包"]
    SyncKit["@netsketch/cloud-sync-kit\n(CloudVaultSyncEngine · 三向合并)"]
    DetKit["@netsketch/detection-kit\n(Suricata · Sigma · YARA-X · ATT&CK STIX)"]
    DpKit["@netsketch/dataplane-kit\n(IDataPlaneDriver 策略驱动)"]
  end

  subgraph L2["Layer 2 · 独立命令行工具包"]
    Cli["@netsketch/cli\n(无头策略回归 · SARIF 2.1.0)"]
  end

  SyncKit --> AuthKit
  DetKit --> NetCore
  DpKit --> NetCore
  Cli --> NetCore & DetKit
```

### 4.2 标准独立 OOP 包契约模板（确保任意新项目 2 分钟开箱即用）

每个 `packages/<name>/package.json` 必须遵守以下统一契约（**杜绝 `tsconfig.paths` 跨仓硬编码捷径**）：

```json
{
  "name": "@netsketch/auth-kit",
  "version": "1.0.0",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": {
      "@netsketch/source": "./src/index.ts",
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist", "README.md", "LICENSE"],
  "scripts": {
    "build": "tsup src/index.ts --format esm,cjs --dts --clean",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

- **开发态极速热更新**：Vite / Vitest / Astro 配置 `resolve.conditions: ['@netsketch/source']`，修改 `packages/*` 源码即刻 HMR，无需手动预编译；
- **生产态与跨项目复用**：通过成熟工具 `tsup`（基于 `esbuild`）一键产出标准 **ESM + CJS + `.d.ts`**，同时满足 **Electron CJS 主进程、NestJS Node 后端、Vite/Astro 浏览器端** 以及 **外部新项目直接 `npm pack` / 私有源安装引用**！
- **幻影依赖零容忍门禁**：每个包独立运行 `tsc --noEmit` + ESLint 校验禁止导入未写入自身 `package.json` 的第三方依赖，且严禁反向引用任何 `src/workspaces/*`、`cloud/*` 或 `website/*`。

---

## 五、与 Electron / NestJS / Astro 的共存边界及回退方案

| 宿主形态 | 共存集成方式 | 已知风险与防护措施 |
| :--- | :--- | :--- |
| **Electron 桌面端** | 渲染进程由 Vite 直接打包进 `dist/`；主进程 `.cjs` 若引用 `@netsketch/*` 纯逻辑包，经 `esbuild` 静态打包为独立产物（沿用现有 `build_standalone_exe.mjs` 成功实践），打包进 `asar` 零符号链接残留 | 后续若引入原生 `.node` 模块（如本地 PTY），必须在 `electron-builder.yml` 显式配置 `asarUnpack: ["**/node_modules/**/*.node"]` |
| **NestJS 控制面 (`cloud/control-plane`)** | 消费 `@netsketch/net-core` / `@netsketch/auth-kit` / `@netsketch/detection-kit` 编译后的 `dist/`，Dockerfile 内使用 `turbo prune --docker` 生成最小依赖层 | 严禁把 `emitDecoratorMetadata` 开启到根 `tsconfig.base.json`，仅限 `cloud/control-plane/tsconfig.json` 局部启用 |
| **Astro 官网 (`website/`)** | 仅消费 `@netsketch/sketch-ui-kit` 与极简版 `@netsketch/net-core`（用于首页 3 秒互动岛），完全零耦合后端或 Electron API | 静态构建阶段验证服务端预渲染（SSR）零 `window`/`document` 裸访问 |

### 回退方案
- 若在 `v5.0.0+` 团队规模扩大至 20+ 工程师且磁盘/安装耗时成为瓶颈，可在**不改动任何 `packages/*` 源码与导出契约**的前提下，将底层包管理器平滑切换至 `pnpm`（配合 `electron-builder` 独立 `deploy` 阶段规避 Windows 符号链接问题）；当前采用原生 `npm workspaces` 保留了 100% 向前兼容与最小切换成本。
