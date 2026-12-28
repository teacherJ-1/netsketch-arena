# GATE-01-F：NetSketch Arena 200 微阶段工程化升级与依赖 DAG 复核报告
# GATE-01-F: 200-Microstage Engineering Upgrade & Dependency DAG Governance Review

- **审查门禁（Gate）**: `GATE-01-F` — 200 个微阶段工程化升级、真实依赖 DAG 与统一验收门禁（Engineering Charter 修订阶段）
- **配套升级交付物**: [ROADMAP_V3_V7_200_MICROSTAGES.md](../ROADMAP_V3_V7_200_MICROSTAGES.md)（`v2.1 · GATE-01-H-R2`：保留原 `MS-001` ～ `MS-200` 编号，闭合问题 A～G 与 `RM-CHG-11`～`15`）
- **前置依据（Upstream Evidence）**: [GATE_01_REPOSITORY_AUDIT.md](./GATE_01_REPOSITORY_AUDIT.md) · [GATE_01_ARCHITECTURE_REVIEW.md](./GATE_01_ARCHITECTURE_REVIEW.md) · [GATE_01_CYBER_RANGE_SECURITY.md](./GATE_01_CYBER_RANGE_SECURITY.md)（`R3`）· [GATE_01_CLOUD_IDENTITY_SYNC.md](./GATE_01_CLOUD_IDENTITY_SYNC.md)（`R2`）· [GATE_01_TRAINING_PLATFORM_REVIEW.md](./GATE_01_TRAINING_PLATFORM_REVIEW.md)
- **日期（Date）**: 2026-12-28
- **成熟度与执行诚实声明（Strict Maturity Honesty · 严禁混淆）**:
  - **本轮已完成并通过程序化校验的内容**：对 [ROADMAP_V3_V7_200_MICROSTAGES.md](../ROADMAP_V3_V7_200_MICROSTAGES.md)（`v2.1`）全部 200 个微阶段（`MS-001` ～ `MS-200`）的 15 字段规格完整度、435 条内部 DAG 边无环性、60 跳关键路径、全部 5 个版本里程碑累计祖先完备性与 12 条安全/架构拓扑不变量执行了确定性静态图解析与验证（**文档规划与 DAG 结构校验通过**）。
  - **绝不等于工程实现或实测完成**：`MS-001` ～ `MS-003` 为 `GATE-01` 暂停前完成的文档调研阶段（`IMPLEMENTED (DOC-ONLY · UNDER GATE-01 RECONCILIATION)`）；**`MS-004` ～ `MS-200` 全部处于 `PLANNED / NOT STARTED`**，v3～v7 业务代码为 0 行，全部 `SEC-V01`～`V26`、`CLOUD-V01`～`V18`、`TRAIN-V01`～`V14` 均为 `NOT EXECUTED`。

---

## 一、200 微阶段工程化升级总览与 15 字段程序化审计证据

严格遵守 Rule 9（保留 5 大版本 × 200 微阶段编号体系，不随意增删编号，仅对存在安全风险、依赖错误或架构冲突的微阶段执行透明修订并登记 `RM-CHG-01` ～ `RM-CHG-15`）：

