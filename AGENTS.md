# AGENTS.md — NetSketch Arena 工程治理宪章（仅保留执行规则 · Governance Rules Only）

> **权威文档层级关系（Zero Duplication · 严禁相互矛盾）**：
> 1. **本文档（[AGENTS.md](./AGENTS.md)）**：唯一负责**工程治理红线、开发纪律、成熟度标准、验收门禁与人工审批约束**（不重复架构细节）。
> 2. **[docs/BLUEPRINT_V3_V7.md](./docs/BLUEPRINT_V3_V7.md)**：唯一权威的**产品定位、系统架构、模块边界、技术选型、安全模型、数据模型、云端架构与勘误表**。
> 3. **[docs/ROADMAP_V3_V7_200_MICROSTAGES.md](./docs/ROADMAP_V3_V7_200_MICROSTAGES.md)**：唯一权威的**5 代 × 200 微阶段（`MS-001`～`MS-200`）DAG 依赖、15 字段验收规范与实施状态**。
> 4. **[docs/architecture/ADR/README.md](./docs/architecture/ADR/README.md)**：重大技术决策 10 字段正式记录（ADR）。
> 5. **[docs/gate-01/GATE_01_FINAL_REPORT.md](./docs/gate-01/GATE_01_FINAL_REPORT.md)**：`GATE-01` 架构复核总裁决与未决风险基线。

---

## 一、务实 OOP 与代码卫生原则（拒绝机械化 OOP）
- **分层范式分工**：
  - 领域模型、聚合根、实体、领域服务：采用高质量面向对象设计（聚合根 + 接口 + DI + `IDisposableRuntime`）；
  - 基础设施（存储/云 API/终端/容器）：通过接口、依赖注入与 Adapter 实现解耦；
  - UI 层：采用 React 组件组合、Hooks 与声明式状态管理；
  - 数据转换、协议解析、无状态统计计算：优先使用纯函数；
  - 跨进程（IPC）与网络通信：严禁共享运行时对象，必须使用带版本的 Zod/DTO 契约；
  - 配置与静态数据：避免无意义的类封装。
- **静态质量护栏**：全仓开启 `strict: true` 与 `noUncheckedIndexedAccess: true`（含 `tests/`）；禁止 `any`；ESLint 锁死核心引擎/共享包零反向依赖 UI/React/Store/Electron；单文件接近 300–400 行必须按职责拆分子模块；禁止模块级可变单例破坏多实例/多租户隔离。

## 二、开源现货优先与最小改动共存
- **Mature OSS First**：优先采用经过生产验证的开源或官方成熟方案（协议、密码学、认证、容器、检测引擎、CI 标准）；自研底层协议或手写轮子为最差选择。
- **排错与最小改动（Minimal-Delta Coexistence）**：遇到问题先检索官方/社区成熟方案，不轻易魔改成熟技术栈底层参数；两套成熟体系冲突时通过 OOP Adapter/Facade 做最小幅度精修共存。

