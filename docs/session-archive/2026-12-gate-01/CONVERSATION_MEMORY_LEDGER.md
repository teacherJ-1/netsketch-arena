> **云端归档说明**：本文档为 2026-12-27 ～ 2026-12-28 NetSketch Arena 架构评审与 `GATE-01` 全流程会话的持久化对话记忆与进度台账（已执行本机路径与内部会话 ID 脱敏）。

# NetSketch Arena 长期对话记忆与 200 微阶段执行台账（Standing Memory & Progress Ledger）

> **用途**：本对话窗口（`<session-id-redacted>`）的**持久化长期工作记忆与状态台账**。每次继续开发或上下文压缩后，第一时间核对本台账与仓库内 [AGENTS.md](../../../AGENTS.md)。

---

## 一、本对话永久强制记忆规则（Standing Binding Directives）

1. **项目根目录**：`<repo-root>`
2. **第一优先级权威指导文件（已写入源仓库）**：
   - [docs/BLUEPRINT_V3_V7.md](../../../docs/BLUEPRINT_V3_V7.md)
   - [docs/ROADMAP_V3_V7_200_MICROSTAGES.md](../../../docs/ROADMAP_V3_V7_200_MICROSTAGES.md)
   - [AGENTS.md](../../../AGENTS.md)
3. **六条永久不可违背的工程铁律**：
   - **① 深度 OOP 独立解耦**：本地应用、云端 Web、控制面、真机代理、用户登录、双轨同步、检测内核、官网全部深度 OOP（聚合根 + 接口 + DI），每个独立包可直接抽离复用到新项目开箱即用；严格遵守 `strict + noUncheckedIndexedAccess`、零 `any`、ESLint 单向锁与单文件 ≤ 400 行红线。
   - **② 开源成熟现货第一（Mature OSS First）**：无论大小组件、协议、框架，优先采用开源社区/官方最成熟且有参考案例的现货；**排错优先检索社区成熟方案**，尽量不改动成熟技术栈参数与细节。
   - **③ 最小幅度精修共存**：通过 OOP Adapter / Facade 让成熟体系和平共存，绝不大刀阔斧改造已有成熟体系。
   - **④ 架构勘误透明原则**：允许修正架构蓝图/计划中的错误，但修改后**必须在 `docs/BLUEPRINT_V3_V7.md` 的《架构变更与勘误登记表》与阶段汇报中详细说明修改原因、改动点与改后效果**。
   - **⑤ 逐微阶段全方位复测 + 即改即停 + 标准总结汇报**：每个微阶段完成后，**必须自己仔细全方位复测一遍，有错立刻改正并重测通过，然后立刻停止推进下一阶段**，向作者详细总结「做了什么、达到了什么效果、用了哪些东西、涉及哪些技术栈与 OOP 结构、以及双语化核查结果」，**等待作者审核通过后再继续下一个微阶段**。
   - **⑥ 实时彻底双语化铁律（EN 纯英文 0 中文残留 + ZH 极客友好中文）**：本地应用、用户登录、云端 Web 及未来官网的所有展示型 UI 与功能文案，**严禁事后补翻译，必须在当前微阶段内同步完成双语化**（`en-US` 绝不留一个中文字符；`zh-CN` 仅保留必要专业英文缩写确保英文弱的极客流畅使用），且每次阶段总结必须向用户明确汇报本次是否涉及双语化及 EN/ZH 双版本完成情况。
4. **视觉与产品约束**：
   - **彻底替换红狐狸 / 蓝猫头鹰**，保留作者喜爱的**手绘 / 漫画风基因**，升级为高颜值「手绘科技漫绘战术蓝图风」；
   - 生图严格遵守 `image-gen-policy`（默认官方 Google Gemini `gemini-nano-banana-3`, `1K`，全球禁用 `gemini-3-pro-image`）。
5. **Google Cloud 预算与安全约束**：
   - 作者授权调试经费 **HK\$1,000**（优先自动消耗其 2,000+ HKD 赠金）用于工程调试与真实双用户云端红蓝容器实战测试；
   - 触及真实 GCP CLI 操作前必须严格执行 `gcloud` 四步协议（`gcloud help` 校验 → 参数与 `--dry-run` 核查 → 预演 → 授权）。