| 审计维度 | 实测结果（Node 静态解析脚本校验） | 工程说明 |
| :--- | :--- | :--- |
| **微阶段总数与编号连续性** | **`200 / 200`**（`MS-001` ～ `MS-200`；缺失 `0`、重复 `0`） | 五代分配：`v3.0.0: 40` ｜ `v4.0.0: 40` ｜ `v5.0.0: 45` ｜ `v6.0.0: 40` ｜ `v7.0.0: 35` |
| **15 项必填工程字段覆盖** | **`3,000 / 3,000`（`FIELD_ERRORS: 0`）** | 每个微阶段完整显式包含：ID、版本、任务名、目标、前置依赖、输入条件、交付物、修改范围、验收标准、测试方法、失败条件、回滚方案、风险等级、i18n 核查、人工审批（外加诚实当前状态） |
| **风险等级分布** | `P0-Critical: 43` ｜ `High: 67` ｜ `Medium: 58` ｜ `Low: 32` | 所有安全边界、认证/同步核心、GCP 编排、离线 PG/MinIO 私有化与里程碑门禁均标为 `P0-Critical` 或 `High` |
| **DAG 边与无环性（Kahn 拓扑排序）** | 内部有向边 **`435`** 条 + 2 个外部硬门禁；非法引用 **`0`**；拓扑排序节点 **`200 / 200`（`ACYCLIC: true`）** | 彻底取代旧版“仅靠线性编号暗示顺序”的伪依赖模式 |
| **关键路径长度与最大并行波宽** | 最长依赖链 **`60` 跳**（`MS-036` 脱离 `MS-028`/`035` 后已移出关键路径）；总波次 **`60`**；单波最大并行度 **`16`** | **诚实说明**：最长依赖链跳数仅反映静态图拓扑深度，**不可直接换算为实际工期缩短倍数**（因各阶段工作量、人力与审批耗时差异显著） |
| **五代里程碑累计祖先完备性** | `MS-040: 39/39` ｜ `MS-080: 79/79` ｜ `MS-125: 124/124` ｜ `MS-165: 164/164` ｜ `MS-200: 199/199`（**全部 0 漏项**） | 闭合问题 A：确保自动化 DAG 调度与人工累计封板条件 100% 一致 |

---

## 二、真实依赖有向无环图（DAG）：关键路径、并行波次与硬门禁

### 2.1 全周期主干 DAG 与安全/成本/PoC 硬门禁拓扑

```mermaid
flowchart LR
  G1["EXTERNAL HARD GATE\nGATE-01-APPROVAL\n(人工批准总纲)"]
  GB["EXTERNAL COST GATE\nGATE-01-G-BUDGET\n(HK$1,000 基线+硬配额)"]

  subgraph V3["v3.0.0 (MS-001..040)"]
    R3["MS-004..012\n全栈 ADR 并行波\n(ADR-007..014)"]
    P0["MS-013..020\nP0 漏洞/CVE/CSP/\n去1运行时环+6类型环与11单例"]
    VIS["MS-021..028\n手绘科技视觉重塑\n(替换红狐/猫头鹰)"]
    REAL["MS-029..035\n真实渗透/行为IPS/\n@peculiar/x509/jose"]
    BASE3["MS-036..038\nworkspaces+sketch-ui-kit\n权限中心/safeStorage\n(脱离视觉/真实化阻塞)"]
    REL3["MS-039..040\nNSIS安装包+8h Soak\n双标封板(39/39祖先)"]
  end

  subgraph V4["v4.0.0 (MS-041..080)"]
    AUTH["MS-041..048\nauth-kit\n(App RT Family+PKCE)"]
    SYNC["MS-049..055\ncloud-sync-kit\n(Layer 0 零依赖 auth-kit\nAllowlist+JCS)"]
    CP["MS-056..067\nControl Plane + net-core\n双命名Firestore+BFF CSRF\nIRealtimeBroker"]
    WEB["MS-068..075\nCloud Web Portal\n(复用4包+Yjs)"]
    G78["CLOUD HARD GATE\nMS-078\ngcloud 4步+预算审批"]
    DEP4["MS-079..080\n控制面上云+CLOUD-V01..18\n诚实双库/WS计费"]
  end

  subgraph V5["v5.0.0 (MS-081..125)"]
    DP["MS-081..097\ndataplane-kit(8+3接口)\n@xterm+安全桥接"]
    AG["MS-098..109\nrange-agent\n(双栈nft+mTLS+0 SA)"]
    INF5["MS-110..115\nPacker黄金镜像+0 NAT\n12步GCS 412+CAS+Kill Switch"]
    G116["LIVE RANGE COST GATE\nMS-116..117\n预算审批+PoC-01/02单机冷启"]
    G118["SECURITY HARD GATE\nMS-118\n实测 SEC-V01..V26\n(未全绿绝对禁跑演练)"]
    EX5["MS-119..125\n4实战模板+受信任双人实测\n动态HMAC Flag+账单核算"]
  end

  subgraph V6["v6.0.0 (MS-126..165)"]
    DET["MS-126..142\nPoC-03 4引擎分域\nSuricata Ticks/Zeek/Sigma/YARA-X\nDev vs Held-Out盲测"]
    PURP["MS-143..150\nSTIX 2.1+UnifiedPurpleEvent\nNavigator 4.5+失陷成绩作废"]
    CLI["MS-151..158\n现网导入+netsketch-cli\nOASIS SARIF 2.1.0"]
    ENT["MS-159..165\nOrg/Cohort+v6双VM独立隔离\nKeycloak+纯离线私有化"]
  end

  subgraph V7["v7.0.0 (MS-166..200)"]
    SITE["MS-166..184\nAstro+Starlight官网\nLighthouse>=95"]
    STG7["PRE-PROD SECURITY CLOSURE\nMS-185..187(含TRAIN-V14)+MS-190\nMS-192(prod_auth_required)\nMS-193(SBOM)->MS-194(预发渗透)"]
    G188["PROD LAUNCH GATE\nMS-188(上线授权)->MS-189(公开放量)\n->MS-191(公网TLS/响应头复验)"]
    FIN["MS-195..200\n最终安装包+公开文档\n全仓门禁+账单+终审"]
  end

  G1 --> R3 & P0
  P0 --> REAL & BASE3
  R3 --> VIS
  R3 & VIS & REAL & BASE3 --> REL3
  REL3 --> AUTH & SYNC & CP & WEB & DP
  AUTH & SYNC & CP --> WEB
  GB --> G78 & INF5 & G188
  CP & WEB --> G78 --> DEP4
  DEP4 --> DP & INF5
  DP & AG --> INF5 --> G116 --> G118 --> EX5
  EX5 --> DET & PURP & CLI & ENT & SITE
  DET --> PURP & CLI
  DET & PURP & CLI & ENT & SITE --> STG7 --> G188 --> FIN
```

