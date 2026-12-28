# AGENTS.md — NetSketch Arena 工程治理宪章（Governance Rules Only · v2.1 GATE-01-H-R2）

> **权威文档层级关系（Zero Duplication · 严禁跨文档重复实现细节）**：
> 1. **本文档（[AGENTS.md](./AGENTS.md)）**：唯一负责**产品定位护栏、工程治理原则、安全与成本高阶红线、五级成熟度标准、风险分级审查深度与 Hard Stop 纪律**（具体云架构、IAM 身份名、IP/地址与协议细节一律维护在蓝图与 ADR 中，不在本文重复）。
> 2. **[docs/BLUEPRINT_V3_V7.md](./docs/BLUEPRINT_V3_V7.md)**：唯一权威的**产品定位与受众矩阵、系统架构、运行时状态归属、七大包边界、安全模型、云端与同步架构、检测工程模型、双重验收标准与勘误表**。
> 3. **[docs/ROADMAP_V3_V7_200_MICROSTAGES.md](./docs/ROADMAP_V3_V7_200_MICROSTAGES.md)**：唯一权威的**5 代 × 200 微阶段（`MS-001`～`MS-200`）DAG 依赖、15 字段验收规范与实施状态**。
> 4. **[docs/architecture/ADR/README.md](./docs/architecture/ADR/README.md)**：全仓统一编号的 10 字段正式架构决策记录（`ADR-001`～`ADR-020`）。
> 5. **[docs/gate-01/GATE_01_FINAL_REPORT.md](./docs/gate-01/GATE_01_FINAL_REPORT.md)**：`GATE-01` 架构复核总裁决、未决风险与放行边界。

---

## 一、产品定位与受众不可漂移原则（Product Positioning Guardrail）
- NetSketch Arena 的**第一优先级目标用户（`P0`）**为专业网络安全公司的高水平红蓝紫队实战人员（Elite Red/Blue/Purple Operators）与企业安全教官，其次为 SOC/安全运营团队与企业安全负责人（`P1`）；高校与入门学习者仅属衍生场景（`P3`），不得主导核心产品设计。
- 一切架构决策、功能优先级、交互设计、视觉风格（保留手绘美学但强化专业工程工具气质）、专业术语、性能目标及产品验收标准，必须优先服务于专业安全团队的实际需求；**严禁以高校入门教学、低龄化网络科普或简单动画演示作为核心产品验收基准**。
- 所有专业能力必须具有可追溯的技术依据、明确的实现边界与可复现的验收证据，严格区分仿真能力、真实实现、实验验证与生产能力；具体定位与产品验收指标以 [docs/BLUEPRINT_V3_V7.md](./docs/BLUEPRINT_V3_V7.md) 为准。

## 二、务实 OOP、运行时状态归属与代码卫生
- **六范式务实分工**：领域模型/聚合根/有状态编排采用 OOP；基础设施通过接口+依赖注入+Adapter 解耦；React UI 采用函数式组件组合与 Hooks；协议解析/数据变换/统计计算优先纯函数；跨进程（IPC）与跨网络通信严禁共享运行时对象，一律使用带 `schemaVersion` 的 Zod/DTO 契约；静态配置与常量使用声明式冻结对象。
- **状态唯一归属**：网络拓扑与仿真运行时归属独立领域实例，展示/选区/弹窗状态归属 Zustand/React，文件与宿主操作归属 Platform Adapter，翻译文案归属 UI 层；严禁模块级可变单例破坏多实例与多租户隔离。
- **静态质量护栏**：全仓开启 `strict: true` 与 `noUncheckedIndexedAccess: true`（含 `tests/`）；禁止 `any`；ESLint 锁死核心引擎与共享包零反向依赖 UI/React/Store/Electron；**手写业务源码模块接近 300–400 行须按职责拆分**（自动生成文件、纯声明式静态目录表与总纲规范文档除外）。

## 三、开源现货优先与最小改动共存
- **Mature OSS First**：所有协议、密码学、身份认证、容器编排、检测引擎与 CI 报告标准一律优先复用成熟开源/官方现货；自研底层协议或手写轮子为最差选择。
- **Minimal-Delta Coexistence**：排错优先检索官方/社区成熟方案；成熟体系存在边界摩擦时通过 OOP Adapter/Facade 做最小幅度精修共存，不魔改底层标准实现。

