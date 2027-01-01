# NetSketch Arena 长期工程实施总纲（v3.0.0 → v7.0.0 · 200 个可验收微阶段 DAG 规范）
# NetSketch Arena Master Engineering Roadmap (v3.0.0 → v7.0.0 · 200-Microstage Verifiable DAG)

- **文档版本（Revision）**: `v2.4 (MS-013 Conditional Sign-Off · Scope Exception Ratification, P0 Evidence Index & Strategic Freeze · 2027-01-01)`
- **配套权威文档**: [AGENTS.md](../AGENTS.md)（执行治理红线）· [BLUEPRINT_V3_V7.md](./BLUEPRINT_V3_V7.md)（系统架构与选型）· [architecture/ADR/README.md](./architecture/ADR/README.md)（10 字段正式 ADR）· [GATE_01_ROADMAP_ENGINEERING.md](./gate-01/GATE_01_ROADMAP_ENGINEERING.md)（DAG 拓扑分析）· [GATE_01_FINAL_REPORT.md](./gate-01/GATE_01_FINAL_REPORT.md)（总审查裁决）
- **规模与编号原则**: 严格保留原 **5 大版本代际（v3.0.0 ～ v7.0.0）× 精确 200 个微阶段（`MS-001` ～ `MS-200`）** 编号不变；所有因 `GATE-01-A`～`E` 审查发现的安全前置、架构边界、成本事实与检测标准偏差，均已在下方《变更记录》逐条登记并在对应微阶段内修正。
- **三维度独立状态声明（Three-Dimension Honest Status · 严禁混淆）**：
  - **1. 总门禁状态（`GATE-01-APPROVAL`）**：已于 2026-12-28 获项目负责人正式批准（基于 Codex 对 `e113b59` 的 `CONDITIONAL PASS`），有条件解锁 **v3.0.0 本地工程（云端开销严格 `HK$0`，全 200 阶段维持单步 Hard Stop）**。
  - **2. 微阶段交付状态**：`MS-001` ～ `MS-003` 已接纳（`ACCEPTED · DOC-ONLY`）；**`MS-004`（`ADR-007`）已于 2026-12-28 经 Codex `PASS` 复核并获项目负责人正式签收（`ACCEPTED · DOC-ONLY`）**；**`MS-013` 已于 2027-01-01 经 Codex 独立复核及项目负责人附条件签收封存（`ACCEPTED · TESTED · 1b6854d`，详见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./gate-01/MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)，含 `tests/unit/ms013.security.test.ts` 一次性范围例外追认）**；**`MS-014` 及旧路线图其余所有未启动微阶段保持严格战略冻结（`FROZEN / HARD STOP`），待完成真实多 OS、独立桌面、分布式协同及开源组件解耦战略架构评审后再定**。
  - **3. 技术能力成熟度**：`MS-013` 主应用 CSP（`electron/appProtocol.cjs`）与供应链基线（`electron@45.8.2`、`0 Critical / 0 High / 2 Moderate`）已达 **`TESTED`（`1b6854d`）**；`MS-019`/`020`/`038`/`039`/`040`、其余 v3～v7 全部新增能力以及全部 66 项验证（`SEC-V01`～`V26`、`CLOUD-V01`～`V18`、`TRAIN-V01`～`V14`、`COST-V01`～`V08`）与 12 项产品指标仍严格处于 **`DESIGNED / UNVERIFIED (NOT EXECUTED)`**。

---

## 零、统一质量门禁、完成定义（DoD）与修改记录

### 0.1 九维自动化验收基线（Unified 9-Gate QA Profiles · `N/A` 必须显式说明理由）

每个微阶段在 `验收标准` 中显式绑定下列 8 套 QA 配置之一（并在阶段自身追加专项测试项）：