### 2.2 程序化计算出的精确最长依赖链（60 跳）与十大高扇出阻塞节点
- **最长依赖链（Longest Path = 60 Stages · `GATE-01-H-R2` 修订后）**：
  `MS-013 → MS-014 → MS-016 → MS-017 → MS-018 → MS-020 → MS-029 → MS-030 → MS-035 → MS-039 → MS-040 → MS-049 → MS-050 → MS-051 → MS-052 → MS-053 → MS-055 → MS-066 → MS-067 → MS-075 → MS-078 → MS-079 → MS-080 → MS-112 → MS-113 → MS-114 → MS-115 → MS-116 → MS-117 → MS-118 → MS-119 → MS-123 → MS-124 → MS-125 → MS-126 → MS-127 → MS-128 → MS-132 → MS-133 → MS-145 → MS-146 → MS-148 → MS-150 → MS-165 → MS-176 → MS-183 → MS-184 → MS-185 → MS-186 → MS-192 → MS-194 → MS-188 → MS-189 → MS-191 → MS-195 → MS-196 → MS-197 → MS-198 → MS-199 → MS-200`。
  - *关键改进*：① `MS-036` 脱离 `MS-028`/`MS-035` 后不再位于关键路径上；② 预发安全门禁 `MS-192`（锁死 `prod_auth_required`）→ `MS-194`（受控预发渗透）严格位于 `MS-188`（上线授权）→ `MS-189`（公开放量）之前！
- **十大最高扇出阻塞瓶颈（Top 10 Blocking Bottlenecks · `v2.1` 精确机算 · 任意延期将大面积拖延下游）**：
  1. `MS-036`（扇出 **14**：`npm workspaces` + `sketch-ui-kit` CSS 副作用核验；`H-R2` 已将其脱离 `MS-028`/`035` 阻塞并拆为 `36a/36b`）
  2. `MS-040`（扇出 **12**：v3.0.0 双重标准里程碑封板门禁，依赖全部 39 项 v3 祖先）
  3. `MS-001`（扇出 **10**：初始架构总纲）
  4. `MS-098`（扇出 **9**：`cloud/range-agent` 骨架，解锁 9 个并行宿主机模块）
  5. `MS-172`（扇出 **9**：官网全局布局与双语路由，解锁 9 个并行页面）
  6. `MS-007`（扇出 **8**：`ADR-010` 真机靶场生态选型，解锁 3A 全部 7 项调研并归入 `MS-040`）
  7. `MS-058`（扇出 **8**：`@netsketch/net-core` 跨端抽离，强依赖 `MS-018` 清零运行时环、11 单例与引擎 UI 泄漏）
  8. `MS-060`（扇出 **8**：可移植 `IRepository` + 双命名 Firestore + 业务/WORM 分离 GCS 持久层）
  9. `MS-069`（扇出 **7**：Cloud Web 门户骨架）
  10. `MS-125`（扇出 **7**：v5.0.0 真机靶场 `POC-VERIFIED` 封板，解锁 v6 检测/紫队/CLI/企业与 v7 官网前置）