## 四、高阶安全与成本红线（具体实现规格见蓝图与 `ADR-002`～`ADR-005`）
1. **桌面与供应链红线**：Electron 强制 `contextIsolation` + `sandbox` + 禁 `nodeIntegration`，CSP 禁止 `'unsafe-eval'`；禁 `shell: true`（强制参数化 `execFile` + 白名单）；本机凭据走 OS 加密存储不降级明文；新引入依赖零 High/Critical CVE。
2. **零信任入参与最小权限分离红线**：所有客户端提交的身份范围、配额、TTL、难度与权限参数一律视作不可信输入，由服务端独立计算；高危急停能力仅限授权特权通道；认证与会话遵循 Web BFF 防 CSRF/轮换、独立应用令牌家族与恢复连接重验权限；云同步脱敏强制 Schema Allowlist；云端控制面、签名、WORM 写入、审计 Checkpoint 写入、孤儿回收与靶场宿主机严格遵循蓝图与 `ADR-003`/`ADR-004` 定义的最小权限身份分离。
3. **Live Cyber Range 安全隔离与诚实证据红线**：数据面靶场与控制面绝对分离（零云凭据、零公网外泄、双栈元数据纵深防护、控制面发起 mTLS、禁向用户暴露任意容器运行时 API）；严格区分 **Receipt Integrity** 与 **Event Authenticity**；安全隔离未实测通过前绝不启动真实靶场演练；预发布安全门禁与生产认证锁死必须先于生产公开放量。
4. **GCP 操作、成本与生图红线**：任何云端写入前必执行 `gcloud` 四步协议（叶级 `gcloud help` → 参数核实 → `plan`/`--dry-run` 预演 → 书面授权）；**严禁将未核实赠金当作确定可用资金**，严格遵守蓝图与 `ADR-005` 确定的调试预算封顶与真实硬配额/自动清理防线（Budget 告警不是硬上限）；调试期严禁执行不可逆生产 WORM Bucket Lock；生图遵守 `image-gen-policy`（默认官方 `gemini-nano-banana-3`/`1K`，全局禁用 `gemini-3-pro-image`）。

## 五、五级成熟度诚实原则与双重验收标准
- 全仓严格使用五级成熟度标签，**严禁越级或自我认证**：`DESIGNED` ｜ `IMPLEMENTED` ｜ `TESTED` ｜ `POC-VERIFIED` ｜ `PRODUCTION-VERIFIED`（未执行项一律标 `UNVERIFIED` / `NOT EXECUTED`）。
- 里程碑交付实行**双重验收标准**：① **九维工程质量验收**（`Build`/`Unit`/`Integration`/`E2E`/`TypeCheck`/`Lint`/`DepAudit`/`i18n`/`Security`，不适用项必须显式说明 `N/A` 理由 + 7 条硬 DoD）；② **专业安全用户价值验收**（定义于蓝图与里程碑门禁，未实测前保持 `DESIGNED / UNVERIFIED`）。
- 严禁编造官方文档链接、CLI 参数、锁文件版本、价格或测试结果。

## 六、微阶段执行纪律、实时双语化、风险分级审查深度与 Hard Stop
1. **严格按 DAG 与滚动规划推进**：按 [ROADMAP_V3_V7_200_MICROSTAGES.md](./docs/ROADMAP_V3_V7_200_MICROSTAGES.md) 前置依赖与硬门禁执行；发现架构错误允许修订，但必须同步登记至蓝图《勘误表》并详述原因、影响与验证状态。
2. **实时彻底双语化（Per-Stage Bilingual i18n）**：任何涉及展示型 UI、弹窗、报错、提示与战报的微阶段必须当场同步完成 **`en-US`（100% 纯英文，0 中文残留扫描通过）** 与 **`zh-CN`（极客友好中文，保留必要专业术语）**，并在阶段报告显式汇报。
3. **全阶段单步 Hard Stop + 风险分级审查深度（不自动放宽审批权限）**：
   - **所有微阶段（`MS-001`～`MS-200`）一律维持完成即停止（Hard Stop），未经项目负责人明确批准，严禁自动进入下一微阶段**；
   - 按风险等级采用差异化审查深度（仅分级审查深度，绝不自动跳过人工审批）：
     - **`P0-Critical`**：独立复核 + 全部原始自动化/安全取证日志 + 单步人工逐项批准；
     - **`High`**：完整自动化质量门禁取证 + 单步人工批准；
     - **`Medium`**：自动化验收取证 + 聚焦核心差异的单步人工批准；
     - **`Low`**：自动化检查通过 + 单步人工批准（未来如需对低风险文档/资产同波次批审，须每次先获项目负责人显式书面授权，默认严守单步）。