6. **用户登录与同步解耦约束**：
   - 本地离线保存历史**永久开放**；
   - 调试期允许通过独立解耦的 `SyncPolicyGuard` 开放免登录上传/下载云端，上线后一键切换 `prod_auth_required` 锁死仅 Google/SSO 登录可上传云端。

---

## 二、200 微阶段实时进度台账

| 当前代际 | 已完成微阶段 | 下一待批准微阶段 | 总进度 |
| :---: | :---: | :---: | :---: |
| **大阶段一 · v3.0.0** | `MS-001` ～ `MS-003` | **`MS-004`**（标准 X.509 / JWT 开源库调研 ADR-003） | **3 / 200 (1.5%)** |

### 已完成记录
- ✅ **`MS-001`**（2026-12-27）：固化仓库权威架构蓝图 `docs/BLUEPRINT_V3_V7.md`、200 微阶段实施总纲 `docs/ROADMAP_V3_V7_200_MICROSTAGES.md`、仓库根 AI 智能体宪章 `AGENTS.md` 与 `docs/adr/README.md`，并追加第六条「实时彻底双语化铁律」（`ERR-001`）写入仓库与本对话持久化长期记忆台账。
- ✅ **`MS-002`**（2026-12-27）：完成开源社区 Monorepo 包治理深度调研（对比 npm workspaces / pnpm / Turborepo / Nx + Electron Windows NSIS/ASAR 符号链接陷阱与 NestJS/Vite/Astro 共存实践），正式沉淀 `docs/adr/ADR-001-monorepo-oop.md` 并更新 ADR 索引与路线图状态。
- ✅ **`MS-003`**（2026-12-27）：完成用户认证体系开源调研（结合 Google 官方 `sign-in-with-google-web` 技能、IETF Browser-Based Apps BFF Pattern A、RFC 8252 Loopback `127.0.0.1` + PKCE `S256`、`safeStorage` 与 Keycloak/Better Auth 对比），正式沉淀 `docs/adr/ADR-002-identity-auth.md` 并锁定 `@netsketch/auth-kit` 与三态双端 `SyncPolicyGuard`。

---

## 三、GATE-01 独立架构复核台账与项目负责人审批约束（已暂停常规微阶段开发）

- **当前门禁进度**：✅ `GATE-01-A`（已批准） → ✅ `GATE-01-B`（已批准，附 5 条约束） → ✅ `GATE-01-C-R3`（已批准） → ✅ `GATE-01-D-R2`（已批准） → ✅ `GATE-01-E`（已批准） → ✅ `GATE-01-F`（已批准） → ✅ `GATE-01-G`（已批准） → ✅ `GATE-01-H`（已完成全仓权威文档体系统一、`docs/architecture/ADR/` 6 份 10 字段正式 ADR 与 `GATE_01_FINAL_REPORT.md` 最终裁决 `CONDITIONAL PASS`，待项目负责人终审批准解锁 v3.0.0）
- **项目负责人对 `GATE-01-B` 批准附带的 5 条强制后续约束（须在 `GATE-01-D/F/H` 统一修订落地）**：
  1. 修正 `IDataPlaneDriver` 公共接口数量描述不一致（原文写 7 项、列表为 8 个方法），并明确**普通用户绝不可直接调用未授权的 `emergencyKill`**（仅限服务端特权/教官/管理员/Watchdog 通道）；
  2. 所有客户端提交的 `teamScope`、`resourceQuota`、`leaseTtlSeconds` 一律视作**不可信输入**，必须由服务端依据已验签身份与策略独立计算；
  3. 重新评估 `cloud-sync-kit` 是否需直接依赖 `auth-kit`，优先通过极简授权策略接口（`ISyncAuthorizationPolicy`）注入，使其彻底实现 Layer 0 零依赖；
  4. `sketch-ui-kit` 的 `sideEffects` 声明必须按真实 CSS（如 `["**/*.css"]`）与模块副作用逐项验证，禁止盲目设 `sideEffects: false` 导致样式被 Tree-Shaking 误删；
  5. 严格区分五级成熟度标签：**`DESIGNED`** / **`IMPLEMENTED`** / **`TESTED`** / **`POC-VERIFIED`** / **`PRODUCTION-VERIFIED`**，严禁将设计等同于工程验证。