### 2.3 五大版本可并行任务轨道矩阵（Parallelizable Tracks）
| 版本阶段 | 可并行执行的独立轨道（前提：前置门禁已通过且每微阶段仍独立 Hard Stop 验收） | 绝对不可抢跑的串行强前置 |
| :---: | :--- | :--- |
| **v3.0.0** | ① 调研波 `MS-004`–`011`（8 篇 ADR 完全独立）；② 视觉资产波 `MS-022`/`023`/`024`/`025` 并行；③ 真实化 `MS-030`/`031`/`032` 与 X.509 `MS-033` 并行；④ `MS-037`/`038` 与 `MS-036` 并行 | `MS-018`（去环/去单例）必先于 `MS-058`；`MS-020`/`028`/`035`/`039` 全绿方能封板 `MS-040` |
| **v4.0.0** | ① `auth-kit`（`MS-041`–`048`）与 Layer 0 零依赖 `cloud-sync-kit` 核心（`MS-049`–`051`）并行；② 控制面 `MS-061`/`062`/`063`/`064` 并行；③ Web 页面 `MS-070`–`074` 并行 | `GATE-01-G-BUDGET` + `MS-067` + `MS-075` + `MS-078`（`gcloud` 四步授权）必先于 `MS-079` 上云 |
| **v5.0.0** | ① 3A 调研 `MS-081`–`087`（7 项并行）；② `range-agent` 子模块 `MS-099`–`107`（9 项并行）；③ `MS-118` 通过后 4 套实战模板 `MS-119`–`122` 并行 | **`MS-116`（预算授权）→ `MS-117`（PoC-01/02）→ `MS-118`（26/26 `SEC-V01`～`V26` 实测）绝对阻断 `MS-119`–`125`** |
| **v6.0.0** | ① 4 引擎适配器 `MS-128`–`131` 并行；② 4B C2/DPI `MS-137`–`141`、4C STIX `MS-143`–`144`、4D 导入器 `MS-151`–`154`、4E 企业 `MS-159`–`160` 并行 | `MS-126`（`PoC-03` 实测 Suricata `PROFILING` 与 `pySigma` 后端）必先于 `MS-127`–`133`；`MS-145`（`AGENT_COMPROMISED` 作废）必先于 `MS-148`/`149` |
| **v7.0.0** | ① 官网设计 `MS-168`/`169`/`170` 并行；② 官网页面 `MS-173`–`182`（多达 10 页并行）；③ `MS-186`（边界限流）与 `MS-187`（监控 + `TRAIN-V14` 恢复演练）并行 | **预发安全收口严格先于公开放量（`INV-11`）**：`MS-185`/`186`/`187`（含 `TRAIN-V14`）+ `MS-190` + `MS-192`（锁死 `prod_auth_required`）+ `MS-193`（SBOM）→ `MS-194`（受控预发红队渗透）必须全部通过后，方可进入 `MS-188`（生产放量授权）→ `MS-189`（公开放量）→ `MS-191`/`195`–`200` |

### 2.4 12 条安全与架构 DAG 不变量程序化验证结果（12/12 `PASS` · `H-R2` 扩充）
通过静态图可达性算法（`getAncestors(node)`）对 `v2.1` [ROADMAP_V3_V7_200_MICROSTAGES.md](../ROADMAP_V3_V7_200_MICROSTAGES.md) 实跑验证，全部 12 条不变量 100% 成立：