## 三、不可逾越的安全与成本红线
1. **桌面与供应链安全**：Electron 强制 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`，CSP 禁止 `'unsafe-eval'`；禁止 `shell: true`（强制参数化 `execFile` + 白名单）；本机凭据走 `safeStorage`（绝不静默降级明文落盘）；新引入依赖零 High/Critical CVE。
2. **认证、权限与同步边界**：客户端提交的 `teamScope`/`resourceQuota`/`leaseTtlSeconds`/角色声明一律视作**不可信输入**，由服务端依据已验签身份独立计算；普通用户绝不可调用 `emergencyKill`；Web BFF 必须同时配备 CSRF Token + `Origin`/`Referer` + 严格 CORS + Session 轮换；Socket.IO 恢复连接强制 `skipMiddlewares: false` 重验权限；云同步脱敏强制使用 **Schema Allowlist**（禁止黑名单）。
3. **Live Cyber Range 安全边界**：靶场 VM 必须无公网 IP、无 Cloud NAT、无 PGA、**`--no-service-account --no-scopes`**（Packer 预烘焙镜像），控制面经 Direct VPC Egress 主动发起 mTLS；宿主机双栈 nftables 同时封堵 IPv4 `169.254.169.254` 与 IPv6 `fd20:ce::254`；Range Agent 禁止向用户暴露任意 Docker API；`Control-Plane Attested Audit Record` 仅证明 **Receipt Integrity（绝不等同 Event Authenticity）**，一旦 `AGENT_COMPROMISED` 自动废除该场次成绩；GCS `412` 必须执行 12 步读回主体与 `generation` 校验并通过 `netsketch-audit-db` 6 条不变量事务 CAS；资源删除必须绑定 `cp-reaper-sa` 拆分双角色与归属核验（绝不单凭名称前缀删除）。
4. **GCP 操作与预算红线**：任何云端写入操作前必跑 `gcloud` 四步协议（叶级 `gcloud help` → 参数核实 → `plan`/`--dry-run` 预演 → 书面授权）；**严禁把未核实的 GCP 赠金当作确定资金**，所有调试上限锁死在已确认 `HK$1,000` 基线内；Budget 告警不是硬上限，必须配套项目级 Service Quotas 与自动清理；严禁在调试期执行不可逆的生产 GCS Bucket Lock。
5. **生图合规**：遵守 `image-gen-policy`（默认官方 Gemini `gemini-nano-banana-3`、`1K`，全局禁用 `gemini-3-pro-image`）。

## 四、五级成熟度诚实原则与禁止自我认证
- 所有报告、代码注释、文档与交付汇报必须严格使用五级标签，**严禁越级或混用**：
  - `DESIGNED`（仅设计）｜ `IMPLEMENTED`（已写代码）｜ `TESTED`（已过本地单测/模拟集成）｜ `POC-VERIFIED`（已在目标真实环境/容器/云端实测取证）｜ `PRODUCTION-VERIFIED`（已通过生产验收）；未执行项一律标 `UNVERIFIED` / `NOT EXECUTED`。
- **绝不允许**仅因代码已写、界面渲染、配置存在或单次 ping 失败就宣称功能完成或隔离安全；不允许编造官方文档链接、CLI 参数、价格、版本号或测试结果。

## 五、微阶段执行纪律、自动化验收、双语化与 Hard Stop
1. **严格按 DAG 执行**：遵循 [ROADMAP_V3_V7_200_MICROSTAGES.md](./docs/ROADMAP_V3_V7_200_MICROSTAGES.md) 的前置依赖与硬门禁（如 `GATE-01-APPROVAL`、`MS-078`、`MS-116`、`MS-118` 未全绿绝不抢跑下游）。
2. **自动化验收与 7 条 DoD**：每个微阶段必须实跑所绑 `QA-*` 门禁（`Build` / `Unit` / `Integration` / `E2E` / `TypeCheck` / `Lint` / `DepAudit` / `i18n` / `Security`；不适用项必须写明 `N/A` 理由），发现错误当场根治重测，保留原始命令退出码与 `git diff --stat`。
3. **实时彻底双语化（i18n）**：任何涉及展示型 UI、弹窗、提示、报表或面向用户文案的微阶段，必须当场同步完成 **`en-US`（100% 纯英文，0 中文残留扫描通过）** 与 **`zh-CN`（极客友好中文，保留必要专业英文缩写）**，并在阶段报告显式汇报核查结果。
4. **文档透明勘误**：允许修正蓝图/路线图中的错误，但必须在 [BLUEPRINT_V3_V7.md](./docs/BLUEPRINT_V3_V7.md) 的《架构变更与勘误登记表》与阶段报告中详述**原设计、发现的问题、修改原因、影响与验证状态**。
5. **Hard Stop 与人工审批（最终决策权归项目负责人）**：每完成 1 个微阶段或独立审查门禁后**必须立即停止**，按标准模板汇报结果与实测证据，**未经项目负责人明确书面批准，严禁自动启动下一微阶段或下一门禁**。