| QA 配置 ID | 1. Build | 2. Unit | 3. Integration | 4. E2E | 5. TypeCheck | 6. Lint | 7. DepAudit | 8. i18n | 9. Security |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`QA-DOC-ADR`** | `N/A`（纯文档无编译产物） | `N/A`（无业务代码） | `N/A`（无运行时服务） | `N/A`（无界面流程） | `N/A`（无 TS 源码） | `REQUIRED`（断链/术语/格式扫） | `N/A`（未改依赖清单） | `DOC-BILINGUAL`（中英技术规范） | `REQUIRED`（0 脱敏泄漏 + 严守 5 级成熟度标签） |
| **`QA-CORE-OOP`** | `REQUIRED` | `REQUIRED`（Vitest 全量+新增） | `N/A`（纯领域包；跨模块接线时改 `REQUIRED`） | `N/A`（由阶段里程碑覆盖） | `REQUIRED`（`strict` + `noUncheckedIndexedAccess`） | `REQUIRED`（0 `any` + 单向锁 + ≤400行） | `REQUIRED`（改依赖时 0 新 High/Crit） | `N/A`（纯逻辑无 UI；含错误码时 `REQUIRED`） | `REQUIRED`（输入校验/边界或专项安全单测） |
| **`QA-UI-BILINGUAL`** | `REQUIRED` | `REQUIRED`（RTL 组件单测） | `REQUIRED`（Store/Hook 接线） | `REQUIRED`（核心交互或里程碑 Playwright） | `REQUIRED` | `REQUIRED` | `REQUIRED`（改 UI 依赖时） | `REQUIRED`（`en-US` 0 CJK + `zh-CN` 极客友好） | `REQUIRED`（防 XSS/脱敏显示/无敏感硬编码） |
| **`QA-DESKTOP-SEC`** | `REQUIRED` | `REQUIRED`（主进程/IPC 单测） | `REQUIRED`（Preload 隔离验证） | `REQUIRED`（按阶段适用：`MS-013`/`019` 验启动/集成，安装器 E2E 归属 `MS-039`/`040`，未达阶段标 `NOT EXECUTED`） | `REQUIRED` | `REQUIRED` | `REQUIRED`（含 Electron 供应链审计） | `REQUIRED`（涉及权限弹窗/提示时） | `REQUIRED`（`sandbox`+禁 `shell:true`+分阶段 CSP：`MS-013` 验 `appProtocol.cjs:23`、`MS-019` 验 `lanNodeBridge.cjs:43`、`MS-020` 回归两处；`safeStorage` 归属 `MS-038`，未达阶段标 `NOT EXECUTED`） |
| **`QA-CLOUD-API`** | `REQUIRED`（TS+容器镜像） | `REQUIRED` | `REQUIRED`（Supertest/Socket.IO/双库） | `N/A`（单模块开发；里程碑 `REQUIRED`） | `REQUIRED` | `REQUIRED` | `REQUIRED` | `N/A`（纯后端 API 仅返回可本地化错误码） | `REQUIRED`（对应 `CLOUD-V01`～`V18` 负向验证） |
| **`QA-RANGE-SEC`** | `REQUIRED`（Agent/Packer/TF） | `REQUIRED` | `REQUIRED`（mTLS/412/CAS/沙箱） | `REQUIRED`（PoC 与 `MS-118`/`123`–`125`） | `REQUIRED`（TS/HCL/YAML 校验） | `REQUIRED`（ESLint/tflint/shellcheck） | `REQUIRED`（含镜像/包漏洞扫） | `N/A`（宿主机底层无 UI；控制台见 UI 阶段） | `REQUIRED`（对应 `SEC-V01`～`V26` 强门禁） |
| **`QA-DETECTION`** | `REQUIRED` | `REQUIRED`（混淆矩阵/STIX 单测） | `REQUIRED`（隔离无网容器回放 PCAP） | `REQUIRED`（Bench/CLI 回归） | `REQUIRED` | `REQUIRED` | `REQUIRED` | `N/A`（纯底层引擎；工作台 UI 见 UI 阶段） | `REQUIRED`（按阶段适用：v6 对应 `TRAIN-V01`～`V13`，v7 `MS-187` 对应 `TRAIN-V14` + 防 ReDoS） |
| **`QA-RELEASE-GATE`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`**（9/9 零 `N/A` 豁免） |

### 0.2 统一阶段完成定义（Strict Definition of Done · DoD）
严禁仅因“代码已写”“界面能显示”或“AI 主观认为完成”即标记阶段完成。任意微阶段标记完成必须同时满足 7 条硬判据：
1. **交付物落盘可查**：声明的全部文件在仓库中实际存在；**手写业务源码模块符合 `≤400 行`红线**（自动生成文件、`package-lock.json` 等锁文件、纯声明式静态目录表与总纲规范文档除外，与 `AGENTS.md` 保持一致）、零 `any`、ESLint 单向依赖锁；
2. **自动化测试实跑取证**：按所绑 `QA-*` 配置逐项实跑并保留原始退出码与测试计数；未执行项必须显式标 `NOT EXECUTED`；
3. **五级成熟度严格标注**：明确标出 `DESIGNED` / `IMPLEMENTED` / `TESTED` / `POC-VERIFIED` / `PRODUCTION-VERIFIED`，严禁越级；
4. **双语化实测通过**：凡涉及 UI/面向用户文案，实跑 `en-US` 零 CJK 字符扫描与 `zh-CN` 完整性校验；
5. **全仓脱敏零泄漏**：确认 `0` 私人路径、邮箱、密钥、Token、内部对话 ID 混入变更；
6. **无跨阶段越界修改**：`git diff --stat` 严格限定在该微阶段 `修改范围` 内（凡变更 `package.json` 依赖或 `workspaces` 配置的微阶段，允许同步更新对应 `package-lock.json`）；
7. **Hard Stop 与人工审批记录**：每完成 1 个微阶段立即停止，呈报标准验收报告，获得项目负责人书面批准后方可解锁后续 DAG 节点。

### 0.3 `GATE-01-F` 路线图修订变更记录（Roadmap Revision Change Log）
保留全部原始编号 `MS-001` ～ `MS-200`（总数维持 200 不变），基于 `GATE-01-A`～`E` 独立审查结论对以下微阶段执行了结构性修正：

| 变更编号 | 受影响微阶段 | 变更来源 | 原有缺陷 | 修正内容与影响 |
| :---: | :--- | :---: | :--- | :--- |
| **`RM-CHG-01`** | `MS-013`, `MS-018`, `MS-019` | `GATE-01-A/B` | 遗漏 `electron@34.2.0` / `vitest` CVE 升级、`appProtocol.cjs` `'unsafe-eval'` CSP、7 组循环依赖、11 个模块级单例与 `src/engine/` 反向引入 React/Store | 将 CVE 与 CSP 修复纳入 `MS-013`/`MS-019`，将去环/去单例/切断引擎 UI 泄漏纳入 `MS-018` 作为 `MS-058` 抽离 `net-core` 的硬前置 |
| **`RM-CHG-02`** | `MS-036` | `GATE-01-B` #4 | 未要求逐文件核验 `packages/sketch-ui-kit` 的 CSS 副作用声明 | 强制要求配置 `sideEffects: ["**/*.css"]` 并用生产打包 Tree-Shaking 实测样式零丢失 |
| **`RM-CHG-03`** | `MS-044`–`046`, `MS-059` | `GATE-01-D-R2` | 混淆 Google Provider Token 与 NetSketch App Token；缺 Web BFF CSRF/Session Fixation 与 Step-Up 新鲜度/强度规格 | 明确 15m AT + 14d RT Family 轮换重放检测、Web BFF CSRF+Origin+CORS+Session 轮换、Step-Up 拆分 Freshness（$now - auth\_time \le 900\text{ s}$）/Assurance/Step-Up |
| **`RM-CHG-04`** | `MS-050`–`055`, `MS-061` | `GATE-01-B` #3, `GATE-01-D-R2` | `cloud-sync-kit` 原直接依赖 `auth-kit`；缺 4 服务拆解、Schema Allowlist 脱敏、RFC 8785 JCS 与 GCS 孤儿 Blob 回收 | `MS-050` 改为注入 `ISyncAuthorizationPolicy` 实现 Layer 0 零依赖；`MS-051`/`061` 补齐 Allowlist 脱敏、JCS 摘要与 `STAGED/COMMITTED/ORPHAN_CANDIDATE` GC |
| **`RM-CHG-05`** | `MS-060`, `MS-062`, `MS-077`–`080` | `CON-05`, `GATE-01-D-R2` | 原按单 Firestore 免费层与 Cloud Run WebSocket 零闲置估算；缺 Socket.IO `skipMiddlewares: false` 与 3 级房间写入防热点 | 明确双命名 Firestore 库（`netsketch-app-db`/`netsketch-audit-db` 均无免费层从第 1 笔计费）、Active WS 实例计费、Redis Streams `skipMiddlewares: false` + 3 层恢复、`MS-078` 强绑定 `GATE-01-G` |
| **`RM-CHG-06`** | `MS-089`, `MS-092`, `MS-112`, `MS-115` | `GATE-01-B` #1/#2 | `IDataPlaneDriver` 方法数不一致且普通用户可调 `emergencyKill`；客户端配额/TTL 入参未声明不可信 | 统一为 8 方法 + 3 个 ISP 扩展接口；禁止普通用户调用 `emergencyKill`；强制服务端依据身份独立计算 `teamScope`/`resourceQuota`/`leaseTtlSeconds` |
| **`RM-CHG-07`** | `MS-102`, `MS-104`, `MS-108`, `MS-110`–`114`, `MS-118` | `CON-01`～`04`, `GATE-01-C-R3` | 原含 Cloud NAT、VM SA、VM 回调 Cloud Run、仅测 IPv4 Metadata、单角色前缀删除与“物理拦截”措辞 | 全面改用 Packer 黄金镜像 + `--no-service-account --no-scopes` + 0 Cloud NAT + 控制面经 Direct VPC Egress 发起 mTLS 双通道 + IPv4/IPv6 Metadata + `cp-reaper-sa` 拆分双角色 + GCS 412 12 步读回校验 + `netsketch-audit-db` CAS + `MS-118` 设为 `MS-119`–`125` 绝对硬阻断门禁 |
| **`RM-CHG-08`** | `MS-119`–`125` | `CON-06`, `CON-12`, `GATE-01-E` | 缺动态 HMAC Flag、Objective DAG、多维隐蔽分；未声明 v5.0 单 VM 信任前提 | 嵌入 `TrainingScenarioSpecV2` + 控制面独占 `serverSessionSecret` 动态 Flag + 隐蔽加权分；明确 v5.0 单 VM 仅限同组织受信任切磋，互不信任高对抗需 v6.0 双 VM `Independent VM Isolation Boundary` |
| **`RM-CHG-09`** | `MS-126`–`135`, `MS-144`–`150`, `MS-161`–`165` | `CON-09`～`11`, `GATE-01-E` | 混淆 Sigma/Suricata 输入域与 μs 耗时；缺 `evalUnit`/去重/良性基准集/Dev-HeldOut 盲测；缺 STIX 废弃过滤与 `AGENT_COMPROMISED` 成绩作废 | 严格分清 4 引擎域 + 核验 Suricata `PROFILING`（`rule_perf.log` Ticks）+ YARA-X `yr compile`/`yr scan --profiling` + `TRAIN-V01`～`V14` + v6.0 双 VM 隔离 PoC |
| **`RM-CHG-10`** | `MS-187`, `MS-198` | `GATE-01-E`, `GATE-01-G` | 缺托管数据库恢复演练实测；原把未核实 2,000+ HKD 赠金视作必然抵扣 | `MS-187` 补齐 `TRAIN-V14` 恢复演练实测 RPO/RTO；`MS-198` 严格按已确认 HK\$1,000 调试基线核算净开销（赠金仅在实查有效后单独列示） |
| **`RM-CHG-11`** | `MS-004`–`011`, `MS-049`/`068`/`088`/`143`/`151`/`159` | `GATE-01-H-R2` (Req 5) | 规划 ADR 编号与 `docs/architecture/ADR/ADR-001`～`006` 碰撞 | 全仓统一非碰撞编号 **`ADR-001`～`ADR-020`**（`ADR-001`～`006` 为 GATE-01 核心决策，`ADR-007`～`020` 为各调研阶段专项记录） |
| **`RM-CHG-12`** | `MS-013`, `MS-018`, `MS-036`, `MS-039`, `MS-040` | `GATE-01-H-R2` (问题 A/B/F + Req 8) | `MS-013` 误引 `package.json` 下界且将未跟踪本地缓存误称误提交；`MS-018` 单步过载且未区分 1 组运行时环与 6 组类型环；`MS-036` 绑死视觉/真实化阻塞 162 后代；`MS-040` 缺 6 项 v3 祖先且缺专业安全用户验收与 8h Soak Test | 按 `package-lock.json` 校准基线（`electron@34.5.8`/`vite@6.4.6`/`vitest@2.1.9`/`ts@5.9.3`）；`MS-018` 拆为 `18a/18b/18c`；`MS-036` 脱离 `MS-028`/`035` 拆为 `36a/36b`；`MS-040` 补全 39/39 v3 祖先、加入 8h 自动化 Soak Test 与精英安全团队双重验收标准 |
| **`RM-CHG-13`** | `MS-060`, `MS-110`, `MS-113` | `GATE-01-H-R2` (问题 C/G) | `MS-110`/`113` 使用 `cp-audit-writer-sa`/`cp-kms-signer-sa` 与 `C-R3` `SEC-V22` 冲突；`MS-060` 缺持久化可移植约束 | 统一为全仓唯一权威十身份矩阵（**`cp-audit-signer`** KMS 签名、**`cp-audit-writer`** WORM GCS 写入、**`cp-checkpoint-writer`** 唯一写 `netsketch-audit-db` CAS）；`MS-060` 约束 `IRepository` 规避 Firestore 专有语义锁死 |
| **`RM-CHG-14`** | `MS-163`, `MS-165` | `GATE-01-H-R2` (问题 E/G) | `MS-163` 严重低估 PostgreSQL/MinIO 私有化适配器与迁移工程量；`OPEN-05` 与 `MS-165` 对 `TRAIN-V14` 归属冲突 | `MS-163` 显式纳入 PG/MinIO 适配器、CAS/ACID 与 Object-Lock 语义对齐、迁移与离线恢复验证范围（按滚动规划必要时拆独立企业支线）；明确 `MS-165` 验收 `TRAIN-V01`～`V13`（13/13），`TRAIN-V14` 明确归属 v7 `MS-187` |
| **`RM-CHG-15`** | `MS-188`–`MS-196` | `GATE-01-H-R2` (问题 D + Req 7) | 原先将 `MS-189` 官网公开上线排在 `MS-192` 锁死 `prod_auth_required`、`MS-193` SBOM 与 `MS-194` 渗透之前，存在公网暴露窗 | 重排 DAG 依赖：**强制 `MS-192` + `MS-193` + `MS-194` 在受控预发环境通过后，方可进入 `MS-188` 上线审批与 `MS-189` 公开放量**（新增不变量 `INV-11` 机检锁死） |
| **`RM-CHG-16`** | `0.1`/`0.2`, `MS-013`/`019`/`020`, `MS-022`/`031`/`033`/`036`/`038`/`039` | Codex 独立复核 `R-01`/`R-02`（`e113b59`） | `QA-DESKTOP-SEC` 在 `MS-013` 引入对 `MS-038`/`039` 的隐性验收循环且漏拆分 `lanNodeBridge.cjs:43` `'unsafe-eval'`；DoD 400 行红线与 `package-lock.json` 范围冲突；`QA-DETECTION` 未标按阶段适用；`npm audit` 14 项误称独立 CVE | **闭合 `R-01`**：明确 `QA-DESKTOP-SEC` 分阶段适用（`MS-013` 验 `appProtocol.cjs:23`、`MS-019` 验 `lanNodeBridge.cjs:43`、`MS-020` 联合回归两处、`MS-038` 验 `safeStorage`、`MS-039`/`040` 验安装器，未达子项标 `NOT EXECUTED`）；**闭合 `R-02`**：对齐 `AGENTS.md` 400 行仅约束手写业务源码、在 `MS-022`/`031`/`033`/`036`/`039` 补列 `package-lock.json` 并校准 `QA-DETECTION` 与 `npm audit` 14 项受影响包告警条目术语 |
| **`RM-CHG-17`** | `MS-004`, `MS-019`, `MS-031`, `MS-033` | Codex 独立复核（`0b5a797`） | `ADR-007` 依赖树/API/标准/JWT 声明待勘误；`MS-019` 仅移除 `lanNodeBridge.cjs:43` `'unsafe-eval'` 会致 `lanNodePage.cjs:40` 普通节点初始化 `0/3` 回归；`MS-031`/`033` 范围未同步 `ADR-007` 新增领域接口/IPC/ESLint 锁；跨文档三维度状态不一致 | ① 勘误 `ADR-007` 精确 19 包树、`X509Certificate.verify()` 默认日期校验、RFC 9525、JWT `requiredClaims`/`maxTokenAge`；② 将 `electron/lanNodePage.cjs` 纳入 `MS-019` 范围并新增真实浏览器节点初始化与运行回归验收；③ 补齐 `MS-031`（`IJwtLabEngine`/`JwtLabService`/`eslint.config.*`/`src/i18n/*`）与 `MS-033`（`IX509Authority`/Electron IPC 接线/`src/i18n/*`）修改范围；④ 全仓统一总门禁、微阶段交付与技术成熟度三维度状态 |
| **`RM-CHG-18`** | `MS-013`（含战略冻结声明） | 项目负责人 `2027-01-01` 正式签收令（基于 Codex 对 `1b6854d` 的 `PASS · TESTED` 复核） | `MS-013` 实际新增 `tests/unit/ms013.security.test.ts` 超出原定 5 文件范围，且 Run `52315303324` 原始 CI 日志与本地缓存清理回执待私有受控归档闭合 | ① 书面追认 `tests/unit/ms013.security.test.ts` 为单次范围例外（保留 4 项协议安全测试 + 4 项工具/仿真引擎测试，新增覆盖 11 函数使函数覆盖率 `84.17% → 85.28%`，不构成后续扩范围先例）；② 完整原始证据私有受控归档并提交脱敏索引与 SHA-256（见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./gate-01/MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)）；③ 正式登记 `MS-013` 为 `ACCEPTED · TESTED · 1b6854d`；④ **维持战略冻结（`MS-014` 及后续未启动阶段继续冻结，不改 DAG 边与蓝图）** |

---

## 🔷 大阶段一（v3.0.0）：全景蓝图、开源调研、P0 止血、手绘科技视觉与正规桌面底座（`MS-001` ～ `MS-040`）

### 1A · 全景架构蓝图与全栈开源调研 ADR（`MS-001` ～ `MS-012`）

#### `MS-001` · `[v3.0.0]` · 固化架构蓝图、路线图与仓库智能体宪章 `[High]`
- **目标（Goal）**：在源仓库固化项目长期架构蓝图、200 微阶段总纲、智能体执行宪章与 ADR 索引，统一工程规范。
- **前置依赖（Deps）**：`NONE` ｜ **输入条件（Input）**：v2.0.0 仓库现状与项目负责人总体产品愿景。
- **交付物（Deliverables）**：`AGENTS.md`、`docs/BLUEPRINT_V3_V7.md`、`docs/ROADMAP_V3_V7_200_MICROSTAGES.md`、`docs/adr/README.md`。
- **修改范围（Scope）**：`AGENTS.md`, `docs/BLUEPRINT_V3_V7.md`, `docs/ROADMAP_V3_V7_200_MICROSTAGES.md`, `docs/adr/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 全部通过；文件结构完整且待 `GATE-01-H` 完成跨文档冲突闭合。
- **测试方法（Test）**：Markdown 相对链接检查 + 脱敏扫描 + 目录存在性验证。
- **失败条件（Fail）**：文档缺失、存在敏感信息泄漏或包含不可逆越权修改。
- **回滚方案（Rollback）**：删除或回退新增文档文件，不影响任何 v2.0.0 源码。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`ACCEPTED (DOC-ONLY · GATE-01-APPROVAL)`

#### `MS-002` · `[v3.0.0]` · 调研 Monorepo 包治理与 Electron 兼容方案（ADR-001） `[Medium]`
- **目标（Goal）**：调研 npm workspaces / pnpm / Turborepo / Nx 与 Electron Windows ASAR 兼容实践，沉淀 ADR-001。
- **前置依赖（Deps）**：`MS-001` ｜ **输入条件（Input）**：现有单仓 Vite + Electron 工程配置与七大能力包目标。
- **交付物（Deliverables）**：`docs/adr/ADR-001-monorepo-oop.md` 与 `docs/adr/README.md` 索引更新（已于 `GATE-01-H` 合并升级至 `docs/architecture/ADR/ADR-001-monorepo-oop-boundaries.md`）。
- **修改范围（Scope）**：`docs/adr/ADR-001-monorepo-oop.md`, `docs/adr/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；选型具备官方依据且明确 Electron 符号链接兼容边界。
- **测试方法（Test）**：核对官方 npm/Electron 文档引用 + 脱敏与链接扫描。
- **失败条件（Fail）**：编造不实兼容结论或引入与 Windows NSIS/ASAR 冲突的包管理方案。
- **回滚方案（Rollback）**：修订或回退 `ADR-001-monorepo-oop.md`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`ACCEPTED (DOC-ONLY · GATE-01-APPROVAL)`

#### `MS-003` · `[v3.0.0]` · 调研跨端身份认证与三态同步护栏方案（ADR-002） `[High]`
- **目标（Goal）**：调研 Google Identity Platform / Firebase Auth、Web BFF、RFC 8252 Electron Loopback PKCE 与 Keycloak 集成路径，沉淀 ADR-002。
- **前置依赖（Deps）**：`MS-001` ｜ **输入条件（Input）**：双端 Google 登录与离线优先解耦需求。
- **交付物（Deliverables）**：`docs/adr/ADR-002-identity-auth.md`（已于 `GATE-01-H` 吸收 `GATE-01-D-R2` 修订并升级至 `docs/architecture/ADR/ADR-002-identity-auth-and-sync.md`）。
- **修改范围（Scope）**：`docs/adr/ADR-002-identity-auth.md`, `docs/adr/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；清晰区分 Web 与 Electron 凭据生命周期且标注待验证项。
- **测试方法（Test）**：对照 IETF RFC 8252 / Google Identity 官方文档核校 + 脱敏扫描。
- **失败条件（Fail）**：混淆桌面端与 Web 端凭据模型或遗漏 CSRF/PKCE 约束。
- **回滚方案（Rollback）**：修订或回退 `ADR-002-identity-auth.md`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`ACCEPTED (DOC-ONLY · GATE-01-APPROVAL)`

#### `MS-004` · `[v3.0.0]` · 调研标准 X.509 与 JWT 成熟开源库（`ADR-007`） `[Medium]`
- **目标（Goal）**：对比 `@peculiar/x509` + `jose` 与 `node-forge`，验证浏览器 WebCrypto 与 Electron Node 双端兼容、包体积与许可证，沉淀 `ADR-007`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：冻结后的 `GATE-01` 架构约束与 `src/engine/pkiEngine.ts` 现状。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-007-x509-jose.md` 与索引更新。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-007-x509-jose.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确算法覆盖（ECDSA P-256、Ed25519、JWT `alg:none`/弱密钥演练）、许可证与回退方案。
- **测试方法（Test）**：核查官方包文档、许可证与 Node 24/WebCrypto 兼容性证据。
- **失败条件（Fail）**：选用已停维护或与 AGPL/MIT 许可证冲突的库，或未核实浏览器兼容。
- **回滚方案（Rollback）**：修改 ADR 文档，不触及源码。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`ACCEPTED (DOC-ONLY · 2026-12-28)`

#### `MS-005` · `[v3.0.0]` · 调研真终端、手绘原语与高密度图表组件（`ADR-008`） `[Low]`
- **目标（Goal）**：调研 `@xterm/xterm`、`roughjs`、`@tanstack/react-table`、`echarts` 的性能边界、Tree-Shaking 与 60 FPS 约束，沉淀 `ADR-008`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：手绘科技视觉基调与高密度遥测表格/终端需求。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-008-ui-terminal-stack.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-008-ui-terminal-stack.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 React 18.3/Vite 6 兼容性与 Canvas/SVG 性能预算。
- **测试方法（Test）**：核验各库官方版本、peerDependencies 与许可证。
- **失败条件（Fail）**：存在 React 18.3 不兼容风险未标 `UNVERIFIED` 或引入超重型单体依赖。
- **回滚方案（Rollback）**：更新 `ADR-008` 选型结论。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-006` · `[v3.0.0]` · 调研云端权威控制面参考技术栈（`ADR-009`） `[Medium]`
- **目标（Goal）**：结合 `GATE-01-D-R2` 结论，调研 NestJS + Fastify + Socket.IO + `IRealtimeBroker` + Yjs + Zod + Pino + OpenTelemetry，沉淀 `ADR-009`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：`GATE-01-D-R2` 权威状态、跨实例恢复与成本边界。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-009-cloud-control-plane-stack.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-009-cloud-control-plane-stack.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 `IRealtimeBroker` 延迟引入 Redis Streams、`skipMiddlewares: false` 与 3 级房间写入分类。
- **测试方法（Test）**：核验 NestJS 11 / Socket.IO 官方文档与 `GATE-01-D-R2` 零冲突。
- **失败条件（Fail）**：仍把 Redis Streams Adapter 描述为业务持久化权威源或未对齐 R2 约束。
- **回滚方案（Rollback）**：修正 `ADR-009`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-007` · `[v3.0.0]` · 调研真实容器靶场生态与安全隔离基线（`ADR-010`） `[High]`
- **目标（Goal）**：承接 `GATE-01-C-R3` 与 `ADR-003`/`ADR-004`，调研 Containerlab + FRR + Suricata 7 + Zeek + Samba4 AD + OWASP Juice Shop + OpenCanary + Packer 黄金镜像细化方案，沉淀 `ADR-010`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：`GATE-01-C-R3` 全套隔离与统一十身份 IAM 要求。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-010-live-range-oss-stack.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-010-live-range-oss-stack.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；零出现“物理隔离”误称，明确 v5 单 VM 信任边界与 v6 双 VM 路线，Kata/Firecracker 标 `UNVERIFIED`。
- **测试方法（Test）**：对照 `GATE-01-C-R3` 逐条交叉核验 + 术语扫描。
- **失败条件（Fail）**：出现 Cloud NAT/VM SA/物理隔离等已被否决方案。
- **回滚方案（Rollback）**：修正 `ADR-010`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-008` · `[v3.0.0]` · 调研蓝紫队检测工程与 ATT&CK 工具链（`ADR-011`） `[Medium]`
- **目标（Goal）**：承接 `GATE-01-E` 与 `ADR-006`，调研 Suricata 7（`--enable-profiling`）、Zeek、`pySigma`/`sigma-cli`、YARA-X（`yr`）、`attack-stix-data` 与 SARIF 2.1.0，沉淀 `ADR-011`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：`GATE-01-E` 4 引擎输入域与统计基准规范。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-011-detection-toolchain.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-011-detection-toolchain.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；严格区分 4 引擎输入域，正确引用 `yr compile`/`yr fmt --check`/`yr scan` 与 `sigma check`/`sigma convert`。
- **测试方法（Test）**：核对 Suricata/SigmaHQ/YARA-X/MITRE 官方文档。
- **失败条件（Fail）**：编造 CLI 命令（如 `yr check`）或混淆 Sigma 日志域与 PCAP 域。
- **回滚方案（Rollback）**：修正 `ADR-011`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-009` · `[v3.0.0]` · 调研 GCP 托管、IaC 与成本治理选型（`ADR-012`） `[High]`
- **目标（Goal）**：承接 `GATE-01-D-R2`、`GATE-01-G` 与 `ADR-005`，调研 OpenTofu/Terraform `hashicorp/google` 模块落点、双命名 Firestore 计费、Active WS 计费与硬配额自动清理，沉淀 `ADR-012`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `GATE-01-G-BUDGET`, `MS-001` ｜ **输入条件（Input）**：`GATE-01-G` HK\$1,000 基线预算模型与成本停止条件。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-012-gcp-iac-budget-guardrails.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-012-gcp-iac-budget-guardrails.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 Budget 告警非硬上限、双命名数据库无免费层、未核实赠金不作保底资金。
- **测试方法（Test）**：与 `GATE-01-G` 预算表交叉校验数字一致性。
- **失败条件（Fail）**：宣称空闲零成本或将未核实赠金计入保证预算。
- **回滚方案（Rollback）**：修正 `ADR-012`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-010` · `[v3.0.0]` · 调研正规多平台桌面安装器与权限中心方案（`ADR-013`） `[Medium]`
- **目标（Goal）**：调研 `electron-builder`（NSIS/DMG/`.deb`）、`electron-updater`、`safeStorage` 与代码签名流水线，沉淀 `ADR-013`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：`GATE-01-A` 发现的未签名构建与 `electron-builder` 缺失问题。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-013-desktop-packaging-signing.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-013-desktop-packaging-signing.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 `SHA-256` 清单校验、签名证书未采购前的降级提示与最小权限沙盒边界。
- **测试方法（Test）**：核验 Electron 与 `electron-builder` 官方文档。
- **失败条件（Fail）**：未区分未签名测试包与正式 Authenticode 签名包的安全差异。
- **回滚方案（Rollback）**：修正 `ADR-013`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-011` · `[v3.0.0]` · 调研旗舰商业产品官网框架（`ADR-014`） `[Low]`
- **目标（Goal）**：调研 Astro 5 + `@astrojs/starlight` + React Islands 与 Next.js 对比，确立官网性能与 SEO 基线，沉淀 `ADR-014`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-001` ｜ **输入条件（Input）**：v7.0 旗舰官网与多产品扩展需求。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-014-official-website-stack.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-014-official-website-stack.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确复用 `sketch-ui-kit` 与 `net-core` 的静态/岛屿边界。
- **测试方法（Test）**：核对 Astro 5 / Starlight 官方特性与部署模式。
- **失败条件（Fail）**：未说明静态资源托管与动态表单后端的隔离方式。
- **回滚方案（Rollback）**：修正 `ADR-014`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-012` · `[v3.0.0]` · 制定手绘科技漫绘战术蓝图设计规范书 `[Low]`
- **目标（Goal）**：定义暗夜蓝图黑板/复古工程稿纸色彩令牌、线稿规范、Gemini 生图 Prompt 模板（`gemini-nano-banana-3`, `1K`）与三端复用契约。
- **前置依赖（Deps）**：`GATE-01-APPROVAL`, `MS-005` ｜ **输入条件（Input）**：彻底替换红狐/猫头鹰且保留手绘/漫绘基因的视觉方向。
- **交付物（Deliverables）**：`docs/DESIGN_SYSTEM_SKETCH_TECH.md`。
- **修改范围（Scope）**：`docs/DESIGN_SYSTEM_SKETCH_TECH.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；显式禁用 `gemini-3-pro-image`，覆盖 EN/ZH 排版字宽适配。
- **测试方法（Test）**：核查 WCAG 对比度基线与生图合规条款。
- **失败条件（Fail）**：保留红狐/猫头鹰设定或违背 `image-gen-policy`。
- **回滚方案（Rollback）**：修订设计规范文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 1B · P0 漏洞清零、供应链止血、OOP 核心真接线与去环去单例（`MS-013` ～ `MS-020`）

#### `MS-013` · `[v3.0.0]` · 刷新供应链基线、清理本机未跟踪缓存、升级高危依赖并收紧主应用 Electron CSP `[P0-Critical]`
- **目标（Goal）**：基于 `package-lock.json` 真实锁定基线（`electron@34.5.8`、`vite@6.4.6`、`vitest@2.1.9`、`typescript@5.9.3`）实时复扫 `npm audit`，升级修复 High/Critical 供应链告警（`electron`、`vitest`/`@vitest/coverage-v8`/`tinypool` 等）；清理本机工作目录未跟踪的 `Microsoft/Windows/PowerShell/ModuleAnalysisCache` 残留并加固 `.gitignore`；移除主应用协议层 **`electron/appProtocol.cjs:23`** CSP 中的 `'unsafe-eval'`（注：`electron/lanNodeBridge.cjs:43` 的 CSP 收紧归属 `MS-019`，两处联合回归归属 `MS-020`）；同步 `SECURITY.md`。
- **前置依赖（Deps）**：`GATE-01-APPROVAL` ｜ **输入条件（Input）**：`GATE-01-H-R2` 校准后的 `package-lock.json` 审计基线（`npm audit` 共 14 项受影响包告警条目：4 Critical / 4 High / 6 Moderate，非 14 个独立 CVE）、`R-01`/`R-02` 闭合完成与 CSP 审计证据。
- **交付物（Deliverables）**：加固的 `.gitignore`、升级后的 `package.json`/`package-lock.json`、收紧的 `electron/appProtocol.cjs`、更新后的 `SECURITY.md` 与实时 `npm audit` 对比报告。
- **修改范围（Scope）**：`.gitignore`, `package.json`, `package-lock.json`, `electron/appProtocol.cjs`, `SECURITY.md`, `tests/unit/ms013.security.test.ts`（**2027-01-01 项目负责人书面追认的单次范围例外**：保留 4 项协议/CSP/目录安全测试 + 4 项 `NodeCryptoToolkit`/`DiscreteSimEngine` 回归测试，新增覆盖 11 函数使函数覆盖率 `84.17% → 85.28%`；不构成后续微阶段自动扩大修改范围的授权；另清理本机未跟踪 `Microsoft/` 残留）。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 本阶段适用项全绿（`npm audit` High/Critical 受影响包告警降为 0 或明确记录上游无补丁的 dev-only 例外；`electron/appProtocol.cjs:23` 不含 `'unsafe-eval'` 且应用启动 0 CSP 报错；`MS-019` LAN Bridge CSP、`MS-038` `safeStorage`、`MS-039`/`040` 安装器验证在报告中显式标记 `NOT EXECUTED`）。
- **测试方法（Test）**：`npm audit` + `npm run check` + `npm run build` + Electron 启动控制台 0 CSP 违规校验。
- **失败条件（Fail）**：生产/Electron 仍留存 High/Critical 高危包告警、`appProtocol.cjs` 移除 `'unsafe-eval'` 后渲染白屏、或未按真实锁文件基线复验。
- **回滚方案（Rollback）**：`git revert <commit>` 恢复锁文件与 CSP，逐项定位升级兼容性后再重提。
- **i18n 核查**：`N/A (无新增展示 UI 文案；SECURITY.md 同步双语安全边界说明)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`ACCEPTED · TESTED · 1b6854d`（详见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./gate-01/MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)；`MS-014` 及后续未启动微阶段保持战略冻结 Hard Stop）

#### `MS-014` · `[v3.0.0]` · 修复 PvP 竞技场 5/5 失效预设 ID 并锁定全量引用单测 `[P0-Critical]`
- **目标（Goal）**：修复 `PvpArenaWorkspace.tsx` 全部 5 处不匹配的 `ARENA_PRESET_IDS`，并用自动化单元测试锁死所有工作台预设 ID 真实存在。
- **前置依赖（Deps）**：`MS-013` ｜ **输入条件（Input）**：`GATE-01-A` `PvpArenaWorkspace.tsx:20-26` 失配实证。
- **交付物（Deliverables）**：修复后的 `PvpArenaWorkspace.tsx` + 新增全工作台预设引用完整性单测。
- **修改范围（Scope）**：`src/workspaces/pvp-arena/PvpArenaWorkspace.tsx`, `tests/unit/presets.integrity.test.ts`。
- **验收标准（Acceptance）**：`QA-CORE-OOP`（含 RTL 集成验证）通过；所有 5 个竞技场预设可真实加载，0 个悬空预设 ID。
- **测试方法（Test）**：`npm run check` + 新增 `presets.integrity.test.ts` 断言遍历全部工作台常量。
- **失败条件（Fail）**：任一预设点击后回退默认空白场景或单测未覆盖跨工作台引用。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (检查新增/修正预设标题与描述在 en-US 0 中文残留 + zh-CN 完整)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-015` · `[v3.0.0]` · 废除静态 Capsule 密钥泄漏与升级盲测归档 v2 `[P0-Critical]`
- **目标（Goal）**：删除 `sealedChallenge.ts` 的确定性密钥派生 `deriveCapsuleKey` 与明文泄漏 `blackBoxCapsule`，升级至 `version: 2` 严格主密钥归档 + 服务端内存盲测，并诚实重写 UI 安全说明。
- **前置依赖（Deps）**：`MS-013` ｜ **输入条件（Input）**：`GATE-01-A` 发现的 `sealedChallenge.ts:106-108,179-184` 确定性密钥泄漏。
- **交付物（Deliverables）**：`sealedChallenge.ts` v2、`sealedVaultRuntime.ts` 实例重构、诚实文案的 `SealedChallengePanel.tsx` 与双语键、负向单测。
- **修改范围（Scope）**：`src/engine/arena/sealedChallenge.ts`, `src/engine/arena/sealedVaultRuntime.ts`, `src/components/modals/SealedChallengePanel.tsx`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` + `QA-UI-BILINGUAL` 通过；`deriveCapsuleKey` 全仓 0 残留；缺失主密钥必报错拒收（绝不降级放行明文）；UI 诚实区分离线本地胶囊与云端真盲测边界。
- **测试方法（Test）**：`npm run check` + 新增无密钥解包拒绝单测 + `en-US` 0 CJK 扫描。
- **失败条件（Fail）**：离线 JSON 仍可无密钥推导明文拓扑/Flag，或 UI 仍虚标“客户端不可破解”。
- **回滚方案（Rollback）**：`git revert <commit>`（保留 v1 显式拒绝并提示升级的安全错误码）。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH 诚实重写盲测面板文案)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-016` · `[v3.0.0]` · 新增权威 `pentest_op` Intent 并解除远程客户端渗透锁定 `[P0-Critical]`
- **目标（Goal）**：在竞技场 Intent 引擎新增权威 `pentest_op`，解除 `ProPentestSection.tsx` 对远程客户端的写死禁用锁，确保所有渗透动作产生真实 `SimPacket` 并由服务端权威裁决 `room.flagCaptured`。
- **前置依赖（Deps）**：`MS-014`, `MS-015` ｜ **输入条件（Input）**：`GATE-01-A` 发现的 `ProPentestSection.tsx:45-56` 远程锁定缺陷。
- **交付物（Deliverables）**：`types.ts`、`permissions.ts`、`arenaIntentExecutor.ts`、`ProPentestSection.tsx` 更新与远程渗透权限单测。
- **修改范围（Scope）**：`src/engine/arena/types.ts`, `src/engine/arena/permissions.ts`, `src/engine/arena/arenaIntentExecutor.ts`, `src/workspaces/pvp-arena/ProPentestSection.tsx`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` + `QA-UI-BILINGUAL` 通过；远程红队客户端可执行合法渗透动作并受服务端 ACL/速率/权限校验，蓝队不可越权发送红队 `pentest_op`。
- **测试方法（Test）**：`npm run check` + 双向阵营 Intent 越权拒绝与抓包事件单测。
- **失败条件（Fail）**：客户端仍可在本地篡改 `flagCaptured` 或远程客户端按钮仍锁死。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (新增渗透 Intent 状态与拒绝提示双语键)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-017` · `[v3.0.0]` · 接入 `ArenaMatchSession` 彻底根除房主透视作弊 `[P0-Critical]`
- **目标（Goal）**：将 `src/core/arena/ArenaMatchSession.ts` 正式接入 `useLanArena.ts` 与 `PvpArenaWorkspace.tsx`，强制房主参战也仅接收所属阵营的双世界脱敏投影，彻底消灭房主透视。
- **前置依赖（Deps）**：`MS-016` ｜ **输入条件（Input）**：`GATE-01-A` 发现的 `ArenaMatchSession` 0 调用者与 `useLanArena.ts` 房主全视野泄漏。
- **交付物（Deliverables）**：接线后的 `ArenaMatchSession.ts`、`useLanArena.ts`、`PvpArenaWorkspace.tsx` 与房主视角零泄漏断言单测。
- **修改范围（Scope）**：`src/core/arena/ArenaMatchSession.ts`, `src/hooks/useLanArena.ts`, `src/workspaces/pvp-arena/PvpArenaWorkspace.tsx`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP`（含集成测试）通过；房主扮演红/蓝任一方时，其渲染状态对象中 0 存在敌方隐藏规则/蜜罐/未探测节点字段。
- **测试方法（Test）**：`npm run check` + 序列化房主态 JSON 断言不包含敌方秘密字段。
- **失败条件（Fail）**：房主态仍持有完整未脱敏世界树或裁判/玩家角色混淆。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯状态投影与视角隔离重构，无新增展示文案)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-018` · `[v3.0.0]` · 运行时状态唯一归属重构、OOP 聚合根真接线与去环去单例（内分 `18a/18b/18c`） `[P0-Critical]`
- **目标（Goal）**：保留编号 `MS-018` 并在内部拆分为 3 个可独立验证子任务落实运行时状态唯一归属：① **`18a`** 优先打破 `src/engine/` 唯一真实 ESM 运行时值循环（`auditReport.ts <-> missions.ts`）、切断 `src/engine/` 经 `src/i18n` 对 React/`useUiStore` 反向依赖、剥离 `window`/`localStorage` 泄漏并整理其余 6 组类型环；② **`18b`** 消灭 11 个模块级可变单例并明确领域运行时 / Zustand UI / Platform Adapter / i18n 四界；③ **`18c`** 将 `NetworkWorld` 与 `ComputeClusterRuntime` 正式接入 `net-sim`/`compute-grid` 并补齐多实例并行隔离与 `dispose()` 单测。
- **前置依赖（Deps）**：`MS-017` ｜ **输入条件（Input）**：`GATE-01-H-R2` 校准后的 1 组运行时值循环 + 6 组类型环 + 11 单例与跨层耦合清单。
- **交付物（Deliverables）**：生产接线的 `NetworkWorld.ts`/`ComputeClusterRuntime.ts`、无运行时环/无单例的 `src/engine/*`、扩展后的 `eslint.config` 反向依赖锁与多实例并发隔离单测。
- **修改范围（Scope）**：`src/core/network/*`, `src/core/compute/*`, `src/engine/*`, `src/i18n/*`, `src/workspaces/net-sim/*`, `src/workspaces/compute-grid/*`, `eslint.config.*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；运行时值循环 = 0 且静态 SCC = 0；`src/engine/` 与 `src/core/` 0 导入 `react`/`zustand`/`window`/`localStorage`；两个并行 `NetworkWorld` 实例互不污染状态且 `dispose()` 干净回收。
- **测试方法（Test）**：`npm run check` + 运行时/静态双模式 Tarjan SCC 扫描脚本（均为 0）+ 并行双实例状态隔离单测。
- **失败条件（Fail）**：仍存任意运行时循环依赖、模块级可变缓存串态、组件越权直改共享拓扑态或引擎反向导入 UI/浏览器全局对象。
- **回滚方案（Rollback）**：严格按 `18a → 18b → 18c` 分步独立提交与验证，故障时按子提交精准 `git revert`。
- **i18n 核查**：`N/A (将引擎硬编码展示文本改为纯错误码，UI 层维持既有 EN/ZH 映射，复核双语单测 0 回归)` ｜ **人工审批**：`YES (Hard Stop + Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-019` · `[v3.0.0]` · 升级局域网联机为真实 X.509 HTTPS 优先、收紧 LAN Bridge CSP（含节点无 eval 兼容）与安全 Cookie 认证 `[High]`
- **目标（Goal）**：新增 `electron/lanTlsCert.cjs` 生成合规自签名 ECDSA P-256 X.509 证书与指纹展示，将 `lanArenaServer.cjs` 与 `lanNodeBridge.cjs` 升级为 HTTPS 优先 + `#t=` Fragment + `POST /api/arena/auth` 交换 `HttpOnly; Secure; SameSite=Strict` Cookie；同步收紧 **`electron/lanNodeBridge.cjs:43` 的 `BRIDGE_SEC_HEADERS` CSP（移除 `'unsafe-eval'`）**，并**同步改造 `electron/lanNodePage.cjs:40` 移除 Worker 对 `new Function()` 动态编译的依赖**（经独立 Chromium 156 离线实测，仅移除 `'unsafe-eval'` 而不改 `lanNodePage.cjs` 会导致普通 LAN 节点初始化成功率由 `3/3` 跌至 `0/3`）。
- **前置依赖（Deps）**：`MS-004`, `MS-013` ｜ **输入条件（Input）**：ADR-007 证书选型、`R-01` 双处 CSP 责任拆分、Codex `0b5a797` 实测 LAN 节点初始化回归风险登记与 Electron 主进程安全基线。
- **交付物（Deliverables）**：`electron/lanTlsCert.cjs`、升级并收紧 CSP 后的 `lanArenaServer.cjs`/`lanNodeBridge.cjs`、无 `unsafe-eval` 合规改造后的 `electron/lanNodePage.cjs`、证书指纹校验弹窗文案、单测与真实浏览器 LAN 节点回归测试。
- **修改范围（Scope）**：`electron/lanTlsCert.cjs`, `electron/lanArenaServer.cjs`, `electron/lanNodeBridge.cjs`, `electron/lanNodePage.cjs`, `src/components/modals/*`, `src/i18n/*`, `tests/unit/*`, `tests/e2e/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 本阶段适用项全绿；Token 绝不出没在 URL Query 或服务端日志中；Cookie 含 `HttpOnly; Secure; SameSite=Strict`；`electron/lanNodeBridge.cjs` CSP 不含 `'unsafe-eval'`；**真实浏览器（Chromium）下普通 LAN 节点初始化与标准节点脚本执行 100% 通过无 CSP 违规**；证书指纹可在双端目视核对（`safeStorage` 与安装器验证标 `NOT EXECUTED`）。
- **测试方法（Test）**：`npm run check` + 本地 HTTPS 握手/Cookie 属性/`lanNodeBridge.cjs` CSP 响应头/防 URL Query 泄漏集成单测 + **真实 Chromium 浏览器下 LAN 节点初始化与运行回归测试**。
- **失败条件（Fail）**：Token 仍经 `?token=` 传输、Cookie 缺 `HttpOnly`/`SameSite=Strict`、`lanNodeBridge.cjs` 仍残留 `'unsafe-eval'`、真实浏览器下普通 LAN 节点初始化或运行失败，或自签证书格式不合法。
- **回滚方案（Rollback）**：`git revert <commit>`（保留清晰安全告警提示）。
- **i18n 核查**：`YES (HTTPS 证书指纹核验与安全提示 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-020` · `[v3.0.0]` · 批次 1B P0 安全、双处 CSP 联合回归与 OOP 架构验收门禁 `[High]`
- **目标（Goal）**：编写 `tests/unit/m3.p0.security.test.ts` 全量锁定 1B 全部 P0 修复、双世界防透视、0 循环依赖、多实例隔离、LAN HTTPS 与**两处 Electron CSP（`electron/appProtocol.cjs:23` 与 `electron/lanNodeBridge.cjs:43` 均 0 `'unsafe-eval'`）联合回归**。
- **前置依赖（Deps）**：`MS-014`, `MS-015`, `MS-016`, `MS-017`, `MS-018`, `MS-019` ｜ **输入条件（Input）**：1B 全部代码变更合入。
- **交付物（Deliverables）**：`tests/unit/m3.p0.security.test.ts` 与阶段实跑验收证据。
- **修改范围（Scope）**：`tests/unit/m3.p0.security.test.ts`。
- **验收标准（Acceptance）**：`QA-RELEASE-GATE`（除 `MS-038` `safeStorage` 与 `MS-039`/`040` 安装器打包外全跑，未达项显式标 `NOT EXECUTED`）；`electron/` 全目录 0 `'unsafe-eval'`；`npm run check`、`npm run test:coverage`、`npm run build` 100% 绿灯。
- **测试方法（Test）**：全量运行 `npm run lint`、`npm run typecheck`、`npm run test:coverage`、`npm run build`、`npm audit`。
- **失败条件（Fail）**：任一 P0 负向断言失败、覆盖率下降或引入新静态告警。
- **回滚方案（Rollback）**：禁止推进 1D 真实化重构，定位并修复失败项后重跑。
- **i18n 核查**：`YES (全量运行 i18n 一致性与 0 中文残留检查)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Gate)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 1C · 视觉重塑：彻底替换红狐/猫头鹰，落地手绘科技漫绘风（`MS-021` ～ `MS-028`）

#### `MS-021` · `[v3.0.0]` · 重构手绘科技双主题设计令牌与高密度排版体系 `[Low]`
- **目标（Goal）**：重构 `tokens.css`/`primitives.css`/`layout.css`，落地高密度「暗夜蓝图黑板」与「复古工程手绘稿纸」双主题及等宽遥测字体层级。
- **前置依赖（Deps）**：`MS-012` ｜ **输入条件（Input）**：`docs/DESIGN_SYSTEM_SKETCH_TECH.md`。
- **交付物（Deliverables）**：重构后的 `src/styles/tokens.css`、`primitives.css`、`layout.css`。
- **修改范围（Scope）**：`src/styles/tokens.css`, `src/styles/primitives.css`, `src/styles/layout.css`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；亮/暗双主题文本对比度满足 WCAG AA，无旧童话高饱和色残留。
- **测试方法（Test）**：`npm run check` + `npm run build` + 双主题渲染目检。
- **失败条件（Fail）**：暗色主题字色不可读、布局错位或破坏高分屏 DPI 适配。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯 CSS 视觉令牌，验证 EN 长词不溢出容器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-022` · `[v3.0.0]` · 集成 `roughjs` 封装轻量化手绘科技矢量原语 `[Low]`
- **目标（Goal）**：基于成熟 `roughjs` 封装工程图纸折角、微手绘分割线与战术框选边框组件，确保 60 FPS 无重绘抖动。
- **前置依赖（Deps）**：`MS-005`, `MS-021` ｜ **输入条件（Input）**：ADR-008 与手绘科技令牌。
- **交付物（Deliverables）**：`src/components/sketch/*` 矢量原语组件与固定种子防闪烁单测。
- **修改范围（Scope）**：`package.json`, `package-lock.json`, `src/components/sketch/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；组件采用确定性 `seed` 避免重渲染随机抖动，`React.memo` 隔离高频动画。
- **测试方法（Test）**：`npm run check` + RTL 渲染快照稳定断言。
- **失败条件（Fail）**：每次重渲染手绘线随机跳动或引入明显帧率掉帧。
- **回滚方案（Rollback）**：`git revert <commit>` 回退纯 CSS 蓝图边框。
- **i18n 核查**：`N/A (纯图形装饰原语无硬编码文本)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-023` · `[v3.0.0]` · 生成并验收手绘科技漫绘主视觉横幅（替换旧童话横幅） `[Low]`
- **目标（Goal）**：使用官方 Gemini `gemini-nano-banana-3`（`1K`）生成全新 16:9 手绘科技漫绘战术蓝图横幅，替换原童话风 `comic_banner.png`。
- **前置依赖（Deps）**：`MS-012` ｜ **输入条件（Input）**：`DESIGN_SYSTEM_SKETCH_TECH.md` 生图模板与 `image-gen-policy`。
- **交付物（Deliverables）**：`public/assets/tactical_blueprint_banner.png`（删除或归档旧 `comic_banner.png`）。
- **修改范围（Scope）**：`public/assets/*`, 引用横幅的组件路径。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；严守禁用 `gemini-3-pro-image`；经实际图像审阅无畸形文字/乱码/童话动物元素。
- **测试方法（Test）**：`read_file` 逐帧目检图片 + `npm run build` 确认资源打包无 404。
- **失败条件（Fail）**：图像含乱码文字、违背生图模型政策或留存旧横幅。
- **回滚方案（Rollback）**：重新生成或恢复占位蓝图 SVG。
- **i18n 核查**：`YES (图像内不含硬编码单语长句，保证 EN/ZH 通用)` ｜ **人工审批**：`YES (Hard Stop + Visual Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-024` · `[v3.0.0]` · 生成红/蓝手绘科技战术徽记，彻底下线红狐/蓝猫头鹰 `[Low]`
- **目标（Goal）**：使用 `gemini-nano-banana-3`（`1K`）生成红方攻击组（Red Ops）与蓝方防御组（Blue SOC）手绘科技战术徽记，彻底替换原卡通红狐狸与蓝猫头鹰资产。
- **前置依赖（Deps）**：`MS-012` ｜ **输入条件（Input）**：作者“彻底替换红狐/猫头鹰、保持手绘漫画质感”要求。
- **交付物（Deliverables）**：`public/assets/red_ops_crest.png`、`public/assets/blue_soc_crest.png`，移除旧红狐/猫头鹰图片资产。
- **修改范围（Scope）**：`public/assets/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；图像清晰度、透明/底色契合双主题且 0 红狐/猫头鹰图片残留。
- **测试方法（Test）**：`read_file` 目检 + 全仓扫描旧资源文件名引用为 0。
- **失败条件（Fail）**：留存卡通动物形象或图片边缘锯齿严重。
- **回滚方案（Rollback）**：重绘或退回纯矢量手绘徽记 SVG。
- **i18n 核查**：`YES (徽记不含单语文字，适配 EN/ZH)` ｜ **人工审批**：`YES (Hard Stop + Visual Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-025` · `[v3.0.0]` · 重绘第一批 7 枚核心网络与攻防设备手绘科技等距线稿 `[Low]`
- **目标（Goal）**：使用 `gemini-nano-banana-3`（`1K`）重绘 `red_attacker`、`blue_firewall`、`router`、`switch`、`server`、`vpn_gateway`、`pc` 7 枚专业等距手绘科技线稿。
- **前置依赖（Deps）**：`MS-012` ｜ **输入条件（Input）**：统一等距视角、墨线粗细与配色规范。
- **交付物（Deliverables）**：`public/assets/devices/` 下 7 枚重绘图标及视觉验收记录。
- **修改范围（Scope）**：`public/assets/*`, `src/config/deviceCatalog.ts`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；7 枚图标风格、视角与画幅比例高度统一，缩放至画布小尺寸仍可一眼辨识设备类型。
- **测试方法（Test）**：逐张目检 + 画布小尺寸缩略渲染核查。
- **失败条件（Fail）**：风格割裂、存在拟人动物特征或小尺寸糊成一团。
- **回滚方案（Rollback）**：单枚重新生成替换。
- **i18n 核查**：`N/A (纯图形资产无文字)` ｜ **人工审批**：`YES (Hard Stop + Visual Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-026` · `[v3.0.0]` · 重绘第二批 6 枚云原生与无线/IoT 设备手绘科技线稿 `[Low]`
- **目标（Goal）**：重绘 `load_balancer`、`cdn_edge`、`dns_root`、`wifi_ap`、`cellular_5g`、`iot_hub` 6 枚设备线稿，并补齐 `deviceCatalog.ts` 一致性单测。
- **前置依赖（Deps）**：`MS-025` ｜ **输入条件（Input）**：第一批 7 枚已验收风格锚点。
- **交付物（Deliverables）**：6 枚设备线稿资产、`deviceCatalog.ts` 更新与资产文件存在性单测。
- **修改范围（Scope）**：`public/assets/*`, `src/config/deviceCatalog.ts`, `tests/unit/assets.catalog.test.ts`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；13 枚全设备视觉统一，单测验证 `deviceCatalog` 所有路径 100% 指向真实存在文件。
- **测试方法（Test）**：目检 + `npm run check` + 资产完整性单测。
- **失败条件（Fail）**：存在悬空路径或风格与第一批不一致。
- **回滚方案（Rollback）**：单枚替换或 `git revert`。
- **i18n 核查**：`YES (复核 deviceCatalog 设备名称在 en-US/zh-CN 均准确专业)` ｜ **人工审批**：`YES (Hard Stop + Visual Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-027` · `[v3.0.0]` · 全界面去童话化与专业攻防术语彻底双语升级 `[Medium]`
- **目标（Goal）**：改造 `CanvasNodeLayer`、`TopBar`、`ArenaMatchHud`、`HubWorkspace`、`WelcomeModal` 与全套 `src/i18n/*`，彻底清除红狐/猫头鹰称谓与幼稚 Emoji，升级为专业攻防术语与矢量微型角标。
- **前置依赖（Deps）**：`MS-014`, `MS-015`, `MS-021`, `MS-022`, `MS-023`, `MS-024`, `MS-026` ｜ **输入条件（Input）**：全部新视觉令牌与资产就绪。
- **交付物（Deliverables）**：升级后的 5 个核心界面组件与全量重构的 `en-US.ts`/`zh-CN.ts`/`scenarioLabels.ts`/`detectLocale.ts`。
- **修改范围（Scope）**：`src/components/*`, `src/workspaces/hub/*`, `src/workspaces/pvp-arena/*`, `src/i18n/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；全仓正则扫描 0 红狐/猫头鹰旧词；`en-US` 0 中文残留；`zh-CN` 兼顾极客可读性；单文件 ≤400 行。
- **测试方法（Test）**：`npm run check` + i18n 键对称性与 `en-US` CJK 零残留扫描脚本。
- **失败条件（Fail）**：英文界面残留任一中文字符、留存旧动物称谓或组件超过 400 行红线。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (核心双语改造阶段：全量 Pure EN 0 CJK + Geek-ZH 验证)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-028` · `[v3.0.0]` · 批次 1C 视觉与双语回归验收（Playwright 亮/暗全屏截屏） `[Medium]`
- **目标（Goal）**：更新 RTL 组件与 i18n 单测，通过 Playwright 抓取亮/暗双主题 × EN/ZH 双语 × 5 大工作台实机截图并逐屏验收。
- **前置依赖（Deps）**：`MS-027` ｜ **输入条件（Input）**：1C 全部视觉与双语改造合入。
- **交付物（Deliverables）**：更新后的组件测试与 Playwright 视觉回归脚本及截图验收记录。
- **修改范围（Scope）**：`tests/component/*`, `tests/e2e/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 全绿；5 大工作台在亮/暗与 EN/ZH 切换下无文字裁切、无重叠、无 404 资源。
- **测试方法（Test）**：`npm run check` + Playwright 自动化截屏 + 人工逐屏目检。
- **失败条件（Fail）**：任一工作台文字溢出、暗色不可读或控制台报资源加载失败。
- **回滚方案（Rollback）**：定位具体 CSS/组件缺陷修复后重拍复验。
- **i18n 核查**：`YES (EN/ZH 双语界面实机截屏验证)` ｜ **人工审批**：`YES (Hard Stop + Visual Gate)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 1D · 攻防内核真实化重构与成熟密码学库接入（`MS-029` ～ `MS-035`）

#### `MS-029` · `[v3.0.0]` · 构建 `HostSecurityModel` 建模真实 CVE、口令策略与红队凭证库 `[High]`
- **目标（Goal）**：建立 `src/core/security/HostSecurityModel.ts`，为宿主节点建模显式 CVE 清单（含修补态）、账户口令/SSH 公钥/锁定阈值/MFA 与红队 Credential Loot，且 100% 兼容旧拓扑存档。
- **前置依赖（Deps）**：`MS-018`, `MS-020` ｜ **输入条件（Input）**：无环无单例的 `src/core/` 领域基线。
- **交付物（Deliverables）**：`src/core/security/HostSecurityModel.ts`、Zod Schema 兼容迁移与领域单测。
- **修改范围（Scope）**：`src/core/security/HostSecurityModel.ts`, `src/engine/types.ts`, `src/engine/saveSchema.ts`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；旧 v2 存档加载自动补齐默认安全模型零崩溃，0 `any`。
- **测试方法（Test）**：`npm run check` + 旧存档向后兼容与锁定阈值状态机单测。
- **失败条件（Fail）**：破坏既有存档加载或引入全局可变状态。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯领域模型，状态码映射至既有/新增 i18n 键在 UI 接线处校验)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-030` · `[v3.0.0]` · 重构渗透评估引擎，彻底废除失真攻防规则 `[High]`
- **目标（Goal）**：重构 `exploitEvaluator.ts`/`pentestEngine.ts`/`pentestPolicy.ts`，严格基于真实 CVE、修补态、开放服务端口（22/445/3389/80/443）与凭证链路评估利用，根除“开 HTTPS 修目录穿越”等失真逻辑。
- **前置依赖（Deps）**：`MS-029` ｜ **输入条件（Input）**：`HostSecurityModel` 领域契约。
- **交付物（Deliverables）**：重构后的 3 个渗透模块 + 真实攻防因果矩阵单测。
- **修改范围（Scope）**：`src/engine/pentest/exploitEvaluator.ts`, `src/engine/pentest/pentestEngine.ts`, `src/engine/pentest/pentestPolicy.ts`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；HTTPS 不再虚假修复路径穿越；关闭漏洞/修补补丁可真实阻断利用；横向移动需真实凭证或目标漏洞。
- **测试方法（Test）**：`npm run check` + 攻防因果正负向单元测试全绿。
- **失败条件（Fail）**：仍存“任意端口开即必成”或凭空成功利用的玩具逻辑。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (渗透失败/修补阻断精确原因提示 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-031` · `[v3.0.0]` · 升级 SSH 鉴权、接入 `jose` 真 JWT（双通道隔离）与 CSPRNG 会话模拟 `[High]`
- **目标（Goal）**：依据 `ADR-007` 构建 `IJwtLabEngine` 与 `JwtLabService` 并改造 `terminalNetCommands.ts` 与 `httpServiceHandler.ts`：实现 SSH 22 端口+口令/私钥鉴权；引入成熟 `jose` 库重构 JWT 签发与验签（默认安全通道强制 `algorithms`、`issuer`、`audience`、`requiredClaims`、`maxTokenAge`、`clockTolerance`；显式靶机缺陷通道隔离 `alg:none`/密钥混淆/弱密钥演练并用 ESLint 锁死禁被认证模块导入）；采用 CSPRNG 128-bit Session Token 与结构化 SQL 注入模拟表。
- **前置依赖（Deps）**：`MS-004`, `MS-029` ｜ **输入条件（Input）**：ADR-007 选定 `jose` + `HostSecurityModel`。
- **交付物（Deliverables）**：`src/core/crypto/IJwtLabEngine.ts`、`src/core/crypto/JwtLabService.ts`、ESLint 隔离锁规则、改造后的终端与 HTTP 服务模块、`jose` 集成、EN/ZH 诊断键与边界单测。
- **修改范围（Scope）**：`package.json`, `package-lock.json`, `src/core/crypto/IJwtLabEngine.ts`, `src/core/crypto/JwtLabService.ts`, `src/engine/terminalNetCommands.ts`, `src/engine/pipeline/httpServiceHandler.ts`, `eslint.config.*`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；真实 JWT 签名可由外部标准库验签；标准通道强制验证 `requiredClaims`/`maxTokenAge`/`clockTolerance` 并拒收 `alg:none`；弱密钥/无签名漏洞仅在显式配置靶机缺陷时触发且经 ESLint 与单测隔离；Session Token 由 `crypto.getRandomValues` 生成。
- **测试方法（Test）**：`npm run check` + `jose` 标准向量验签与 SSH 锁死负向单测。
- **失败条件（Fail）**：继续使用伪造 Base64 字符串充当 JWT 或 `Math.random` 生成 Token。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (终端鉴权错误与 HTTP 靶场反馈双语核查)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-032` · `[v3.0.0]` · 行为异常检测替代上帝视角 IPS 并锁死 TLS 解密边界 `[High]`
- **目标（Goal）**：构建 `BehaviorAnomalyTracker.ts` 重构 `ipsSpanStage.ts`，以滑动窗口行为统计（SYN 洪泛、多端口扫描、爆破频率）替代 `ctx.attackKind` 上帝视角作弊标签，并严格锁死 `canInspectL7` TLS MITM 解密 CA 前置条件。
- **前置依赖（Deps）**：`MS-029` ｜ **输入条件（Input）**：`GATE-01-A` 指出的上帝视角 IPS 缺陷。
- **交付物（Deliverables）**：`src/core/security/BehaviorAnomalyTracker.ts`、重构后的 `ipsSpanStage.ts` 与行为检出/TLS 盲区单测。
- **修改范围（Scope）**：`src/core/security/BehaviorAnomalyTracker.ts`, `src/engine/pipeline/ipsSpanStage.ts`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；IPS 不读取隐藏 `attackKind` 字段；未配置合法解密代理 CA 时无法偷看加密 HTTPS L7 载荷；滑动窗口有界内存防泄漏。
- **测试方法（Test）**：`npm run check` + 无 `attackKind` 依赖断言 + 加密流不透视负向单测。
- **失败条件（Fail）**：IPS 仍依赖隐藏标签判恶或无解密 CA 却命中明文 L7 规则。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (行为告警原因与 TLS 盲区提示 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-033` · `[v3.0.0]` · 接入 `@peculiar/x509` 实现真实 ASN.1/PEM X.509 v3 证书链签发、RFC 9525 校验与 Electron IPC 桥接 `[High]`
- **目标（Goal）**：基于 `ADR-007` 构建 `IX509Authority`、`PkiX509Authority.ts` 与桌面主进程桥接 `electron/pkiX509.cjs`（经 `preload.cjs`/`main.cjs` 窄通道暴露），签发可被 OpenSSL/浏览器识别的真实 Root → Intermediate → Leaf X.509 v3 证书链（含 `BasicConstraints`/`KeyUsage`/`EKU`/`SAN`/`X509Crl`），实施 **RFC 9525** 严格 SAN 服务身份验证、虚拟时钟校验与 `Ed25519` 能力探针（严禁静默降级）。
- **前置依赖（Deps）**：`MS-004`, `MS-018` ｜ **输入条件（Input）**：ADR-007 选定的 `@peculiar/x509@3.1.0` + `@peculiar/asn1-schema` + `reflect-metadata` 与 `IX509Authority` 契约。
- **交付物（Deliverables）**：`src/core/crypto/IX509Authority.ts`、`src/core/crypto/PkiX509Authority.ts`、`electron/pkiX509.cjs`、Electron IPC 接线、与 `pkiEngine.ts` 共存适配器、EN/ZH 诊断文案（含 `WEBCRYPTO_ED25519_UNSUPPORTED`）与 OpenSSL/标准向量单测。
- **修改范围（Scope）**：`package.json`, `package-lock.json`, `src/core/crypto/IX509Authority.ts`, `src/core/crypto/PkiX509Authority.ts`, `electron/pkiX509.cjs`, `electron/preload.cjs`, `electron/main.cjs`, `src/types/electronApi.d.ts`, `src/engine/pkiEngine.ts`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；导出的 PEM 证书链可通过 Node `crypto.X509Certificate` 与标准链式验签，篡改任一字节验签必败；严格模式遵从 RFC 9525 要求 SAN 匹配（拒绝纯 CN 回退）；实测 Vite 6 生产 gzip 体积增量与 `reflect-metadata` 初始化正常。
- **测试方法（Test）**：`npm run check` + Node `X509Certificate` 真解析与篡改拒签单测。
- **失败条件（Fail）**：导出伪造 JSON 证书或忽略日期/SAN/签名校验。
- **回滚方案（Rollback）**：`git revert <commit>`（保留兼容适配接口）。
- **i18n 核查**：`YES (证书链详情与验签失败原因 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-034` · `[v3.0.0]` · 升级 PCAP 导出合规 TLS 1.3 / ESP ICV 与 Wireshark `SSLKEYLOGFILE` `[Medium]`
- **目标（Goal）**：升级 `pcapExporter.ts`/`pcapPayloads.ts`/`CryptoRuntime.ts`，导出结构合规的 TLS 1.3 记录帧、真 HMAC-SHA256-96 ESP ICV 及标准 `SSLKEYLOGFILE` 供 Wireshark 直接解密。
- **前置依赖（Deps）**：`MS-033` ｜ **输入条件（Input）**：真实密钥与证书链引擎。
- **交付物（Deliverables）**：升级后的 PCAP 导出器、`SSLKEYLOGFILE` 导出按钮与二进制帧结构单测。
- **修改范围（Scope）**：`src/engine/pcapExporter.ts`, `src/engine/pcapPayloads.ts`, `src/core/crypto/CryptoRuntime.ts`, `src/workspaces/*`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` + `QA-UI-BILINGUAL` 通过；导出 `.pcap` 与 `SSLKEYLOGFILE` 严格符合 RFC/NSS Key Log 格式（明确标注仿真流与真机流区别）。
- **测试方法（Test）**：`npm run check` + PCAP 帧头/ESP ICV 字节级校验单测（有 `tshark` 环境则实跑解包）。
- **失败条件（Fail）**：导出截断/畸形包头或密钥日志格式错误。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (导出按钮与格式说明 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-035` · `[v3.0.0]` · 批次 1D 真实化攻防与标准密码学回归验收 `[High]`
- **目标（Goal）**：编写 `tests/unit/m3.realism.x509.test.ts` 全量锁定真实渗透、纯行为 IPS、TLS 边界、真 X.509 链与 `SSLKEYLOGFILE` 回归。
- **前置依赖（Deps）**：`MS-030`, `MS-031`, `MS-032`, `MS-034` ｜ **输入条件（Input）**：1D 全部模块完成。
- **交付物（Deliverables）**：`tests/unit/m3.realism.x509.test.ts`。
- **修改范围（Scope）**：`tests/unit/m3.realism.x509.test.ts`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 全绿；覆盖率不低于基线且所有真实化反作弊用例通过。
- **测试方法（Test）**：`npm run check` + `npm run test:coverage` + `npm run build`。
- **失败条件（Fail）**：任一真实性回归断言失败。
- **回滚方案（Rollback）**：回溯对应 1D 提交修复。
- **i18n 核查**：`YES (核查 1D 新增全部错误码与提示在 EN/ZH 无漏翻)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 1E · Monorepo 工作区启航、权限中心与正规多平台安装器（`MS-036` ～ `MS-040`）

#### `MS-036` · `[v3.0.0]` · 启航 `npm workspaces` 工程底座与抽离 `packages/sketch-ui-kit`（内分 `36a/36b`，脱离视觉/真实化阻塞） `[High]`
- **目标（Goal）**：闭合问题 B：依据 `ADR-001` 将基础工程迁移与视觉组件包解耦为两个内部子步——① **`36a`** 初始化 `npm workspaces`、`tsconfig.base.json` 与跨包 ESLint 单向锁（不阻塞于视觉资源或 1D 真实化）；② **`36b`** 抽离基础设计令牌与通用手绘原语至 `packages/sketch-ui-kit`，**逐项核实 CSS 副作用并声明 `sideEffects: ["**/*.css"]`（严禁盲设 `false`）**。
- **前置依赖（Deps）**：`MS-002`, `MS-020`, `MS-021`, `MS-022` ｜ **输入条件（Input）**：`ADR-001` + `GATE-01-B` 约束 #4 + 1B P0 门禁与基础令牌原语就绪（**不再依赖 `MS-028`/`MS-035`**）。
- **交付物（Deliverables）**：`package.json` workspaces、`tsconfig.base.json`、`packages/sketch-ui-kit/*`、跨包依赖锁测试。
- **修改范围（Scope）**：`package.json`, `package-lock.json`, `tsconfig.base.json`, `eslint.config.*`, `packages/sketch-ui-kit/*`, `src/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；生产构建后全部手绘科技 CSS 100% 留存（零 Tree-Shaking 误删）；`sketch-ui-kit` 零反向依赖桌面业务层。
- **测试方法（Test）**：`npm run check` + `npm run build` + 检查 `dist/` CSS 产物与双主题渲染验证。
- **失败条件（Fail）**：生产构建样式丢失、出现跨包循环依赖或破坏 Electron 打包解析。
- **回滚方案（Rollback）**：按 `36a`/`36b` 分步提交，`git revert <commit>` 退回单包结构。
- **i18n 核查**：`YES (校验 sketch-ui-kit 内部通用组件支持注入 EN/ZH 文案无硬编码)` ｜ **人工审批**：`YES (Hard Stop + Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-037` · `[v3.0.0]` · 构建应用内权限与隐私批准中心（Permission Center） `[High]`
- **目标（Goal）**：新增 `electron/permissionCenter.cjs` 与 `PermissionCenterModal.tsx`，对目录访问、局域网服务、本机容器编排、云端同步实施明示授权、持久记录与随时撤销审计。
- **前置依赖（Deps）**：`MS-010`, `MS-019`, `MS-020` ｜ **输入条件（Input）**：ADR-013 正规桌面软件权限边界要求。
- **交付物（Deliverables）**：`electron/permissionCenter.cjs`、Preload 窄 API、`PermissionCenterModal.tsx` 与原子落盘单测。
- **修改范围（Scope）**：`electron/permissionCenter.cjs`, `electron/preload.cjs`, `src/components/modals/PermissionCenterModal.tsx`, `src/i18n/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` + `QA-UI-BILINGUAL` 通过；未授权能力默认拒绝（Default Deny）；授权变更采用写临时文件+`rename` 原子落盘并记结构化日志。
- **测试方法（Test）**：`npm run check` + 授权/撤销/拒绝 IPC 负向单测 + UI 双语验证。
- **失败条件（Fail）**：任一敏感主进程能力可绕过权限中心直接执行。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (全部权限说明、风险警告与审计条目 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-038` · `[v3.0.0]` · 封装 Electron `safeStorage` 本机加密保险箱 `[High]`
- **目标（Goal）**：新增 `electron/secureVault.cjs` 封装操作系统级加密（Windows DPAPI / macOS Keychain / Linux Secret Service），确保认证令牌与私密配置落盘零明文，并明确标注 `safeStorage` 仅防静态盘泄漏而非整机可信边界。
- **前置依赖（Deps）**：`MS-010`, `MS-013` ｜ **输入条件（Input）**：ADR-013 与 `GATE-01-D-R2` 设备信任边界说明。
- **交付物（Deliverables）**：`electron/secureVault.cjs`、原子落盘封装与加解密/不可用降级单测。
- **修改范围（Scope）**：`electron/secureVault.cjs`, `electron/preload.cjs`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 本阶段适用项全绿（承接 `safeStorage` 静态加密专项验收，安装器验证归属 `MS-039`/`040` 标 `NOT EXECUTED`）；硬盘密文文件不含任何可读 Token 明文；当 OS Keychain 不可用时显式告警拒绝明文落盘（除非用户明确选内存临时会话）。
- **测试方法（Test）**：`npm run check` + 密文盘内容扫描单测 + 降级分支单测。
- **失败条件（Fail）**：静默降级为明文 JSON 写入磁盘。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (OS 钥匙串不可用告警提示 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-039` · `[v3.0.0]` · 配置正规多平台安装器（NSIS/DMG/`.deb`）与文件/协议关联 `[High]`
- **目标（Goal）**：正式接入 `electron-builder` 与 `electron-updater`，配置 Windows NSIS 向导安装器、`.netsketch`/`.nschallenge` 文件关联、`netsketch://` 深度链接、macOS Entitlements 与 Linux `.deb`/AppImage 构建脚本及 `SHA256SUMS.txt` 生成。
- **前置依赖（Deps）**：`MS-028`, `MS-035`, `MS-036`, `MS-037`, `MS-038` ｜ **输入条件（Input）**：`ADR-013` 与已验证的 workspaces、视觉与真实化内核。
- **交付物（Deliverables）**：更新的 `package.json`、`electron-builder.yml`、`build/entitlements.mac.plist`、更新清单校验逻辑与打包脚本。
- **修改范围（Scope）**：`package.json`, `package-lock.json`, `electron-builder.yml`, `build/*`, `electron/main.cjs`, `scripts/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 全量通过（承接正规多平台安装器打包与深度链接验证，完整 9/9 实装 E2E 归属 `MS-040`）；本地实跑产出可用 Windows NSIS 安装器与 `SHA256SUMS.txt`；更新源强校验 `https://` 与 SHA-256；若尚未购置商业签名证书，诚实标为 `UNSIGNED-TEST-INSTALLER` 绝不伪称已签名。
- **测试方法（Test）**：实跑构建安装器命令 + 校验安装包与哈希清单 + 深度链接参数安全过滤单测。
- **失败条件（Fail）**：ASAR 缺失 workspace 依赖导致安装后白屏或 `netsketch://` 存在参数注入。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (NSIS 安装向导支持 EN/ZH 语言选择 + 深度链接弹窗双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-040` · `[v3.0.0]` · v3.0.0 里程碑总验收（双重标准：9 维工程门禁 + 精英安全团队产品验收 + 8h Soak Test） `[P0-Critical]`
- **目标（Goal）**：闭合问题 A 与 Req 8：执行 v3.0.0 **双重验收标准**——① 9 维工程门禁、Electron 20+ 步 E2E、Windows NSIS 实装/文件双击/卸载实测与 **8 小时自动化 Soak Test**（监测内存泄漏、句柄增长与定时器漂移，0 崩溃）；② 按蓝图第 1.3 节验证专业安全工作台产品指标（对抗公平性 0 泄露、多实例 0 污染、X.509/JWT 标准符合性、PCAP/Wireshark/`SSLKEYLOGFILE` 互操作、内置 `BehaviorAnomalyTracker` 与 USENIX-23 内存检测基线，以及首轮精英攻防队员/安全教官试用反馈与 3 问价值门禁；未实测前均标 `DESIGNED / UNVERIFIED`）。
- **前置依赖（Deps）**：`MS-003`, `MS-006`, `MS-007`, `MS-008`, `MS-009`, `MS-011`, `MS-020`, `MS-028`, `MS-035`, `MS-039` ｜ **输入条件（Input）**：v3.0.0 全部 `39/39` 前置微阶段（`MS-001`～`MS-039`）均在 DAG 祖先链中并获批通过。
- **交付物（Deliverables）**：扩充的 Electron E2E、8h Soak Test 脚本与日志、实机安装证据及《v3.0.0 工程与专业产品价值双验收报告》。
- **修改范围（Scope）**：`tests/e2e/*`, `scripts/soak-v3.mjs`, `docs/milestones/V3_0_0_ACCEPTANCE.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A` 豁免）** 全绿 + 8h Soak Test 0 崩溃 + v3 专业安全产品指标逐项留证（区分实测与待试用校准项）。
- **测试方法（Test）**：全量运行 `lint`/`typecheck`/`test:coverage`/`build`/`npm audit`/Electron E2E/8h Soak Test/NSIS 实装卸载测试与首轮专业安全人员试用评估。
- **失败条件（Fail）**：任一 9 维门禁失败、Soak Test 崩溃或内存持续泄漏、存在对抗信息越权泄露。
- **回滚方案（Rollback）**：冻结 v3.0.0 Tag 发布，退回对应缺陷微阶段修复重验。
- **i18n 核查**：`YES (9/9 全仓 EN/ZH 自动化+人工验收)` ｜ **人工审批**：`YES (Hard Stop + Milestone Release & Product Value Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

## 🔶 大阶段二（v4.0.0）：独立可复用用户体系、双轨云同步与 GCP 权威 Web 平台（`MS-041` ～ `MS-080`）

### 2A · 独立可复用认证包 `packages/auth-kit`（`MS-041` ～ `MS-048`）

#### `MS-041` · `[v4.0.0]` · 实测验证跨端 OAuth/OIDC 与应用令牌边界规格 `[High]`
- **目标（Goal）**：结合 `GATE-01-D-R2` 修订要求，实测对比 Firebase Auth Web SDK、`google-auth-library`、`openid-client` 与 RFC 8252 Electron Loopback PKCE，固化 **Google Provider Token 与 NetSketch Application Session Token** 边界及 Step-Up（Freshness / Assurance / Application Step-Up）接口规格。
- **前置依赖（Deps）**：`MS-003`, `MS-040` ｜ **输入条件（Input）**：v3.0.0 封板 + `GATE-01-D-R2` 认证安全规范。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-002-identity-auth-and-sync.md` 修订补充与验证笔记。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-002-identity-auth-and-sync.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；清晰界定 15m AT + 14d RT Family 轮换重放检测由 NetSketch 服务端签发维护，严禁与 Google Provider Token 混淆。
- **测试方法（Test）**：核对 IETF RFC 8252 / Google Identity 官方文档与 `GATE-01-D-R2` 逐条对齐。
- **失败条件（Fail）**：将 Google 2SV 直接等同于 NetSketch 应用级 Step-Up MFA 或混淆双方令牌生命周期。
- **回滚方案（Rollback）**：修订 ADR-002 补充章节。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-042` · `[v4.0.0]` · 创建独立包 `packages/auth-kit` 核心领域契约 `[High]`
- **目标（Goal）**：创建零 React/Electron 耦合的 `@netsketch/auth-kit`，定义 `IIdentityProvider`、`AuthSession`、`UserProfile`、`StepUpEvidence`（含 $now - auth\_time \le 900\text{ s}$ 新鲜度字段）、`AuthError` 与 `TypedAuthEventBus`。
- **前置依赖（Deps）**：`MS-036`, `MS-041` ｜ **输入条件（Input）**：npm workspaces 基线与 ADR-002 最终规格。
- **交付物（Deliverables）**：`packages/auth-kit/package.json`、`src/contracts/*`、`src/bus/*` 与类型单测。
- **修改范围（Scope）**：`packages/auth-kit/*`, `eslint.config.*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；`auth-kit` 零导入 UI/Electron/业务层；契约严格使用 Zod DTO 校验。
- **测试方法（Test）**：`npm run check` + 契约 Schema 正负向单测。
- **失败条件（Fail）**：`auth-kit` 反向依赖桌面壳层或缺少 `tokenVersion`/新鲜度字段。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯领域契约，仅导出可本地化错误码枚举)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-043` · `[v4.0.0]` · 实现解耦三态同步策略守卫 `SyncPolicyGuard` `[High]`
- **目标（Goal）**：实现 `SyncPolicyGuard.ts`（同时实现 `ISyncAuthorizationPolicy` 极简接口），精确执行 `offline_only` / `debug_anon_cloud` / `prod_auth_required` 三态逻辑（本地历史永久开放，上线关闭匿名传云仅切换 1 个配置开关）。
- **前置依赖（Deps）**：`MS-042` ｜ **输入条件（Input）**：`auth-kit` 核心契约与解耦策略需求。
- **交付物（Deliverables）**：`packages/auth-kit/src/SyncPolicyGuard.ts` 与全真值表矩阵单测。
- **修改范围（Scope）**：`packages/auth-kit/src/SyncPolicyGuard.ts`, `packages/auth-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；3 模式 × 匿名/登录 × 本地/云端全部 12 组合行为 100% 精确，且本地写盘永不被策略拦截。
- **测试方法（Test）**：`npm run check` + 12 组合策略真值表单测。
- **失败条件（Fail）**：`prod_auth_required` 放行匿名上传或 `offline_only` 阻断本地保存。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (返回策略拒绝码供 UI 层双语渲染)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-044` · `[v4.0.0]` · 实现 Web 端 Google 登录与 BFF 适配 `WebGoogleIdentityProvider` `[High]`
- **目标（Goal）**：实现 `WebGoogleIdentityProvider`，通过系统同源 BFF 完成 OIDC 登录、CSRF Token 携带、安全登出与 Step-Up 重新认证触发，浏览器 `localStorage` 零持久明文敏感令牌。
- **前置依赖（Deps）**：`MS-042` ｜ **输入条件（Input）**：`GATE-01-D-R2` Web BFF Cookie + CSRF 规格。
- **交付物（Deliverables）**：`packages/auth-kit/src/providers/WebGoogleIdentityProvider.ts` 与 Mock BFF 集成单测。
- **修改范围（Scope）**：`packages/auth-kit/src/providers/*`, `packages/auth-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；所有状态变更请求携带 CSRF Token；`localStorage`/`sessionStorage` 0 写入长命 Refresh Token；支持显式 Step-Up 强制重认证。
- **测试方法（Test）**：`npm run check` + Mock BFF 401/CSRF/Step-Up 负向单测。
- **失败条件（Fail）**：将 Refresh Token 存进 `localStorage` 或省略 CSRF 防护头。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯 Provider 适配层，错误码映射在 UI 层验证)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-045` · `[v4.0.0]` · 实现 Electron RFC 8252 Loopback PKCE 认证与 `safeStorage` 托管 `[High]`
- **目标（Goal）**：新增 `electron/authOAuthLoopback.cjs`（仅监听 `127.0.0.1` 随机空闲端口、一次性 `state`+PKCE `S256` 回调、换取 NetSketch 应用 15m AT + 14d 轮换 RT 并写入 `safeStorage`）与 `ElectronLoopbackPkceProvider`。
- **前置依赖（Deps）**：`MS-038`, `MS-042` ｜ **输入条件（Input）**：`electron/secureVault.cjs` + RFC 8252 规范。
- **交付物（Deliverables）**：`electron/authOAuthLoopback.cjs`、`ElectronLoopbackPkceProvider.ts`、一次性回调与防 CSRF 单测。
- **修改范围（Scope）**：`electron/authOAuthLoopback.cjs`, `electron/preload.cjs`, `packages/auth-kit/src/providers/*`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 通过；绝不在嵌入式 WebView 输入 Google 密码；回调端口仅绑定 `127.0.0.1` 并在首回或超时后立即关闭；重放旧 `state` 100% 拒绝；覆盖 `CLOUD-V06` 本地模拟部分。
- **测试方法（Test）**：`npm run check` + Loopback 端口绑定/超时回收/伪造 `state` 拒绝单测。
- **失败条件（Fail）**：绑定 `0.0.0.0`、明文落盘 RT 或未校验 `code_verifier`。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (系统浏览器登录完成/失败静态回执页提供 EN/ZH 双语提示)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-046` · `[v4.0.0]` · 实现服务端 OIDC 验签、App Session Token Family 与 Step-Up 校验器 `[P0-Critical]`
- **目标（Goal）**：实现 `GoogleJwtSessionVerifier` 与 NetSketch `AppTokenFamilyService`：核验 Google ID Token（签名/`iss`/`aud`/`exp`/`auth_time`），并由服务端独立签发管理 15m Access Token + 14d Refresh Token Family（每次刷新强制轮换 + Reuse Detection 整族吊销）与 Step-Up 校验（$now - auth\_time \le 900\text{ s}$ + `AAL2` 强度核查）。
- **前置依赖（Deps）**：`MS-042` ｜ **输入条件（Input）**：`GATE-01-D-R2` `D-R2-05` & `D-R2-06`。
- **交付物（Deliverables）**：`packages/auth-kit/src/server/GoogleJwtSessionVerifier.ts`、`AppTokenFamilyService.ts` 与重放吊销单测。
- **修改范围（Scope）**：`packages/auth-kit/src/server/*`, `packages/auth-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；旧 RT 重放立即吊销整个 Token Family；缺失或超时 `auth_time`（$>900\text{ s}$）必拒高危操作；支持 `tokenVersion` 即时全端踢出。
- **测试方法（Test）**：`npm run check` + RT 盗用重放、过期 `auth_time`、篡改签名负向单测。
- **失败条件（Fail）**：未校验 `aud`/`iss`、缺失 `auth_time` 时静默放行高危操作或无重放检测。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯服务端验签与会话逻辑)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-047` · `[v4.0.0]` · 构建手绘科技风账号中心与同步策略状态 UI `[Medium]`
- **目标（Goal）**：实现 `src/store/authStore.ts` 与 `AccountAuthModal.tsx`（Google 登录、当前三态策略徽章、会话有效期/Step-Up 触发、安全登出与离线模式明示），接入 Hub 与顶栏。
- **前置依赖（Deps）**：`MS-036`, `MS-043`, `MS-044`, `MS-045` ｜ **输入条件（Input）**：`sketch-ui-kit` + `auth-kit` 双端 Provider。
- **交付物（Deliverables）**：`src/store/authStore.ts`、`AccountAuthModal.tsx`、顶栏入口与 EN/ZH 双语文案。
- **修改范围（Scope）**：`src/store/authStore.ts`, `src/components/modals/AccountAuthModal.tsx`, `src/components/TopBar.tsx`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；离线启动 0 阻塞报错；清晰区分本地永久保存与云端登录权限。
- **测试方法（Test）**：`npm run check` + RTL 渲染测试 + `en-US` 0 CJK 扫描。
- **失败条件（Fail）**：未联网时弹窗锁死界面或英文界面残留中文。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (账号中心全部文案 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-048` · `[v4.0.0]` · 批次 2A `packages/auth-kit` 全量安全单测验收 `[High]`
- **目标（Goal）**：补齐 `packages/auth-kit/tests/` 全量单测（覆盖 PKCE 防 CSRF、三态 `SyncPolicyGuard`、App RT Family 轮换与重放吊销、Step-Up Freshness 与离线降级）。
- **前置依赖（Deps）**：`MS-043`, `MS-044`, `MS-045`, `MS-046`, `MS-047` ｜ **输入条件（Input）**：2A 全部代码就绪。
- **交付物（Deliverables）**：`packages/auth-kit/tests/*` 完整测试套。
- **修改范围（Scope）**：`packages/auth-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；`auth-kit` 核心路径单测 100% 通过且零依赖桌面/云端实现。
- **测试方法（Test）**：`npm run check` + `packages/auth-kit` 独立测试与构建验证。
- **失败条件（Fail）**：任一安全负向测试失败或存在隐式外部包依赖。
- **回滚方案（Rollback）**：修复对应 2A 模块重测。
- **i18n 核查**：`YES (复核 2A 新增全部认证提示双语完整)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 2B · 独立可复用本地+云端双轨同步包 `packages/cloud-sync-kit`（Layer 0 零依赖 `auth-kit`）（`MS-049` ～ `MS-055`）

#### `MS-049` · `[v4.0.0]` · 调研内容寻址同步、RFC 8785 JCS 与三向语义合并模式 `[Medium]`
- **目标（Goal）**：结合 `GATE-01-D-R2`，调研 IndexedDB (`idb`)、RFC 8785 JSON Canonicalization Scheme (JCS)、三向拓扑语义合并与基于 Schema Allowlist 的脱敏管线，沉淀设计规范。
- **前置依赖（Deps）**：`MS-040` ｜ **输入条件（Input）**：`GATE-01-D-R2` `D-R2-08` & `D-R2-09`。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-015-sync-jcs-merge.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-015-sync-jcs-merge.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 SHA-256 仅作内容寻址/完整性校验（绝非加密或防篡改存储），明确 Allowlist 脱敏规则。
- **测试方法（Test）**：核对 RFC 8785 规范与 `GATE-01-D-R2` 逐条一致。
- **失败条件（Fail）**：采用黑名单脱敏或遗漏跨设备数字/Unicode 规范化定义。
- **回滚方案（Rollback）**：修订 ADR-015。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-050` · `[v4.0.0]` · 创建 Layer 0 零依赖包 `packages/cloud-sync-kit` 抽象契约 `[High]`
- **目标（Goal）**：落实 `GATE-01-B` 约束 #3：创建独立包 `@netsketch/cloud-sync-kit`，定义 `ILocalSaveStore`、`ICloudSaveAdapter`、**极简策略接口 `ISyncAuthorizationPolicy`**（**零直接依赖 `@netsketch/auth-kit`**）、`SyncManifest` 与 `SyncConflict`。
- **前置依赖（Deps）**：`MS-036`, `MS-049` ｜ **输入条件（Input）**：`GATE-01-B` 约束 #3 + ADR-015。
- **交付物（Deliverables）**：`packages/cloud-sync-kit/package.json`、`src/contracts/*` 与依赖边界锁检查。
- **修改范围（Scope）**：`packages/cloud-sync-kit/*`, `eslint.config.*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；`packages/cloud-sync-kit/package.json` 中 0 出现 `@netsketch/auth-kit`；ESLint 锁死禁止反向依赖 `auth-kit` 或 UI。
- **测试方法（Test）**：`npm run check` + 依赖图扫描断言 `cloud-sync-kit` 出度为 0（仅依赖纯工具库）。
- **失败条件（Fail）**：直接 `import` `@netsketch/auth-kit` 或桌面/云端实现。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯抽象同步契约)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-051` · `[v4.0.0]` · 实现 4 大同步核心服务、Schema Allowlist 脱敏与 RFC 8785 JCS 摘要 `[High]`
- **目标（Goal）**：实现 `ScenarioVersioningService`、`ScenarioSemanticDiffEngine`、`ScenarioConflictResolver`、`ScenarioMigrationService`、`CloudVaultSyncEngine` 与 **基于 Zod Schema Allowlist 的 `SyncRedactionPipeline`**（未知字段默认剥离不上传）及 RFC 8785 JCS `canonicalDigestSha256`。
- **前置依赖（Deps）**：`MS-050` ｜ **输入条件（Input）**：`cloud-sync-kit` 抽象契约与 `GATE-01-D-R2` 要求。
- **交付物（Deliverables）**：4 大同步服务、`SyncRedactionPipeline.ts`、JCS 规范化器与未知字段/敏感字段/三向合并单测。
- **修改范围（Scope）**：`packages/cloud-sync-kit/src/*`, `packages/cloud-sync-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；覆盖 `CLOUD-V09`/`V10`/`V11`/`V17` 单测部分：向 DTO 注入未知字段、本地路径、调试 Token、Master Key 序列化后终态 Payload 100% 剔除；逻辑相同但键序不同的沙盘算出一致 JCS SHA-256。
- **测试方法（Test）**：`npm run check` + 终态序列化 Payload 安全断言单测 + 500 节点三向合并性能基准单测。
- **失败条件（Fail）**：退化为字段黑名单、未知字段透传上传或迁移失败损坏本地原档。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯同步引擎返回结构化冲突与迁移码)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-052` · `[v4.0.0]` · 实现双端存储与 HTTP 同步适配器（注入 `ISyncAuthorizationPolicy`） `[Medium]`
- **目标（Goal）**：实现 `ElectronLocalSaveStore`（原子落盘）、`WebIndexedDbSaveStore`（基于 `idb`）与 `HttpCloudSaveAdapter`（通过构造注入 `ISyncAuthorizationPolicy`，上传前强制经 `SyncRedactionPipeline` 并携带 `Idempotency-Key`）。
- **前置依赖（Deps）**：`MS-037`, `MS-051` ｜ **输入条件（Input）**：权限中心与 4 大同步核心服务。
- **交付物（Deliverables）**：3 个存储/传输适配器与重试/离线降级单测。
- **修改范围（Scope）**：`packages/cloud-sync-kit/src/adapters/*`, `electron/saveBridge.cjs`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；断网时本地适配器 100% 可写可读；未通过 `ISyncAuthorizationPolicy` 时绝不发出上传请求。
- **测试方法（Test）**：`npm run check` + Mock IndexedDB/HTTP 断网与 409 冲突返回单测。
- **失败条件（Fail）**：上传绕过脱敏管线或导入新存档未重置旧存档句柄（防 `Ctrl+S` 误覆盖）。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯适配层)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-053` · `[v4.0.0]` · 升级存档管理弹窗与跨设备双轨历史 UI `[Medium]`
- **目标（Goal）**：升级 `SaveManagerModal.tsx` 与 `useScenarioPersistence.ts`（在应用装配层将 `SyncPolicyGuard` 注入 `HttpCloudSaveAdapter`），分区展示「本地永久历史」与「云端跨设备历史」，支持上传/拉取/同步状态徽标。
- **前置依赖（Deps）**：`MS-036`, `MS-043`, `MS-052` ｜ **输入条件（Input）**：`sketch-ui-kit` + `SyncPolicyGuard` + 同步适配器。
- **交付物（Deliverables）**：升级后的 `SaveManagerModal.tsx`、`useScenarioPersistence.ts` 与 EN/ZH 双语键。
- **修改范围（Scope）**：`src/components/modals/SaveManagerModal.tsx`, `src/hooks/useScenarioPersistence.ts`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；编辑版本号驱动自动保存（无定时器空刷盘）；切换存档立即清理旧存档句柄。
- **测试方法（Test）**：`npm run check` + RTL 交互测试 + `en-US` 0 CJK 扫。
- **失败条件（Fail）**：未登录状态影响本地存档读写或出现英文界面中文残留。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (双轨历史分区与同步状态 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-054` · `[v4.0.0]` · 构建可视化三向语义冲突解决弹窗 `SyncConflictModal` `[Medium]`
- **目标（Goal）**：基于 `ScenarioSemanticDiffEngine` 构建 `SyncConflictModal.tsx`，可视化展示节点/链路/规则/场景语义差异，提供「保留本地」「采用云端」「三向合并」「另存副本」安全操作。
- **前置依赖（Deps）**：`MS-036`, `MS-051` ｜ **输入条件（Input）**：`ScenarioSemanticDiffEngine` 差异 DTO。
- **交付物（Deliverables）**：`src/components/modals/SyncConflictModal.tsx`、双语文案与组件单测。
- **修改范围（Scope）**：`src/components/modals/SyncConflictModal.tsx`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；业务语义冲突（如删除节点同时编辑该节点 ACL）必显式高亮提示人工确认，绝不静默丢数据。
- **测试方法（Test）**：`npm run check` + 冲突场景 RTL 测试 + 双语扫描。
- **失败条件（Fail）**：静默覆盖用户本地编辑或差异列表渲染崩溃。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (冲突类型说明与操作按钮 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-055` · `[v4.0.0]` · 批次 2B `packages/cloud-sync-kit` 全量单测与脱敏验收 `[High]`
- **目标（Goal）**：补齐 `packages/cloud-sync-kit/tests/` 全套单元测试，锁定三态策略矩阵、`CLOUD-V17` Allowlist 脱敏负向测试、JCS 幂等、版本迁移回滚与 Layer 0 零依赖 `auth-kit` 断言。
- **前置依赖（Deps）**：`MS-052`, `MS-053`, `MS-054` ｜ **输入条件（Input）**：2B 全部实现完成。
- **交付物（Deliverables）**：`packages/cloud-sync-kit/tests/*`。
- **修改范围（Scope）**：`packages/cloud-sync-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 全绿；`CLOUD-V17` 本地单测 100% 通过。
- **测试方法（Test）**：`npm run check` + `packages/cloud-sync-kit` 独立测试运行。
- **失败条件（Fail）**：任一敏感/未知字段逃逸脱敏或存在对 `auth-kit` 直接依赖。
- **回滚方案（Rollback）**：回溯对应 2B 模块修复。
- **i18n 核查**：`YES (复核 2B 双轨同步与冲突弹窗双语 0 漏翻)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 2C · Google Cloud 权威控制面 `cloud/control-plane/`（NestJS OOP）（`MS-056` ～ `MS-067`）

#### `MS-056` · `[v4.0.0]` · 验证 NestJS 11 + Fastify + Socket.IO + Zod/Pino/OTel 兼容基线 `[Medium]`
- **目标（Goal）**：核验 NestJS 11、`@nestjs/platform-fastify`、`socket.io`、`nestjs-zod`、`nestjs-pino`、`@nestjs/swagger`、`@opentelemetry/sdk-node` 在 Node 24 下的精确版本兼容与 ESLint 架构锁配置。
- **前置依赖（Deps）**：`MS-006`, `MS-040` ｜ **输入条件（Input）**：ADR-009 与 v3.0.0 封板环境。
- **交付物（Deliverables）**：更新后的 `docs/architecture/ADR/ADR-009-cloud-control-plane-stack.md`（附实测版本锁定表）。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-009-cloud-control-plane-stack.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；所有主依赖版本经官方文档与本地依赖树核实无 peer 冲突。
- **测试方法（Test）**：核查官方发布记录与许可证。
- **失败条件（Fail）**：选用已弃用或不兼容 Node 24 的插件版本。
- **回滚方案（Rollback）**：更新 ADR-009 版本矩阵。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-057` · `[v4.0.0]` · 初始化 `cloud/control-plane/` 扁平工程骨架与健康探针 `[Medium]`
- **目标（Goal）**：从 0 初始化 `cloud/control-plane/`（`strict + noUncheckedIndexedAccess`、ESLint 零 `any`/单向锁/≤400 行、多阶段非 root `Dockerfile`、`/healthz` `/readyz`、Pino 递归结构化脱敏日志）。
- **前置依赖（Deps）**：`MS-056` ｜ **输入条件（Input）**：ADR-009 版本锁定表。
- **交付物（Deliverables）**：`cloud/control-plane/` 骨架、`Dockerfile`、递归脱敏日志器与健康探针单测。
- **修改范围（Scope）**：`cloud/control-plane/*`, `package.json`（workspaces 注册）。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；容器镜像以非 root UID 运行；日志脱敏器通过循环引用/`BigInt`/Windows 路径/密钥字段单测。
- **测试方法（Test）**：`npm run check` + 健康探针 Supertest 测试 + Docker 镜像构建校验（若本机无 Docker 则由 CI 校验并标 `NOT EXECUTED` 本地）。
- **失败条件（Fail）**：以 root 运行容器或采用脆弱的 `JSON.stringify` 正则替换脱敏。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯后端工程骨架)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-058` · `[v4.0.0]` · 抽离跨端共享纯内核包 `packages/net-core` `[P0-Critical]`
- **目标（Goal）**：将已清零循环依赖与单例（`MS-018`）的 `ArenaMatchSession`/`NetworkWorld`/`DpiEngine`/`CryptoRuntime` 抽离为独立零 DOM/Electron 依赖包 `@netsketch/net-core`，供桌面端、Cloud Control Plane 与 Cloud Web 同源复用。
- **前置依赖（Deps）**：`MS-018`, `MS-035`, `MS-036`, `MS-057` ｜ **输入条件（Input）**：`MS-018` 无环无单例证明 + `MS-035` 真实化内核通过。
- **交付物（Deliverables）**：`packages/net-core/*`、桌面与控制面统一导入、既有 204+ 核心单测全量迁移验证。
- **修改范围（Scope）**：`packages/net-core/*`, `src/*`, `cloud/control-plane/*`, `tests/*`, `eslint.config.*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；`net-core` 在纯 Node 24（无 `window`/`document`）与浏览器双端构建单测 100% 通过；0 循环依赖、0 单例泄漏。
- **测试方法（Test）**：`npm run check` + 纯 Node 环境运行 `net-core` 测试套 + `npm run build`。
- **失败条件（Fail）**：任一既有核心单测退化或在纯 Node 报 `window is not defined`。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯引擎包仅输出结构化事件/错误码)` ｜ **人工审批**：`YES (Hard Stop + Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-059` · `[v4.0.0]` · 构建 `AuthModule`（Web BFF CSRF/Session 轮换 + App Token + Step-Up + RBAC） `[P0-Critical]`
- **目标（Goal）**：集成 `packages/auth-kit` 服务端验签器，构建完整认证控制面：Web BFF Cookie（`HttpOnly; Secure; SameSite=Lax` + **CSRF Token + `Origin`/`Referer` + 严格 CORS 白名单 + 登录/提权 Session Fixation 轮换 + 登出/踢出即时失效**）、Electron App Token 端点、Step-Up 新鲜度/强度拦截器，以及**完全由服务端计算的 `orgId`/`teamScope`/RBAC Guard**（落实 `GATE-01-B` 约束 #2）。
- **前置依赖（Deps）**：`MS-046`, `MS-057` ｜ **输入条件（Input）**：`GATE-01-D-R2` `D-R2-04`～`06` & `GATE-01-B` 约束 #2。
- **交付物（Deliverables）**：`cloud/control-plane/src/auth/*`、CSRF/CORS/RBAC Guard 与 `CLOUD-V05`/`V06`/`V07`/`V14` 集成测试。
- **修改范围（Scope）**：`cloud/control-plane/src/auth/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；伪造 Origin/缺 CSRF Token/旧 Session ID/篡改客户端 `teamScope` 请求 100% 返 `403`；登出后旧 Cookie 立即返 `401`。
- **测试方法（Test）**：Supertest 全套 `CLOUD-V05`/`V07`/`V14` 负向集成测试。
- **失败条件（Fail）**：仅靠 `SameSite=Lax` 而无 CSRF 校验、允许宽泛 `*` CORS 携带凭证或信任客户端角色参数。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端认证 API 返回标准错误码)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-060` · `[v4.0.0]` · 构建 `PersistenceModule`（可移植 `IRepository` + 双命名 Firestore + 业务/WORM 分离 GCS + Blob GC） `[P0-Critical]`
- **目标（Goal）**：承接 `CON-05`、`GATE-01-D-R2` 与问题 C/G：基于可移植 `IRepository` 抽象（规避泄露 Firestore 专有语法，为未来企业级 PostgreSQL/MinIO 适配预留事务 CAS 契约）实现 `InMemoryRepository`（测试）与生产级双命名 Firestore 适配器（业务库 `netsketch-app-db` 归 `cp-api-sa`，审计库 `netsketch-audit-db` 仅归 **`cp-checkpoint-writer`** 写入，**双命名库均无免费层**），以及分离的 GCS 业务桶（`cp-blob-gc-sa` 5 源引用 GC）与 WORM 审计桶适配器（仅 **`cp-audit-writer`** 创建/读回，对 `netsketch-audit-db` 零写权）。
- **前置依赖（Deps）**：`MS-057` ｜ **输入条件（Input）**：蓝图第 4.1 节统一十身份 IAM 矩阵 + `GATE-01-D-R2` `D-R2-01`/`D-R2-08`。
- **交付物（Deliverables）**：`cloud/control-plane/src/persistence/*`、`BlobGcService.ts` 与 `CLOUD-V16` 模拟单测。
- **修改范围（Scope）**：`cloud/control-plane/src/persistence/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；常规业务身份对 `netsketch-audit-db` 零写权；Blob GC 清理前强制执行 5 源引用全量核查且仅回收超宽限期孤儿候选对象。
- **测试方法（Test）**：`npm run check` + Firestore/GCS 模拟器双库隔离与 `CLOUD-V16` 孤儿引用保护单测。
- **失败条件（Fail）**：合并业务库与审计库、仅按创建时间误删仍被版本 DAG 引用的 Blob，或假定命名库免费。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯持久层)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-061` · `[v4.0.0]` · 构建 `VaultModule`（内容寻址 GCS 先写 + Firestore CAS 版本推进） `[High]`
- **目标（Goal）**：实现个人与战队云沙盘版本 API：强制先向业务 GCS 写入不可变 `STAGED` Blob → 经 Firestore CAS 事务推进版本头并标为 `COMMITTED`（并发冲突返 `409` 引导客户端三向合并，失败留存 `ORPHAN_CANDIDATE` 交 `BlobGcService`）+ 服务端二次执行 Schema Allowlist 脱敏核查 + 16 MB 体积硬上限。
- **前置依赖（Deps）**：`MS-051`, `MS-059`, `MS-060` ｜ **输入条件（Input）**：Allowlist 管线 + 认证 + 双库持久层。
- **交付物（Deliverables）**：`cloud/control-plane/src/vault/*` 与并发 409 / Allowlist 二次校验集成测试。
- **修改范围（Scope）**：`cloud/control-plane/src/vault/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；绝不出现版本头指向不存在 Blob；跨 `orgId` 读取返 `403/404`；超 16 MB 或含非法未允许字段拒收。
- **测试方法（Test）**：Supertest 并发写入 `409` 竞争测试 + 越权与脱敏负向测试。
- **失败条件（Fail）**：先更新头指针再写 Blob 引发悬空引用，或允许覆盖历史版本对象。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (REST API 返回标准错误码)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-062` · `[v4.0.0]` · 构建 `ArenaModule`（`IRealtimeBroker` + 3 级房间写入 + 断线重验权限） `[P0-Critical]`
- **目标（Goal）**：基于 `packages/net-core` `ArenaMatchSession` 与 Socket.IO 构建权威裁判房间：引入 `IRealtimeBroker`（单实例调试期用内存实现，多实例按需切换 `@socket.io/redis-streams-adapter` 且**严禁将其视作持久化权威源**）、落地 3 级房间写入防 Firestore 事务热点、实现 `roomSeq` 缺口向权威源 `RESYNC`，并**强制 `connectionStateRecovery.skipMiddlewares: false` 每次恢复连接重验会话/角色/`tokenVersion`/场次授权**（`D-R2-03`/`07`/`10`）。
- **前置依赖（Deps）**：`MS-058`, `MS-059`, `MS-060` ｜ **输入条件（Input）**：`net-core` + `GATE-01-D-R2` 实时一致性规格。
- **交付物（Deliverables）**：`cloud/control-plane/src/arena/*`、`IRealtimeBroker.ts` 与 `CLOUD-V02`/`V03`/`V04`/`V13`/`V18` 集成测试。
- **修改范围（Scope）**：`cloud/control-plane/src/arena/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；断线期间被封禁/降级用户尝试 `socket.recovered` 100% 被拒（`CLOUD-V13`）；高频瞬时光标广播不触发 Firestore 事务写入；双世界投影 0 泄密。
- **测试方法（Test）**：Socket.IO 多客户端模拟断连封禁、`roomSeq` 补齐与并发热点压测。
- **失败条件（Fail）**：`skipMiddlewares: true` 导致封禁绕过、高频鼠标移动刷爆 Firestore 事务或客户端依赖单一实例内存作权威源。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (实时事件协议传结构化事件码)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-063` · `[v4.0.0]` · 构建 `BlindChallengeModule`（零泄露盲测与控制面独占动态 HMAC Flag 底座） `[High]`
- **目标（Goal）**：实现云端真·零泄露黑盒盲测系统，并奠定 `GATE-01-E` 动态 Flag 底座：蓝方完整拓扑加密存服务端存储，红队仅经权威 API 投递动作与提交 Flag；服务端用独占 `serverSessionSecret` 按 `HMAC-SHA256(secret, sessionId | objectiveId | teamId)` 派生每场次唯一 Flag 并在服务端恒定时间比对 + 限频防爆破。
- **前置依赖（Deps）**：`MS-058`, `MS-059`, `MS-060` ｜ **输入条件（Input）**：`GATE-01-E` `DEC-TRN-01` 动态 Flag 契约。
- **交付物（Deliverables）**：`cloud/control-plane/src/blind-challenge/*` 与 `TRAIN-V01` 仿真层集成测试。
- **修改范围（Scope）**：`cloud/control-plane/src/blind-challenge/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；红队抓包/响应体中 0 出现蓝方拓扑私钥、规则或明文 Flag；跨场次 Flag 互不通用且 >5 次/分触发 `429`。
- **测试方法（Test）**：Supertest 红蓝双账号盲测抓包断言 + 跨场次 Flag 盗用与高频暴破负向测试。
- **失败条件（Fail）**：响应体泄露隐藏节点/Flag 或仍使用静态固定 Flag。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端盲测 API)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-064` · `[v4.0.0]` · 构建 `AuditModule` 与服务端权威 `QuotaGuardModule` `[High]`
- **目标（Goal）**：构建脱敏操作审计（写入受控审计流水线，仅记录伪匿名 `userId` 不写冗余明文 PII）、按用户/IP 速率限制（`@nestjs/throttler`）与**服务端独立计算的 `QuotaGuardModule`**（彻底忽略客户端提交的 `resourceQuota`/`leaseTtlSeconds`，落实 `GATE-01-B` 约束 #2）。
- **前置依赖（Deps）**：`MS-059`, `MS-060` ｜ **输入条件（Input）**：`GATE-01-B` 约束 #2 + `GATE-01-E` `RISK-E08` 伪匿名化原则。
- **交付物（Deliverables）**：`cloud/control-plane/src/audit/*`、`src/quota/*` 与越权配额篡改负向单测。
- **修改范围（Scope）**：`cloud/control-plane/src/audit/*`, `cloud/control-plane/src/quota/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；客户端请求体携带超大配额/超长 TTL 时一律被服务端按租户策略截断或拒绝；审计日志 0 明文密码/邮箱/Token 泄漏。
- **测试方法（Test）**：Supertest 篡改配额入参负向测试 + 日志脱敏断言。
- **失败条件（Fail）**：采用客户端透传配额参数或审计日志含明文凭证/敏感 PII。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端审计与配额引擎)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-065` · `[v4.0.0]` · 集成 OpenAPI 3.1 强类型契约生成与 OpenTelemetry 可观测性 `[Medium]`
- **目标（Goal）**：集成 `@nestjs/swagger` 自动生成 OpenAPI 3.1 契约并导出强类型客户端 DTO，接入 `@opentelemetry/sdk-node` 采集请求延迟、Firestore 事务重试率与 WS 活跃连接指标。
- **前置依赖（Deps）**：`MS-061`, `MS-062`, `MS-063`, `MS-064` ｜ **输入条件（Input）**：全部控制面业务模块完成。
- **交付物（Deliverables）**：OpenAPI 3.1 规范导出脚本、OTel 初始化模块与指标暴露验证。
- **修改范围（Scope）**：`cloud/control-plane/src/telemetry/*`, `cloud/control-plane/src/main.ts`, `cloud/control-plane/openapi.json`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；OpenAPI 文档通过 Schema 校验；OTel 导出在无云端后端的本地开发态可优雅开关零崩溃。
- **测试方法（Test）**：`npm run check` + OpenAPI 规范生成与校验测试。
- **失败条件（Fail）**：Swagger UI 在生产环境无鉴权裸露或 OTel 未连接时阻塞服务启动。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (API 契约与遥测指标)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-066` · `[v4.0.0]` · 桌面端接入 `useCloudArena` 对接 GCP 权威房间与云盲测 `[Medium]`
- **目标（Goal）**：新增 `src/hooks/useCloudArena.ts` 接入控制面 Socket.IO 权威房间与盲测 API，支持在「本地 LAN」与「云端权威房间」之间一键切换，自动处理 `roomSeq` 断线 `RESYNC` 与跨角色双语状态提示。
- **前置依赖（Deps）**：`MS-048`, `MS-055`, `MS-065` ｜ **输入条件（Input）**：桌面认证、同步包与控制面 OpenAPI 契约。
- **交付物（Deliverables）**：`src/hooks/useCloudArena.ts`、房间模式切换 UI、双语文案与联调单测。
- **修改范围（Scope）**：`src/hooks/useCloudArena.ts`, `src/workspaces/pvp-arena/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` + `QA-CORE-OOP` 通过；网络抖动重连自动补齐 `roomSeq` 缺口且无本地状态错乱。
- **测试方法（Test）**：`npm run check` + Mock Socket.IO 断线重连 `RESYNC` 集成单测。
- **失败条件（Fail）**：切换房间模式残留旧房间订阅导致事件串扰。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (云端房间连接/重连/盲测提示 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-067` · `[v4.0.0]` · 批次 2C 控制面全套单元与安全集成测试验收 `[High]`
- **目标（Goal）**：补齐 `cloud/control-plane/tests/` 全量测试套，本地自动化跑通双世界隔离、零泄露盲测、CSRF/Session Fixation（`CLOUD-V14`）、Socket 恢复重验（`CLOUD-V13`）、Allowlist 脱敏（`CLOUD-V17`）与并发热点模拟（`CLOUD-V18`）。
- **前置依赖（Deps）**：`MS-065`, `MS-066` ｜ **输入条件（Input）**：控制面全量模块完成。
- **交付物（Deliverables）**：`cloud/control-plane/tests/*` 全套自动化测试与本地运行报告。
- **修改范围（Scope）**：`cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 100% 绿灯；诚实标注此阶段为本地模拟/集成通过（`TESTED`），云端实测留待 `MS-079`/`080`。
- **测试方法（Test）**：运行 `cloud/control-plane` 全量 lint/typecheck/unit/integration/build。
- **失败条件（Fail）**：任一安全负向集成用例失败或出现内存泄漏。
- **回滚方案（Rollback）**：禁止启动云端部署，修复缺陷重测。
- **i18n 核查**：`N/A (后端自动化测试套)` ｜ **人工审批**：`YES (Hard Stop + Security Gate)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 2D · 高颜值独立手绘科技 Cloud Web 平台 `cloud/web-portal/`（`MS-068` ～ `MS-075`）

#### `MS-068` · `[v4.0.0]` · 调研 Yjs + ECharts + React Router v7 + TanStack Query Web 门户集成 `[Low]`
- **目标（Goal）**：调研 Yjs CRDT 与权威房间状态共存边界、ECharts 手绘科技主题配置与按路由拆包策略，沉淀前端门户技术备忘。
- **前置依赖（Deps）**：`MS-005`, `MS-040` ｜ **输入条件（Input）**：ADR-008 与 `sketch-ui-kit`。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-016-web-portal-yjs.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-016-web-portal-yjs.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 Yjs 仅用于同阵营草图协同标注，绝不充当竞技场权威裁判数据源。
- **测试方法（Test）**：核验各库 React 18.3 / Vite 6 兼容性与许可证。
- **失败条件（Fail）**：混淆 Yjs 协同层与服务端权威状态边界。
- **回滚方案（Rollback）**：修订 ADR-016。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-069` · `[v4.0.0]` · 初始化 `cloud/web-portal/` 独立工程骨架（全包复用 + 双语底座） `[Medium]`
- **目标（Goal）**：初始化 `cloud/web-portal/`（Vite + React 18.3 + TS `strict` + ESLint 单向锁与 ≤400 行），直接复用 `sketch-ui-kit`、`auth-kit`、`cloud-sync-kit`、`net-core`，配齐按区隔离的 `ErrorBoundary` 与 EN/ZH i18n 底座。
- **前置依赖（Deps）**：`MS-036`, `MS-048`, `MS-055`, `MS-058`, `MS-068` ｜ **输入条件（Input）**：4 大共享包稳定构建。
- **交付物（Deliverables）**：`cloud/web-portal/` 骨架、双语底座与基础路由冒烟测试。
- **修改范围（Scope）**：`cloud/web-portal/*`, `package.json`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；零复制共享包源码；首屏生产分包结构清晰。
- **测试方法（Test）**：`npm run check` + `cloud/web-portal` 生产构建与测试。
- **失败条件（Fail）**：拷贝粘贴桌面源码代替包复用或样式丢失。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Web Portal 路由骨架与切换器 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-070` · `[v4.0.0]` · 开发 Cloud Web 手绘科技首页大厅与 Google 登录引导页 `[Medium]`
- **目标（Goal）**：开发暗夜蓝图黑板/复古工程稿纸双主题 Web 首页大厅、Google BFF 登录入口、离线轻体验切换与明确的数据边界提示。
- **前置依赖（Deps）**：`MS-065`, `MS-069` ｜ **输入条件（Input）**：Web 骨架与 BFF 登录契约。
- **交付物（Deliverables）**：`cloud/web-portal/src/pages/HomePage.tsx`、登录回调处理与 EN/ZH 双语。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/HomePage.tsx`, `cloud/web-portal/src/i18n/*`, `cloud/web-portal/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；亮/暗与 EN/ZH 切换流畅，无红狐/猫头鹰元素。
- **测试方法（Test）**：`npm run check` + RTL 测试 + 双语 CJK 扫描。
- **失败条件（Fail）**：登录按钮触发浏览器 `localStorage` 存 Token 或英文页出现中文。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-071` · `[v4.0.0]` · 开发云端个人与战队沙盘保险库页面 `VaultPage` `[Medium]`
- **目标（Goal）**：开发 `VaultPage.tsx`：历史版本时间轴、标签检索、在线打开至 Web 沙盘、冲突对比弹窗集成、导出 `.netsketch` 与战队内受控共享。
- **前置依赖（Deps）**：`MS-065`, `MS-069` ｜ **输入条件（Input）**：`VaultModule` OpenAPI 与 `cloud-sync-kit`。
- **交付物（Deliverables）**：`cloud/web-portal/src/pages/VaultPage.tsx`、历史版本列表组件与测试。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/VaultPage.tsx`, `cloud/web-portal/src/components/vault/*`, `cloud/web-portal/src/i18n/*`, `cloud/web-portal/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；所有写操作带 CSRF Token；展示清晰版本摘要与回滚入口。
- **测试方法（Test）**：`npm run check` + RTL 交互与冲突状态测试。
- **失败条件（Fail）**：缺失跨设备冲突提示或直接暴露后端内部存储路径。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-072` · `[v4.0.0]` · 开发跨公网红蓝大厅与只读实时大屏观战席 `[Medium]`
- **目标（Goal）**：开发 `LobbyPage.tsx` 与 `SpectatorBoardPage.tsx`（房间筛选、阵营集结、教官控制台、ECharts 手绘科技态势图），**严格落实观战席只读边界，零向红/蓝任一方 Fog-of-War 泄漏**。
- **前置依赖（Deps）**：`MS-065`, `MS-069` ｜ **输入条件（Input）**：`ArenaModule` 权威房间与 ECharts 主题。
- **交付物（Deliverables）**：`LobbyPage.tsx`、`SpectatorBoardPage.tsx`、态势图组件与权限边界单测。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/LobbyPage.tsx`, `SpectatorBoardPage.tsx`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；观战界面无任何可写入/干扰指令控件；60 FPS 态势更新不触发整页重渲染。
- **测试方法（Test）**：`npm run check` + RTL 观战只读断言 + 双语扫描。
- **失败条件（Fail）**：观战态暴露可控操作按钮或高频推送导致页面卡顿。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (大厅、阵营与观战图表指标 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-073` · `[v4.0.0]` · 开发零泄露云端盲测挑战中心与战队积分榜 `[Medium]`
- **目标（Goal）**：开发 `BlindChallengesPage.tsx`：蓝方发布黑盒靶场、红队黑盒攻防沙盘、服务端动态 Flag 提交验真（显示限频与结果）与战队排行榜。
- **前置依赖（Deps）**：`MS-065`, `MS-069` ｜ **输入条件（Input）**：`BlindChallengeModule` API。
- **交付物（Deliverables）**：`cloud/web-portal/src/pages/BlindChallengesPage.tsx`、Flag 提交卡片与排行榜。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/BlindChallengesPage.tsx`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；浏览器 DevTools Network 面板中 0 出现蓝方拓扑密钥或明文 Flag。
- **测试方法（Test）**：`npm run check` + RTL 测试 + 模拟响应载荷零泄漏断言。
- **失败条件（Fail）**：前端请求返回完整未脱敏布防 JSON。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-074` · `[v4.0.0]` · 集成 Yjs CRDT 同阵营协同画布标注原型 `[Medium]`
- **目标（Goal）**：按 ADR-016 集成 Yjs CRDT，仅用于同阵营成员实时协同画布标注与草图编辑（光标同屏、协作撤销），与服务端权威裁判状态彻底解耦隔离。
- **前置依赖（Deps）**：`MS-068`, `MS-069` ｜ **输入条件（Input）**：ADR-016 边界约定。
- **交付物（Deliverables）**：`cloud/web-portal/src/collab/YjsCollabSession.ts`、同阵营隔离通道校验与协同测试。
- **修改范围（Scope）**：`cloud/web-portal/src/collab/*`, `cloud/web-portal/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；红蓝双阵营 Yjs 房间完全隔离；协同撤销不破坏权威房间拓扑。
- **测试方法（Test）**：`npm run check` + 双客户端 Yjs 同步与阵营隔离单测。
- **失败条件（Fail）**：红方可订阅蓝方 Yjs 协作文档或协同修改绕过权威裁判。
- **回滚方案（Rollback）**：功能开关关闭协同层或 `git revert`。
- **i18n 核查**：`YES (协同在线状态与断连提示 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-075` · `[v4.0.0]` · 批次 2D Cloud Web 生产构建与本地同源端到端联调 `[High]`
- **目标（Goal）**：完成 `cloud/web-portal` 生产构建，同源对接本地 `cloud/control-plane` 运行 Playwright E2E 验证登录、双轨同步、双人红蓝实时房间、只读观战与零泄露盲测。
- **前置依赖（Deps）**：`MS-067`, `MS-070`, `MS-071`, `MS-072`, `MS-073`, `MS-074` ｜ **输入条件（Input）**：控制面与 Web 门户全量就绪。
- **交付物（Deliverables）**：`cloud/web-portal/tests/e2e/*` Playwright 联调用例与运行证据。
- **修改范围（Scope）**：`cloud/web-portal/tests/e2e/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 全部 9 项适用门禁绿灯；亮/暗 × EN/ZH 全屏无错。
- **测试方法（Test）**：生产构建 + 本地联调 Playwright E2E + `en-US` 0 CJK 扫。
- **失败条件（Fail）**：同源 Cookie/CSRF 失败、观战泄密或 E2E 任一步失败。
- **回滚方案（Rollback）**：阻断进入 GCP 部署，修复本地缺陷重跑。
- **i18n 核查**：`YES (Playwright 实测 EN/ZH 切换全链路)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 2E · Google Cloud 控制面 IaC 编排与首次上云实测（`MS-076` ～ `MS-080`）

#### `MS-076` · `[v4.0.0]` · 调研并设计控制面 OpenTofu/Terraform 与 9 身份最小权限 IAM 矩阵 `[High]`
- **目标（Goal）**：承接 `GATE-01-D-R2` 与 `GATE-01-G`，完成 Cloud Run v2 + 双命名 Firestore（`netsketch-app-db`/`netsketch-audit-db`）+ 双 GCS 桶 + Artifact Registry 清理策略 + Cloud KMS + 9 身份 IAM 矩阵的 IaC 蓝图。
- **前置依赖（Deps）**：`MS-009`, `GATE-01-G-BUDGET`, `MS-040` ｜ **输入条件（Input）**：`GATE-01-G` 成本治理方案与 `GATE-01-D-R2` 9 身份矩阵。
- **交付物（Deliverables）**：`cloud/infra/control-plane/ARCHITECTURE_IAM.md`。
- **修改范围（Scope）**：`cloud/infra/control-plane/ARCHITECTURE_IAM.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；0 Cloud NAT、0 Memorystore 常驻（v4 调试阶段延迟引入）、明确双命名 Firestore 库无免费层预算明细。
- **测试方法（Test）**：对照 `GATE-01-C-R3`/`D-R2`/`G` 逐项核对 IAM 与计费边界。
- **失败条件（Fail）**：出现过度宽泛 `roles/editor`/`roles/owner` 或漏配硬配额。
- **回滚方案（Rollback）**：修订架构文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-077` · `[v4.0.0]` · 编写 `cloud/infra/control-plane/` OpenTofu/Terraform 声明式模板 `[P0-Critical]`
- **目标（Goal）**：编写可复现 IaC 代码：Cloud Run v2（`--min-instances=0`、`--max-instances=1` 调试默认且不视其为绝对安全锁、`--vpc-egress=private-ranges-only` 预留）、双命名 Firestore、双 GCS 桶（业务桶生命周期 + 测试期 1 天保留审计桶）、Artifact Registry 镜像清理策略、Billing Budget 告警与硬配额清单。
- **前置依赖（Deps）**：`MS-057`, `MS-060`, `MS-076` ｜ **输入条件（Input）**：控制面镜像规范 + 9 身份 IAM 矩阵 + `GATE-01-G`。
- **交付物（Deliverables）**：`cloud/infra/control-plane/*.tf`、变量模板与静态检查报告。
- **修改范围（Scope）**：`cloud/infra/control-plane/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（静态校验子集：`terraform fmt/validate` + `tflint`/安全策略扫，不触及云端 apply）通过；**绝不在调试脚本中自动执行不可逆生产 Bucket Lock**。
- **测试方法（Test）**：`tofu/terraform fmt -check` + `validate` + 策略扫描（0 明文密钥/0 宽泛 IAM）。
- **失败条件（Fail）**：含硬编码项目凭据、误锁永久 Bucket Lock 或缺镜像清理策略。
- **回滚方案（Rollback）**：`git revert <commit>`（未部署云端资源）。
- **i18n 核查**：`N/A (基础设施 HCL 模板)` ｜ **人工审批**：`YES (Hard Stop + Cost & Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-078` · `[v4.0.0]` · GCP 控制面上云前 `gcloud` 四步安全预演与预算审批硬门禁 `[P0-Critical]`
- **目标（Goal）**：严格执行 `gcloud` 四步安全协议（叶级 `gcloud help` 校验 → 参数与项目/区域核实 → `terraform plan` / `--dry-run` 预演 → 汇总待启用 API、9 身份 IAM、Billing Budget 与 **HK\$1,000 阶段预算上限**呈报书面授权）。
- **前置依赖（Deps）**：`MS-067`, `MS-075`, `MS-077` ｜ **输入条件（Input）**：本地控制面/Web 联调全绿 + 校验通过的 IaC 模板 + `GATE-01-G`。
- **交付物（Deliverables）**：`docs/milestones/GCP_CONTROL_PLANE_DEPLOY_PLAN.md`（含脱敏 `plan` 摘要与预算检查单）。
- **修改范围（Scope）**：`docs/milestones/GCP_CONTROL_PLANE_DEPLOY_PLAN.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + `gcloud` 护栏全通过；**未获项目负责人明确书面授权绝不执行任何云端创建命令**。
- **测试方法（Test）**：实跑只读 `gcloud help` + `terraform plan`（0 写入云端）并留存输出。
- **失败条件（Fail）**：跳过 `gcloud help` 或未经授权私自 `apply`。
- **回滚方案（Rollback）**：零云端副作用，直接修订预演方案。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Explicit GCP Billing & Deploy Authorization)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-079` · `[v4.0.0]` · 部署控制面与同源 Cloud Web 至 GCP 并执行 `CLOUD-V01` 网络实测 `[P0-Critical]`
- **目标（Goal）**：获授权后部署 Cloud Run 控制面 + 同源 Web Portal + 双命名 Firestore + GCS 桶，配置 Google OAuth 回调域名，实测 `CLOUD-V01`（公网 OAuth/JWKS DNS+TLS 出口、HTTPS/WSS 连通、Cloud Run 活跃 WS 行为）与 `CLOUD-V15` 双命名库计费观测起点。
- **前置依赖（Deps）**：`MS-078` ｜ **输入条件（Input）**：书面 GCP 部署授权 + 预演通过的 IaC。
- **交付物（Deliverables）**：线上可访问测试环境与 `CLOUD-V01` 实测证据包。
- **修改范围（Scope）**：`cloud/infra/control-plane/*`（仅必要配置微调）, `docs/milestones/V4_CLOUD_V01_EVIDENCE.md`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；`CLOUD-V01` 产出真实 DNS/TLS/路由证据（非仅 HTTP 200）；确认 0 意外公网暴露或默认 SA 越权。
- **测试方法（Test）**：实跑健康探针、OAuth 跳转、WSS 握手与 GCP 控制台日志/配额核查。
- **失败条件（Fail）**：CORS/Cookie/OAuth 失败、账单出现异常常驻计费项或权限超配。
- **回滚方案（Rollback）**：立即执行 `terraform destroy` 或下线 Cloud Run Revision 归零成本。
- **i18n 核查**：`YES (实测线上 Web Portal EN/ZH 切换与登录页零中文残留)` ｜ **人工审批**：`YES (Hard Stop + Cloud Ops Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-080` · `[v4.0.0]` · v4.0.0 里程碑总验收（`CLOUD-V01`～`V18` 实测与诚实账单核算） `[P0-Critical]`
- **目标（Goal）**：使用真实双账号从桌面端与 Cloud Web 实测跨设备同步、三向冲突合并、跨公网红蓝权威房间、Socket 恢复重验（`CLOUD-V13`）、CSRF（`CLOUD-V14`）、孤儿 Blob 回收（`CLOUD-V16`）与**双命名 Firestore + Active WS 真实账单核算（`CLOUD-V15`，严禁虚称“账单接近 \$0”）**。
- **前置依赖（Deps）**：`MS-079` ｜ **输入条件（Input）**：线上控制面与桌面端联调环境就绪。
- **交付物（Deliverables）**：《v4.0.0 里程碑总验收与真实云端计费报告》（含 `CLOUD-V01`～`V18` 逐项实测表）。
- **修改范围（Scope）**：`docs/milestones/V4_0_0_ACCEPTANCE.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A`）** 全绿；`CLOUD-V01`～`V18` 全量实测留证；实际账单净消耗处于 `GATE-01-G` Phase-2 预算红线内。
- **测试方法（Test）**：双端实机全链路测试 + GCP Billing 报表导出核对。
- **失败条件（Fail）**：任一 `CLOUD-V*` 安全测试失败或成本超阶段预算上限未触发熔断。
- **回滚方案（Rollback）**：暂停云端非必要实例，修复缺陷后复验。
- **i18n 核查**：`YES (桌面端 + Cloud Web 全流程 EN/ZH 实测 0 漏翻)` ｜ **人工审批**：`YES (Hard Stop + Milestone Release Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

## 🔶 大阶段三（v5.0.0）：真实 OS / 内核 / 域控 / 容器化实战靶场与双人云端实测（`MS-081` ～ `MS-125`）

### 3A · 真实容器实战靶场开源生态深研与契约冻结（`MS-081` ～ `MS-088`）

#### `MS-081` · `[v5.0.0]` · 调研 Containerlab、Linux 网络命名空间与双栈零外泄边界 `[High]`
- **目标（Goal）**：调研 Nokia Containerlab 拓扑规范、`veth`/netns 隔离与宿主机 IPv4/IPv6 nftables 策略（覆盖 `169.254.169.254/32` 与 `fd20:ce::254/128`），固化 GCP AUP 隔离边界与镜像供应安全清单。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：ADR-010 与 `GATE-01-C-R3`。
- **交付物（Deliverables）**：`docs/architecture/range/CONTAINERLAB_ISOLATION_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/CONTAINERLAB_ISOLATION_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确容器不挂载宿主机 Docker Socket、不享有公网出口、且单 VM 仅适用于同组织受信任切磋。
- **测试方法（Test）**：对照 Containerlab 官方文档与 `GATE-01-C-R3` 核查。
- **失败条件（Fail）**：遗漏 IPv6 Metadata `fd20:ce::254` 或宣称普通容器等同独立 VM 边界。
- **回滚方案（Rollback）**：修订规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-082` · `[v5.0.0]` · 调研 FRRouting (FRR) 官方容器镜像与 `vtysh` 接口 `[Low]`
- **目标（Goal）**：验证 `frrouting/frr` 官方镜像的 `daemons`/`frr.conf` 挂载、BGP/OSPF/RPKI 最小权限能力集合（`CAP_NET_ADMIN`/`CAP_NET_RAW`）与 `vtysh` JSON 查询接口。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：ADR-010。
- **交付物（Deliverables）**：`docs/architecture/range/FRR_INTEGRATION_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/FRR_INTEGRATION_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；记录最小 Linux Capabilities 需求与加固内核兼容待测项（关联 `RISK-C04`）。
- **测试方法（Test）**：核对 FRR 官方容器与安全文档。
- **失败条件（Fail）**：盲目要求 `--privileged` 运行 FRR 容器。
- **回滚方案（Rollback）**：修订规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-083` · `[v5.0.0]` · 调研 Suricata 7 与 Zeek 容器旁路/串联日志格式 `[Low]`
- **目标（Goal）**：验证 Suricata 7（`eve.json` + `--enable-profiling` 检查）与 Zeek（`conn`/`dns`/`http`/`ssl`/`kerberos`/`smb` JSON 日志 + `extract_files`）在容器网桥中的部署模式与校验和设置。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：ADR-010 与 `GATE-01-E`。
- **交付物（Deliverables）**：`docs/architecture/range/IDS_SENSOR_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/IDS_SENSOR_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 `-k none` / `-C` 校验和配置与遥测吞吐限流策略。
- **测试方法（Test）**：核对 Suricata 7 与 Zeek 官方文档。
- **失败条件（Fail）**：遗漏网卡卸载校验和问题导致静默丢包。
- **回滚方案（Rollback）**：修订规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-084` · `[v5.0.0]` · 调研 Samba 4 AD DC 精简容器化与 16GB RAM 内存预算 `[Medium]`
- **目标（Goal）**：调研开源 Samba 4 AD DC（Kerberos/LDAP/SMB）最小化容器配置，确保可稳定部署于 16 GB RAM 靶场 VM 且明确其在非特权容器下的兼容性待验证项（关联 `RISK-C04`）。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：ADR-010 与 16 GB 单 VM 资源预算。
- **交付物（Deliverables）**：`docs/architecture/range/SAMBA_AD_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/SAMBA_AD_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 Kerberos/SMB Signing/SPN 配置边界与加固内核兼容待 PoC 标记 `UNVERIFIED`。
- **测试方法（Test）**：核对 Samba4 官方文档与社区容器案例。
- **失败条件（Fail）**：未经 PoC 即宣称非特权容器 100% 兼容 Samba4 AD。
- **回滚方案（Rollback）**：修订规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-085` · `[v5.0.0]` · 调研开源漏洞靶机、蜜罐与精简红队容器镜像组合与摘要锁 `[Medium]`
- **目标（Goal）**：选型并固化 OWASP Juice Shop、DVWA/WebGoat、OpenCanary 及精简红队工具镜像（`nmap`/`impacket`/`sqlmap`/`curl`/`tshark`/`wireguard-tools`），强制采用 **镜像不可变 `@sha256:` Digest 锁定与 SBOM 扫描**，适配 Packer 预烘焙镜像体积预算。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：`GATE-01-C-R3` 镜像供应链安全要求。
- **交付物（Deliverables）**：`docs/architecture/range/TARGET_IMAGES_MANIFEST.md`。
- **修改范围（Scope）**：`docs/architecture/range/TARGET_IMAGES_MANIFEST.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；所有基础镜像均按 `@sha256:` 摘要锁定且明确估算磁盘占用（关联 `RISK-C05`）。
- **测试方法（Test）**：核查各开源靶机官方仓库许可证与资源占用文档。
- **失败条件（Fail）**：使用浮动 `:latest` 标签或引入不明来源私有镜像。
- **回滚方案（Rollback）**：修订镜像清单文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-086` · `[v5.0.0]` · 调研 `@xterm/xterm` 与 WebSocket 二进制 PTY 复用及只读观战协议 `[Medium]`
- **目标（Goal）**：参考 Kubernetes exec / ttyd 开源协议，设计双向二进制 PTY 帧格式（stdin/stdout/resize/heartbeat），重点明确**只读观战镜像流严格丢弃一切 stdin 帧**与服务端单会话并发流上限。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：`GATE-01-E` 观战只读要求与 ADR-008。
- **交付物（Deliverables）**：`docs/architecture/range/PTY_MULTIPLEX_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/PTY_MULTIPLEX_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；含 ANSI 色彩、Resize、背压限流与只读观战强阻断契约。
- **测试方法（Test）**：核对 `@xterm/xterm` 与开源 PTY 协议规范。
- **失败条件（Fail）**：未定义观战只读帧拒绝语义或无背压保护导致内存爆涨。
- **回滚方案（Rollback）**：修订 PTY 规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-087` · `[v5.0.0]` · 调研 `tshark` 流式抓包与低带宽背压采样协议 `[Low]`
- **目标（Goal）**：调研 `tshark -T ek`/`-T json` 实时抓包摘要流式回传、单场次抓包体积上限（如防磁盘打满）与标准 `.pcapng` 经控制面受控归档流程。
- **前置依赖（Deps）**：`MS-007`, `MS-040` ｜ **输入条件（Input）**：`GATE-01-C-R3` 零 SA Range VM 通信约束（严禁 Range VM 直传 GCS！）。
- **交付物（Deliverables）**：`docs/architecture/range/TSHARK_CAPTURE_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/range/TSHARK_CAPTURE_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确 `.pcapng` 由控制面经 mTLS 通道拉取后代为写入业务 GCS，Range VM 零 GCS 写权限。
- **测试方法（Test）**：对照 `GATE-01-C-R3` 通信路径与 `tshark` 官方手册核查。
- **失败条件（Fail）**：仍设计由 Range VM 直接携带 SA 上传 `.pcapng` 至 GCS。
- **回滚方案（Rollback）**：修订抓包规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-088` · `[v5.0.0]` · 冻结《混合双模数据面与真机遥测契约》（ADR-017） `[High]`
- **目标（Goal）**：综合 `MS-081`–`MS-087` 与 `GATE-01-B`/`C-R3`/`E`，冻结 `ADR-017`：统一 `IDataPlaneDriver`（8 方法 + 3 个 ISP 扩展接口，普通用户禁调 `emergencyKill`）、`LiveTelemetryEvent`（强制透传 `attestationTier`）与生命周期/超时/释放契约。
- **前置依赖（Deps）**：`MS-081`, `MS-082`, `MS-083`, `MS-084`, `MS-085`, `MS-086`, `MS-087` ｜ **输入条件（Input）**：3A 全部调研文档 + `GATE-01-B` 约束 #1/#2 + `GATE-01-C-R3`。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-017-dataplane-telemetry-contract.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-017-dataplane-telemetry-contract.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；0 跨进程共享非序列化对象；与 `GATE-01-B`/`C-R3`/`E` 零矛盾。
- **测试方法（Test）**：跨文档一致性逐条检查。
- **失败条件（Fail）**：`IDataPlaneDriver` 接口数与实现不一致或遗漏 `attestationTier` 字段。
- **回滚方案（Rollback）**：修订 ADR-017。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 3B · 统一数据面驱动层 `packages/dataplane-kit` 与 `@xterm/xterm` 真终端（`MS-089` ～ `MS-097`）

#### `MS-089` · `[v5.0.0]` · 创建独立包 `packages/dataplane-kit` 与能力分层驱动契约 `[High]`
- **目标（Goal）**：落实 `GATE-01-B` 约束 #1/#2：创建 `@netsketch/dataplane-kit`，定义精确 8 方法基础契约 `IDataPlaneDriver` + 3 个可选 ISP 扩展接口（`IPtyCapableDriver`/`IPcapCapableDriver`/`IPrivilegedKillCapableDriver`，**将 `emergencyKill` 隔离至仅服务端特权扩展接口，普通用户客户端绝无此方法**）与 Zod DTO。
- **前置依赖（Deps）**：`MS-036`, `MS-088` ｜ **输入条件（Input）**：ADR-017 与 `GATE-01-B` 约束 #1/#2。
- **交付物（Deliverables）**：`packages/dataplane-kit/package.json`、`src/contracts/*` 与契约单测。
- **修改范围（Scope）**：`packages/dataplane-kit/*`, `eslint.config.*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；所有跨边界参数均为可 JSON/Zod 校验纯 DTO；客户端 `LabDeployRequest` 不含可信 `resourceQuota`/`leaseTtlSeconds`。
- **测试方法（Test）**：`npm run check` + DTO Schema 与类型窄化单测。
- **失败条件（Fail）**：普通用户接口暴露 `emergencyKill` 或泄漏运行时类实例跨 IPC。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯抽象驱动契约)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-090` · `[v5.0.0]` · 实现 `InMemorySimDriver` 保障离线轻量仿真无缝共存 `[Medium]`
- **目标（Goal）**：封装 `@netsketch/net-core` `NetworkWorld` 实现 `InMemorySimDriver`，确保零容器依赖的单机离线仿真完整可用，与真机模式共享统一状态与事件订阅接口。
- **前置依赖（Deps）**：`MS-058`, `MS-089` ｜ **输入条件（Input）**：`net-core` + `dataplane-kit` 契约。
- **交付物（Deliverables）**：`packages/dataplane-kit/src/drivers/InMemorySimDriver.ts` 与生命周期 `dispose()` 单测。
- **修改范围（Scope）**：`packages/dataplane-kit/src/drivers/*`, `packages/dataplane-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；启停/重置/状态查询/资源释放 100% 幂等无泄漏。
- **测试方法（Test）**：`npm run check` + 驱动生命周期与事件流单测。
- **失败条件（Fail）**：退化既有内存仿真性能或破坏多实例隔离。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯驱动实现)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-091` · `[v5.0.0]` · 实现 `LocalContainerDriver` 驱动本机受控 Docker/Containerlab `[High]`
- **目标（Goal）**：实现 `LocalContainerDriver`，通过受权限中心保护的 Electron IPC 驱动本机受控 Docker/WSL2 Containerlab，支持启动前环境探测诊断与无 Docker 优雅降级。
- **前置依赖（Deps）**：`MS-089`, `MS-093` ｜ **输入条件（Input）**：安全主进程容器桥接 `MS-093`。
- **交付物（Deliverables）**：`packages/dataplane-kit/src/drivers/LocalContainerDriver.ts` 与 Mock IPC 单测。
- **修改范围（Scope）**：`packages/dataplane-kit/src/drivers/*`, `packages/dataplane-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；本机未安装 Docker/Containerlab 时返回结构化诊断指引而非崩溃；明确提示本机容器仅作单人受控开发/练习。
- **测试方法（Test）**：`npm run check` + Mock IPC 成功/降级/超时单测。
- **失败条件（Fail）**：渲染进程直接拼装 Shell 命令或绕过权限中心审批。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (本机容器环境缺失与诊断指引 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-092` · `[v5.0.0]` · 实现 `CloudRangeDriver` 对接 GCP 控制面按需靶场与 PTY 隧道 `[High]`
- **目标（Goal）**：实现 `CloudRangeDriver`，通过认证 REST + Socket.IO 对接云端控制面（不直接连接 Range VM），完整处理租约心跳、服务端下发实际 TTL/配额、断线恢复与异常回收，**不暴露普通用户 `emergencyKill`**。
- **前置依赖（Deps）**：`MS-080`, `MS-089` ｜ **输入条件（Input）**：v4.0 云端控制面契约 + `dataplane-kit`。
- **交付物（Deliverables）**：`packages/dataplane-kit/src/drivers/CloudRangeDriver.ts` 与 Mock 服务端单测。
- **修改范围（Scope）**：`packages/dataplane-kit/src/drivers/*`, `packages/dataplane-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；客户端展示的 TTL 与配额完全以服务端下发为准；断线自动重连并同步最新场次状态。
- **测试方法（Test）**：`npm run check` + Mock Socket.IO 断线/配额拒绝/TTL 过期单测。
- **失败条件（Fail）**：允许客户端直连 GCE IP 或伪造配额字段。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (返回状态码供 UI 双语展示)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-093` · `[v5.0.0]` · 构建 Electron 本机安全容器桥接（纯 `execFile` + 镜像白名单 + 权限锁） `[P0-Critical]`
- **目标（Goal）**：新增 `electron/containerBridge.cjs` 与 `electron/ipcContainers.cjs`：严禁 `shell: true`，强制参数化 `execFile`、镜像 `@sha256:` 白名单、容器 ID 严格正则、`--cap-drop=ALL` 最小权限，并强绑定 `PermissionCenter` 审批门禁。
- **前置依赖（Deps）**：`MS-037`, `MS-088` ｜ **输入条件（Input）**：`electron/permissionCenter.cjs` + ADR-017。
- **交付物（Deliverables）**：`electron/containerBridge.cjs`、`electron/ipcContainers.cjs` 与命令注入/未审批拒绝负向单测。
- **修改范围（Scope）**：`electron/containerBridge.cjs`, `electron/ipcContainers.cjs`, `electron/preload.cjs`, `tests/unit/*`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 通过；传入含 `; | $() ..` 及反引号的恶意容器名/路径 100% 拒收；未在权限中心勾选授权时 100% 拒绝执行；全仓 0 `shell: true`。
- **测试方法（Test）**：`npm run check` + 命令注入、越权镜像与未审批拦截负向单测。
- **失败条件（Fail）**：使用 `exec`/`shell: true`、允许拉取任意非白名单镜像或跳过权限检查。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (权限中心容器编排审批提示与错误原因 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-094` · `[v5.0.0]` · 在 `sketch-ui-kit` 构建手绘科技黑板风 `@xterm/xterm` 真终端组件 `[Medium]`
- **目标（Goal）**：基于成熟 `@xterm/xterm`（+ `fit`/`search`/`webgl` 插件）在 `packages/sketch-ui-kit` 构建可复用 `TacticalTerminal.tsx`，定制暗夜蓝图与手绘稿纸终端配色并支持只读观战模式锁。
- **前置依赖（Deps）**：`MS-005`, `MS-036`, `MS-086` ｜ **输入条件（Input）**：ADR-008 + `sketch-ui-kit` + PTY 规格。
- **交付物（Deliverables）**：`packages/sketch-ui-kit/src/TacticalTerminal.tsx`、只读模式与 Resize 单测。
- **修改范围（Scope）**：`packages/sketch-ui-kit/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；只读模式下 `disableStdin: true` 且绝不触发 `onData` 回调；Resize 无崩溃且正确销毁 WebGL 上下文防内存泄漏。
- **测试方法（Test）**：`npm run check` + RTL 组件与只读断言单测 + `sketch-ui-kit` 生产打包 CSS 完整检查。
- **失败条件（Fail）**：只读模式可输入字符或销毁组件泄漏事件监听器。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (终端工具栏搜索/清屏/只读徽章 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-095` · `[v5.0.0]` · 升级 `HostTerminal` 支持双模传输与红蓝双屏真终端 `[Medium]`
- **目标（Goal）**：升级 `HostTerminal.tsx` 封装 `SimShellTransport`（内存仿真）与 `LivePtyTransport`（真实容器 Bash/`vtysh`），支持分屏切换并清晰显示当前处于仿真还是真机数据面。
- **前置依赖（Deps）**：`MS-090`, `MS-091`, `MS-092`, `MS-094` ｜ **输入条件（Input）**：3 大驱动与 `TacticalTerminal`。
- **交付物（Deliverables）**：重构后的 `HostTerminal.tsx`、传输适配器与双语文案。
- **修改范围（Scope）**：`src/components/terminal/*`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；从仿真无缝切换至真机 PTY 零状态残留；清楚标注 `[SIM]` / `[LOCAL]` / `[CLOUD LIVE]` 边界。
- **测试方法（Test）**：`npm run check` + RTL 双模切换单测 + 双语扫描。
- **失败条件（Fail）**：切换模式后旧定时器/WebSocket 句柄未释放。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-096` · `[v5.0.0]` · 构建数据面模式切换器与 `LiveRuntimeBridgeModal` `[Medium]`
- **目标（Goal）**：新增 `LiveRuntimeBridgeModal.tsx` 与顶栏切换器（`[SIM]`/`[LOCAL DOCKER]`/`[GCP LIVE]`），可视化展示部署阶段、服务端下发的真实 TTL 倒计时、单场信任提示与健康状态。
- **前置依赖（Deps）**：`MS-090`, `MS-091`, `MS-092` ｜ **输入条件（Input）**：3 大驱动状态 DTO。
- **交付物（Deliverables）**：`LiveRuntimeBridgeModal.tsx`、顶栏切换器、双语键与 RTL 单测。
- **修改范围（Scope）**：`src/components/modals/LiveRuntimeBridgeModal.tsx`, `src/components/TopBar.tsx`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；普通用户界面绝不出现未授权全局急停按钮；TTL 倒计时以服务端时间戳校准。
- **测试方法（Test）**：`npm run check` + RTL 渲染与双语零中文残留检查。
- **失败条件（Fail）**：UI 展示伪造本地计算配额或英文模式出现中文。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-097` · `[v5.0.0]` · 批次 3B `dataplane-kit` 与本机安全桥接全量验收 `[High]`
- **目标（Goal）**：编写 `packages/dataplane-kit/tests/` 与 `tests/unit/m5.container.security.test.ts`，锁定命令注入拦截、镜像白名单、普通用户不可调 `emergencyKill`、双模热切换与 PTY 断线重连。
- **前置依赖（Deps）**：`MS-091`, `MS-092`, `MS-093`, `MS-095`, `MS-096` ｜ **输入条件（Input）**：3B 全部实现完成。
- **交付物（Deliverables）**：`packages/dataplane-kit/tests/*`、`tests/unit/m5.container.security.test.ts`。
- **修改范围（Scope）**：`packages/dataplane-kit/tests/*`, `tests/unit/m5.container.security.test.ts`。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` + `QA-CORE-OOP` 全绿；诚实标注实机容器项若无本机 Docker 则为 Mock 集成测试（`TESTED (MOCK)`）。
- **测试方法（Test）**：`npm run check` + `npm run build` + 全量安全单测。
- **失败条件（Fail）**：任一注入/越权负向测试失败。
- **回滚方案（Rollback）**：修复 3B 对应缺陷后重跑。
- **i18n 核查**：`YES (复核 3B 全部 UI 双语 0 遗漏)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 3C · 真实容器宿主机代理工程 `cloud/range-agent/`（零 SA / 控制面发起 mTLS）（`MS-098` ～ `MS-109`）

#### `MS-098` · `[v5.0.0]` · 初始化独立 OOP 工程 `cloud/range-agent/` 骨架 `[Medium]`
- **目标（Goal）**：初始化 `cloud/range-agent/`（TS `strict + noUncheckedIndexedAccess`、ESLint 单向锁与 ≤400 行、Pino 脱敏日志、Zod 入参白名单校验、最小权限运行规范）。
- **前置依赖（Deps）**：`MS-088` ｜ **输入条件（Input）**：ADR-017 与 `GATE-01-C-R3` Range Agent 权限模型。
- **交付物（Deliverables）**：`cloud/range-agent/` 骨架与配置 Schema 校验单测。
- **修改范围（Scope）**：`cloud/range-agent/*`, `package.json`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（骨架子集）通过；0 依赖任何 GCP SDK 凭据（Range VM 无 SA、不直连 GCP API）。
- **测试方法（Test）**：`npm run check` + 依赖清单审查（确认无 `@google-cloud/storage` / `firestore` 凭据直写依赖）。
- **失败条件（Fail）**：在 Range Agent 引入直写 GCS/Firestore 的云 SDK。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机后端守护进程)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-099` · `[v5.0.0]` · 构建 `TopologyCompiler`（画布 JSON → 原生 Containerlab `.clab.yml`） `[High]`
- **目标（Goal）**：构建 `TopologyCompiler`，将经过 Zod 校验的画布 DTO 无损编译为原生 `.clab.yml`，强制校验节点上限、锁定 `@sha256:` 白名单镜像、禁用特权模式与宿主机目录挂载。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-081`/`085` 规范与 `range-agent` 骨架。
- **交付物（Deliverables）**：`cloud/range-agent/src/compiler/TopologyCompiler.ts` 与恶意输入拒绝单测。
- **修改范围（Scope）**：`cloud/range-agent/src/compiler/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；试图注入 `--privileged`、`pid: host`、`/var/run/docker.sock` 或非白名单镜像 100% 拒编译。
- **测试方法（Test）**：`npm run check` + 恶意拓扑 YAML 注入负向单测。
- **失败条件（Fail）**：生成的 `.clab.yml` 允许挂载宿主机敏感路径或越权能力。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端拓扑编译器)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-100` · `[v5.0.0]` · 构建 FRR / nftables / Suricata 7 配置生成器集群 `[Medium]`
- **目标（Goal）**：实现 `FrrConfigGenerator`、`NftablesConfigGenerator`、`SuricataConfigGenerator`，采用严格转义与结构化 AST/模板生成合法配置文件，防配置注入攻击。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-082`/`083` 规格。
- **交付物（Deliverables）**：3 个配置生成器与配置注入负向单测。
- **修改范围（Scope）**：`cloud/range-agent/src/generators/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；输入非法换行/命令元字符 100% 拒绝；Suricata 配置默认启用 `-k none` 兼容项。
- **测试方法（Test）**：`npm run check` + 畸形规则与注入单测。
- **失败条件（Fail）**：字符串直接拼接导致配置指令逃逸。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端配置生成器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-101` · `[v5.0.0]` · 构建靶机与动态派生 Flag 受控注入编排器 `[High]`
- **目标（Goal）**：构建 `SambaAdProvisioner`、`WebTargetProvisioner`、`HoneypotProvisioner` 与动态 Flag 写入器：**仅接收控制面按场次经 mTLS 下发的已派生明文 Flag 写入目标容器路径，宿主机绝不接触 `serverSessionSecret`**。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-084`/`085` 规范 + `GATE-01-E` Flag 密钥保管边界。
- **交付物（Deliverables）**：3 个靶机编排器 + `DynamicFlagInjector.ts` 与单测。
- **修改范围（Scope）**：`cloud/range-agent/src/provisioners/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；动态 Flag 路径严限目标容器内白名单目录，无路径穿越；宿主机环境变量与磁盘 0 存主密钥。
- **测试方法（Test）**：`npm run check` + 路径穿越负向与容器注入模拟单测。
- **失败条件（Fail）**：静态硬编码 Flag 或允许写入容器外宿主机路径。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端靶机编排器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-102` · `[v5.0.0]` · 构建双栈 `NetworkIsolationGuard`（封死 IPv4/IPv6 Metadata 与出网纵深防御） `[P0-Critical]`
- **目标（Goal）**：落实 `GATE-01-C-R3`：构建宿主机 `nftables` 隔离策略生成器与计数采集器，作为**无 SA/无凭据核心防护之上的纵深防御**，在 `inet` 双栈表同时阻断容器子网访问公网、宿主机非授权端口、IPv4 `169.254.169.254/32` 与 **IPv6 ULA `fd20:ce::254/128`**，并挂接显式 `counter` 用于 `SEC-V02`/`V11` 实证计数。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`GATE-01-C-R3` R1-01/SEC-V02/SEC-V11 规格。
- **交付物（Deliverables）**：`cloud/range-agent/src/security/NetworkIsolationGuard.ts`、nftables 双栈规则集模板与规则校验单测。
- **修改范围（Scope）**：`cloud/range-agent/src/security/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；显式覆盖 IPv4 `169.254.169.254` 与 IPv6 `fd20:ce::254`（绝不错误归类为 `fe80::/10` 链路本地）；默认拒绝所有容器出向转发与宿主机访问。
- **测试方法（Test）**：`npm run check` + 规则语法与双栈覆盖断言单测（实机发包+抓包+计数器验证在 `MS-118`）。
- **失败条件（Fail）**：遗漏 IPv6 Metadata 地址或将 nftables 吹嘘成可抵御宿主机 root 攻陷的唯一防线。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机底层网络隔离模块)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-103` · `[v5.0.0]` · 构建 `ContainerLabRunner`（纯参数化 `execFile` + 资源配额 + 彻底清场） `[High]`
- **目标（Goal）**：实现 `ContainerLabRunner`，使用纯参数化 `execFile('containerlab', ...)`（禁 `shell: true`）执行部署、状态巡检与 `destroy --cleanup`，并实施单容器 CPU/Memory/PIDs 硬上限与执行超时强制中止。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：ADR-017 生命周期契约。
- **交付物（Deliverables）**：`cloud/range-agent/src/runtime/ContainerLabRunner.ts` 与超时/清场幂等单测。
- **修改范围（Scope）**：`cloud/range-agent/src/runtime/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；重复调用 `teardown` 100% 幂等；单进程部署超硬时限自动终止并清理残留网桥与临时目录。
- **测试方法（Test）**：`npm run check` + Mock `execFile` 超时、失败重试与幂等单测。
- **失败条件（Fail）**：使用字符串拼接 Shell 或销毁失败遗留僵尸容器/veth。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机容器运行器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-104` · `[v5.0.0]` · 构建受限白名单 `ContainerPtyManager`（严禁向用户暴露任意 Docker API） `[P0-Critical]`
- **目标（Goal）**：落实 `GATE-01-C-R3` Range Agent 权限红线：基于窄操作白名单实现受管容器交互 PTY 管理（**严禁透传原始 Docker Socket 或任意容器 `exec`/`create`/`inspect` 能力**），强校控制面签发短时角色凭证（红队绝不可连蓝队容器 PTY，观战者严格丢弃 stdin）。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-086` PTY 规格 + `GATE-01-C-R3` Range Agent 白名单约束。
- **交付物（Deliverables）**：`cloud/range-agent/src/pty/ContainerPtyManager.ts` 与跨阵营/观战写拦截负向单测。
- **修改范围（Scope）**：`cloud/range-agent/src/pty/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；容器白名单仅允许当前活跃场次已登记节点；跨阵营连接或观战 stdin 帧 100% 拒收并写审计事件。
- **测试方法（Test）**：`npm run check` + 越权容器 ID、跨阵营与观战写入负向单测。
- **失败条件（Fail）**：暴露通用 Docker API 代理或允许连接非本场次容器。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机 PTY 管理器)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-105` · `[v5.0.0]` · 构建 `SuricataEveAdapter` 与 `ZeekLogAdapter` 规范化遥测适配器 `[Medium]`
- **目标（Goal）**：实时读取容器产出的 `eve.json` 与 Zeek JSON 日志，转换为统一结构化遥测批次（带连续单调 `seqStart`/`seqEnd`、批次 `payloadHash` 与链式摘要），供控制面经 mTLS 拉取签收（**严禁宣称本地哈希链可抵御宿主机 root 整体重写**）。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-083` 规范 + `GATE-01-C-R3` Tier 1/2/3 模型。
- **交付物（Deliverables）**：`SuricataEveAdapter.ts`、`ZeekLogAdapter.ts`、`TelemetryBatchBuffer.ts` 与有界内存单测。
- **修改范围（Scope）**：`cloud/range-agent/src/telemetry/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；本地未同步缓冲有严格容量上限（标 `LOCAL_UNSYNCED` Tier 2），高负载下可控背压不致 OOM。
- **测试方法（Test）**：`npm run check` + 高频告警流背压与序列连续性单测。
- **失败条件（Fail）**：无界内存缓冲或日志解析崩毁主进程。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (遥测数据采集层)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-106` · `[v5.0.0]` · 构建 `TsharkPcapAdapter`（按需限额抓包并经 mTLS 受控回传） `[Medium]`
- **目标（Goal）**：按 `MS-087` 实现受管 `veth` 接口的按需 `tshark` 摘要流与体积受限 `.pcapng` 文件分段拉取接口，严禁抓包打满磁盘或由 Range VM 直连 GCS。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`MS-087` 规格。
- **交付物（Deliverables）**：`cloud/range-agent/src/pcap/TsharkPcapAdapter.ts` 与体积/接口白名单单测。
- **修改范围（Scope）**：`cloud/range-agent/src/pcap/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；仅允许抓当前场次受管 `veth` 接口（禁止抓宿主机管理口 `ens4` 窃听 mTLS 控制流！）；达到体积/时长硬上限自动停抓。
- **测试方法（Test）**：`npm run check` + 尝试抓取宿主机管理网卡负向拒收单测。
- **失败条件（Fail）**：允许对管理网卡或任意网卡抓包。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机抓包适配器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-107` · `[v5.0.0]` · 构建 `TtlWatchdogService`（90m 硬自毁 + 20m 闲置回收，与控制面急停权限分离） `[High]`
- **目标（Goal）**：实现宿主机侧 `TtlWatchdogService`（90 分钟硬上限 + 20 分钟无活跃连接自动清理容器并触发安全关机），同时明确其为**宿主机本地自毁兜底（不等同于服务端外部权威 Kill Switch）**，防止宿主机失陷后单点失效。
- **前置依赖（Deps）**：`MS-098` ｜ **输入条件（Input）**：`GATE-01-C-R3` Kill Switch 与 Watchdog 权限分离设计。
- **交付物（Deliverables）**：`cloud/range-agent/src/watchdog/TtlWatchdogService.ts` 与时间推进单测。
- **修改范围（Scope）**：`cloud/range-agent/src/watchdog/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；90m 硬上限不可被 Agent 自身配置绕过；与 `systemd` 硬自毁定时器形成双层本地兜底，外部强删由 `MS-114` 控制面独立负责。
- **测试方法（Test）**：`npm run check` + Fake Timers 验证 20m 闲置与 90m 硬超时触发销毁。
- **失败条件（Fail）**：续期请求可突破 90m 硬上限或销毁中途异常导致服务挂起。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (宿主机守护定时器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-108` · `[v5.0.0]` · 构建控制面发起型 mTLS `AgentServer`（零外联主动回调 + 窄操作白名单） `[P0-Critical]`
- **目标（Goal）**：承接 `GATE-01-C-R3` `R1-02`：构建仅监听私有 VPC 管理网卡的双向 mTLS `AgentServer`（Fastify + WebSocket），由**控制面经 Cloud Run Direct VPC Egress 主动发起双向 mTLS 长连接**（控制通道 + 遥测拉取通道），支持心跳、指数退避重连状态同步与严格请求白名单校验（`/deploy`/`/teardown`/`/pty`/`/telemetry/drain`/`/pcap`）。
- **前置依赖（Deps）**：`MS-099`, `MS-100`, `MS-101`, `MS-102`, `MS-103`, `MS-104`, `MS-105`, `MS-106`, `MS-107` ｜ **输入条件（Input）**：3C 全部子模块完成。
- **交付物（Deliverables）**：`cloud/range-agent/src/server/AgentServer.ts`、mTLS 验签中间件与双向连接断线恢复单测。
- **修改范围（Scope）**：`cloud/range-agent/src/server/*`, `cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；无合法控制面客户端证书或 CN/SAN 不匹配的连接 100% TLS 握手拒绝；Range Agent 绝不主动发起任何公网或控制面入站回调。
- **测试方法（Test）**：`npm run check` + 双向 mTLS 有效/无效/过期客户端证书集成单测。
- **失败条件（Fail）**：降级为明文 HTTP、跳过客户端证书 SAN 校验或暴露未授权调试端点。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (私有 mTLS 内部控制接口)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-109` · `[v5.0.0]` · 批次 3C `cloud/range-agent` 全量安全单元与 Mock 集成验收 `[High]`
- **目标（Goal）**：编写 `cloud/range-agent/tests/` 全套测试，覆盖恶意 `.clab.yml` 阻断、双栈 nftables 生成、管理网卡禁抓包、PTY 阵营隔离、mTLS 拒收与 90m Watchdog 熔断。
- **前置依赖（Deps）**：`MS-108` ｜ **输入条件（Input）**：`AgentServer` 整合完成。
- **交付物（Deliverables）**：`cloud/range-agent/tests/*` 全量安全测试套。
- **修改范围（Scope）**：`cloud/range-agent/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 本地安全单测/集成全绿；明确标 `TESTED (LOCAL MOCK)`，实机验证在 `MS-117`/`118`。
- **测试方法（Test）**：全量运行 `cloud/range-agent` lint/typecheck/unit/integration/build。
- **失败条件（Fail）**：任一安全边界负向测试失败。
- **回滚方案（Rollback）**：修复对应 3C 模块重跑。
- **i18n 核查**：`N/A (后端代理测试套)` ｜ **人工审批**：`YES (Hard Stop + Security Gate)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 3D · GCP 隔离靶场 IaC、Packer 黄金镜像与安全硬门禁（`MS-110` ～ `MS-118`）

#### `MS-110` · `[v5.0.0]` · 编写隔离靶场 IaC（专用项目/Tag + 零公网/零 NAT/零 SA VPC + 统一十身份 IAM） `[P0-Critical]`
- **目标（Goal）**：落实 `CON-01`、`GATE-01-C-R3` 与问题 C：编写 `cloud/infra/live-range/` OpenTofu/Terraform 模块——专用靶场项目隔离（或待 PoC 核实的受控 Resource Manager Tag）、双栈隔离 VPC（`netsketch-range-vpc`）、**0 Cloud NAT、0 公网 IP、0 Private Google Access、VM 强制 `--no-service-account --no-scopes`**，以及 **`cp-reaper-sa` 拆分双角色**（项目级无条件 `list` + 条件受限 `get/delete`）与严格三权分离的 **`cp-audit-signer`**（KMS）、**`cp-audit-writer`**（WORM GCS 创建/读回）、**`cp-checkpoint-writer`**（唯一写 `netsketch-audit-db` CAS）、`cp-audit-reconciler`、`cp-audit-retention-gc`。
- **前置依赖（Deps）**：`MS-077`, `MS-088`, `GATE-01-G-BUDGET` ｜ **输入条件（Input）**：`GATE-01-C-R3` + `GATE-01-G` 配额上限。
- **交付物（Deliverables）**：`cloud/infra/live-range/*.tf` 与静态安全扫描报告。
- **修改范围（Scope）**：`cloud/infra/live-range/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（静态子集：`validate`/`tflint`/IAM 最小权限审查）通过；0 Cloud NAT、0 VM Service Account、0 宽泛删除角色。
- **测试方法（Test）**：`tofu/terraform fmt -check` + `validate` + 静态策略断言 `service_account` 块为空且无 `access_config`。
- **失败条件（Fail）**：出现 Cloud NAT、VM SA、仅靠 `ns-range-` 前缀作唯一边界或将 `list` 放进受限条件导致不可枚举。
- **回滚方案（Rollback）**：`git revert <commit>`（未部署云端）。
- **i18n 核查**：`N/A (基础设施 HCL 模板)` ｜ **人工审批**：`YES (Hard Stop + P0 Security & Cost Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-111` · `[v5.0.0]` · 构建 Packer 离线预烘焙黄金镜像与最小加固启动脚本 `[P0-Critical]`
- **目标（Goal）**：落实 `CON-02` 与 `GATE-01-C-R3`：编写 Packer 黄金镜像模板（在隔离临时构建环境预烘焙加固 Linux、Docker、Containerlab、全部 `@sha256:` 锁定靶机镜像与 `range-agent`），配合极简启动脚本（开机仅加载宿主机双栈 nftables、注入本场次 mTLS 服务端证书、拉起 `AgentServer` 与 `systemd` 90m 自毁定时器，**运行时 0 公网镜像拉取、0 主动回调 Cloud Run**）。
- **前置依赖（Deps）**：`MS-102`, `MS-108`, `MS-109`, `MS-110` ｜ **输入条件（Input）**：`range-agent` 通过验收 + 靶机摘要清单。
- **交付物（Deliverables）**：`cloud/infra/packer/range-golden.pkr.hcl`、`cloud/infra/range-startup.sh` 与静态安全审查。
- **修改范围（Scope）**：`cloud/infra/packer/*`, `cloud/infra/range-startup.sh`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（静态子集：`packer validate` + `shellcheck`）通过；启动脚本中 0 `docker pull`/0 `curl` 回调公网/0 云端凭据写入。
- **测试方法（Test）**：`packer validate` + `shellcheck` + 静态关键词安全扫描（镜像大小/冷启动耗时待 `MS-117` 实测，现标 `UNVERIFIED`）。
- **失败条件（Fail）**：靶场 VM 启动时仍需公网拉镜像或向 Cloud Run 发起入站回调。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (Packer 镜像构建与启动脚本)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-112` · `[v5.0.0]` · 在控制面构建 `RangeOrchestratorModule`（服务端算配额/TTL + 零 SA VM + 动态 Flag 注入） `[P0-Critical]`
- **目标（Goal）**：使用 `@google-cloud/compute` 构建 `RangeOrchestratorModule`（绑定专用 `cp-orchestrator-sa`）：从黄金镜像按需拉起 Spot/Standard 零 SA/零公网 IP VM（磁盘强设 `autoDelete: true`）、**完全由服务端按已验签身份计算并发配额与最大 TTL（忽略客户端输入）**、通过控制面发起的 mTLS 通道注入派生动态 Flag（不泄露 `serverSessionSecret`），并妥善处理 Spot 抢占中断回收。
- **前置依赖（Deps）**：`MS-080`, `MS-110`, `MS-111` ｜ **输入条件（Input）**：v4 控制面 + 隔离 VPC + Packer 镜像规格。
- **交付物（Deliverables）**：`cloud/control-plane/src/range-orchestrator/*` 与 Mock GCE API 集成单测。
- **修改范围（Scope）**：`cloud/control-plane/src/range-orchestrator/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；创建请求强制 `serviceAccounts: []`、`networkInterfaces` 0 `accessConfigs`、`autoDelete: true`；超并发配额必拒；客户端篡改 TTL/配额 100% 忽略。
- **测试方法（Test）**：`npm run check` + Mock `@google-cloud/compute` 载荷结构与配额熔断断言单测。
- **失败条件（Fail）**：允许客户端指定镜像/SA/公网 IP 或突破硬并发上限。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端编排服务)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-113` · `[v5.0.0]` · 构建 `PtyProxyGateway` 与 `TelemetryDrainWorker`（12 步 GCS 412 + `cp-checkpoint-writer` CAS + KMS） `[P0-Critical]`
- **目标（Goal）**：承接 `GATE-01-C-R3` `R3-01`/`02`/`03`/`07` 与问题 C：
  1. `PtyProxyGateway`：经 Cloud Run Direct VPC Egress 发起双向 mTLS 透传已验权 PTY 与只读观战流；
  2. `TelemetryDrainWorker`：严格遵守三权分离——由 **`cp-audit-signer`**（Cloud KMS `ECDSA_NIST_P256_SHA_256`，支持历史 `cpKeyId` 轮换验签）签发 `Control-Plane Attested Audit Record`（明确 Receipt Integrity ≠ Event Authenticity）→ 由 **`cp-audit-writer`** 执行 **12 步 GCS `ifGenerationMatch=0` + `412` 读回主体与 `generation`/`payloadHash`/`cpSignature` 核验（对 `netsketch-audit-db` 零写权）** → 由唯一授权身份 **`cp-checkpoint-writer`** 执行 **`netsketch-audit-db` 6 条不变量事务 CAS**（`SEC-V22`）并登记失败孤儿至 `audit_orphan_ledger`（绝不简单删除），仅在 CAS 成功后向 Agent 返回 ACK。
- **前置依赖（Deps）**：`MS-080`, `MS-108`, `MS-112` ｜ **输入条件（Input）**：`GATE-01-C-R3` `SEC-V17`/`V20`～`V26` 规格。
- **交付物（Deliverables）**：`PtyProxyGateway.ts`、`TelemetryDrainWorker.ts`、`OrphanAuditLedgerService.ts` 与全套并发/412/篡改/KMS 轮换集成单测。
- **修改范围（Scope）**：`cloud/control-plane/src/range-gateway/*`, `cloud/control-plane/src/audit-drain/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；模拟 `412` 内容不匹配时 100% 禁发 ACK 并进冲突流程；非连续 `seqStart` 或分叉 `prevCheckpointHash` 被事务 100% 拒绝；KMS 轮换新旧密钥均可验签。
- **测试方法（Test）**：`npm run check` + 模拟 `SEC-V17`/`V21`/`V24`/`V25`/`V26` 全套并发与崩溃恢复集成测试。
- **失败条件（Fail）**：遇 `412` 直接视为成功发 ACK、未验证对象主体、或在 checkpoint 更新前提前 ACK。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (控制面网关与审计管道)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-114` · `[v5.0.0]` · 构建四阶段权威 Kill Switch（`REVOKE→ISOLATE→DELETE→VERIFY`）与 `cp-reaper-sa` 清道夫 `[P0-Critical]`
- **目标（Goal）**：承接 `CON-03` 与 `GATE-01-C-R3` `R1-03`/`R2-03`/`R3-04`：实现独立于靶场宿主机的四阶段 Kill Switch（吊销凭据 → 防火墙隔离 → 调用 GCE 异步删除 API 并轮询 Operation 完成 → 核验 VM/磁盘/快照零残留），绑定 `cp-reaper-sa` 拆分双角色，强制核验归属标识（专用项目/Tag + `ns-range-` 前缀 + 数值 GCE Instance ID 匹配，绝不单靠前缀删除），并由 Cloud Scheduler 每 15 分钟自动巡检清场（**严禁未经实测承诺“秒级销毁 SLA”**）。
- **前置依赖（Deps）**：`MS-110`, `MS-112`, `MS-113` ｜ **输入条件（Input）**：`GATE-01-C-R3` Kill Switch 与 `SEC-V14`/`V15`/`V18`/`V23` 规格。
- **交付物（Deliverables）**：`KillSwitchOrchestrator.ts`、`OrphanReaperController.ts`、幂等重复触发与归属防误删单测。
- **修改范围（Scope）**：`cloud/control-plane/src/reaper/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；普通用户调用急停接口 100% 返 `403`（仅授权教官/管理员/Watchdog + Step-Up）；重复触发 100% 幂等；归属核验不符的资源 100% 拒删。
- **测试方法（Test）**：`npm run check` + 幂等、API 超时重试与非本系统同前缀资源拒删模拟单测（实云验证在 `MS-118`）。
- **失败条件（Fail）**：同步假定删除 API 返回即销毁完成、误删非 NetSketch 资源或普通学员可触发全局急停。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端急停与清道夫服务)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-115` · `[v5.0.0]` · 开发双端 `LiveRangeConsolePage`（实时港币估算、服务端 TTL 与授权急停台） `[Medium]`
- **目标（Goal）**：在 `cloud/web-portal` 与桌面端新增 `LiveRangeConsolePage.tsx`：可视化启停 Spot/Standard 靶场、展示基于 `GATE-01-G` 单价的预估每小时港币消耗、服务端真实 TTL、节点健康状态，并仅向授权教官/管理员展示带二次 Step-Up 确认的 Kill Switch。
- **前置依赖（Deps）**：`MS-096`, `MS-112`, `MS-114` ｜ **输入条件（Input）**：编排与急停 API + `sketch-ui-kit`。
- **交付物（Deliverables）**：`LiveRangeConsolePage.tsx`、EN/ZH 双语文案与权限视图单测。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/LiveRangeConsolePage.tsx`, `src/workspaces/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；普通学员视图 0 渲染全局急停按钮；明确展示当前模式信任提示（如单 VM 同组织切磋提示）与预估费用警告。
- **测试方法（Test）**：`npm run check` + RTL 角色权限视图单测 + `en-US` 0 CJK 扫。
- **失败条件（Fail）**：向无权用户暴露急停或误导性标称零成本。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-116` · `[v5.0.0]` · 真实靶场云端部署前 `gcloud` 四步预演、Packer 计划与成本授权门禁 `[P0-Critical]`
- **目标（Goal）**：严格执行 `gcloud` 四步安全协议（叶级 `gcloud help` 校验 → 参数/项目/区域核对 → `terraform plan` & `packer` 预演 → 呈报隔离 VPC、Packer 镜像存储/构建成本、Spot VM 单时费率与剩余 HK\$1,000 预算余量待您书面授权）。
- **前置依赖（Deps）**：`MS-110`, `MS-111`, `MS-112`, `MS-113`, `MS-114`, `MS-115` ｜ **输入条件（Input）**：3D 全部代码与 IaC 静态校验通过 + `GATE-01-G`。
- **交付物（Deliverables）**：`docs/milestones/GCP_LIVE_RANGE_DEPLOY_PLAN.md`。
- **修改范围（Scope）**：`docs/milestones/GCP_LIVE_RANGE_DEPLOY_PLAN.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + `gcloud` 护栏全绿；未获书面授权绝不执行云端构建或部署。
- **测试方法（Test）**：只读 `gcloud help` + `terraform plan` 留证。
- **失败条件（Fail）**：跳过安全预演或未核算 Packer 磁盘/镜像存储开销。
- **回滚方案（Rollback）**：零云端资源变更，直接修订方案。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Explicit GCP Live Range Billing & Security Authorization)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-117` · `[v5.0.0]` · 部署隔离靶场 VPC、构建 Packer 黄金镜像并实测单 VM 冷启与 Direct VPC mTLS（`PoC-01`/`02` 基础设施） `[P0-Critical]`
- **目标（Goal）**：获授权后部署 `live-range` VPC 与 9 身份 IAM，构建首个离线预烘焙 Packer 黄金镜像，实测单台零 SA/零公网 IP Spot VM 冷启动耗时、镜像磁盘体积与 Cloud Run Direct VPC Egress 主动 mTLS 双通道连通性（`SEC-V19`），并实测立即销毁零残留。
- **前置依赖（Deps）**：`MS-116` ｜ **输入条件（Input）**：书面 GCP 靶场部署授权。
- **交付物（Deliverables）**：可运行测试环境与《PoC-01/02 单机冷启与 Direct VPC mTLS 实测数据》（真实测量耗时、镜像大小、费用，绝不编造）。
- **修改范围（Scope）**：`cloud/infra/live-range/*`（仅必要校准）, `docs/milestones/V5_POC_BOOT_EVIDENCE.md`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；实测确认无公网 IP、无 NAT、无 SA 仍可由控制面经 Direct VPC Egress 建连 mTLS 并干净回收 VM+磁盘。
- **测试方法（Test）**：实跑部署→mTLS 心跳→断线恢复→Kill Switch 回收全流程并留存真实控制台/命令输出。
- **失败条件（Fail）**：Direct VPC Egress 无法直连私网 Range Agent、VM 启动失败或销毁后遗留孤儿磁盘。
- **回滚方案（Rollback）**：立即销毁测试 VM 与非必要镜像，暂停推进排查根因。
- **i18n 核查**：`N/A (云基础设施实测阶段)` ｜ **人工审批**：`YES (Hard Stop + Security PoC Review)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-118` · `[v5.0.0]` · 【绝对安全硬门禁】全量实测 `SEC-V01` ～ `SEC-V26` 真实靶场安全边界 `[P0-Critical]`
- **目标（Goal）**：落实 `CON-04` 与最高安全红线——**在任何真实攻防演练（`MS-119`–`MS-125`）启动之前，逐项实测并留证 `SEC-V01` ～ `SEC-V26`**：IPv4 `169.254.169.254` + IPv6 `fd20:ce::254` 双栈隔离（须结合抓包 + nftables 计数器 + 对端验证，**绝不以单次 ping 或 Direct VPC Egress 不支持的 Firewall Logs 充数**）、`SEC-V07` 按实际安全行为+errno 记录、无 Docker Socket、Agent 失陷权限边界、`SEC-V16` 本地日志重写检测、GCS `412` 读回校验、`netsketch-audit-db` 专用身份 CAS、KMS 轮换、`cp-reaper-sa` 对非 NetSketch 同前缀 `ns-range-` 资源的删除拒绝负向测试（`SEC-V18`/`V23`）、Kill Switch 异步删除零孤儿。
- **前置依赖（Deps）**：`MS-117` ｜ **输入条件（Input）**：单 VM 靶场与控制面联通就绪。
- **交付物（Deliverables）**：《`SEC-V01` ～ `SEC-V26` 实机安全边界渗透与负向验证报告》（逐项附抓包/计数器/IAM 拒绝原始输出）。
- **修改范围（Scope）**：`docs/milestones/V5_SEC_V01_V26_REPORT.md`（若发现缺陷须先回修对应安全模块并复测）。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（安全全项 26/26 实测 `POC-VERIFIED`）**；0 越权外联、0 Metadata 凭据泄漏、0 非 NetSketch 资源误删、0 伪造 ACK。
- **测试方法（Test）**：按 `GATE_01_CYBER_RANGE_SECURITY.md` 全部 26 条测试步骤实机逐项执行取证。
- **失败条件（Fail）**：**`SEC-V01`～`V26` 任一项未通过或缺失原始证据，即刻绝对阻断 `MS-119`～`MS-125` 全部后续实战阶段！**
- **回滚方案（Rollback）**：立刻回收测试 VM，退回 `MS-102`/`110`/`113`/`114` 根治漏洞后重新执行全套 `MS-118`。
- **i18n 核查**：`DOC-BILINGUAL (安全实测报告双语术语规范)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Gate Sign-Off — Unlocks MS-119..125)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 3E · 真实攻防实战靶场模板与同组织受信任双人云端对抗实测（`MS-119` ～ `MS-125`）

#### `MS-119` · `[v5.0.0]` · 构建实战模板 1：企业零信任多层攻防真机模板（含 Objective DAG 与动态 Flag） `[High]`
- **目标（Goal）**：承接 `CON-12`：构建 `TrainingScenarioSpecV2` 真机模板 1（真 Kali + 真 FRR + 真 Suricata 7/nftables NGFW + 真 OWASP Web 靶机 + 真 OpenCanary 蜜罐 + 真内网金库），完整嵌入多路径 Objective DAG、服务端动态 HMAC Flag 与红队多维隐蔽评分 Rubric。
- **前置依赖（Deps）**：`MS-118` ｜ **输入条件（Input）**：`MS-118` 全套 `SEC-V01`～`V26` 实测通过（解锁硬门禁）。
- **交付物（Deliverables）**：`scenarios/live/enterprise-zero-trust/*`、Objective DAG 清单与 EN/ZH 双语任务简报。
- **修改范围（Scope）**：`scenarios/live/enterprise-zero-trust/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `QA-UI-BILINGUAL` 通过；`TRAIN-V01`/`V02` 动态 Flag 与隐蔽分在本模板验证通过；0 静态写死 Flag。
- **测试方法（Test）**：模板 Schema 校验 + 沙箱靶场一键拉起与双路径验证 + EN/ZH 双语检查。
- **失败条件（Fail）**：模板无法在零外网打包镜像内离线启动或含静态硬编码 Flag。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (任务背景、目标说明、提示卡 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-120` · `[v5.0.0]` · 构建实战模板 2：Samba 4 AD 域控红蓝攻防真机模板 `[High]`
- **目标（Goal）**：构建真机模板 2（真实 Samba 4 AD Kerberos/LDAP/SMB 域控 + 加域 Linux/红队节点，支持真实 `impacket-GetNPUsers`/`GetUserSPNs`/NTLM Relay/SMB Signing 攻防与动态 Flag），同步验证 `RISK-C04` Samba4 在加固宿主机下的真实运行兼容性。
- **前置依赖（Deps）**：`MS-118` ｜ **输入条件（Input）**：`MS-118` 通过 + `MS-084` Samba4 规格。
- **交付物（Deliverables）**：`scenarios/live/samba-ad-range/*`、EN/ZH 简报与加固内核实测兼容记录。
- **修改范围（Scope）**：`scenarios/live/samba-ad-range/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `QA-UI-BILINGUAL` 通过；在 16 GB RAM 零外网靶场内稳定完成 AS-REP Roasting/Kerberoasting 与蓝队加固阻断复现。
- **测试方法（Test）**：实机容器靶场部署与红蓝核心链路实跑验证。
- **失败条件（Fail）**：Samba4 容器在非特权加固宿主下无法初始化域控且未记录可行替代方案。
- **回滚方案（Rollback）**：`git revert <commit>` 或按最小权限调整方案记录 ADR。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-121` · `[v5.0.0]` · 构建实战模板 3：云原生微服务与 IMDSv1/v2 隔离攻防真机模板 `[High]`
- **目标（Goal）**：构建真机模板 3（隔离靶场内部模拟 IMDSv1 vs IMDSv2 元数据代理 + Nginx SSRF 靶机 + nftables 微隔离），让学员安全演练 SSRF 窃取模拟凭据与 IMDSv2 Token 防护，同时确保与真实 GCP Metadata（`169.254.169.254`/`fd20:ce::254`）完全物理网络段解耦隔离。
- **前置依赖（Deps）**：`MS-118` ｜ **输入条件（Input）**：`MS-118` 通过。
- **交付物（Deliverables）**：`scenarios/live/cloud-ssrf-imds/*` 与双语简报。
- **修改范围（Scope）**：`scenarios/live/cloud-ssrf-imds/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `QA-UI-BILINGUAL` 通过；模拟 IMDS 使用专用演练内网地址（绝不放松真实宿主机 Metadata 拦截规则）。
- **测试方法（Test）**：实机复现 SSRF 演练 + 复验真实 GCP IPv4/IPv6 Metadata 仍 100% 被拒。
- **失败条件（Fail）**：为模拟 IMDS 而削弱真实宿主机 Metadata 防护。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-122` · `[v5.0.0]` · 构建实战模板 4：真机抗审查 DPI 与加密流量对抗模板 `[High]`
- **目标（Goal）**：构建真机模板 4（真 Xray-core / WireGuard 客户端与服务端容器 + 串联真实 Suricata 7 + Zeek + NetSketch USENIX-23 旁路审计节点），实操验证真实加密代理与多维 DPI 特征博弈。
- **前置依赖（Deps）**：`MS-118` ｜ **输入条件（Input）**：`MS-118` 通过。
- **交付物（Deliverables）**：`scenarios/live/dpi-evasion-range/*` 与双语简报。
- **修改范围（Scope）**：`scenarios/live/dpi-evasion-range/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `QA-UI-BILINGUAL` 通过；全流量封闭在隔离靶场内网 `veth` 零外泄，抓包 `.pcapng` 可被 `tshark` 完整解析。
- **测试方法（Test）**：实机拉起并核对 Suricata/Zeek/USENIX 遥测联动与 `.pcapng` 下载。
- **失败条件（Fail）**：代理流量逃逸至公网或无法采集到真实旁路流量。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-123` · `[v5.0.0]` · 真实双用户走 GCP 红蓝实战对抗实测（限定同组织受信任切磋边界） `[P0-Critical]`
- **目标（Goal）**：两个独立测试账号分别以 Red Ops 与 Blue SOC 身份（加 1 个只读观战/教官视角）连接 GCP 控制面与真机 Spot 靶场，端到端实测真双世界迷雾、真 Kali 实操渗透、蓝队 `nft`/Suricata 实时阻断、只读观战隔离（`TRAIN-V03`）、动态 Flag（`TRAIN-V01`）、隐蔽评分（`TRAIN-V02`）、WORM 审计签收与 `.pcapng` 下载解包。**明确声明：v5.0 单 VM 模式仅用于同组织受信任人员切磋，互不信任高对抗模式留待 v6.0 双 VM `Independent VM Isolation Boundary`（`MS-159`/`161`/`165`）！**
- **前置依赖（Deps）**：`MS-097`, `MS-115`, `MS-118`, `MS-119`, `MS-120`, `MS-121`, `MS-122` ｜ **输入条件（Input）**：4 套实战模板 + 全套 `SEC-V01`～`V26` 已绿。
- **交付物（Deliverables）**：《v5.0 双人真机实战对抗实测记录与抓包/审计取证包》。
- **修改范围（Scope）**：`docs/milestones/V5_DUAL_USER_LIVE_EXERCISE.md`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `TRAIN-V01`/`V02`/`V03` 实测通过；双端 UI 遥测同步流畅且 EN/ZH 双语正常；明确标注实测场景边界（`POC-VERIFIED`）。
- **测试方法（Test）**：真实双用户全流程对抗实操 + 导出 `.pcapng` 用 `tshark` 解包 + 核查 WORM 审计与 `netsketch-audit-db` checkpoint。
- **失败条件（Fail）**：双世界泄密、观战可写 PTY、蓝队规则不生效或审计链路断链。
- **回滚方案（Rollback）**：立即急停靶场，修复缺陷复演。
- **i18n 核查**：`YES (实测双人红蓝界面与复盘面板 EN/ZH 双语无残留)` ｜ **人工审批**：`YES (Hard Stop + Live Exercise Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-124` · `[v5.0.0]` · 实测容错、20m 闲置自动回收、Kill Switch 零残留与 GCP 真实账单核算 `[P0-Critical]`
- **目标（Goal）**：实测 VM 断连恢复、20 分钟闲置自动清理、授权 Kill Switch 四阶段清场后 GCE VM/磁盘/快照/公网 IP **0 孤儿残留**，并拉取 GCP 真实 Billing 报表核对本轮实测消耗（含双命名 Firestore + 60m Active WS + Packer 存储 + Spot VM）严守 HK\$1,000 调试基线。
- **前置依赖（Deps）**：`MS-123` ｜ **输入条件（Input）**：双人真机实测完成。
- **交付物（Deliverables）**：《v5.0 容错清理与 GCP 真实成本核算报告》（对比 `GATE-01-G` 预估模型与实际账单偏差）。
- **修改范围（Scope）**：`docs/milestones/V5_RESILIENCE_BILLING_REPORT.md`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` 通过；清场后 GCE 列表 0 残留实例与磁盘；累计实测净开销严格在 HK\$1,000 预算基线内。
- **测试方法（Test）**：实测强制断连/闲置等待/Kill Switch + `gcloud compute instances/disks/snapshots list` 0 残留取证 + Billing 导出。
- **失败条件（Fail）**：清场后遗留孤儿磁盘/VM 或未触发超额预算告警。
- **回滚方案（Rollback）**：人工介入清除遗留资源并立即修复 Reaper 逻辑。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Cost Audit Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-125` · `[v5.0.0]` · v5.0.0 里程碑总验收（Live Cyber Range `POC-VERIFIED` 封板） `[P0-Critical]`
- **目标（Goal）**：汇总 v5.0.0 全部交付物、安全验证（`SEC-V01`～`V26`）、双人实战证据与真实 GCP 成本核算，正式封板 v5.0.0 阶段（诚实区分 `POC-VERIFIED` 单 VM 信任边界与尚待 v6.0 补齐的检测工程/双 VM 多租户能力）。
- **前置依赖（Deps）**：`MS-124` ｜ **输入条件（Input）**：v5.0.0 全部 44 个前置微阶段批准通过。
- **交付物（Deliverables）**：《v5.0.0 真机实战靶场里程碑总验收报告》。
- **修改范围（Scope）**：`docs/milestones/V5_0_0_ACCEPTANCE.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A`）** 全绿；0 未闭合 P0 安全项；真实成本与验证状态 100% 诚实。
- **测试方法（Test）**：全仓自动化回归 + 核对全部 v5 实测证据包。
- **失败条件（Fail）**：存在未验证安全声明或未闭环孤儿资源风险。
- **回滚方案（Rollback）**：冻结 v5.0.0 封板，修复缺口后复审。
- **i18n 核查**：`YES (9/9 全矩阵 EN/ZH 核验)` ｜ **人工审批**：`YES (Hard Stop + Milestone Release Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

## 🔶 大阶段四（v6.0.0）：检测工程平台、ATT&CK STIX 2.1 紫队编排、双 VM 隔离与企业 SSO（`MS-126` ～ `MS-165`）

### 4A · 独立可复用检测工程包 `packages/detection-kit`（四大引擎物理输入域分离）（`MS-126` ～ `MS-133`）

#### `MS-126` · `[v6.0.0]` · 实测验证 4 大开源检测引擎离线执行基线与 `pySigma` 后端选型（`PoC-03`） `[High]`
- **目标（Goal）**：承接 `CON-09` 与 `GATE-01-E`：在隔离无网 Linux 容器中实测验证 ① Suricata 7 构建开启 `--enable-profiling`（核验 `suricata --build-info` 含 `PROFILING`）与 `-k none -r`；② Zeek `-C -r` + `extract_files`；③ `sigma check`/`sigma convert` 轻量离线评估后端（对比 `pySigma-backend-sqlite`/`Zircolite`/`OpenSearch` 的字段覆盖率与许可证）；④ YARA-X 官方 `yr compile`/`yr fmt --check`/`yr scan --profiling --timeout`。
- **前置依赖（Deps）**：`MS-008`, `MS-125` ｜ **输入条件（Input）**：ADR-011 + `GATE-01-E` 4 引擎分工规范。
- **交付物（Deliverables）**：更新的 `ADR-011-detection-toolchain.md`（附实测容器镜像规格与 `pySigma` 后端定案）。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-011-detection-toolchain.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + 容器实测证据；明确 4 引擎各自输入域（禁止用 Sigma 充当原始 PCAP 引擎，禁止用 YARA-X 充当原始流引擎）。
- **测试方法（Test）**：隔离无网容器实跑 4 引擎校验命令留证。
- **失败条件（Fail）**：使用默认无 `PROFILING` 的 Suricata 包却宣称产出 `rule_perf.log` 或编造不存在 CLI 参数。
- **回滚方案（Rollback）**：调整镜像构建方案并记录 ADR-011。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + PoC-03 Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-127` · `[v6.0.0]` · 创建独立包 `packages/detection-kit` 领域契约与严格混淆矩阵接口 `[High]`
- **目标（Goal）**：创建 `@netsketch/detection-kit`，定义 `IDetectionEngine`、`DetectionRuleSet`（含 7 态生命周期 `DRAFT → ... → DEPRECATED`）、`DatasetManifestV1`（显式声明 `evalUnit`、去重窗与 `Dev/Held-Out` 标记）与带零除守卫的 `ConfusionMatrixReport`（按引擎原生性能单位报告：Suricata `Ticks/%`、YARA-X `--profiling`）。
- **前置依赖（Deps）**：`MS-036`, `MS-126` ｜ **输入条件（Input）**：`MS-126` 实测规格 + `GATE-01-E`。
- **交付物（Deliverables）**：`packages/detection-kit/package.json`、`src/contracts/*` 与契约单测。
- **修改范围（Scope）**：`packages/detection-kit/*`, `eslint.config.*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；零反向依赖 UI/控制面；类型系统严格表达 `N/A`/`UNMEASURABLE` 而非强制数字 0 或 100%。
- **测试方法（Test）**：`npm run check` + 契约 Schema 边界单测。
- **失败条件（Fail）**：强行使用虚假 `μs` 单位或省略 `evalUnit`/良性集标志。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯检测工程契约)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-128` · `[v6.0.0]` · 实现浏览器端轻量规则预检器 `BrowserSuricataLiteAdapter` `[Medium]`
- **目标（Goal）**：实现纯浏览器端静态语法、必需元数据（`sid`/`msg`/`classtype`/ATT&CK 标签）与高危 ReDoS 正则预检器，供蓝队编辑即时反馈（明确标识预检不等同原生 Suricata 7 `-T` 校验）。
- **前置依赖（Deps）**：`MS-127` ｜ **输入条件（Input）**：`detection-kit` 契约。
- **交付物（Deliverables）**：`packages/detection-kit/src/adapters/BrowserSuricataLiteAdapter.ts` 与 ReDoS/元数据拦截单测。
- **修改范围（Scope）**：`packages/detection-kit/src/adapters/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；可拦截灾难性回溯正则与缺失 `sid`/无锚点高风险模式。
- **测试方法（Test）**：`npm run check` + 畸形/ReDoS 规则负向单测。
- **失败条件（Fail）**：静默放行高危回溯正则或在前端陷入死循环卡死主线程。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (返回结构化诊断码供 UI 双语展示)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-129` · `[v6.0.0]` · 实现原生 Suricata 7 隔离回放与 Ticks 性能门禁适配器 `[High]`
- **目标（Goal）**：实现 `NativeSuricataEngineAdapter`：在**独立无网、无 SA、只读根文件系统、严格 CPU/内存/超时硬上限的短命沙盒容器**中调用 `suricata -T` 与 `suricata -c <yaml> -k none -r <pcapng>`，解析 `eve.json` 与 `rule_perf.log`（`Ticks`/`Avg Ticks`/`Max Ticks`/`%`）并执行性能超限熔断（`TRAIN-V04`/`V05`）。
- **前置依赖（Deps）**：`MS-127` ｜ **输入条件（Input）**：`MS-126` 已确认含 `PROFILING` 的 Suricata 7 容器。
- **交付物（Deliverables）**：`NativeSuricataEngineAdapter.ts`、`RulePerfParser.ts` 与 `TRAIN-V04`/`V05` 集成测试。
- **修改范围（Scope）**：`packages/detection-kit/src/runners/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；同一 `.pcapng`（含坏校验和卸载包）连续回放 2 次结果 100% 确定性一致；高消耗 PCRE 规则触发 Ticks 门禁拦截；沙盒超时即杀且 0 网络访问。
- **测试方法（Test）**：隔离容器实跑 `TRAIN-V04` 与 `TRAIN-V05`。
- **失败条件（Fail）**：直接在主控制面进程调用外部二进制、丢失坏校验和包或放行高消耗规则。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端沙盒执行器)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-130` · `[v6.0.0]` · 实现 Zeek + Sigma（`sigma check`/`sigma convert`）结构化日志回放适配器 `[High]`
- **目标（Goal）**：实现 `ZeekLogRunner`（`zeek -C -r <pcapng>` + `extract_files/`）与 `SigmaDetectionAdapter`（仅面向 Zeek JSON、`eve.json`、`auditd` 与 Samba4 等**结构化日志**；调用 `sigma check --policy safe` 校验并通过 `MS-126` 选定后端运行离线回放，严禁误接原始 PCAP 包）。
- **前置依赖（Deps）**：`MS-127` ｜ **输入条件（Input）**：`MS-126` 选定 `pySigma` 离线执行后端。
- **交付物（Deliverables）**：`ZeekLogRunner.ts`、`SigmaDetectionAdapter.ts` 与日志规则评估单测/容器集成测试。
- **修改范围（Scope）**：`packages/detection-kit/src/runners/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；禁用危险外部规则源（防注入），隔离沙盒内稳定运行 `sigma check` 与离线日志评估。
- **测试方法（Test）**：隔离容器实跑 Zeek 产出日志 + Sigma 规则正负向匹配。
- **失败条件（Fail）**：将 Sigma 规则强行转译为不兼容的 PCAP 规则或放行外部远程文件加载。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端沙盒执行器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-131` · `[v6.0.0]` · 实现 VirusTotal YARA-X（`yr compile`/`yr scan --profiling`）文件载荷适配器 `[High]`
- **目标（Goal）**：实现 `YaraXAdapter`（仅面向 Zeek `extract_files/` 雕刻物、文件载荷与主机提取样本）：调用 `yr compile` 校验编译、`yr fmt --check` 检查风格、`yr scan --profiling --timeout` 扫描并产出命中规则、元数据与性能剖析，在无网只读沙盒中防畸形规则 DoS。
- **前置依赖（Deps）**：`MS-127` ｜ **输入条件（Input）**：`MS-126` YARA-X 实测环境。
- **交付物（Deliverables）**：`YaraXAdapter.ts` 与 `TRAIN-V06` 文件雕刻协同集成测试。
- **修改范围（Scope）**：`packages/detection-kit/src/runners/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；`TRAIN-V06` 完整跑通 `Zeek extract_files → YARA-X` 对恶意雕刻载荷精准命中且良性文件 0 误报；超时强制中止。
- **测试方法（Test）**：隔离容器实跑 `TRAIN-V06` 集成测试。
- **失败条件（Fail）**：调用不存在的 `yr check`、遗漏 `--timeout` 或将 YARA-X 误作原始 TCP 包流引擎。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端沙盒执行器)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-132` · `[v6.0.0]` · 构建 `DetectionBenchmarkRunner`（`evalUnit`、去重、良性基线与 Dev/Held-Out 盲测） `[P0-Critical]`
- **目标（Goal）**：落实 `CON-10` 与 `GATE-01-E`：构建纯函数统计与基准回放编排器 `DetectionBenchmarkRunner`——强制 `evalUnit` 与告警去重窗（记 `rawAlertsPerTp`）、Precision/Recall/$F_1$/FPR 零除 `N/A` 守卫、**缺失良性背景流量（`FP+TN=0`）强制将 `FPR` 与 `Precision` 标为 `UNMEASURABLE`**、构建首批 3 套含良性噪声与绕过变体的版本化数据集，并严格隔离 **Dev Split 与服务端隐藏 Held-Out Blind Split**。
- **前置依赖（Deps）**：`MS-128`, `MS-129`, `MS-130`, `MS-131` ｜ **输入条件（Input）**：4 大引擎适配器就绪 + `GATE-01-E` 统计标准。
- **交付物（Deliverables）**：`DetectionBenchmarkRunner.ts`、`ConfusionMatrixCalculator.ts`、3 套合规基准集清单与 `TRAIN-V07`/`V08` 验证套。
- **修改范围（Scope）**：`packages/detection-kit/src/benchmark/*`, `datasets/benchmarks/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；`TRAIN-V07` 4 组边界输入 0 `NaN` / 0 虚报；`TRAIN-V08` 硬编码 IP 规则在 Dev 高分但在 Held-Out 被精准拦截且学员无法越权下载 Held-Out 语料。
- **测试方法（Test）**：Vitest 统计边界单测 + 隔离沙盒盲测 `TRAIN-V08`。
- **失败条件（Fail）**：纯恶意集虚报 `FPR=0%`/`Precision=100%`、单流 500 告警虚增 Recall 或 Held-Out 语料泄漏。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯基准计算引擎与语料清单)` ｜ **人工审批**：`YES (Hard Stop + Detection Gate Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-133` · `[v6.0.0]` · 批次 4A `packages/detection-kit` 全量单测与 `TRAIN-V04`～`V08` 回归验收 `[High]`
- **目标（Goal）**：补齐 `packages/detection-kit/tests/` 全套测试，在无网隔离容器实跑 `TRAIN-V04`～`V08`（含 ReDoS/畸形规则 Fuzz、4 引擎串联、统计守卫与 Dev/Held-Out 盲测）。
- **前置依赖（Deps）**：`MS-132` ｜ **输入条件（Input）**：4A 全部适配器与基准引擎完成。
- **交付物（Deliverables）**：`packages/detection-kit/tests/*` 与实测报告。
- **修改范围（Scope）**：`packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 全绿；`TRAIN-V04`～`V08` 全部晋升 `TESTED` / `POC-VERIFIED`。
- **测试方法（Test）**：运行 `detection-kit` 全部单测 + 容器集成回归。
- **失败条件（Fail）**：任一 `TRAIN-V04`～`V08` 失败或沙盒出现网络逃逸。
- **回滚方案（Rollback）**：阻断进入 4B UI，修复根因后复跑。
- **i18n 核查**：`N/A (测试套)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 4B · 蓝队 Detection Bench UI 与 C2/DPI 行为对抗进阶（`MS-134` ～ `MS-142`）

#### `MS-134` · `[v6.0.0]` · 开发双端蓝队检测工程工作台「Detection Bench」 `[Medium]`
- **目标（Goal）**：在 `dpi-range` 与 `cloud/web-portal` 新增「Detection Bench」主标签页（Suricata/Sigma/YARA-X 分域编辑器、实时轻预检、分层 Dev 回放与 Held-Out 盲测提交、规则 7 态生命周期与版本回滚）。
- **前置依赖（Deps）**：`MS-069`, `MS-133` ｜ **输入条件（Input）**：Web 门户 + `detection-kit`。
- **交付物（Deliverables）**：`DetectionBenchPage.tsx`、规则版本抽屉、EN/ZH 双语文案与 RTL 测试。
- **修改范围（Scope）**：`src/workspaces/dpi-range/*`, `cloud/web-portal/src/pages/DetectionBenchPage.tsx`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；UI 清晰区隔 4 引擎适用域，绝不向学员暴露 Held-Out 下载按钮；限频队列防滥用云端回放算力。
- **测试方法（Test）**：`npm run check` + RTL 测试 + 双语零中文残留扫描。
- **失败条件（Fail）**：大规则回放阻塞 UI 线程或暴露隐藏测试集路径。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (规则生命周期、4 引擎说明与评测反馈 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-135` · `[v6.0.0]` · 构建混淆矩阵、误报/漏报根因分析与引擎原生性能剖析仪表盘 `[Medium]`
- **目标（Goal）**：承接 `CON-09`：使用 ECharts 手绘科技主题绘制混淆矩阵（显式展示 `N/A`/`UNMEASURABLE` 防误导）、误报（FP）聚类原始包定位视图、漏报（FN）缺失 `x-mitre-data-component` 诊断面板，以及**引擎原生性能火焰条（Suricata `rule_perf.log` Ticks/% 与 YARA-X `--profiling`，彻底弃用虚假 `μs` 估算）**。
- **前置依赖（Deps）**：`MS-134` ｜ **输入条件（Input）**：Detection Bench 与 `ConfusionMatrixReport`。
- **交付物（Deliverables）**：`BenchmarkDashboard.tsx`、`FpFnRootCauseDrawer.tsx` 与双语测试。
- **修改范围（Scope）**：`src/components/detection/*`, `cloud/web-portal/src/components/detection/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；当 `FP+TN=0` 时仪表盘醒目标注 `UNMEASURABLE` 警示而非显示绿色 `0% FPR`。
- **测试方法（Test）**：`npm run check` + `N/A` 边界渲染 RTL 断言 + 双语检查。
- **失败条件（Fail）**：渲染 `NaN%` 或展示虚假 `FPR = 0%`。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (图表坐标轴、告警警示与根因标签 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-136` · `[v6.0.0]` · 构建紫队红蓝规则对抗沙盒（Bypass 压测与回归验证） `[Medium]`
- **目标（Goal）**：构建紫队对抗沙盒 UI：蓝队编写规则，红队构造 URL 编码/大小写/分块/HTTP 走私等绕过变体即时压测，实时生成检测盲区（FN）并支持一键收入回归语料库。
- **前置依赖（Deps）**：`MS-134` ｜ **输入条件（Input）**：Detection Bench 与隔离回放管道。
- **交付物（Deliverables）**：`PurpleBypassSandbox.tsx` 与集成测试。
- **修改范围（Scope）**：`src/workspaces/dpi-range/*`, `cloud/web-portal/src/components/detection/*`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；绕过验证结果以真实回放输出为准，绝无硬编码假结果。
- **测试方法（Test）**：`npm run check` + RTL 与回放联调单测。
- **失败条件（Fail）**：客户端写死固定绕过结论或漏做 EN/ZH 双语。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-137` · `[v6.0.0]` · 构建 C2 心跳行为分析引擎 `BeaconAnalyzer`（IAT 周期自相关 / FFT + Jitter） `[Medium]`
- **目标（Goal）**：在 `packages/net-core` / `src/core/dpi` 构建 `BeaconAnalyzer.ts`，基于多包流到达时间间隔（IAT）自相关/FFT 与 Jitter 分布识别周期性 C2 心跳特征。
- **前置依赖（Deps）**：`MS-058`, `MS-125` ｜ **输入条件（Input）**：`net-core` 纯引擎包与 USENIX-23 基线。
- **交付物（Deliverables）**：`packages/net-core/src/dpi/BeaconAnalyzer.ts` 与合成心跳/随机正常流量区分单测。
- **修改范围（Scope）**：`packages/net-core/src/dpi/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；对恒定/低 Jitter 周期心跳显著评分且对常规突发 HTTP 浏览低误报；纯无状态/实例隔离，0 模块级单例。
- **测试方法（Test）**：`npm run check` + 多组心跳/随机分布算法单测。
- **失败条件（Fail）**：把所有长连接均误判为 C2 心跳或引入全局静态数组泄漏内存。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯信号分析算法)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-138` · `[v6.0.0]` · 扩展 `BeaconAnalyzer` 支持 DNS Tunneling 香农熵与特征检测 `[Medium]`
- **目标（Goal）**：扩展 DNS 隧道检测维度：子域名香农熵、标签长度分布、TXT/NULL/CNAME 异常查询比例与上下行字节比，提供可解释特征归因。
- **前置依赖（Deps）**：`MS-137` ｜ **输入条件（Input）**：`BeaconAnalyzer.ts`。
- **交付物（Deliverables）**：`DnsTunnelDetector.ts` 与正常 CDN/云域名白名单防误报单测。
- **修改范围（Scope）**：`packages/net-core/src/dpi/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；可区分常见合法高熵域名（如 DKIM/CDN/反查）与持续隧道编码外传。
- **测试方法（Test）**：`npm run check` + 良性高熵 DNS 与隧道载荷对照单测。
- **失败条件（Fail）**：对合法云服务子域名产生大面积误报。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯算法模块)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-139` · `[v6.0.0]` · 接入官方 JA4/JA4S/JA4H 指纹规范与 TLS ECH / Malleable C2 仿真配置 `[Medium]`
- **目标（Goal）**：按 FoxIO 官方 JA4/JA4S/JA4H 规范计算指纹，并支持 TLS ECH（Encrypted Client Hello）与 Malleable C2 Profile 特征配置。
- **前置依赖（Deps）**：`MS-137` ｜ **输入条件（Input）**：官方 JA4 公开规范与 `net-core` DPI 模块。
- **交付物（Deliverables）**：`Ja4Fingerprint.ts`、ECH/C2 Profile Schema 与官方测试向量单测。
- **修改范围（Scope）**：`packages/net-core/src/dpi/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；JA4 哈希段与官方公开标准测试向量 100% 字节一致。
- **测试方法（Test）**：`npm run check` + 官方 JA4 测试向量精准断言单测。
- **失败条件（Fail）**：自创非标指纹格式或未通过官方向量比对。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (纯指纹规范库)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-140` · `[v6.0.0]` · 开发 C2 流量行为可视化分析面板（IAT 散点 / 包长直方图 / DNS 熵热图） `[Low]`
- **目标（Goal）**：在 `dpi-range` 新增 C2 行为分析面板（ECharts 手绘科技风绘制 IAT 散点图、包长直方图、DNS 熵热图与 JA4 指纹卡片）。
- **前置依赖（Deps）**：`MS-036`, `MS-138`, `MS-139` ｜ **输入条件（Input）**：`sketch-ui-kit` + C2/JA4 分析输出。
- **交付物（Deliverables）**：`C2BehaviorPanel.tsx`、EN/ZH 双语与组件单测。
- **修改范围（Scope）**：`src/workspaces/dpi-range/*`, `src/i18n/*`, `tests/component/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；大样本流采用降采样保持流畅交互。
- **测试方法（Test）**：`npm run check` + RTL 渲染 + 双语检查。
- **失败条件（Fail）**：万级流点直接渲染卡死浏览器或漏翻中文。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-141` · `[v6.0.0]` · 增强内存仿真 AD/Kerberos 推演引擎并与真机 Samba4 共用事件契约 `[Medium]`
- **目标（Goal）**：在 `packages/net-core` 构建 `ActiveDirectoryEngine.ts`，实现轻量桌面级 Kerberoasting / AS-REP Roasting / NTLM Relay / Golden Ticket 推演，并输出与真机 Samba4 模板一致的结构化遥测事件（始终显式标注 `dataPlaneKind: "in-memory"` 绝不冒充真机）。
- **前置依赖（Deps）**：`MS-058`, `MS-120` ｜ **输入条件（Input）**：`net-core` + v5.0 Samba4 真机事件对齐基线。
- **交付物（Deliverables）**：`packages/net-core/src/ad/ActiveDirectoryEngine.ts` 与攻防路径单测。
- **修改范围（Scope）**：`packages/net-core/src/ad/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；配置开启 SMB Signing / 禁用弱加密可真实阻断对应模拟攻击，且事件携带 `dataPlaneKind: "in-memory"`。
- **测试方法（Test）**：`npm run check` + AD 攻防与加固阻断单测。
- **失败条件（Fail）**：混淆仿真结果与真机域控结果或硬编码必成。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (域控状态与攻防步骤反馈 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-142` · `[v6.0.0]` · 批次 4B 检测工作台与 C2/DPI/AD 进阶联调验收 `[High]`
- **目标（Goal）**：编写 `tests/unit/m6.detection.c2.test.ts` 并使用公开合规安全研究 PCAP 实跑 Suricata + Beacon + DNS Tunnel + JA4 综合回归验收。
- **前置依赖（Deps）**：`MS-135`, `MS-136`, `MS-140`, `MS-141` ｜ **输入条件（Input）**：4B 全部功能完成。
- **交付物（Deliverables）**：`tests/unit/m6.detection.c2.test.ts` 与实跑证据。
- **修改范围（Scope）**：`tests/unit/m6.detection.c2.test.ts`。
- **验收标准（Acceptance）**：`QA-DETECTION` + `QA-UI-BILINGUAL` 全绿。
- **测试方法（Test）**：全量 lint/typecheck/unit/integration/build 与合法研究样本 PCAP 实测。
- **失败条件（Fail）**：任一 C2/DPI/Detection 用例回归失败。
- **回滚方案（Rollback）**：回溯对应 4B 提交修复。
- **i18n 核查**：`YES (复核 4B 全部新增面板 EN/ZH 0 残留)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 4C · 官方 MITRE ATT&CK STIX 2.1 映射与紫队统一事件模型（`MS-143` ～ `MS-150`）

#### `MS-143` · `[v6.0.0]` · 调研官方 `attack-stix-data`、Navigator Layer `4.5` 与 Atomic Red Team 同步管线 `[Low]`
- **目标（Goal）**：核验官方 `mitre-attack/attack-stix-data`（`attack-pattern`/`x-mitre-tactic`/`x-mitre-data-component`/`revoked`/`x_mitre_deprecated`）、ATT&CK Navigator Layer Format `4.5` 与 Atomic Red Team YAML 规范，固化零手写映射同步脚本设计。
- **前置依赖（Deps）**：`MS-008`, `MS-125` ｜ **输入条件（Input）**：`GATE-01-E` STIX 治理规范。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-018-mitre-stix-sync.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-018-mitre-stix-sync.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确锁定 `attackSpecVersion` 与废弃对象 `revoked_by` 历史桥接策略。
- **测试方法（Test）**：核对官方 GitHub Schema 与 `GATE-01-E`。
- **失败条件（Fail）**：手写硬编码静态 ATT&CK 映射表或忽略 `revoked` 过滤。
- **回滚方案（Rollback）**：修订 ADR-018。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-144` · `[v6.0.0]` · 构建 `MitreStixCatalog`（自动过滤废弃项 + 版本锁定 + 数据组件校验） `[High]`
- **目标（Goal）**：承接 `CON-11`：构建 `packages/detection-kit/src/attack/MitreStixCatalog.ts`，加载官方 `enterprise-attack.json`，强制过滤 `revoked`/`x_mitre_deprecated`、维护 `revokedByMap` 兼容历史、锁定 `attackSpecVersion`，并自动校验靶场是否实际具备任务所需的 `x-mitre-data-component` 传感器。
- **前置依赖（Deps）**：`MS-127`, `MS-143` ｜ **输入条件（Input）**：ADR-018 与官方 STIX 2.1 Bundle。
- **交付物（Deliverables）**：`MitreStixCatalog.ts`、同步脚本与跨版本（如 v15→v16）单测。
- **修改范围（Scope）**：`packages/detection-kit/src/attack/*`, `scripts/sync-mitre-stix.ts`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；`TRAIN-V11` STIX 过滤与历史兼容断言 100% 通过。
- **测试方法（Test）**：`npm run check` + 双版本 STIX Bundle 加载与废弃项隔离单测。
- **失败条件（Fail）**：废弃 Technique 混入新题或升级 STIX 破坏旧成绩单读取。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (官方英文 ATT&CK 知识图谱解析器，中文战术译名映射表在 UI 层维护)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-145` · `[v6.0.0]` · 实现 `UnifiedPurpleEventV1` 关联引擎与 `AGENT_COMPROMISED` 成绩作废联动 `[P0-Critical]`
- **目标（Goal）**：承接 `CON-11` 与 `GATE-01-E`：重构 `postMortemEngine.ts` 落地 `UnifiedPurpleEventV1`，贯通「红队动作 → 遥测 → 规则 → 告警 → 评分」，按五元组/NAT/主机 ID/文件哈希/时间窗聚合成 `IncidentCase`，计算 `TTD`/`MTTR`/`Dwell Time`，强制透传 `attestationTier` 与 `dataPlaneKind`，并实现**触发 `AGENT_COMPROMISED` 自动置 `COMPROMISED_SESSION_SCORE_VOID` 废除场次正式成绩**（`TRAIN-V10`）。
- **前置依赖（Deps）**：`MS-133`, `MS-144` ｜ **输入条件（Input）**：`MitreStixCatalog` + `detection-kit` + `GATE-01-C-R3` 信任分级。
- **交付物（Deliverables）**：`UnifiedPurpleCorrelator.ts`、重构后的 `postMortemEngine.ts` 与 `TRAIN-V10` 全链单测。
- **修改范围（Scope）**：`packages/detection-kit/src/purple/*`, `src/engine/postMortemEngine.ts`, `tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；彻底废除旧 7 战术正则猜测；失陷场次 100% 不得计入正式技能画像或排行榜。
- **测试方法（Test）**：`npm run check` + `TRAIN-V10` 正常关联与 `AGENT_COMPROMISED` 作废负向集成单测。
- **失败条件（Fail）**：失陷场次仍颁发有效成绩或把碎片告警当独立攻击重复算分。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (关联与评分引擎返回标准事件与作废原因码)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-146` · `[v6.0.0]` · 实现 ATT&CK Navigator Layer Format `4.5` 导出（严格区分 `Declared` vs `Replay-Verified`） `[Medium]`
- **目标（Goal）**：实现标准 **ATT&CK Navigator Layer `4.5`** JSON 导出器，以四色严格区分覆盖状态：灰色（无传感器/无数据组件）｜ 黄色（仅 `Declared` 静态标签）｜ 绿色（`Replay-Verified` 达到基准门槛）｜ 红色（紫队实测被绕过 `FN`）。
- **前置依赖（Deps）**：`MS-145` ｜ **输入条件（Input）**：`UnifiedPurpleCorrelator` + 官方 Layer `4.5` Schema。
- **交付物（Deliverables）**：`NavigatorLayerExporter.ts` 与官方 Layer `4.5` Schema 校验单测。
- **修改范围（Scope）**：`packages/detection-kit/src/attack/NavigatorLayerExporter.ts`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；仅贴标签未经回放达标的规则绝不可标绿；导出 JSON 100% 符合 `versions.layer: "4.5"` 规范。
- **测试方法（Test）**：`npm run check` + JSON Schema 校验 + 4 色分级边界单测。
- **失败条件（Fail）**：静态标签冒充实证绿格或导出不兼容官方 Navigator。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (导出层图例与注释支持按需选 EN/ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-147` · `[v6.0.0]` · 构建 `PurplePlaybookRunner`（兼容 Atomic Red Team YAML 剧本） `[Medium]`
- **目标（Goal）**：使用 `eemeli/yaml` + `zod` 构建 `PurplePlaybookRunner`，支持在内存仿真与受控真机靶场按步骤执行多阶段紫队自动化回归剧本，并严格受目标环境授权范围与超时上限约束。
- **前置依赖（Deps）**：`MS-097`, `MS-144` ｜ **输入条件（Input）**：`dataplane-kit` + `MitreStixCatalog`。
- **交付物（Deliverables）**：`packages/detection-kit/src/purple/PurplePlaybookRunner.ts` 与剧本 Schema/沙盒执行单测。
- **修改范围（Scope）**：`packages/detection-kit/src/purple/*`, `packages/detection-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；剧本绝不可在本机宿主机直接执行危险命令（仅在授权靶场容器或仿真引擎内运行）。
- **测试方法（Test）**：`npm run check` + 剧本解析、步骤回滚与越权目标拒绝单测。
- **失败条件（Fail）**：在本地宿主机直接 `exec` Atomic 测试命令。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (剧本执行引擎)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-148` · `[v6.0.0]` · 升级 `PostMortemModal` 与 Cloud Web 紫队战报页（14 战术热力图 + 双语导出） `[Medium]`
- **目标（Goal）**：全面升级双端复盘战报 UI：手绘科技 14 战术 ATT&CK 四色覆盖热力图、链级时间线（`TTD`/`MTTR`）、证据信任等级标牌（Tier 1/2/3 与 `in-memory` vs `live-range`）及 EN/ZH 双语 HTML/PDF 战报导出。
- **前置依赖（Deps）**：`MS-036`, `MS-069`, `MS-145`, `MS-146` ｜ **输入条件（Input）**：紫队关联引擎与 Navigator 导出器。
- **交付物（Deliverables）**：升级的 `PostMortemModal.tsx`、Cloud Web `PostMortemPage.tsx` 与双语报告模板。
- **修改范围（Scope）**：`src/components/modals/PostMortemModal.tsx`, `cloud/web-portal/src/pages/PostMortemPage.tsx`, `src/i18n/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；清晰披露“仿真 vs 真机”与证据信任等级，0 虚夸战报结论。
- **测试方法（Test）**：`npm run check` + RTL 测试 + 双语 CJK 扫描。
- **失败条件（Fail）**：未区分 `Declared`/`Verified` 或隐藏 `AGENT_COMPROMISED` 作废警示。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (14 战术、时间线、信任标牌与导出报告 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-149` · `[v6.0.0]` · 控制面持久化 ATT&CK 覆盖趋势与三维独立技能画像记账 `[Medium]`
- **目标（Goal）**：在 `cloud/control-plane` 持久化历史演练覆盖率与技能档案，严格按「Technique × 难度（L1–L4）× 数据面（`in-memory` vs `live-range`）」三维独立记账，禁止用单次仿真命中刷高真机能力评级，并按 `attackSpecVersion` 锁定口径。
- **前置依赖（Deps）**：`MS-060`, `MS-145`, `MS-146` ｜ **输入条件（Input）**：双库持久层 + 紫队关联结果。
- **交付物（Deliverables）**：`cloud/control-plane/src/analytics/*`、趋势查询 API 与隔离/三维记账单测。
- **修改范围（Scope）**：`cloud/control-plane/src/analytics/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；`AGENT_COMPROMISED` 场次自动剔除；跨 `orgId` 查询 100% 返 `403`。
- **测试方法（Test）**：Supertest 跨组织隔离与三维口径分离单测。
- **失败条件（Fail）**：混合仿真与真机成绩或泄漏他组织技能画像。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (后端统计 API)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-150` · `[v6.0.0]` · 批次 4C MITRE STIX 2.1 与紫队编排全量验收（`TRAIN-V10`/`V11`） `[High]`
- **目标（Goal）**：编写 `tests/unit/m6.mitre.playbook.test.ts`，全量验证 `TRAIN-V10`（事件关联与失陷作废）与 `TRAIN-V11`（STIX 过滤、版本锁定、四色覆盖与 Navigator `4.5` 导出）。
- **前置依赖（Deps）**：`MS-147`, `MS-148`, `MS-149` ｜ **输入条件（Input）**：4C 全部代码合入。
- **交付物（Deliverables）**：`tests/unit/m6.mitre.playbook.test.ts`。
- **修改范围（Scope）**：`tests/unit/m6.mitre.playbook.test.ts`。
- **验收标准（Acceptance）**：`QA-DETECTION` + `QA-UI-BILINGUAL` 全绿；`TRAIN-V10`/`V11` 晋升 `TESTED`。
- **测试方法（Test）**：全量运行 `lint`/`typecheck`/`test`/`build`。
- **失败条件（Fail）**：任一 STIX/关联/Navigator 断言失败。
- **回滚方案（Rollback）**：回溯对应 4C 模块修复。
- **i18n 核查**：`YES (复核 4C 战报与热力图双语 0 残留)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 4D · 现网配置反向导入与无头 DevSecOps CI CLI（`MS-151` ～ `MS-158`）

#### `MS-151` · `[v6.0.0]` · 调研现网配置反向解析边界（`nft -j` / FRR / Suricata / K8s NetPol） `[Low]`
- **目标（Goal）**：调研 `nft -j list ruleset` JSON、FRR `vtysh` 配置、Suricata `.rules` 与 Kubernetes `NetworkPolicy` YAML 语法子集，诚实界定“支持无损导入的子集 vs 需降级人工提示的高级扩展”，杜绝静默丢弃规则。
- **前置依赖（Deps）**：`MS-058`, `MS-125` ｜ **输入条件（Input）**：`net-core` 规则模型。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-019-config-importers.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-019-config-importers.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确不支持的语法特性必须产出显式告警清单，绝不静默跳过导致假安全感。
- **测试方法（Test）**：核对官方 `nftables`/FRR/K8s 文档规范。
- **失败条件（Fail）**：未定义不支持规则的显式降级提示。
- **回滚方案（Rollback）**：修订 ADR-019。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-152` · `[v6.0.0]` · 构建 `NftablesImporter`（支持文本与官方 `-j` JSON 格式） `[Medium]`
- **目标（Goal）**：实现 `packages/net-core/src/importers/NftablesImporter.ts`，反向解析现网 Linux `nftables` 防火墙/NAT 规则并输出未支持语法的显式告警列表。
- **前置依赖（Deps）**：`MS-151` ｜ **输入条件（Input）**：ADR-019 与真实 `nft -j` 样本集。
- **交付物（Deliverables）**：`NftablesImporter.ts` 与真实样本/畸形输入单测。
- **修改范围（Scope）**：`packages/net-core/src/importers/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；畸形输入安全报错无 ReDoS；无法映射的规则 100% 进入告警列表绝不静默忽略。
- **测试方法（Test）**：`npm run check` + 多样本解析与告警完整性单测。
- **失败条件（Fail）**：静默丢弃 `drop` 规则或遇大文件崩溃。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (返回结构化解析告警码)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-153` · `[v6.0.0]` · 构建 `FrrConfigImporter` 与 `SuricataRuleImporter` `[Medium]`
- **目标（Goal）**：反向解析现网 FRR OSPF/BGP/RPKI 配置与 Suricata `.rules` 注入拓扑与规则工作台，附不支持特性显式诊断清单。
- **前置依赖（Deps）**：`MS-151` ｜ **输入条件（Input）**：ADR-019。
- **交付物（Deliverables）**：`FrrConfigImporter.ts`、`SuricataRuleImporter.ts` 与样本单测。
- **修改范围（Scope）**：`packages/net-core/src/importers/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；主流 BGP/OSPF/Suricata 语句解析准确率经标准样本测试通过且显式告警不支持项。
- **测试方法（Test）**：`npm run check` + 真实配置样本导入回归单测。
- **失败条件（Fail）**：错误反转路由优先级或吞掉语法错误。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (返回结构化告警码)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-154` · `[v6.0.0]` · 构建 `K8sNetPolImporter` 反向解析 Kubernetes `NetworkPolicy` YAML `[Medium]`
- **目标（Goal）**：使用 `eemeli/yaml` + `zod` 解析真实 Kubernetes `NetworkPolicy` YAML 映射为微服务微隔离 ACL 策略，支持变更前推演隔离缺口。
- **前置依赖（Deps）**：`MS-151` ｜ **输入条件（Input）**：ADR-019。
- **交付物（Deliverables）**：`K8sNetPolImporter.ts` 与多文档 YAML/默认拒绝语义单测。
- **修改范围（Scope）**：`packages/net-core/src/importers/*`, `packages/net-core/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；精确还原 K8s `podSelector`/`namespaceSelector` 白名单叠加语义与默认拒绝逻辑。
- **测试方法（Test）**：`npm run check` + K8s 官方典型策略样例单测。
- **失败条件（Fail）**：混淆 Ingress/Egress 空选择器的“全拒 vs 全放”语义。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (解析引擎)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-155` · `[v6.0.0]` · 创建独立无头 CLI 包 `packages/netsketch-cli` `[Medium]`
- **目标（Goal）**：基于成熟 `commander` 创建独立可复用包 `@netsketch/netsketch-cli`，提供 `netsketch assert`、`netsketch detect regress`、`netsketch import`、`netsketch export` 子命令，严格遵守标准 Unix 退出码。
- **前置依赖（Deps）**：`MS-133`, `MS-152`, `MS-153`, `MS-154` ｜ **输入条件（Input）**：`net-core` 导入器 + `detection-kit` 基准引擎。
- **交付物（Deliverables）**：`packages/netsketch-cli/*` 可执行入口与 CLI 参数校验单测。
- **修改范围（Scope）**：`packages/netsketch-cli/*`, `package.json`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；零依赖 Electron/React，可在纯 Linux CI 容器无头运行。
- **测试方法（Test）**：`npm run check` + CLI 子命令与非零退出码单测。
- **失败条件（Fail）**：依赖浏览器 DOM 全局对象或断言失败仍返回退出码 0。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (无头 DevSecOps CLI 默认标准英文日志，支持 --lang 扩展位)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-156` · `[v6.0.0]` · 实现标准 OASIS SARIF 2.1.0 报告生成器与规则回归阻断 `[High]`
- **目标（Goal）**：实现 `SarifFormatter.ts`，输出严格符合官方 **OASIS SARIF 2.1.0 JSON Schema** 的安全策略与检测规则回归报告（检出 $\Delta\text{Recall} < 0$ / $\Delta\text{FPR}$ 超标 / Ticks 超预算时非零退出阻断 CI，`TRAIN-V09`）。
- **前置依赖（Deps）**：`MS-155` ｜ **输入条件（Input）**：`netsketch-cli` + 官方 SARIF 2.1.0 Schema。
- **交付物（Deliverables）**：`packages/netsketch-cli/src/formatters/SarifFormatter.ts` 与 Ajv Schema 校验单测。
- **修改范围（Scope）**：`packages/netsketch-cli/src/formatters/*`, `packages/netsketch-cli/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 通过；生成的 SARIF JSON 通过官方 SARIF 2.1.0 Schema 100% 校验无报错。
- **测试方法（Test）**：`npm run check` + Ajv 对照官方 SARIF 2.1.0 Schema 验证。
- **失败条件（Fail）**：输出非标 JSON 字段或回归退化未阻断退出码。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (标准 SARIF 机器格式，支持多语消息扩展)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-157` · `[v6.0.0]` · 编写企业 DevSecOps CI（GitHub Actions / GitLab CI）门禁接入模板 `[Low]`
- **目标（Goal）**：提供可直接复用的 GitHub Actions（上传 SARIF 至 Code Scanning）与 GitLab CI 规则变更回归拦截模板及说明文档。
- **前置依赖（Deps）**：`MS-156` ｜ **输入条件（Input）**：SARIF 导出器就绪。
- **交付物（Deliverables）**：`examples/ci/github-actions-netsketch.yml`、`examples/ci/gitlab-ci-netsketch.yml` 与使用手册。
- **修改范围（Scope）**：`examples/ci/*`, `docs/guides/CI_DEVSECOPS_GUIDE.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + YAML 语法校验通过；Actions 模板遵循最小 `permissions` 与固定 SHA/版本引用。
- **测试方法（Test）**：YAML 校验 + 演练运行模板内 CLI 命令。
- **失败条件（Fail）**：CI 模板授予不必要写权限或硬编码密钥。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-158` · `[v6.0.0]` · 批次 4D `packages/netsketch-cli` 端到端与 `TRAIN-V09` SARIF 合规验收 `[High]`
- **目标（Goal）**：编写 `packages/netsketch-cli/tests/` 端到端 CLI 测试，完整跑通 `TRAIN-V09`（引入 1 处漏报退化补丁 → CLI 返回非零退出码阻断 + 输出通过官方 SARIF 2.1.0 Schema 校验）。
- **前置依赖（Deps）**：`MS-156`, `MS-157` ｜ **输入条件（Input）**：4D 全部实现完成。
- **交付物（Deliverables）**：`packages/netsketch-cli/tests/*`。
- **修改范围（Scope）**：`packages/netsketch-cli/tests/*`。
- **验收标准（Acceptance）**：`QA-DETECTION` 全绿；`TRAIN-V09` 晋升 `TESTED`。
- **测试方法（Test）**：端到端 CLI 执行 + SARIF Schema 校验断言。
- **失败条件（Fail）**：退化未阻断或 Schema 校验失败。
- **回滚方案（Rollback）**：回溯对应 4D 提交修复。
- **i18n 核查**：`N/A (无头 CLI 测试)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 4E · 企业多租户治理、v6.0 双 VM 独立隔离 PoC 与私有化 Keycloak SSO（`MS-159` ～ `MS-165`）

#### `MS-159` · `[v6.0.0]` · 调研 Keycloak OIDC/SAML 私有化编排与 v6.0 双 VM `Independent VM Isolation Boundary` 架构 `[High]`
- **目标（Goal）**：承接 `GATE-01-C-R3` 与 `GATE-01-E`：① 调研 Keycloak OIDC/SAML 2.0 与纯离线内网 Docker Compose/Helm 编排规范；② 完成 **v6.0 红蓝双 VM `Independent VM Isolation Boundary`**（红队独立 GCE VM + 蓝队独立 GCE VM + 独立 Guest OS/Kernel + 跨 VM 受控训练网段，明确非专用物理机）架构方案，并对 Kata/Firecracker 做客观可行性评估（未经实测保持 `UNVERIFIED`）。
- **前置依赖（Deps）**：`MS-048`, `MS-125` ｜ **输入条件（Input）**：`GATE-01-C-R3` R3-05 术语规范 + `GATE-01-E` 企业运维规划。
- **交付物（Deliverables）**：`docs/architecture/ADR/ADR-020-dual-vm-keycloak-onprem.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-020-dual-vm-keycloak-onprem.md`, `docs/architecture/ADR/README.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；0 出现“物理隔离/裸机隔离”误称；清晰说明双 VM 成本增幅与适用互不信任高对抗场景。
- **测试方法（Test）**：对照 `GATE-01-C-R3`/`G` 核查安全与成本一致性。
- **失败条件（Fail）**：夸大双 VM 为物理宿主机隔离或提前认定 Kata/Firecracker 兼容 GCE E2。
- **回滚方案（Rollback）**：修订 ADR-020。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-160` · `[v6.0.0]` · 在 `packages/auth-kit` 新增标准 `OidcSamlIdentityProvider`（对接 Keycloak/ADFS/Okta） `[High]`
- **目标（Goal）**：基于成熟 `openid-client` 在 `@netsketch/auth-kit` 实现 `OidcSamlIdentityProvider`（零修改业务层代码即对接企业自建 Keycloak / ADFS / Okta / Azure AD），保留严格 PKCE、App Token Family 与 Step-Up 一致性。
- **前置依赖（Deps）**：`MS-048`, `MS-159` ｜ **输入条件（Input）**：`auth-kit` 抽象契约 + ADR-020。
- **交付物（Deliverables）**：`packages/auth-kit/src/providers/OidcSamlIdentityProvider.ts` 与本地 Keycloak 模拟单测。
- **修改范围（Scope）**：`packages/auth-kit/src/providers/*`, `packages/auth-kit/tests/*`。
- **验收标准（Acceptance）**：`QA-CORE-OOP` 通过；对接 Keycloak 零修改控制面核心业务逻辑；支持组织角色 Claim 映射且由服务端二次白名单校验。
- **测试方法（Test）**：`npm run check` + OIDC Discovery/JWKS 验签与越权 Claim 拒收单测。
- **失败条件（Fail）**：无条件信任未签名或任意外部 IdP 角色声明。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (企业 SSO 登录入口与错误提示 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-161` · `[v6.0.0]` · 扩展控制面 Org/Team/Cohort 多租户 RBAC、v6.0 双 VM 编排与多实例 Broker 适配 `[P0-Critical]`
- **目标（Goal）**：在 `cloud/control-plane` 落地完整 `Organization / Team / Cohort` 隔离模型、7 级 RBAC、课程模板与日程预约接口、**v6.0 双 VM `Independent VM Isolation Boundary` 编排模式（支持互不信任高对抗红蓝演练）**，并完成多实例 `@socket.io/redis-streams-adapter`（含 `skipMiddlewares: false` + 3 层恢复）按需切换适配。
- **前置依赖（Deps）**：`MS-064`, `MS-112`, `MS-159` ｜ **输入条件（Input）**：ADR-020 + `GATE-01-D-R2` + `GATE-01-E`。
- **交付物（Deliverables）**：`OrgCohortModule`、`DualVmRangeStrategy`、`RedisStreamsBrokerAdapter` 与 `TRAIN-V12` 多租户负向集成测试。
- **修改范围（Scope）**：`cloud/control-plane/src/*`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` + `QA-RANGE-SEC` 通过；`TRAIN-V12` 跨 `orgId` 100% 返 `403/404`；资源计量精确归集至 `orgId`/`sessionId`。
- **测试方法（Test）**：Supertest 双组织全维度越权负向测试 + 双 VM 拓扑编排测试。
- **失败条件（Fail）**：任一组织资源串账或跨组织读画像/成绩成功。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (控制面企业治理 API)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-162` · `[v6.0.0]` · 开发教官排课、课程模板、考核管理与 ATT&CK 技能成长管理台 `[Medium]`
- **目标（Goal）**：在 `cloud/web-portal` 开发企业教官与管理员控制台：课程路径模板编排、训练窗口排期预约（对接配额防超发）、定时开考/收卷、盲测防作弊锁定、按三维口径展示的学员/团队 ATT&CK 成长曲线与资源费用分摊视图。
- **前置依赖（Deps）**：`MS-149`, `MS-161` ｜ **输入条件（Input）**：三维画像 API + Org/Cohort API。
- **交付物（Deliverables）**：`CohortConsolePage.tsx`、`CurriculumBuilderPage.tsx`、EN/ZH 双语与 RTL 单测。
- **修改范围（Scope）**：`cloud/web-portal/src/pages/enterprise/*`, `cloud/web-portal/src/i18n/*`, `cloud/web-portal/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；严格区分普通学员、教官与组织管理员界面权限；明确显示单 VM vs 双 VM 隔离级别。
- **测试方法（Test）**：`npm run check` + RTL 角色隔离测试 + 双语零中文残留扫描。
- **失败条件（Fail）**：学员可越权打开教官排考或看他人未公开答卷。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (企业管理台全部文案 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-163` · `[v6.0.0]` · 构建 `cloud/onprem/` 企业纯离线私有化适配器与交付套件（含 PG/MinIO 语义对齐与迁移恢复验证） `[P0-Critical]`
- **目标（Goal）**：闭合问题 G：实现企业离线持久化适配器（**PostgreSQL 替换双命名 Firestore 的 ACID/CAS 事务等价实现与 Schema 迁移 + MinIO Object Lock 替换 GCS 业务/WORM 桶的语义对齐验证**），并组装 `cloud/onprem/` 离线一键交付栈（Control Plane + Web Portal + Keycloak + PostgreSQL + MinIO + 本地 Range Agent + 离线 STIX/Sigma/镜像打包脚本）及离线备份恢复冒烟测试（按滚动规划，若企业客户持久化需求进一步扩展，可在此处拆分为独立企业交付子支线）。
- **前置依赖（Deps）**：`MS-060`, `MS-160`, `MS-161` ｜ **输入条件（Input）**：可移植 `IRepository`、`IIdentityProvider`、`IRangeHostAdapter` 与 `ADR-020`。
- **交付物（Deliverables）**：`cloud/control-plane/src/persistence/postgres/*`、`cloud/control-plane/src/persistence/minio/*`、Schema 迁移脚本、`cloud/onprem/docker-compose.yml`、`scripts/build-airgap-bundle.sh` 与语义等价/离线备份恢复验证报告。
- **修改范围（Scope）**：`cloud/control-plane/src/persistence/postgres/*`, `cloud/control-plane/src/persistence/minio/*`, `cloud/onprem/*`, `scripts/build-airgap-bundle.sh`, `cloud/control-plane/tests/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC` + `QA-CLOUD-API` 通过；PostgreSQL 与 MinIO 通过全部 `IRepository`/CAS/412/Object-Lock 契约回归套；模拟断网启动 0 外网依赖请求失败；离线备份与恢复演练通过。
- **测试方法（Test）**：PG/MinIO 适配器契约单测与迁移测试 + 模拟断网容器网络冒烟拉起 + 备份恢复测试。
- **失败条件（Fail）**：仅拼装 `docker-compose.yml` 却缺少 PG/MinIO 真实适配器或 CAS/WORM 语义回归测试，或启动时仍请求公网资源。
- **回滚方案（Rollback）**：`git revert <commit>`（云端托管版不受影响）。
- **i18n 核查**：`DOC-BILINGUAL (离线部署脚本提示与运维手册中英双语)` ｜ **人工审批**：`YES (Hard Stop + Enterprise Architecture Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-164` · `[v6.0.0]` · 编写商业授权、开源协议对齐与数据擦除/WORM 合规披露指南 `[Medium]`
- **目标（Goal）**：梳理既有 `package.json` `AGPL-3.0-only` 与企业商业授权双许可边界，编写 `docs/COMMERCIAL_LICENSE_GUIDE.md` 与私有化运维手册，并按 `GATE-01-E` `DEC-TRN-07`/`RISK-E08` 清晰披露：**业务数据合规删除 vs WORM 保留期内伪匿名安全审计不可提前删除**。
- **前置依赖（Deps）**：`MS-159`, `MS-163` ｜ **输入条件（Input）**：`GATE-01-A` 许可证核查 + `GATE-01-E` 合规边界。
- **交付物（Deliverables）**：`docs/COMMERCIAL_LICENSE_GUIDE.md`、`docs/ONPREM_OPERATIONS_MANUAL.md`。
- **修改范围（Scope）**：`docs/COMMERCIAL_LICENSE_GUIDE.md`, `docs/ONPREM_OPERATIONS_MANUAL.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确法务终审前置说明，不以工程文档冒充正式法律意见书；数据合规边界与 `GATE-01-C-R3`/`E` 零冲突。
- **测试方法（Test）**：跨文档合规条款一致性核查。
- **失败条件（Fail）**：隐瞒 `AGPL-3.0-only` 现状或承诺可删除保留期内 Locked WORM 审计对象。
- **回滚方案（Rollback）**：修订合规与运维文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Legal/Commercial Review)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-165` · `[v6.0.0]` · v6.0.0 里程碑总验收（检测工程 + ATT&CK + 双 VM PoC + 私有化闭环：`TRAIN-V01`～`V13`） `[P0-Critical]`
- **目标（Goal）**：端到端验收 v6.0.0 全链路与专业用户价值 3 问门禁：实测通过 **`TRAIN-V01`～`V13`（13/13；注：`TRAIN-V14` 托管库灾备演练明确归属 v7 `MS-187`）**，涵盖双 VM `Independent VM Isolation Boundary` 高对抗 PoC、Detection Bench 盲测、STIX 2.1 + Navigator `4.5`、`netsketch-cli` SARIF、多租户与离线私有化栈。
- **前置依赖（Deps）**：`MS-142`, `MS-150`, `MS-158`, `MS-162`, `MS-163`, `MS-164` ｜ **输入条件（Input）**：v6.0.0 全部 `39/39` 前置微阶段批准通过。
- **交付物（Deliverables）**：《v6.0.0 里程碑总验收与双 VM 隔离 PoC 报告》。
- **修改范围（Scope）**：`docs/milestones/V6_0_0_ACCEPTANCE.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A`）** 全绿；`TRAIN-V01`～`V13` 13/13 逐项实测留证。
- **测试方法（Test）**：全仓自动化门禁 + 双 VM PoC + 离线私有化栈联调验收。
- **失败条件（Fail）**：任一 9 维门禁或 `TRAIN-V01`～`V13` 验证失败。
- **回滚方案（Rollback）**：冻结 v6.0.0 发布，修补失败项后复验。
- **i18n 核查**：`YES (9/9 全矩阵 EN/ZH 实测通过)` ｜ **人工审批**：`YES (Hard Stop + Milestone Release Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

## 🟣 大阶段五（v7.0.0）：公司首个旗舰商业产品官网（GCP 托管）与全矩阵商业化总验收（`MS-166` ～ `MS-200`）

### 5A · 顶级安全品牌官网规划与视觉定稿（`MS-166` ～ `MS-171`）

#### `MS-166` · `[v7.0.0]` · 对标一线安全官网冻结 Astro 5 + Starlight + React Islands 架构 `[Low]`
- **目标（Goal）**：对标 Hack The Box Enterprise / Tailscale / Fly.io，验证 Astro 5 + `@astrojs/starlight` + React Islands 工程模式、Lighthouse ≥ 95 性能预算与 `www.*`/`app.*`/`api.*` 域名协同规范。
- **前置依赖（Deps）**：`MS-011`, `MS-125` ｜ **输入条件（Input）**：ADR-014 与 v5 真实产品能力。
- **交付物（Deliverables）**：更新的 `docs/architecture/ADR/ADR-014-official-website-stack.md`。
- **修改范围（Scope）**：`docs/architecture/ADR/ADR-014-official-website-stack.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；所有宣传能力点严格对齐真实已验证功能（绝不超前虚标）。
- **测试方法（Test）**：核对 Astro 5 / Starlight 官方版本与静态托管兼容规范。
- **失败条件（Fail）**：引入重型冗余运行时破坏首屏速度或偏离手绘科技品牌基调。
- **回滚方案（Rollback）**：修订 ADR-014。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-167` · `[v7.0.0]` · 设计旗舰官网信息架构与 EN/ZH 双语路由规范 `[Low]`
- **目标（Goal）**：编写 `docs/WEBSITE_IA_SPEC.md`，规划公司首个旗舰产品叙事、多产品矩阵预留位、`/en/*` 与 `/zh/*` 完整双语路由及与 `app.*` 平台的无缝导航。
- **前置依赖（Deps）**：`MS-166` ｜ **输入条件（Input）**：ADR-014。
- **交付物（Deliverables）**：`docs/WEBSITE_IA_SPEC.md`。
- **修改范围（Scope）**：`docs/WEBSITE_IA_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；明确每页核心转化路径与双语对称结构。
- **测试方法（Test）**：信息架构完整性与 SEO 路径核查。
- **失败条件（Fail）**：遗漏未来公司第 2/第 3 产品扩展槽位或双语路由不对称。
- **回滚方案（Rollback）**：修订 `WEBSITE_IA_SPEC.md`。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-168` · `[v7.0.0]` · 定制官网专属手绘科技漫绘插画集（`gemini-nano-banana-3`, `1K`） `[Low]`
- **目标（Goal）**：严格按 `image-gen-policy`（官方 Gemini `gemini-nano-banana-3`、`1K`，严禁 `gemini-3-pro-image`）生成 Hero 全景指挥台、真机容器透视图、USENIX DPI 原理漫绘与企业零信任蓝图 4 幅手绘科技插画并逐张目检验收。
- **前置依赖（Deps）**：`MS-012`, `MS-167` ｜ **输入条件（Input）**：设计规范书与官网 IA。
- **交付物（Deliverables）**：`website/public/illustrations/*`（含 WebP 优化版与验收记录）。
- **修改范围（Scope）**：`website/public/illustrations/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL`（视觉资源子集）通过；无文字乱码、无童话动物元素、图像不含硬编码单语长文本以便 EN/ZH 复用。
- **测试方法（Test）**：`read_file` 逐张人工目检 + 体积压缩检查。
- **失败条件（Fail）**：违规调用 `gemini-3-pro-image` 或出现明显视觉畸变。
- **回滚方案（Rollback）**：单张重生成或换用精制矢量架构图。
- **i18n 核查**：`YES (画面无硬编码单语长文案，EN/ZH 通用)` ｜ **人工审批**：`YES (Hard Stop + Visual Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-169` · `[v7.0.0]` · 设计官网 Release Manifest 联动与多平台 `SHA256SUMS.txt` 校验方案 `[Low]`
- **目标（Goal）**：设计官网构建/定时拉取已签名 Release Manifest 的安全契约，强校验 `https://` 白名单与 `SHA-256` 摘要，杜绝下载页硬编码旧版本号。
- **前置依赖（Deps）**：`MS-039`, `MS-167` ｜ **输入条件（Input）**：桌面安装器发布产物规范。
- **交付物（Deliverables）**：`docs/architecture/WEBSITE_RELEASE_FEED_SPEC.md`。
- **修改范围（Scope）**：`docs/architecture/WEBSITE_RELEASE_FEED_SPEC.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；含异常回退策略与强制哈希校验展示规范。
- **测试方法（Test）**：核对下载源安全白名单与版本 Schema。
- **失败条件（Fail）**：允许 HTTP 明文源或省略安装包哈希展示。
- **回滚方案（Rollback）**：修订规格文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-170` · `[v7.0.0]` · 设计官网安全与合规基线（CSP / HSTS / 防滥用限流 / 隐私声明） `[Medium]`
- **目标（Goal）**：制定官网严格安全响应头（无 `'unsafe-eval'` CSP、HSTS、X-Frame-Options）、商务表单服务端速率限制/校验与中英隐私/Cookie 透明声明。
- **前置依赖（Deps）**：`MS-167` ｜ **输入条件（Input）**：官网 IA 与企业合规基线。
- **交付物（Deliverables）**：`docs/architecture/WEBSITE_SECURITY_BASELINE.md`。
- **修改范围（Scope）**：`docs/architecture/WEBSITE_SECURITY_BASELINE.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；严禁引入未声明的第三方隐私追踪脚本。
- **测试方法（Test）**：对照 OWASP Secure Headers 核查清单。
- **失败条件（Fail）**：CSP 放宽为 `*` 或缺失表单防垃圾提交限流。
- **回滚方案（Rollback）**：修订安全基线文档。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-171` · `[v7.0.0]` · 初始化 `website/` 独立工程骨架（Astro 5 + Starlight + `sketch-ui-kit`） `[Low]`
- **目标（Goal）**：初始化 `website/` 扁平工程（Astro 5 + Starlight + TS `strict` + ESLint ≤400 行），复用 `packages/sketch-ui-kit` 手绘科技视觉令牌与 EN/ZH 双语路由底座。
- **前置依赖（Deps）**：`MS-036`, `MS-167`, `MS-168`, `MS-169`, `MS-170` ｜ **输入条件（Input）**：`sketch-ui-kit` + 5A 全套规格。
- **交付物（Deliverables）**：`website/` 工程骨架与双语静态构建验证。
- **修改范围（Scope）**：`website/*`, `package.json`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；静态构建零警告且 `sketch-ui-kit` 样式 100% 完整保留。
- **测试方法（Test）**：`npm run check` + `website` 静态构建与链接检查。
- **失败条件（Fail）**：样式丢失或双语路由前缀缺失。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (/en 0 CJK + /zh 极客友好底座校验)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 5B · 独立官方产品官网 `website/` 精细化开发（`MS-172` ～ `MS-184`）

#### `MS-172` · `[v7.0.0]` · 开发官网全局手绘科技导航、亮/暗主题、双语切换与多产品页脚 `[Low]`
- **目标（Goal）**：构建全局导航栏、亮/暗蓝图主题切换、`/en` ↔ `/zh` 一键对等页跳转与预留产品矩阵位的品牌页脚。
- **前置依赖（Deps）**：`MS-171` ｜ **输入条件（Input）**：`website/` 骨架。
- **交付物（Deliverables）**：`website/src/layouts/BaseLayout.astro`、`Header.astro`、`Footer.astro` 与路由映射单测。
- **修改范围（Scope）**：`website/src/layouts/*`, `website/src/components/*`, `website/src/i18n/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；键盘 Tab 导航可达，无刷新闪烁。
- **测试方法（Test）**：构建 + 双语路由映射单测 + EN 0 CJK 扫。
- **失败条件（Fail）**：切换语言丢失当前页面路径或出现中英混杂。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-173` · `[v7.0.0]` · 开发官网高冲击力 Hero 首页与核心转化入口 `[Low]`
- **目标（Goal）**：落地手绘科技漫绘 Hero 区块，直达「启动云端实战平台（`app.*`）」「下载正规桌面版」「阅读架构白皮书」，文案克制、专业、去 AI 空话。
- **前置依赖（Deps）**：`MS-168`, `MS-172` ｜ **输入条件（Input）**：Hero 插画与全局布局。
- **交付物（Deliverables）**：`website/src/components/HeroSection.astro` 与双语页面。
- **修改范围（Scope）**：`website/src/components/*`, `website/src/pages/*`, `website/src/i18n/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；LCP 首屏图片预加载优化，无任何夸大未验证承诺。
- **测试方法（Test）**：静态构建 + EN/ZH 双语扫 + 桌面/移动视口目检。
- **失败条件（Fail）**：Hero 按钮失效或文案违背诚实工程标准。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-174` · `[v7.0.0]` · 开发首页交互式微型沙盘体验岛（React Island 复用 `packages/net-core`） `[Medium]`
- **目标（Goal）**：以 Astro React Island 懒加载方式复用 `@netsketch/net-core`，让访客无需登录即可在首页体验一次真实的 AEAD 篡改拦截或 USENIX-23 DPI 阻断（明确标注客户端微型仿真体验）。
- **前置依赖（Deps）**：`MS-058`, `MS-172` ｜ **输入条件（Input）**：`packages/net-core` 纯内核 + 全局布局。
- **交付物（Deliverables）**：`website/src/islands/MiniSandboxIsland.tsx` 与独立交互单测。
- **修改范围（Scope）**：`website/src/islands/*`, `website/src/i18n/*`, `website/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；采用 `client:visible` 懒加载，不影响首页首屏 LCP/TTI。
- **测试方法（Test）**：构建检查 JS 分包体积 + RTL 交互断言 + 双语扫。
- **失败条件（Fail）**：同步阻塞首屏渲染或展示伪造写死动画代替真实引擎调用。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-175` · `[v7.0.0]` · 开发五大工作台与真实容器实战靶场展示区块 `[Low]`
- **目标（Goal）**：以真实脱敏截图/动图与准确技术参数展示五大工作台及 Live Cyber Range 能力，严格标注仿真 vs 真机边界。
- **前置依赖（Deps）**：`MS-125`, `MS-172` ｜ **输入条件（Input）**：v5 实机脱敏演示素材。
- **交付物（Deliverables）**：`website/src/components/ShowcaseSection.astro` 与双语内容。
- **修改范围（Scope）**：`website/src/components/*`, `website/public/demos/*`, `website/src/i18n/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；全部截图经脱敏审查无真实 IP/账号/密钥。
- **测试方法（Test）**：构建 + 素材脱敏审查 + 双语扫。
- **失败条件（Fail）**：使用未经脱敏的截图或虚标未实现功能。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-176` · `[v7.0.0]` · 开发 `/architecture` 架构与安全白皮书专页 `[Low]`
- **目标（Goal）**：清晰呈现七大 OOP 能力包、零 SA/零 NAT 靶场隔离边界（`Independent VM Isolation Boundary`）、Control-Plane Attested Audit Record 与开源技术栈致谢，与 `GATE-01` 最终实测架构 100% 一致。
- **前置依赖（Deps）**：`MS-165`, `MS-172` ｜ **输入条件（Input）**：v6.0 已验证架构与实测数据。
- **交付物（Deliverables）**：`website/src/pages/[lang]/architecture.astro` 与双语内容。
- **修改范围（Scope）**：`website/src/pages/*`, `website/src/content/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；0 出现“物理隔离/永久不可篡改/秒级销毁”等失范表述。
- **测试方法（Test）**：静态构建 + 术语合规扫描 + 双语扫。
- **失败条件（Fail）**：白皮书表述与实际架构/安全边界矛盾。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-177` · `[v7.0.0]` · 开发 `/download` 多平台正规安装器下载中心与 `SHA-256` 验签指引 `[Low]`
- **目标（Goal）**：按 `MS-169` 动态读取 Release Manifest，自动识别访客 OS 展示 Windows NSIS / macOS DMG / Linux `.deb` & AppImage 安装包与一键复制 `SHA-256` 验签命令。
- **前置依赖（Deps）**：`MS-039`, `MS-169`, `MS-172` ｜ **输入条件（Input）**：Release Manifest 规范。
- **交付物（Deliverables）**：`website/src/pages/[lang]/download.astro` 与 Manifest 校验单测。
- **修改范围（Scope）**：`website/src/pages/*`, `website/src/lib/releaseFeed.ts`, `website/tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；拒绝非 `https://` 链接；Manifest 拉取失败时优雅回退至官方 GitHub Releases 链接。
- **测试方法（Test）**：构建 + URL 白名单与失败回退单测 + 双语扫。
- **失败条件（Fail）**：硬编码写死版本号或省略 `SHA-256` 校验指引。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-178` · `[v7.0.0]` · 开发 `/enterprise` 商业授权、私有化交付与合规专页 `[Low]`
- **目标（Goal）**：依据 `MS-164` 呈现开源个人版 / 云端团队版 / 企业离线私有化版真实能力对比、Keycloak SSO 集成与合规披露说明（仅列真实具备的安全特性，绝不伪造未获第三方认证徽章）。
- **前置依赖（Deps）**：`MS-164`, `MS-172` ｜ **输入条件（Input）**：`COMMERCIAL_LICENSE_GUIDE.md`。
- **交付物（Deliverables）**：`website/src/pages/[lang]/enterprise.astro`。
- **修改范围（Scope）**：`website/src/pages/*`, `website/src/content/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；0 伪造 SOC2/ISO27001 认证声明。
- **测试方法（Test）**：构建 + 合规表述审查 + 双语扫。
- **失败条件（Fail）**：虚标未取得的外部合规认证或与许可证文档矛盾。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-179` · `[v7.0.0]` · 开发官网商务咨询与企业试用申请表单（强校验 + 限流接收端点） `[Medium]`
- **目标（Goal）**：开发前后端 Zod 强校验商务申请表单，接入独立低权限接收端点（强制速率限制、Origin 校验与数据最小化存储，零接触靶场/用户认证库）。
- **前置依赖（Deps）**：`MS-170`, `MS-172` ｜ **输入条件（Input）**：`WEBSITE_SECURITY_BASELINE.md`。
- **交付物（Deliverables）**：`website/src/islands/EnterpriseInquiryForm.tsx`、接收服务与限流/XSS 负向单测。
- **修改范围（Scope）**：`website/src/islands/*`, `cloud/inquiry-handler/*`, `tests/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` + `QA-CLOUD-API` 通过；高频提交返 `429`；注入脚本载荷经转义/拒收；表单提交前明示隐私条款。
- **测试方法（Test）**：`npm run check` + 速率限制与非法载荷单测 + 双语扫。
- **失败条件（Fail）**：无防滥用限流或与核心用户库共享过高权限 SA。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (表单校验错误与提交回执 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-180` · `[v7.0.0]` · 基于 `@astrojs/starlight` 建设 `/docs` 中英双语产品基础文档中心 `[Low]`
- **目标（Goal）**：建设快速开始、正规安装与权限中心说明、五大工作台核心手册的双语 Starlight 文档与站内搜索。
- **前置依赖（Deps）**：`MS-172` ｜ **输入条件（Input）**：Starlight 骨架与 v3–v5 稳定操作界面。
- **交付物（Deliverables）**：`website/src/content/docs/en/*`、`website/src/content/docs/zh/*`。
- **修改范围（Scope）**：`website/src/content/docs/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；EN 文档 0 中文残留，站内搜索索引双语可用，0 死链。
- **测试方法（Test）**：静态构建 + 死链检查 + EN 0 CJK 扫。
- **失败条件（Fail）**：文档步骤与实际界面路径不一致或存在死链。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (EN 文档纯英文 + ZH 文档极客友好中文)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-181` · `[v7.0.0]` · 扩充 `/docs` 高阶工程、检测工程、GCP 成本管控与 CLI 文档 `[Low]`
- **目标（Goal）**：扩充真机容器编排指南、Suricata/Zeek/Sigma/YARA-X 检测工程手册、GCP 自部署与成本管控手册、`netsketch-cli` CI 集成指南与 OpenAPI 参考。
- **前置依赖（Deps）**：`MS-158`, `MS-165`, `MS-180` ｜ **输入条件（Input）**：v6.0 检测/CLI/私有化全功能稳定。
- **交付物（Deliverables）**：高阶双语工程文档集。
- **修改范围（Scope）**：`website/src/content/docs/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；所有 CLI 命令与参数经实机核对无编造。
- **测试方法（Test）**：静态构建 + 死链检查 + 命令行样例抽检 + 双语扫。
- **失败条件（Fail）**：包含已废弃参数或未验证命令。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-182` · `[v7.0.0]` · 开发官网更新日志 `/changelog` 与安全漏洞披露页 `/security` `[Low]`
- **目标（Goal）**：建设版本发布日志与规范安全公告/漏洞披露响应页（含 `/.well-known/security.txt`）。
- **前置依赖（Deps）**：`MS-172` ｜ **输入条件（Input）**：全局布局与 `SECURITY.md`。
- **交付物（Deliverables）**：`changelog.astro`、`security.astro`、`public/.well-known/security.txt`。
- **修改范围（Scope）**：`website/src/pages/*`, `website/public/.well-known/security.txt`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；`security.txt` 符合 RFC 9116 格式。
- **测试方法（Test）**：静态构建 + RFC 9116 字段校验 + 双语扫。
- **失败条件（Fail）**：缺失 `Expires` 字段或暴露私人个人邮箱。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-183` · `[v7.0.0]` · 官网响应式、SEO/Sitemap、手绘科技 OG 卡片与 WCAG 无障碍打磨 `[Low]`
- **目标（Goal）**：完成 4K/1080p/平板/手机响应式适配、双语 `hreflang` Sitemap、手绘科技 OpenGraph 分享图与 WCAG AA 对比度/键盘导航无障碍校验。
- **前置依赖（Deps）**：`MS-173`, `MS-174`, `MS-175`, `MS-176`, `MS-177`, `MS-178`, `MS-179`, `MS-180`, `MS-181`, `MS-182` ｜ **输入条件（Input）**：全部官网页面就绪。
- **交付物（Deliverables）**：OG 资产、`sitemap` 配置、无障碍修复与视口检查清单。
- **修改范围（Scope）**：`website/*`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；`hreflang` EN/ZH 互指正确，移动端零横向滚动溢出。
- **测试方法（Test）**：构建 + 多视口 Playwright 截屏 + axe 无障碍自动扫描。
- **失败条件（Fail）**：存在严重无障碍阻断或移动端布局坍塌。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (SEO Meta/Title/OG 卡片全 EN/ZH 双语)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-184` · `[v7.0.0]` · 批次 5B 官网全量构建、死链、视觉回归与 Lighthouse ≥ 95 验收 `[Medium]`
- **目标（Goal）**：执行 `website/` 全量生产构建、全站死链扫描、Playwright EN/ZH 视觉回归与 Lighthouse（Performance / Accessibility / Best Practices / SEO）≥ 95 实测。
- **前置依赖（Deps）**：`MS-183` ｜ **输入条件（Input）**：5B 全部开发完成。
- **交付物（Deliverables）**：`website/tests/*` 与 Lighthouse 实测报告。
- **修改范围（Scope）**：`website/tests/*`, `docs/milestones/V7_WEBSITE_AUDIT.md`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 全绿；0 死链、0 EN 中文残留、Lighthouse 四项达标。
- **测试方法（Test）**：本地预览服务实跑 Playwright + Lighthouse CLI + 死链扫描。
- **失败条件（Fail）**：任一核心页面 Lighthouse 低于基线或出现断链。
- **回滚方案（Rollback）**：优化对应静态资源/组件后重测。
- **i18n 核查**：`YES (全站 EN/ZH 自动化扫描 0 残留)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 5C · 官网与全矩阵 Google Cloud 生产上线与灾备演练（`MS-185` ～ `MS-191`）

#### `MS-185` · `[v7.0.0]` · 编写 `cloud/infra/website/` 托管与 HTTPS/CDN IaC 模块 `[High]`
- **目标（Goal）**：编写静态官网托管 Terraform 模块（结合 `GATE-01-G` 成本权衡选用最优低费率托管方案：如 Firebase Hosting / GCS + Cloud CDN + Google-managed SSL + 自定义域名 `www.*`/`app.*`/`api.*`，清晰列出固定月费如 LB 费用对比）。
- **前置依赖（Deps）**：`MS-077`, `MS-170`, `MS-184`, `GATE-01-G-BUDGET` ｜ **输入条件（Input）**：官网安全基线 + 成本预算模型。
- **交付物（Deliverables）**：`cloud/infra/website/*.tf` 与静态校验报告。
- **修改范围（Scope）**：`cloud/infra/website/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（静态校验子集）通过；强制全站 HTTPS 重定向与安全响应头。
- **测试方法（Test）**：`tofu/terraform fmt -check` + `validate` + 安全头配置核查。
- **失败条件（Fail）**：遗漏固定月费评估或暴露未加密 HTTP。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`N/A (基础设施 HCL 模块)` ｜ **人工审批**：`YES (Hard Stop + Cost Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-186` · `[v7.0.0]` · 配置边界 WAF / 速率限制防护（Cloud Armor 或等效托管防滥用层） `[High]`
- **目标（Goal）**：针对官网、公开登录端点与商务表单配置边界速率限制与基础 Web 探测防护规则（按实际托管选型权衡 Cloud Armor 月费，不盲目引入无预算说明的昂贵规则集）。
- **前置依赖（Deps）**：`MS-185` ｜ **输入条件（Input）**：官网托管 IaC。
- **交付物（Deliverables）**：边界限流/WAF Terraform 配置与压测验证计划。
- **修改范围（Scope）**：`cloud/infra/website/*`, `cloud/infra/control-plane/*`。
- **验收标准（Acceptance）**：`QA-RANGE-SEC`（静态子集）通过；明确每条规则动作、误杀放行例外与成本项。
- **测试方法（Test）**：`terraform validate` + 规则审计。
- **失败条件（Fail）**：误拦截合法 OAuth 回调路径或未列明规则费用。
- **回滚方案（Rollback）**：切至仅告警模式（Preview）或回退配置。
- **i18n 核查**：`N/A (安全基础设施策略)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-187` · `[v7.0.0]` · 配置全局可观测告警并执行托管数据库备份恢复演练（`TRAIN-V14`） `[P0-Critical]`
- **目标（Goal）**：承接 `RM-CHG-10` 与 `GATE-01-E`：配置 Cloud Monitoring Uptime Check、错误率/预算/孤儿资源告警，并**实操执行 `TRAIN-V14`（从 `netsketch-app-db` 托管导出备份在独立临时测试库全量还原，核验数据与索引完整性并实测记录真实 RPO/RTO，绝不编造未测指标）**。
- **前置依赖（Deps）**：`MS-060`, `MS-185` ｜ **输入条件（Input）**：双命名 Firestore 备份策略与监控配置。
- **交付物（Deliverables）**：监控告警 IaC 与《`TRAIN-V14` 灾备还原演练与实测 RPO/RTO 报告》。
- **修改范围（Scope）**：`cloud/infra/monitoring/*`, `docs/milestones/V7_TRAIN_V14_DR_DRILL.md`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` 通过；还原后测试库 100% 校验通过，且演练完毕彻底删除临时测试库零残留费用。
- **测试方法（Test）**：真实 Firestore 导出→独立临时库导入→一致性断言→清理临时库。
- **失败条件（Fail）**：备份不可还原、丢失关键复合索引或忘记删除演练临时库。
- **回滚方案（Rollback）**：清理临时演练资源，修复导出/索引清单后重演。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Ops Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-188` · `[v7.0.0]` · 【公开放量前硬门禁】生产上线前 `gcloud` 四步预演、DNS 清单与费用审批 `[P0-Critical]`
- **目标（Goal）**：闭合问题 D（Req 7）：**必须在受控预发环境完成 `MS-192`（锁死 `prod_auth_required`）、`MS-193`（SBOM 零高危）、`MS-194`（全矩阵红队渗透 + `TRAIN-V13`）与 `MS-187`（`TRAIN-V14` 灾备还原）之后**，方可执行生产公开放量前的 `gcloud` 四步安全协议（叶级 `gcloud help` 校验 → 参数确认 → `terraform plan` 预演 → 汇总 DNS 解析与生产月度 OPEX 上限呈报书面授权）。
- **前置依赖（Deps）**：`MS-186`, `MS-187`, `MS-194` ｜ **输入条件（Input）**：全部预发安全/渗透/认证锁死/SBOM/DR 演练均已通过。
- **交付物（Deliverables）**：`docs/milestones/GCP_PRODUCTION_LAUNCH_PLAN.md`。
- **修改范围（Scope）**：`docs/milestones/GCP_PRODUCTION_LAUNCH_PLAN.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + `gcloud` 护栏全绿；未获预发安全全绿与书面授权绝不开放公网流量或改动 DNS。
- **测试方法（Test）**：只读 `gcloud help` + `terraform plan` 留证并核验 `MS-192`/`193`/`194`/`187` 签字记录。
- **失败条件（Fail）**：在匿名同步未锁死或渗透未清零前申请公开上线授权。
- **回滚方案（Rollback）**：零公网流量切换副作用，直接修订预发缺陷。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Explicit Production Launch Authorization)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-189` · `[v7.0.0]` · 生产公开放量部署 `website/` 并打通 `www.*` ↔ `app.*` ↔ 桌面端闭环 `[High]`
- **目标（Goal）**：在全部预发安全门禁通过且获 `MS-188` 书面授权后，正式向公网放量上线 `website/` 并连通 `app.*` 生产实战平台与桌面端下载闭环。
- **前置依赖（Deps）**：`MS-188` ｜ **输入条件（Input）**：`MS-188` 书面生产放量授权（已前置完成 `MS-192`/`193`/`194`）。
- **交付物（Deliverables）**：线上生产官网与跨端跳转连通验证记录。
- **修改范围（Scope）**：`cloud/infra/website/*`（仅必要配置同步）, `docs/milestones/V7_PROD_DEPLOY_EVIDENCE.md`。
- **验收标准（Acceptance）**：`QA-UI-BILINGUAL` 通过；HTTPS 证书有效、跨端跳转零 404/CORS 报错、匿名传云 100% 处于锁死态。
- **测试方法（Test）**：公网实测访问 `/en`、`/zh`、下载页、跳转到 `app.*` 与表单限流。
- **失败条件（Fail）**：TLS 证书异常、安全头缺失或跨端链接失效。
- **回滚方案（Rollback）**：切回上一稳定版本或撤回 DNS 指向。
- **i18n 核查**：`YES (线上生产官网 EN/ZH 实测通过)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-190` · `[v7.0.0]` · 建立全矩阵 CI/CD 自动化验证与受控发布流水线（预发先行） `[High]`
- **目标（Goal）**：构建 `.github/workflows/` 分层 CI/CD：PR 自动跑全包 `lint`/`typecheck`/`test`/`build`/`audit`/i18n 门禁；预发与生产发布强绑定人工审批护栏（GitHub Environment Protection），产出桌面安装器、Control Plane 镜像、官网静态产物与 `SHA256SUMS.txt`。
- **前置依赖（Deps）**：`MS-165`, `MS-184`, `MS-185` ｜ **输入条件（Input）**：全矩阵工程模块与部署 IaC 稳定。
- **交付物（Deliverables）**：`.github/workflows/ci-monorepo.yml`、`release-matrix.yml`（最小 `permissions`、固定 Action SHA、零明文密钥）。
- **修改范围（Scope）**：`.github/workflows/*`。
- **验收标准（Acceptance）**：`QA-RELEASE-GATE`（CI 流水线实跑绿灯）通过；禁止推 `main` 无人值守自动发生产。
- **测试方法（Test）**：实跑 CI Workflow 并验证各 Job 退出码与产物哈希。
- **失败条件（Fail）**：使用宽泛 `write-all` 权限、跳过失败测试或缺失产物 `SHA256SUMS.txt`。
- **回滚方案（Rollback）**：禁用或 `git revert` Workflow 文件。
- **i18n 核查**：`YES (CI 内置 en-US 零中文残留门禁步骤)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-191` · `[v7.0.0]` · 公网 HTTPS/TLS 1.3、安全响应头与跨端跳转放量后复验 `[High]`
- **目标（Goal）**：在 `MS-189` 正式公开放量后，对 `www.*`/`app.*`/`api.*` 执行 TLS 1.3 配置、安全响应头（CSP/HSTS/XFO/Referrer-Policy）、匿名同步拒收复验与跨端跳转全链路实测验收。
- **前置依赖（Deps）**：`MS-189` ｜ **输入条件（Input）**：公网生产环境已切流上线。
- **交付物（Deliverables）**：《v7.0 公网传输安全与响应头实测报告》。
- **修改范围（Scope）**：`docs/milestones/V7_PUBLIC_SECURITY_HEADERS.md`。
- **验收标准（Acceptance）**：`QA-RELEASE-GATE` 传输与安全头项全部实测通过；0 弱加密套件、0 明文降级。
- **测试方法（Test）**：实测 TLS 握手与 HTTP 响应头原始输出留证。
- **失败条件（Fail）**：存在不安全 CSP（`'unsafe-eval'`）、缺失 HSTS 或弱 TLS 1.0/1.1。
- **回滚方案（Rollback）**：立即修正代理/托管响应头配置重测。
- **i18n 核查**：`YES (抽检生产全端 EN/ZH 响应头与语言路由)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

### 5D · 预发布安全收口（先于公开放量）与最终商业验收（`MS-192` ～ `MS-200`）

> **顺序说明（闭合问题 D · 保留原始编号）**：在 DAG 依赖中，`MS-192`、`MS-193`、`MS-194` 属于**受控预发布（Staging）安全门禁，严格先于 `MS-188`（上线授权）与 `MS-189`（公开放量）**；`MS-195`～`MS-200` 在公开放量复验（`MS-191`）后完成最终安装包、公开文档、全仓门禁、账单审计与商业交付。

#### `MS-192` · `[v7.0.0]` · 【预发先于放量】锁死生产配置 `CLOUD_SYNC_POLICY=prod_auth_required`（关闭匿名传云） `[P0-Critical]`
- **目标（Goal）**：在公开切流前的受控预发/生产待放量环境中，将控制面与发布默认配置正式切换为 **`CLOUD_SYNC_POLICY=prod_auth_required`**，实测验证「未登录用户 100% 不可上传云端（返 `401`）、仅 Google/SSO 登录可传云、且本地离线历史永久 100% 开放可用」（满足 `RISK-D07`）。
- **前置依赖（Deps）**：`MS-165`, `MS-186`, `MS-187`, `MS-190` ｜ **输入条件（Input）**：预发全端与 WAF/CI 就绪（**严格在 `MS-188`/`189` 公开放量之前执行**）。
- **交付物（Deliverables）**：生产配置变更与双轨策略切换预发实测证据。
- **修改范围（Scope）**：`cloud/infra/control-plane/*`（仅环境变量配置）, `docs/milestones/V7_PROD_AUTH_LOCK_EVIDENCE.md`。
- **验收标准（Acceptance）**：`QA-CLOUD-API` + `QA-UI-BILINGUAL` 通过；匿名上传 100% 返 `401`；断网本地读写 100% 正常；UI 明确提示“需登录传云/本地永久可用”。
- **测试方法（Test）**：预发实测匿名传云拒收 + 登录传云成功 + 断网本地保存回读。
- **失败条件（Fail）**：匿名请求仍可写入云端或锁死离线本地存档。
- **回滚方案（Rollback）**：阻断进入 `MS-188` 上线授权，在预发根治后复测。
- **i18n 核查**：`YES (登录引导与离线可用提示 Pure EN 0 CJK + Geek-ZH)` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-193` · `[v7.0.0]` · 【预发先于放量】全仓依赖审计、CycloneDX SBOM 生成与许可证合规清零 `[High]`
- **目标（Goal）**：在公开放量前，对全部工作区（桌面 + 7 大包 + 控制面 + Web + Range Agent + 官网）执行 `npm audit`、容器镜像漏洞扫描、CycloneDX SBOM 生成与开源许可证矩阵核查，清零所有 High/Critical 可修复漏洞。
- **前置依赖（Deps）**：`MS-190` ｜ **输入条件（Input）**：CI 产出的全矩阵发布候选包（**严格在 `MS-188`/`189` 公开放量之前执行**）。
- **交付物（Deliverables）**：`sbom/netsketch-v7.cdx.json`、许可证清单与零高危审计报告。
- **修改范围（Scope）**：`package.json`/`package-lock.json`（仅安全补丁升级）, `docs/milestones/V7_SBOM_AUDIT.md`。
- **验收标准（Acceptance）**：`QA-RELEASE-GATE`（`DepAudit` + `Security`）通过；生产运行时 0 High/Critical CVE；每个第三方依赖许可证清晰在册。
- **测试方法（Test）**：实跑 `npm audit`、SBOM 生成器与许可证校验脚本。
- **失败条件（Fail）**：生产产物含未处置 High/Critical CVE 或未申报冲突许可证。
- **回滚方案（Rollback）**：按依赖逐项升级修复后重跑全量测试。
- **i18n 核查**：`N/A (供应链安全与 SBOM 清单)` ｜ **人工审批**：`YES (Hard Stop + Security Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-194` · `[v7.0.0]` · 【预发先于放量】受控预发环境全矩阵红队综合渗透审计与 `TRAIN-V13` 合规擦除复验 `[P0-Critical]`
- **目标（Goal）**：在**公开放量前的受控预发环境**对全矩阵（Electron 桌面 + Cloud Control Plane + Web Portal + Range Agent + 官网）执行完整黑盒+白盒红队渗透审计，并实跑 `TRAIN-V13`（租户业务数据擦除与 Locked WORM 审计保留期零冲突），发现任何中/高危问题当场根治复测，**未清零绝不解锁 `MS-188`/`189` 公开上线**。
- **前置依赖（Deps）**：`MS-192`, `MS-193` ｜ **输入条件（Input）**：预发认证锁死与 SBOM 清零后的候选全矩阵。
- **交付物（Deliverables）**：《v7.0 受控预发红队渗透审计与 `TRAIN-V13` 复验报告》（含发现、修复提交与复测闭环）。
- **修改范围（Scope）**：`docs/milestones/V7_PENTEST_AUDIT.md`（及漏洞修复涉及的最小必要代码范围）。
- **验收标准（Acceptance）**：`QA-RELEASE-GATE` 通过；0 未闭环 Critical/High 漏洞；`TRAIN-V13` 证实业务可彻底擦除且 WORM 审计对象 0 冗余 PII、0 误删异常。
- **测试方法（Test）**：OWASP ASVS/Electron/GCP 靶场专项红队渗透清单逐项实测 + `TRAIN-V13` 实跑。
- **失败条件（Fail）**：存在未修复越权、逃逸、注入、CSRF 或数据泄露隐患。
- **回滚方案（Rollback）**：绝对阻断 `MS-188` 公开放量，彻底修复后二次复审。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + P0 Security Sign-Off — Unlocks MS-188)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-195` · `[v7.0.0]` · 生成并实机验收多平台正式签名安装包与 `SHA256SUMS.txt` `[High]`
- **目标（Goal）**：产出最终正式版 Windows NSIS（实机全新安装/文件双击打开/`netsketch://` 唤醒/更新源哈希校验/干净卸载）与 macOS DMG / Linux `.deb` & AppImage 产物及 `SHA256SUMS.txt`（若某平台证书待购，诚实标注实际签名状态绝不虚标）。
- **前置依赖（Deps）**：`MS-190`, `MS-191` ｜ **输入条件（Input）**：渗透清零且公开放量验证通过后的最终代码。
- **交付物（Deliverables）**：各平台安装产物、`SHA256SUMS.txt` 与实机安装卸载验收记录。
- **修改范围（Scope）**：`docs/milestones/V7_INSTALLER_VERIFICATION.md`（产物不入 Git，归档至 Release）。
- **验收标准（Acceptance）**：`QA-DESKTOP-SEC` 全绿；Windows 实机安装运行卸载全流程 0 报错且校验和 100% 匹配。
- **测试方法（Test）**：实机安装、双击 `.netsketch`、启动测试、卸载清理残留核验与 `Get-FileHash` 比对。
- **失败条件（Fail）**：安装后白屏、卸载残留异常文件或哈希不匹配。
- **回滚方案（Rollback）**：撤回候选 Release，修复打包配置重打。
- **i18n 核查**：`YES (安装向导与实装首屏 EN/ZH 完整实测)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-196` · `[v7.0.0]` · 全面刷新根文档（`README`/`ARCHITECTURE`/`CHANGELOG`）确保 100% 实事求是 `[Medium]`
- **目标（Goal）**：更新根 `README.md`、`README_zh.md`、`docs/ARCHITECTURE.md`、`CHANGELOG.md` 至 `v7.0.0`，逐条对照实测证据确保每一项功能声明、成熟度状态与架构图 **100% 实事求是零虚标**。
- **前置依赖（Deps）**：`MS-191`, `MS-195` ｜ **输入条件（Input）**：全部实测与打包验收证据。
- **交付物（Deliverables）**：刷新后的 4 份顶层公开文档。
- **修改范围（Scope）**：`README.md`, `README_zh.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；0 死链、0 脱敏泄漏、0 未实现功能虚吹。
- **测试方法（Test）**：自动化链接/脱敏/术语扫描 + 人工逐条核对。
- **失败条件（Fail）**：文档与实际代码或云架构存在任何不一致。
- **回滚方案（Rollback）**：`git revert <commit>`。
- **i18n 核查**：`YES (README.md 纯英文 0 中文残留 + README_zh.md 极客友好中文)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-197` · `[v7.0.0]` · 全仓终极 9 维质量门禁矩阵实跑（零豁免全绿） `[P0-Critical]`
- **目标（Goal）**：一次性对全仓所有子工程（桌面 + 7 大包 + `cloud/control-plane` + `cloud/range-agent` + `cloud/web-portal` + `website/`）实跑完整 9 维门禁，留存原始全绿证据。
- **前置依赖（Deps）**：`MS-195`, `MS-196` ｜ **输入条件（Input）**：v7.0.0 最终候选提交。
- **交付物（Deliverables）**：《v7.0.0 全仓 9 维门禁原始日志与汇总表》。
- **修改范围（Scope）**：`docs/milestones/V7_FINAL_QA_MATRIX.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A` 豁免）** 全绿。
- **测试方法（Test）**：实跑全仓 `lint`、`typecheck`、`test:coverage`、`build`、`npm audit`、i18n 扫、安全回归与 E2E。
- **失败条件（Fail）**：任一子工程或任一门禁非零退出。
- **回滚方案（Rollback）**：冻结发布，定位修复后全量重跑。
- **i18n 核查**：`YES (全仓自动化扫描 EN 0 CJK + ZH 完整)` ｜ **人工审批**：`YES (Hard Stop)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-198` · `[v7.0.0]` · GCP 终极调试账单与零孤儿资源核算（严守 HK\$1,000 已确认基线） `[P0-Critical]`
- **目标（Goal）**：承接 `RM-CHG-10` 与 `GATE-01-G`：导出完整 GCP Billing 账单报表，核对全过程总消耗与**已确认 HK\$1,000 调试基线**（若赠金在账单中实有抵扣，须单独区分“毛费用 vs 赠金抵扣 vs 净支出”，绝不提前将未核实赠金当作保底预算），并巡检所有区域确认 **0 孤儿 GCE VM / 0 孤儿磁盘 / 0 冗余公网 IP / 0 失控快照**。
- **前置依赖（Deps）**：`MS-197` ｜ **输入条件（Input）**：`GATE-01-G` 预算台账与真实 GCP 账单导出。
- **交付物（Deliverables）**：《v7.0.0 GCP 真实费用与资源清零审计报告》。
- **修改范围（Scope）**：`docs/milestones/V7_FINAL_GCP_BILLING_AUDIT.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` + GCP 只读盘点实证通过；0 孤儿计费资源；生产常驻月费清单明确透明。
- **测试方法（Test）**：`gcloud` 全区只读盘点（instances/disks/snapshots/addresses/run/sql/redis）+ Billing CSV 核对。
- **失败条件（Fail）**：存在遗留孤儿计费资源或账目口径不清。
- **回滚方案（Rollback）**：立即清理孤儿资源并复核账单。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Final Cost Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-199` · `[v7.0.0]` · 严厉采购视角六维独立复评（客观证据打分，严禁预设结论） `[High]`
- **目标（Goal）**：以「高级网络安全公司 CISO × 首席实战攻防架构师」严厉采购评审标准，仅凭 `MS-001`～`MS-198` 实测证据（代码、渗透报告、双 VM/单 VM 实测、检测工程盲测、成本账单）对 v7.0.0 完整矩阵重新执行六维客观复评，如实给出得分、剩余局限与采购定性（目标达到采购准入 ≥ 95/100，若任一维度不达标必须如实指明绝不凑分）。
- **前置依赖（Deps）**：`MS-197`, `MS-198` ｜ **输入条件（Input）**：全套实测验收证据包。
- **交付物（Deliverables）**：《NetSketch Arena v7.0.0 独立采购复评报告》。
- **修改范围（Scope）**：`docs/milestones/V7_PROCUREMENT_REAUDIT.md`。
- **验收标准（Acceptance）**：`QA-DOC-ADR` 通过；每项打分均有可追溯实测证据支撑，明确列出任何尚未解决的已知局限。
- **测试方法（Test）**：逐条核对采购评审清单与证据引用路径。
- **失败条件（Fail）**：无证据给高分或隐瞒真实局限。
- **回滚方案（Rollback）**：若总评未达采购门槛，将缺口列为补强任务返工。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Executive Audit Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

#### `MS-200` · `[v7.0.0]` · 商业旗舰产品终审交付与运维交接封板 `[P0-Critical]`
- **目标（Goal）**：出具《NetSketch Arena v7.0.0 商业旗舰产品终审交付与运维交接手册》（涵盖架构地图、凭证/KMS 轮换 SOP、Kill Switch 应急手册、WORM 审计与合规说明、成本监控与后续演进建议），正式完成 v3.0.0 → v7.0.0 全部 200 微阶段交付闭环。
- **前置依赖（Deps）**：`MS-199` ｜ **输入条件（Input）**：`MS-001`～`MS-199` 全部获批关闭。
- **交付物（Deliverables）**：`docs/milestones/V7_0_0_FINAL_HANDOVER.md`。
- **修改范围（Scope）**：`docs/milestones/V7_0_0_FINAL_HANDOVER.md`。
- **验收标准（Acceptance）**：**`QA-RELEASE-GATE`（9/9 零 `N/A`）** 完整归档；所有未决事项与运维责任交接清晰无遗漏。
- **测试方法（Test）**：终审清单逐项核签与全仓完整性检查。
- **失败条件（Fail）**：存在未移交的应急/轮换 SOP 或未闭环的高危风险项。
- **回滚方案（Rollback）**：补齐交接文档后重新终审。
- **i18n 核查**：`DOC-BILINGUAL` ｜ **人工审批**：`YES (Hard Stop + Final Program Sign-Off)` ｜ **当前状态**：`PLANNED / NOT STARTED`

---

## 附：标准微阶段验收交付汇报模板（所有工程师与 AI Agent 强制套用）

每个微阶段完成并通过自动化复测后，**必须立即执行 Hard Stop** 并按以下结构提交报告：

```markdown
### 微阶段验收报告：MS-XXX — <阶段标题>
1. **实际变更文件清单与修改范围核对**：逐文件列出变更及 `git diff --stat`，确认未越界修改。
2. **自动化 9 维质量门禁实测证据（含原始退出码）**：逐项列出所绑 `QA-*` 的 Build / Unit / Integration / E2E / TypeCheck / Lint / DepAudit / i18n / Security 实跑结果；未适用项标 `N/A (<原因>)`，未执行项标 `NOT EXECUTED`。
3. **当前能力成熟度判定**：明确标出 `DESIGNED` / `IMPLEMENTED` / `TESTED` / `POC-VERIFIED` / `PRODUCTION-VERIFIED`（严禁混用或越级）。
4. **采用的成熟开源组件 / 协议与 OOP 架构影响**：说明选型依据、单向依赖与单文件 ≤400 行核查。
5. **双语化（i18n）实测结果**：明确说明是否涉及 UI/面向用户文本；若涉及，附 `en-US` 0 中文残留扫描与 `zh-CN` 完整性证据。
6. **遗留风险与架构勘误登记（如有）**：注明修改原因、影响与回滚手段。
→ **状态：已执行 Hard Stop，等待项目负责人审核批准后解锁下一 DAG 节点。**
```