| 不变量 ID | 校验命题 | 程序化验证结果 | 对应的架构/安全治理来源 |
| :---: | :--- | :---: | :--- |
| **`INV-01`** | `MS-118`（`SEC-V01`～`V26`）为 `MS-119`～`MS-125` 全部真实靶场演练的严格祖先 | `PASS` | `GATE-01-C-R3` + 规则“安全隔离未验证绝不启动真机演练” |
| **`INV-02`** | `MS-078`（控制面 `gcloud` 4 步授权）严格先于 `MS-079`～`MS-080` | `PASS` | `gcloud` 强制安全护栏 + `GATE-01-G` |
| **`INV-03`** | `MS-116`（真机靶场 `gcloud`/Packer 授权）严格先于 `MS-117`～`MS-125` | `PASS` | `gcloud` 强制安全护栏 + `GATE-01-G` |
| **`INV-04`** | `MS-018`（去运行时环、11 单例与引擎 UI 泄漏）严格先于 `MS-058`（`net-core` 抽离） | `PASS` | `GATE-01-A/B/H-R2` |
| **`INV-05`** | `cloud-sync-kit` 核心（`MS-050`～`MS-051`）对 `auth-kit`（`MS-042`～`MS-048`）零依赖 | `PASS` | `GATE-01-B` 项目负责人约束 #3 |
| **`INV-06`** | `MS-188`（生产公开放量授权）严格先于 `MS-189`/`MS-191`/`MS-195`/`MS-200` | `PASS` | `gcloud` 生产变更门禁 |
| **`INV-07`** | `MS-192`（锁死 `prod_auth_required`）与 `MS-194`（预发红队渗透）严格先于 `MS-197`/`199`/`200` | `PASS` | `GATE-01-D-R2` + 商业发布安全底线 |
| **`INV-08`** | 外部硬门禁 `GATE-01-APPROVAL` 严格门控全部未开发阶段 `MS-004`～`MS-200` | `PASS` | `GATE-01` 最高执行边界 |
| **`INV-09`** | 外部成本门禁 `GATE-01-G-BUDGET` 严格门控全部 GCP 上云阶段（`MS-079`/`117`/`189`） | `PASS` | `GATE-01-G` 成本治理先行约束 |
| **`INV-10`** | `MS-126`（`PoC-03` 4 引擎基线验证）严格先于 `MS-127`～`MS-133` 检测工程开发 | `PASS` | `GATE-01-E` `CON-09` |
| **`INV-11`** | **受控预发安全门禁（`MS-192`、`MS-193`、`MS-194`、`MS-187`）严格先于公开放量（`MS-188`、`MS-189`）** | `PASS` | `GATE-01-H-R2` 闭合问题 D + `RISK-D07` |
| **`INV-12`** | **`MS-036`（工程底座与基础包）完全脱离视觉验收 `MS-028` 与真实化 `MS-035` 阻塞** | `PASS` | `GATE-01-H-R2` 闭合问题 B |

---

## 三、统一九维自动化验收标准与严格完成定义（DoD）

1. **8 套标准化 `QA-*` 验收配置**：在 [ROADMAP_V3_V7_200_MICROSTAGES.md](../ROADMAP_V3_V7_200_MICROSTAGES.md) 第 `0.1` 节正式定义了 `QA-DOC-ADR`、`QA-CORE-OOP`、`QA-UI-BILINGUAL`、`QA-DESKTOP-SEC`、`QA-CLOUD-API`、`QA-RANGE-SEC`、`QA-DETECTION` 与 `QA-RELEASE-GATE`，明确规定 `Build / Unit / Integration / E2E / TypeCheck / Lint / DepAudit / i18n / Security` 每一项何时为 `REQUIRED`、何时允许标 `N/A` 及具体豁免理由。
2. **里程碑与安全门禁零豁免**：5 个版本总验收（`MS-040`、`MS-080`、`MS-125`、`MS-165`、`MS-197`/`MS-200`）与安全硬门禁（`MS-118`）强制绑定 **`QA-RELEASE-GATE`（9/9 零 `N/A` 豁免）**。
3. **杜绝“AI 自认完成”的 7 条硬 DoD**（详见总纲第 `0.2` 节）：交付物盘面核验 + 原始命令退出码取证 + 5 级成熟度诚实标注（未实跑标 `NOT EXECUTED`）+ `en-US` 0 CJK 实扫 + 0 脱敏泄漏 + `git diff` 范围不越界 + Hard Stop 人工书面批准。

