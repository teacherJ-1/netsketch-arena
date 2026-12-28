# ADR-001：Monorepo 包治理、务实 OOP 边界与统一数据面契约

- **Decision ID**: `DEC-ARCH-01`（承接 `MS-002` + `GATE-01-B` + `GATE-01-H-R2` + 项目负责人 5 条审批约束）
- **原始方案**：全仓机械化采用 OOP（包括静态配置与工具函数）；`@netsketch/cloud-sync-kit` 直接依赖 `@netsketch/auth-kit`；`@netsketch/sketch-ui-kit` 默认 `sideEffects: false`；`IDataPlaneDriver` 混用 7/8 方法描述并将 `emergencyKill` 直接暴露给全部调用方；客户端可提交配额/TTL。
- **发现的问题**：
  1. 现行仓库 `src/engine/` 存在 7 组静态循环依赖（其中 1 组为真实 ESM 运行时值环 `auditReport.ts ↔ missions.ts`，其余 6 组为纯 `import type` 引用环）、11 个模块级可变单例，且经 `src/i18n` 反向引入 React/Store，`crypto*`/`saveStorage` 泄漏 `window`/`localStorage`；
  2. `cloud-sync-kit` 直接依赖 `auth-kit` 会破坏 Layer 0 独立可复用性；
  3. 盲设 `sideEffects: false` 会导致 Vite/Rollup 在生产构建中 Tree-Shake 误删手绘科技 CSS 令牌；
  4. 将 `emergencyKill` 放在通用 `IDataPlaneDriver` 上易造成普通用户越权调用面暴露；客户端传入 `teamScope`/`resourceQuota`/`leaseTtlSeconds` 不可信。
- **候选替代方案**：
  - 方案 A：继续单仓库不拆分包；
  - 方案 B：直接迁移 pnpm + Nx 重型 Monorepo；
  - 方案 C：采用零侵入 `npm workspaces`（Electron Windows NSIS/ASAR 符号链接友好）+ 六范式务实 OOP + Layer 0 零依赖 `cloud-sync-kit`（注入 `ISyncAuthorizationPolicy`）+ `sketch-ui-kit` `sideEffects: ["**/*.css"]` + 能力分层 `IDataPlaneDriver`（8 通用方法 + 3 个 ISP 扩展接口）。
- **技术对比**：

| 维度 | 方案 A（单包） | 方案 B（pnpm + Nx） | 方案 C（`npm workspaces` + 务实分层，选定） |
| :--- | :--- | :--- | :--- |
| Windows Electron ASAR 兼容 | 高 | 符号链接易踩打包陷阱 | 高（扁平 `node_modules`，最小改动共存） |
| 独立包抽离复用性 | 差 | 高 | 高（Layer 0 4 包可零耦合抽离） |
| 安全边界与 Tree-Shaking | 需补 | 需补 | 显式 4 进程边界 + 精确 CSS `sideEffects` |

- **最终决定**：采纳**方案 C**；并在抽离 `packages/net-core`（`MS-058`）前先于 `MS-018`（内拆 `18a/18b/18c`）彻底清零运行时值环、类型环、11 单例与引擎 UI 反向泄漏，同时将 `MS-036`（内拆 `36a/36b`）与视觉验收 `MS-028`、真实化 `MS-035` 解耦；严禁跨进程共享运行时对象，全部使用带版本的 Zod DTO；客户端配额/TTL/阵营范围全部由服务端按已验签身份独立计算。
- **决策依据**：`GATE-01-A` Tarjan SCC 实证、`GATE-01-B` 依赖审计、Electron 官方打包实践与项目负责人 `GATE-01-B` 五条强制约束。
- **风险**：`MS-018` 去环去单例与 `MS-036` 工作区切换属于高扇出瓶颈（`RISK-F02`）；若漏检局部 CSS 副作用仍可能导致个别样式丢失。
- **验证状态**：`DESIGNED / UNVERIFIED`（代码尚未实施，待 `MS-018`/`036`/`050`/`058`/`089` 实测验收）。
- **未来重新评估条件**：当包数量超过 12 个或 CI 构建时间超过 10 分钟时，按 ADR-001 演进路径平滑叠加 `Turborepo` 缓存，不破坏 `npm workspaces` 底座。