---

## 四、跨 Gate 冲突与项目负责人约束闭合台账（`RM-CHG-01` ～ `RM-CHG-15`）

| 历史登记项 | 来源 Gate | 在 `GATE-01-F` / `H-R2` 路线图中的闭合位置 | 联动闭环状态 |
| :--- | :---: | :--- | :--- |
| `GATE-01-A`（CVE/CSP/循环依赖/11 单例/AGPL） | `A` / `H-R2` | `RM-CHG-01` + `RM-CHG-12`（`MS-013`/`018`/`019`）与 `MS-164`/`193` | 已按 `package-lock.json` 与运行时/类型环实证同步至 `BLUEPRINT` 与 `REPOSITORY_AUDIT` 附注 |
| `GATE-01-B` 约束 #1～#5 | `B` / `H-R2` | #1→`MS-089`/`092`/`114`；#2→`MS-059`/`064`/`112`/`115`；#3→`MS-050`–`052`；#4→`MS-036`；#5→`0.2` DoD | 已统一写入 `AGENTS.md`（`v2.1`）、`BLUEPRINT`（`v2.1`）与 `ADR-001` |
| `CON-01`～`CON-06`（0 NAT/0 SA/Packer/IPv6/双库/单 VM 边界） | `C-R3` / `H-R2` | `RM-CHG-05`/`07`/`08` + `RM-CHG-13`（统一十身份矩阵 `cp-audit-signer`/`cp-audit-writer`/`cp-checkpoint-writer`） | 已在 `GATE-01-G` 量化成本，并在 `H-R2` 全仓清除旧混淆 SA 命名 |
| `CON-07`～`CON-08`（术语统一、去机械 OOP 与 5 级成熟度） | `C-R3` / `H-R2` | 全路线图统一 `Independent VM Isolation Boundary` 与 5 级成熟度 | 已在 `AGENTS.md` 与 `BLUEPRINT` 全面落地 |
| `D-R2-01`～`D-R2-11`（双命名库无免费层/Active WS/CSRF/Allowlist/Redis `skipMiddlewares:false`） | `D-R2` / `G` | `RM-CHG-03`/`04`/`05`（`MS-044`–`080`/`161`） | 已完成 60m WS + 双命名库诚实港币成本模型（`ADR-005`） |
| `CON-09`～`CON-12`（4 引擎分域/Ticks/盲测/STIX/动态 Flag/双 VM） | `E` / `H-R2` | `RM-CHG-08`/`09`/`10` + `RM-CHG-14`（`MS-165` 验 `V01`～`V13`，`MS-187` 验 `V14`） | 已同步至 `BLUEPRINT` 检测与紫队章节及 `ADR-006` |
| 独立审查问题 A～G、精英受众护栏与双重验收 | `H-R2` | `RM-CHG-11`～`15`（`ADR-001`～`020`、`MS-018`/`036` 拆分、`MS-040` 39/39+8h Soak、`MS-163` PG/MinIO、`INV-11`/`12`） | 全仓机检零冲突，等待 `GATE-01-H-R2` 独立复核与项目负责人终审 |

---

## 五、未解决工程治理与排期风险台账（`RISK-F01` ～ `RISK-F06` · 全量 8 字段 · 均为 `OPEN / UNVERIFIED`）

| 风险 ID | 1. 风险描述 | 2. 影响范围 | 3. 触发条件 | 4. 当前缓解措施（`DESIGNED`） | 5. 剩余风险 | 6. 验证方式 | 7. 关闭条件 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **RISK-F01** | 200 个微阶段逐一执行 Hard Stop 人工审批，可能导致研发周期拉长或诱发审查疲劳（草率放行） | 全周期交付节奏与审批质量 | 连续数十个低风险微阶段需要高频人工审阅 | **全 200 阶段维持强制单步 Hard Stop 人工审批，绝不自动放宽审批权限**；采用风险分级审查深度：43 个 `P0-Critical`（独立审查 + 原始证据 + 逐项核对）、67 个 `High`（全量自动化 + 单步深审）、58 个 `Medium` 与 32 个 `Low`（标准自动化门禁 + 精简人工摘要核准） | 审批疲劳仍可能降低低风险阶段审查深度 | 阶段验收记录抽检 | 每里程碑抽查 DoD 原始日志完整率 100% | `OPEN` / `UNVERIFIED` |
| **RISK-F02** | 关键路径高扇出节点（`MS-036`/`058`/`118`）一旦延期或返工，将级联阻塞下游 7～14 个微阶段 | v3→v6 总体进度 | `MS-018` 去环/去单例复杂度超预期，或 `MS-118` 暴露底层安全缺陷 | 将最难的 `MS-018` 与 `MS-036` 提前放在 v3 解决；为 `MS-117`/`118` 单独设置 PoC 缓冲与早失败机制 | 真实 GCP 网络/内核问题仍可能迫使重设计 | `MS-018`/`036`/`118` 验收门禁 | 3 个核心高扇出节点实测通过并解锁下游 | `OPEN` / `UNVERIFIED` |
| **RISK-F03** | 4 个关键外部 PoC（`PoC-01` Direct VPC、`PoC-02` 靶场隔离、`PoC-03` 4 引擎、`PoC-04` 双 VM）尚未实跑，可能推翻部分预设工期或选型 | v4–v6 架构与预算 | 实测发现 GCE Resource Manager Tags 限制、Samba4 非特权失败或 `pySigma` 后端覆盖率不足 | 所有 PoC 均设为独立前置微阶段（`MS-079`/`117`/`118`/`126`/`159`），未通过前绝不进入大规模开发或演练 | 任何 PoC 失败将触发对应 ADR 修订与微阶段范围重调 | 对应 PoC 实测报告 | 4 项 PoC 全部产出 `POC-VERIFIED` 证据或经审批降级替代 | `OPEN` / `UNVERIFIED` |
| **RISK-F04** | 若未来多贡献者/多 Agent 并行推进同波次任务，共享文件（`package.json`、`src/i18n/*`、`eslint.config`）易产生频繁合并冲突 | 并行研发效率与双语完整性 | 同时开启多个 UI 或包抽取分支 | 共享契约先行（`MS-036`/`042`/`050`/`089`/`127`），i18n 按功能域拆分子命名空间文件，CI 强制合入前重跑全量 `check` | `package-lock.json` 与共享索引仍存在少量手工解冲突开销 | CI 合并门禁实测 | 实际双轨道并行开发无破坏性冲突 | `OPEN` / `UNVERIFIED` |
| **RISK-F05** | 当前本机开发宿主未安装 `docker`/`containerlab`/`tshark`，导致 `MS-091`/`109`/`126`–`133` 无法在纯 Windows 本地直接实跑容器集成 | v5–v6 本地调试与 CI 执行 | 执行依赖真实 Linux 内核/容器引擎的测试阶段 | 本地严格区分 Mock 单测（`TESTED (LOCAL MOCK)`）与 Linux CI/GCP 沙箱实跑（`POC-VERIFIED`），绝不以 Mock 冒充真机实测 | 需在进入 v5 前配齐 WSL2/Docker 或 Linux CI Runner | `MS-097`/`109`/`126` 环境预检 | 至少具备 1 套可稳定运行容器集成的 Linux CI 或沙箱环境 | `OPEN` / `UNVERIFIED` |
| **RISK-F06** | 仓库当前声明 `AGPL-3.0-only` 许可证与 v6/v7 商业私有化授权规划存在法务边界问题，非纯技术工程可自行拍板 | v6/v7 商业化与官网宣传 | 企业客户采购闭源或商业私有化授权 | 在 `MS-164` 显式列出开源/商业双许可梳理任务并标明需专业法务审定，v7 官网 `MS-178` 严禁超前承诺未定案的法律条款 | 若未及时完成版权/许可决策可能影响企业签单 | `MS-164` 专项评审 | 项目负责人联合法务确定正式许可策略 | `OPEN` / `UNVERIFIED` |
