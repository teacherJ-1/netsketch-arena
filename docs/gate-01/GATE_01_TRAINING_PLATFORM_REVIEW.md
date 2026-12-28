# GATE-01-E：NetSketch Arena 红蓝对抗、检测工程与企业训练平台复核报告
# GATE-01-E: Red/Blue/Purple Training Platform & Detection Engineering Review

- **审查门禁（Gate）**: `GATE-01-E` — 红蓝对抗与检测工程能力升级复核（Engineering Charter 修订阶段）
- **前置依据（Upstream Evidence）**: [GATE_01_REPOSITORY_AUDIT.md](./GATE_01_REPOSITORY_AUDIT.md) · [GATE_01_ARCHITECTURE_REVIEW.md](./GATE_01_ARCHITECTURE_REVIEW.md) · [GATE_01_CYBER_RANGE_SECURITY.md](./GATE_01_CYBER_RANGE_SECURITY.md)（`R3`）· [GATE_01_CLOUD_IDENTITY_SYNC.md](./GATE_01_CLOUD_IDENTITY_SYNC.md)（`R2`）
- **日期（Date）**: 2026-12-28
- **成熟度分级契约（Strict Maturity Ladder · 严禁混用）**:
  - `DESIGNED` ｜ `IMPLEMENTED` ｜ `TESTED` ｜ `POC-VERIFIED` ｜ `PRODUCTION-VERIFIED` ｜ `UNVERIFIED` / `NOT EXECUTED`。
  - **仓库真实起点（引自 `GATE-01-A`）**：当前 `v2.0.0` 仅具内存级基础任务（`missions.ts`）、存在失真的单机渗透逻辑（`pentestEngine.ts`）与上帝视角 `attackKind` IPS（`ipsSpanStage.ts`，`PARTIAL`）；**真实 Suricata/Zeek/Sigma/YARA-X 检测工程流水线、动态会话 Flag、MITRE ATT&CK STIX 2.1 与企业训练运营后台当前均为 0 行代码（`PLANNED`）**。
  - **本轮真实状态声明**：本文全部训练闭环、检测工程基准与企业运营设计均处于 **`DESIGNED / UNVERIFIED`（`NOT EXECUTED`）**；本轮修改 0 行业务代码、未执行任何真实 PCAP 回放或云端部署。
- **外部官方技术依据（Authoritative Official References）**:
  - Suricata 7 官方文档（`-T` 规则与配置校验、`-r <pcap>` 离线回放、`-k none` 禁用校验和检查防网卡卸载误丢包、`eve.json` 统一日志与 `profiling.rules` 产出的 `rule_perf.log` Ticks 性能剖析；注：**标准发行版二进制默认通常未编译 Profiling，须验证 `suricata --build-info` 包含 `PROFILING` 或以 `--enable-profiling` / `--enable-profiling-rules` 构建基准镜像**）
  - SigmaHQ / `pySigma` / `sigma-cli` 官方规范（`sigma check` 语法/策略校验、`sigma convert` 后端转译与 `sigma analyze` 规则集分析；面向结构化日志的检测规则框架）；Zeek 官方协议日志与文件雕刻架构；VirusTotal **YARA-X**（Rust）官方 `yr` CLI（`yr compile` 编译校验、`yr fmt --check` 格式校验、`yr scan --profiling --timeout` 静态文件/样本扫描）
  - MITRE ATT&CK STIX 2.1（`mitre-attack/attack-stix-data`：`attack-pattern`、`x-mitre-data-component`、`revoked` 与 `x_mitre_deprecated` 生命周期过滤）与 ATT&CK Navigator Layer Format `4.5` JSON 规范；OASIS SARIF 2.1.0 标准

---

## 一、红队训练体系升级：从工具合集到闭环实战训练（11 项全维度规格）

NetSketch Arena 绝不能沦为“拉起一台 Kali 容器 + 几台漏洞靶机 + 贴一张静态 Flag”的玩具合集。红队训练体系必须建立**可重复、防抄袭、教官可控、证据可复盘、与安全信任边界一致**的 11 维专业训练闭环（全部标为 **`DESIGNED`**）：

| # | 红队能力维度 | 目标架构设计规格（`DESIGNED`） | 反作弊 / 反形式主义硬约束 | 规划落地代际 |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **场景化任务** | 声明式 `TrainingScenarioSpecV2`：包含企业业务背景、合法授权范围（Rules of Engagement）、网络拓扑蓝图、数据面兼容声明（`in-memory` / `live-range`）、初始情报包与目标树 | 场景包经 Zod 强校验并带 `schemaVersion` 与 `attackSpecVersion` 锁定 | v3.0（仿真）→ v5.0（真机） |
| **2** | **攻击链组织** | 用**有向无环目标图（Objective DAG）**组织完整 Kill-Chain（信息收集 → 初始突破 → 凭据获取 → 横向移动 → 权限提升 → 目标达成），支持多条合法渗透路径与前置条件解锁 | 禁止把红队训练写死成单步按钮点击；每步目标对应真实可观测技术结果 | v3.0（基础）→ v5.0（真机） |
| **3** | **环境动态生成** | 按每场次独立随机种子 `sessionSeed` 实例化参数化变量：动态主机口令/密钥、非关键端口/子网扰动、配置变体与**每场次唯一动态 Flag** | 彻底废除静态写死 Flag（如源码硬编码 `FLAG{...}`），防学员直接复制公开题解 | v4.0（云端）→ v5.0（真机） |
| **4** | **训练难度分级** | 四级渐进标准：`L1 Guided`（半透明结构+阶段提示）→ `L2 Standard`（局部黑盒+基线防护）→ `L3 Hardened`（全 Fog-of-War+活跃蓝队规则/速率限制）→ `L4 Red-Ops Elite`（全黑盒+蜜罐诱捕+高隐蔽噪声惩罚） | 难度参数由服务端场景模板锁定，禁止学员通过客户端入参篡改难度或提示惩罚系数 | v3.0（本地）→ v5.0（全级） |
| **5** | **训练操作记录** | 采集控制面见证的操作摘要（脱敏命令索引、渗透动作 Intent、阶段达成时间、终端会话录制索引），与 `GATE-01-C-R3` 审计管线衔接 | 严格遵守 `GATE-01-C-R3` `R3-01`：**控制面签署的操作记录仅代表 Receipt Integrity，不单独证明宿主机未沦陷**；一旦触发 `AGENT_COMPROMISED` 自动废除该场次成绩 | v4.0（仿真）→ v5.0（真机） |
| **6** | **目标与 Flag 管理** | 服务端基于 `HMAC-SHA256(serverSessionSecret, sessionId \| objectiveId \| teamId)` 生成短命动态 Flag 注入靶机；提交验真在服务端恒定时间比对；**`serverSessionSecret` 永不离开控制面**，仅经控制面发起的 mTLS 通道将单场次派生 Flag 写入指定目标容器 | 严格限频防爆破（如每目标 ≤5 次/分钟）；单个 Range VM 或 Agent 沦陷无法推导他场/他队 Flag；跨场次/跨团队 Flag 互不通用，提交他人 Flag 触发作弊审计 | v4.0（云盲测）→ v5.0（真机） |
| **7** | **操作过程复盘** | 赛后生成统一时间轴复盘视图：串联“红队命令/动作 → 对应抓包/Zeek 日志 → 触发或规避的蓝队告警 → 耗时瓶颈与绕过路径”，支持 EN/ZH 双语报告导出 | 复盘报告显式标注数据面类型（`in-memory` vs `live-range`）与证据信任等级（Tier 1/2/3） | v4.0 → v5.0/v6.0 |
| **8** | **任务完成度** | 拆分三类完成度指标：① 主目标完成率（Primary）；② 附加纵深目标（Bonus）；③ 约束条件合规（Stealth / 零误伤业务 SLA / 零触发蜜罐） | 区分“粗暴扫描拿 Flag”与“精准低噪渗透”，避免唯 Flag 论 | v4.0 → v5.0 |
| **9** | **红队独立评分** | 采用透明可审计的多维加权公式：<br/>$S_{\text{red}} = w_{\text{obj}} S_{\text{obj}} + w_{\text{stealth}} S_{\text{stealth}} + w_{\text{eff}} S_{\text{eff}} - P_{\text{hint}} - P_{\text{rule\_violation}}$<br/>并附分项明细（目标、隐蔽度、效率、提示扣分、越界/蜜罐惩罚） | 所有权重与扣分项来自服务端不可篡改评分规格；客户端仅展示结果不参与算分 | v4.0 → v5.0/v6.0 |
| **10** | **教官控制** | 教官（仅限已验签所执教 `cohortId`）可执行：启停/暂停/延长演练（受服务端配额与 90m 硬 TTL 上限截断）、动态注入预设事件/蓝方告警、按队推送提示、触发授权四阶段 Kill Switch | 全部教官动作受 `GATE-01-D-R2` RBAC 与审计记录约束；延长请求不可突破服务端硬 TTL 上限 | v4.0（仿真）→ v5.0（真机） |
| **11** | **实时观战** | 教官与授权观战者通过独立只读投影通道查看全图态势、双方进度条、告警流与**只读镜像 PTY 终端** | **严禁观战者向任意 PTY 写入字符或发送控制指令**；观战流不得泄露至红/蓝任一方 Fog-of-War 通道 | v4.0（仿真）→ v5.0（真机） |

---

## 二、蓝队检测工程平台升级：从“显示告警数”到可量化基准评估（10 项全维度规格）

> [!CAUTION]
> **反玩具红线**：**绝不允许仅展示“Suricata 触发了 N 条告警”就宣称具备成熟检测工程能力！**  
> 专业检测工程必须严格区分各引擎的物理输入边界，并以可复现的真实 PCAP / 结构化日志数据集、防过拟合盲测集与严谨混淆矩阵指标验收规则质量。

### 2.1 四大开源检测引擎边界澄清（严禁混用输入层）
| 开源引擎 | 精确检查对象（Input Domain） | 离线回放与校验标准接口（官方文档核实） | 在 NetSketch Arena 中的位置 |
| :--- | :--- | :--- | :--- |
| **Suricata 7** | 网络层/传输层/应用层原始流量（`.pcap` / `.pcapng` / 实时接口） | `suricata -T` 语法校验；离线回放 **`suricata -c <yaml> -k none -r <pcapng> -l <out>`**（`-k none` 防网卡校验和卸载误丢包）；输出 `eve.json` + **`rule_perf.log`**（需预先校验 `suricata --build-info` 含 `PROFILING`） | `@netsketch/detection-kit/runners`（Linux/容器执行） |
| **Zeek** | 网络流量转化为高保真结构化协议事务日志 + 文件雕刻 | `zeek -C -r <pcapng>`（`-C` 忽略校验和）产出 `conn.log`、`http.log`、`dns.log`、`ssl.log`、`kerberos.log`、`smb_mapping.log` 与 `extract_files/` | 蓝队遥测基底与 Sigma/YARA-X 上游源 |
| **Sigma（`pySigma` / `sigma-cli`）** | **结构化日志事件**（Zeek JSON 日志、Suricata `eve.json`、Linux `auditd`、Samba4 认证日志），**非原始 PCAP 包引擎** | `sigma check` 语法/策略校验 + `sigma convert` 管线转译至受控离线日志评估后端（具体轻量离线执行后端如 `pySigma-backend-sqlite` / `Zircolite` / `OpenSearch` 与目标字段映射覆盖率须在 v6.0 PoC 实测选型，当前 `UNVERIFIED`） | 浏览器轻语法预检 + 后端/CLI 原生执行 |
| **YARA-X（VirusTotal · Rust）** | **文件载荷、脚本、网络雕刻提取物（`extract_files` / `file-store`）与内存转储**，**非原始 TCP 流引擎** | `yr compile` 语法与编译校验、`yr fmt --check` 格式校验 + `yr scan --profiling --timeout` 扫描从 PCAP 雕刻出或主机提取的文件语料，输出命中规则、元数据与性能剖析 | 文件/恶意载荷检测专项工作台 |

### 2.2 蓝队检测工程 10 维闭环能力规格（`DESIGNED`）
1. **Rule Lifecycle（规则全生命周期）**：状态机 `DRAFT → VALIDATED → BENCHMARKED → STAGED_SHADOW → ACTIVE_ALERT → ACTIVE_BLOCK → DEPRECATED`，每次变更保留版本快照、提交人与变更原因，支持回滚至上一通过回归的规则版本。
2. **Rule Validation（三层门禁校验）**：
   - ① **语法与元数据校验**：调用原生 `suricata -T`、`sigma check`、`yr compile` / `yr fmt --check`，强制包含 `id`/`sid`、`title`、`author`、`severity`、锁版本的 ATT&CK 映射标签；
   - ② **安全与反 ReDoS 校验**：拦截高复杂度回溯正则、缺失 `fast_pattern`/无锚点全流正则与危险外部引用；
   - ③ **性能剖析预算校验**：在已确认 `suricata --build-info` 具备 `PROFILING` 特性的基准容器内，通过 `profiling.rules` 产出的 `rule_perf.log` 检查单规则 `Avg Ticks`、`Max Ticks` 与总 CPU 占比（`%`）（YARA-X 通过 `yr scan --profiling` 采集耗时），超阈值拒绝进入生产/高载模式。
3. **Detection Replay（真实 PCAP 离线确定性回放）**：
   - 将版本化、SHA-256 摘要锁定的真实 `.pcap`/`.pcapng` 语料投递至隔离无网沙盒容器依次跑 **Suricata 7（`-k none -r`）→ Zeek（`-C -r` + 文件雕刻）→ Sigma（针对 Zeek + `eve.json` + 配套主机日志）→ YARA-X（针对雕刻文件）**，确保同一规则 + 同一语料跨机器产出 100% 确定性结果。
4. **Detection Benchmark（严格统计指标与防刷分数据集标准）**：
   - **明确评估计数单位（Evaluation Unit · 防刷分核心）**：禁止按“告警条数”或“原始包总数”算分！每个基准数据集必须在清单中显式声明评估单元 `evalUnit`（`labeled_flow` 五元组流 ｜ `labeled_time_window` 固定时间窗 ｜ `labeled_attack_step` 标注攻击步骤 ｜ `labeled_artifact` 雕刻文件样本）及**告警归并去重窗口（Deduplication Window）**（同一规则对同一评估单元触发 100 次告警仅计 1 次命中，同时单独记录 `rawAlertsPerTp` 衡量告警噪声）。
   - **告警-真值匹配规范（Matching Policy）**：只有满足「时间落在 `[stepStart - skew, stepEnd + tolerance]` ∧ 关键实体匹配（五元组/主机/文件哈希）∧（可选）规则标注 Technique 匹配」才计为有效 $TP$；命中良性评估单元计为 $FP$；未命中任何规则的恶意评估单元计为 $FN$；未被误报的良性评估单元计为 $TN$。
   - **四大核心统计指标公式与零除守卫（严禁分母为 0 时伪造 100% 或 0%）**：
     $$\text{Precision} = \begin{cases} \dfrac{TP}{TP + FP}, & TP + FP > 0 \\ \text{N/A}, & TP + FP = 0 \end{cases}, \qquad \text{Recall (TPR)} = \begin{cases} \dfrac{TP}{TP + FN}, & TP + FN > 0 \\ \text{N/A}, & TP + FN = 0 \end{cases}$$
     $$F_1 = \begin{cases} \dfrac{2 \cdot \text{Precision} \cdot \text{Recall}}{\text{Precision} + \text{Recall}}, & \text{Precision} + \text{Recall} > 0 \\ 0 \text{ (or N/A if either is N/A)}, & \text{otherwise} \end{cases}, \qquad \text{FPR} = \begin{cases} \dfrac{FP}{FP + TN}, & FP + TN > 0 \\ \text{N/A}, & FP + TN = 0 \end{cases}$$
   - **配套工程指标**：**检测延迟 `TTD`**（$t_{\text{first\_alert}} - t_{\text{attack\_start}}$，中位数与 P95）、**性能消耗（`rule_perf.log` Ticks）** 与 **误报率上限门槛（如生产级门禁要求 `FPR <= 1%`）**。
   - **强制数据集构成标准（Dataset Requirements）**：
     1. **必含真实良性背景语料（Benign Baseline）**：包含常规 HTTP/HTTPS/DNS/SMB/LDAP/SSH 正常办公流量；**任何不含良性样本（`FP + TN = 0`）的纯攻击 PCAP 必须将 `FPR` 标为 `UNMEASURABLE / N/A`，并将 `Precision` 标为 `UNMEASURABLE (missing benign baseline)`，禁止展示虚假的 `FPR = 0%` 或 `Precision = 100%`**；
     2. **必含多变体恶意语料（Evasion Variants）**：同一攻击技术需覆盖正常载荷 + 常见绕过变体（URL 编码、大小写混淆、分片、非标端口/UA）；
     3. **开发集（Dev Split）与隐藏盲测集（Held-Out Blind Split）严格隔离**：学员编写规则时仅可在 Dev Split 调试排错，最终验收评分由服务端在学员不可见的 Held-Out Split 上盲跑，彻底杜绝硬编码特定 IP/域名/固定字符串刷满分！
     4. **语料版本化与脱敏合规**：所有基准 PCAP/日志包均由受控靶场合成或开源合规语料构建，附带 `datasetManifestV1`（版本、SHA-256、标注清单、`evalUnit`、许可证，0 真实企业隐私流量）。
5. **False Positive Analysis（误报根因分析）**：按规则聚类全部 $FP$ 良性评估单元，直接定位触发的原始包/Zeek 记录字段并高亮命中模式，辅助蓝队添加精确排除条件或收窄协议上下文。
6. **False Negative Analysis（漏报与盲区分析）**：列举全部 $FN$ 恶意步骤与绕过变体，关联缺失的 `x-mitre-data-component`（例如加密 TLS 内载荷无法靠明文 HTTP 规则检出，需转向 JA4/SNI/流行为或主机侧 Sigma 规则）。
7. **Detection Coverage（真覆盖度 vs 声明覆盖度）**：强制区分 **`Declared Coverage`**（规则元数据贴了 ATT&CK 标签）与 **`Replay-Verified Coverage`**（规则在基准集上实际达到场景配置的实证门槛，例如参考基线 `Recall >= 0.80 ∧ FPR <= 0.01`，具体阈值按场景 Rubric 配置且当前为 `UNVERIFIED`），绝不以静态标签刷覆盖率热力图！
8. **Rule Regression（规则回归与 CI 门禁）**：规则集变更前自动与历史基线比对 $\Delta\text{Recall}$、$\Delta\text{Precision}$、$\Delta F_1$、$\Delta\text{FPR}$、$\Delta\text{Ticks}$，任一核心指标退化超阈值即阻断合并；通过 `@netsketch/netsketch-cli` 输出标准 **OASIS SARIF 2.1.0** 无缝对接 GitHub/GitLab CI。
9. **Evidence Correlation（多源证据关联）**：通过统一关联键（五元组 + 时间窗 + 主机 ID + 文件 SHA-256 + `sessionId`）将 Suricata Alert、Zeek 日志、YARA-X 文件命中与主机日志自动聚合成单一结构化 `IncidentCase`，避免告警风暴淹没分析员。
10. **Incident Timeline（事件响应时间线）**：以统一 UTC 轴串联「攻击起点 → 遥测采集 → 告警生成（`TTD`）→ 蓝队研判（`Triage`）→ 阻断/隔离动作（`Containment`）→ 业务恢复验证（`MTTR`）」。

---

## 三、紫队统一关联事件模型与 MITRE ATT&CK STIX 2.1 映射架构

### 3.1 五层贯通的紫队统一事件模型（`UnifiedPurpleEventV1` · `DESIGNED`）

```mermaid
flowchart LR
  Red["1. 红队行为层\nattackActionId · objectiveId\n命令/渗透Intent · t_start"]
  Tel["2. 遥测数据层\ntelemetryId · dataComponent\nSuricata/Zeek/auditd/Samba4\n(附 Tier 1/2/3 信任标签)"]
  Rule["3. 检测规则层\nruleEngine · ruleId · ruleVersion\nrulesetDigest · Declared vs Verified"]
  Alert["4. 告警与处置层\nalertId · evalUnit · TP/FP/FN\nTTD · Triage/Containment动作"]
  Score["5. 紫队关联与评分层\nIncidentTimeline · ATT&CK覆盖差\n红队隐蔽分 & 蓝队检出/响应分"]

  ATT["MITRE ATT&CK STIX 2.1\n(锁版本 attackSpecVersion\n过滤 revoked/deprecated)"]

  Red -->|"correlationKey:\nsessionId + 五元组/主机 + 时间窗"| Tel
  Tel --> Rule --> Alert --> Score
  Red -. "映射 Technique" .-> ATT
  Tel -. "映射 x-mitre-data-component" .-> ATT
  Rule -. "映射 Verified Coverage" .-> ATT
  Score -. "导出 Navigator Layer JSON" .-> ATT
```

- **统一关联模型核心字段契约（`UnifiedPurpleEventV1`）**：
  - `schemaVersion: "purple-event/v1"`、`orgId`、`sessionId`、`exerciseId`、`dataPlaneKind`（`in-memory` | `live-range`）；
  - `attestationTier`（`CONTROL_PLANE_ATTESTED` | `LOCAL_UNSYNCED` | `UNTRUSTED_POST_COMPROMISE` — 严格承接 `GATE-01-C-R3` `R3-01`！）；
  - `correlationRefs`：`{ objectiveId?, attackActionId?, telemetryIds[], ruleRefs[], alertIds[], incidentId? }`；
  - `attackRef`：`{ attackSpecVersion, stixId, techniqueId, subTechniqueId?, tacticIds[], dataComponentIds[] }`；
  - `timing`：`{ attackStartUtc?, telemetryObservedUtc?, alertRaisedUtc?, containedUtc?, ttdMs?, mttrMs? }`；
  - `outcome`：`{ detectionResult: 'DETECTED' | 'BLOCKED' | 'MISSED' | 'FALSE_POSITIVE', redScoreDelta, blueScoreDelta }`。

### 3.2 MITRE ATT&CK STIX 2.1 工程治理与三向映射规则
1. **官方数据源与版本锁定**：直接摄入官方 `mitre-attack/attack-stix-data`（`enterprise-attack.json`），解析 `attack-pattern`、`x-mitre-tactic` 与 `x-mitre-data-component`；默认严格过滤 `revoked === true` 与 `x_mitre_deprecated === true` 的废弃项，并维护 `revokedByMap` 兼容旧场景历史记录。每个场景、规则集与成绩单强制锁定 `attackSpecVersion`（如 `enterprise-attack-16.1`），防止 MITRE 半年更新破坏历史技能曲线。
2. **ATT&CK ↔ 训练任务**：每个任务 `Objective` 绑定 1 个主 `Technique/Sub-Technique` 与明确的前置 `x-mitre-data-component`（如网络流量内容、DNS 响应、进程创建），自动校验当前靶场是否实际具备产出该遥测的传感器（防止设计出“考蓝队检测进程注入却根本没开主机日志”的无效题！）。
3. **ATT&CK ↔ 检测规则**：支持一键导出标准 **ATT&CK Navigator Layer v4.5 JSON**，并以颜色严格区分：**灰色（无传感器/无数据组件）｜ 黄色（仅 `Declared` 静态声明）｜ 绿色（`Replay-Verified` 实证达标）｜ 红色（紫队演练实测被绕过 `FN`）**。
4. **ATT&CK ↔ 评分与技能画像**：成绩按「技术（Technique）× 难度（L1–L4）× 数据面（仿真 vs 真机）」三维独立记账，明确**单次在仿真模式命中 1 条规则绝不等同于在真机高对抗下掌握该技术**。

---

## 四、企业运营能力评估与 v3.0 → v7.0 分期分配矩阵（严禁塞入 v3.0.0）

严格遵循“不把所有功能塞进 v3.0.0、按依赖与成熟度分代际演进”的原则，逐项评估 12 项企业运营能力的引入必要性与精确归属版本：

| # | 企业运营能力 | 是否纳入 | 目标落地版本 | 严禁提前塞入 v3.0 的前置依赖与分期理由 |
| :-: | :--- | :---: | :---: | :--- |
| **1** | **Organization / Team / Cohort** | ✅ 纳入 | **v4.0（底座）→ v6.0（Cohort 班级）** | 依赖云端多租户身份与 RBAC（`GATE-01-D-R2`）；v3.0 仍为单机/LAN 旗舰底座，无需企业多租户后台 |
| **2** | **教官与学员管理** | ✅ 纳入 | **v4.0（角色）→ v5.0（场次管控）** | 依赖 v4.0 RBAC 矩阵与 v5.0 云端实时观战/教官控制平面 |
| **3** | **训练课程模板（Curriculum Templates）** | ✅ 纳入 | **v6.0** | 需先在 v3–v5 沉淀足够高质量的仿真 + 真机单场景与 Objective DAG 后再组合为结构化课程路径 |
| **4** | **训练日程与窗口预约（Scheduling）** | ✅ 纳入 | **v6.0（基础）→ v7.0（规模配额预约）** | 仅在多战队共享 GCP 配额/预算并发限制时才刚需（提前预热与防并发超额），v3–v5 调试期不需要重型排班系统 |
| **5** | **学员技能画像（ATT&CK Skill Profile）** | ✅ 纳入 | **v6.0** | 依赖 v6.0 官方 STIX 2.1 三向映射、紫队关联事件模型与足够场次的区分数据面（仿真/真机）样本 |
| **6** | **团队成绩与排行榜（Team Scoring）** | ✅ 纳入 | **v4.0（盲测榜）→ v6.0（紫队综合榜）** | v4.0 先支持零泄露云盲测与基础对战计分；v6.0 升级为红队隐蔽分 + 蓝队 F1/TTD/MTTR 综合团队评估 |
| **7** | **历史趋势分析（Historical Trends）** | ✅ 纳入 | **v6.0 → v7.0** | 需累积跨场次结构化战报与规则回归历史（如团队 MTTD/F1 随季度演进曲线） |
| **8** | **资源使用统计（Resource & Cost Telemetry）** | ✅ 纳入 | **v5.0（单租户计量）→ v6.0（组织分摊）** | 一旦 v5.0 引入真实 GCE 靶场计费即成为强刚需（按 `orgId`/`sessionId` 统计 VM 运行时长、磁盘与存储消耗，直接对接 `GATE-01-G` 成本护栏） |
| **9** | **管理员审计（Admin Audit Trail）** | ✅ 纳入 | **v4.0（控制面审计）→ v5.0（WORM 闭环）** | 随 v4.0 云端 RBAC 起步即记账高危管理操作，v5.0 全面并入 `GATE-01-C-R3` 保留期锁定 WORM 审计桶 |
| **10** | **数据保留与删除（Retention & Erasure）** | ✅ 纳入 | **v5.0（生命周期）→ v7.0（企业合规自助）** | **明确合规边界**：普通业务数据（沙盘、`.pcapng`、学员提交）支持按租户策略定时清理与合规删除；**WORM 安全审计对象在 Bucket Lock 保留期内受存储层保护不可提前删除**，期满自动清除 |
| **11** | **备份与灾难恢复（Backup & DR）** | ✅ 纳入 | **v5.0（控制面定时导出）→ v7.0（跨区 RPO/RTO 演练）** | 靶场 VM 为无状态“牲畜”不需备份；仅对 `netsketch-app-db`、`netsketch-audit-db` 与 GCS 业务桶实施定时托管备份与恢复演练（RPO/RTO 须经演练实测，当前 `UNVERIFIED`） |
| **12** | **企业纯内网私有化部署（On-Premises）** | ✅ 纳入 | **v6.0（Keycloak + Docker/Helm）→ v7.0（商业交付包）** | 依赖全部云端核心服务稳定（v4–v5）+ `IRepository`/`IIdentityProvider`/`IRangeHostAdapter` 脱云解耦，适合金融/政府/大型安全公司内网交付 |

> **v3.0.0 清晰边界重申**：v3.0.0 **绝不塞入**任何上述企业后台、云端 LMS、真实容器检测引擎或完整 STIX 技能画像；v3.0.0 专心打牢 P0 安全修复、真实化单机攻防内核（`HostSecurityModel`/行为 IPS/`@peculiar/x509`/`jose`）、手绘科技视觉重塑与正规桌面安装器。

---

## 五、核心架构决策记录（`DEC-TRN-01` ～ `DEC-TRN-07` · 全部为 `DESIGNED / UNVERIFIED`）

| 决策 ID | 原规划局限 | 最终决定（`DESIGNED`） | 决策依据与替代方案 | 验证状态 |
| :---: | :--- | :--- | :--- | :---: |
| **`DEC-TRN-01`** | 静态硬编码 Flag + 单纯 Flag 计分易被抄题解或暴力刷分 | 服务端按 `sessionId + objectiveId + teamId` 动态签发 HMAC Flag + 多维红队隐蔽/效率/违规加权公式 + `AGENT_COMPROMISED` 成绩作废联动 | 杜绝静态题解抄袭，引导精英红队追求低噪高质量渗透 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-TRN-02`** | 将 Suricata/Sigma/YARA-X 笼统混合，易误把告警数量当检测成熟度 | 严格按输入域分工（Suricata→PCAP、Zeek→结构化网络日志+文件雕刻、Sigma→结构化日志、YARA-X→雕刻文件）+ 隔离无网离线回放管线（强制 `-k none` / `-C`） | 遵循四大开源引擎真实工作原理，零魔改底层引擎 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-TRN-03`** | 缺少精确统计口径与防过拟合盲测机制 | 强制声明 `evalUnit` + 去重窗 + 零除守卫（Precision/Recall/F1/FPR）+ **必须含良性背景流量** + **Dev / Held-Out Blind Split 分离** + Suricata `rule_perf.log` Ticks 性能门禁 | 防止无良性样本虚报 `FPR=0%` 或硬编码 IP 过拟合刷分 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-TRN-04`** | 规则贴 ATT&CK 标签即计覆盖率，且未处理 STIX 版本与废弃项 | 强制区分 `Declared` 与 `Replay-Verified Coverage`；消费官方 `attack-stix-data` 并过滤 `revoked`/`x_mitre_deprecated`，全场景与成绩单锁定 `attackSpecVersion` | 避免虚假热力图与 MITRE 半年升级破坏历史成绩 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-TRN-05`** | 红蓝事件割裂，缺少统一关联主键 | 确立 `UnifiedPurpleEventV1` 贯通「红队动作 → 遥测 → 规则 → 告警 → 评分」，显式携带 `attestationTier` 与 `dataPlaneKind` | 完整闭环紫队复盘且不违反 `GATE-01-C-R3` 证据诚实原则 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-TRN-06`** | 早期容易将企业运营功能过度塞入 v3.0 | 严格执行 v3（本地内核）→ v4（多租户/盲测/RBAC）→ v5（真机教官/计量）→ v6（检测工程/STIX/画像/私有化）→ v7（规模运营/备份演练）分期 | 防范围蔓延导致 v3 失焦与交付延迟 | `DESIGNED` |
| **`DEC-TRN-07`** | 企业数据删除需求易与 WORM 审计冲突 | 明确业务数据删除与 WORM 保留期审计彻底分离：业务数据按租户策略可删，Locked WORM 审计保留期内绝不提前删除 | 保持与 `GATE-01-C-R3` 与 `GATE-01-D-R2` 零逻辑冲突 | `DESIGNED` / `UNVERIFIED` |

---

## 六、可执行验证矩阵（`TRAIN-V01` ～ `TRAIN-V14` · 全量 8 字段 · 均为 `NOT EXECUTED`）

| 编号 | 1. 验证目标 | 2. 威胁/缺陷场景 | 3. 前置条件 | 4. 测试步骤 | 5. 预期结果 | 6. 失败判定 | 7. 所需环境/权限 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TRAIN-V01** | 动态会话 Flag 唯一性与防跨队盗用 | 学员复用公开题解或复制他人场次 Flag 提交刷分 | 并发启动两场同场景演练（Session A/B） | 分别提取两场靶机 Flag 并交叉向对方场次提交 + 发起 10 次/分钟高频猜解 | 两场 Flag 完全不同；交叉提交 100% 拒绝并记入作弊审计；超频触发限流 `429` | 出现静态相同 Flag、跨场 Flag 通过或无限频暴破 | 沙箱 Control Plane + 双靶场会话 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V02** | Objective DAG 多路径解锁与红队隐蔽扣分 | 红队暴力扫全端口拿 Flag 却拿到与低噪渗透相同满分 | 含多路径与蜜罐约束的 `L3`/`L4` 测试场景 | 路径 A（隐蔽精准拿 Flag）与路径 B（暴力扫描触发蜜罐+高危告警后拿 Flag）分别结算 | 路径 A 与 B 目标分均达成，但 B 的隐蔽分与蜜罐惩罚扣分显著低于 A，明细透明可核验 | 暴力扫描与隐蔽渗透得分一致或客户端可篡改分值 | 本地单测 + 沙箱评分引擎 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V03** | 教官 RBAC 边界与观战只读隔离 | 教官跨 `cohortId` 控制他班场次；观战者试图向红/蓝 PTY 注入命令 | 双班级（Cohort A/B）+ 活跃对战会话 + 观战账号 | ① 教官 A 尝试暂停/延长时间/急停 Cohort B；② 教官尝试延长 TTL 超出服务端 90m 硬上限；③ 观战连接尝试发 PTY stdin 帧 | ① 100% 返 `403`；② TTL 被服务端硬顶截断；③ 观战 PTY 写帧 100% 被拒且红蓝双方 Fog-of-War 无泄露 | 任一跨班控制成功、突破 90m 上限或观战注入命令成功 | 沙箱 Control Plane + Range VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V04** | Suricata 7 离线 PCAP 回放确定性与 `-k none` 校验 | 含硬件校验和卸载坏校验和的真实 PCAP 被静默丢弃；镜像未编译 Profiling 导致无 `rule_perf.log`；重复回放结果不一致 | 隔离无网 Suricata 7 基准容器（已编译 `--enable-profiling`）+ 含坏校验和包的基准 `.pcapng` | 校验 `suricata --build-info` 含 `PROFILING` 与 `suricata -T` 验语法，再以 `-k none -r` 连续回放同一 `.pcapng` 两次并比对 `eve.json` 与 `rule_perf.log` | `PROFILING` 存在且 `-T` 通过；两次回放命中告警集合 100% 一致且坏校验和合法流正常检出；成功产出 `rule_perf.log` Ticks 报告 | 校验和卸载导致漏报、缺失 `rule_perf.log` 或两次回放结果漂移 | 本地/CI Linux Suricata 7 隔离容器 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V05** | Suricata 劣质规则性能熔断门禁 | 学员编写灾难性回溯 PCRE 规则拖垮 IDS 吞吐 | 已验证含 `PROFILING` 的隔离 Suricata 7 剖析容器 + 基准背景流量 PCAP | 提交 1 条刻意构造的高消耗 PCRE 规则与 1 条优化 `fast_pattern` 规则执行 Validation | 劣质规则在 `rule_perf.log` 触及 Ticks/% 上限被门禁自动拦截并给出具体 Ticks 诊断，优化规则放行 | 高消耗规则无预警放行至生产规则集 | 同 `TRAIN-V04` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V06** | Zeek + Sigma（`pySigma`）+ YARA-X 跨引擎协同回放 | 规则误投错引擎或文件雕刻断裂导致 Sigma/YARA-X 无输入 | 含 HTTP 文件下载恶意载荷 + 良性背景流量的真实 `.pcapng` | 执行完整流水线：`Zeek (-C -r + extract_files)` → `sigma check` & `sigma convert` 评估 Zeek/`eve.json` 日志 → `yr compile` & `yr scan --profiling --timeout` 扫描雕刻文件 | Zeek 产出完整 JSON 日志与雕刻文件；Sigma 精准命中日志级行为；YARA-X 精准命中雕刻恶意载荷且对良性文件 0 误报 | 雕刻失败、Sigma/YARA-X 误接入原始包或无法产出结构化结果 | Linux 隔离检测容器（Zeek + pySigma + YARA-X） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V07** | Benchmark 统计严谨性（零除守卫 + 告警去重 + 无良性集拒算 FPR/Precision） | 空预测分母除零产出 `NaN`/`100%`；单流触发 500 告警虚增 Recall；纯恶意 PCAP 虚报 `FPR=0%` 或 `Precision=100%` | `@netsketch/detection-kit` 纯函数评估内核单测集 | 注入 4 组边界输入：① `TP=0, FP=0`；② 单恶意流触发 500 条重复告警；③ 仅含恶意样本（`TN=0, FP=0`）语料；④ 含良性+恶意混合语料 | ① Precision 返 `N/A`（0 `NaN`）；② 去重后仅计 `TP=1` 且 `rawAlertsPerTp=500`；③ `FPR` 与 `Precision` 均显式标 `UNMEASURABLE`；④ 精确产出四项指标与 `TTD` | 出现 `NaN`、重复告警刷高 `TP` 或纯恶意集宣称 `FPR=0%` / `Precision=100%` | 本地 Vitest 单元测试 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V08** | Dev Split vs Held-Out Blind Split 防过拟合盲测 | 学员针对 Dev PCAP 硬编码源 IP `10.0.1.55` 企图拿满分 | 含 Dev Split 与服务端隐藏 Held-Out Split（换源 IP 与编码变体）的基准题 | 提交硬编码 IP 规则（规则 A）与基于协议语义规则（规则 B）分别执行评估 | 规则 A 在 Dev 得高分但在 Held-Out Recall 暴跌被拒；规则 B 在双集均达标通过且学员无法下载 Held-Out PCAP | 学员可越权下载 Held-Out 语料或硬编码规则通关 | 沙箱 Detection API + 隔离评测器 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V09** | 规则回归门禁与 OASIS SARIF 2.1.0 输出校验 | 修改旧规则导致历史恶意样本漏报（Recall 退化）或 FPR 飙升 | `@netsketch/netsketch-cli` + 历史回归基准集 | 提交引入 1 处漏报的规则补丁执行 `netsketch-cli detect regress --format sarif` | 精准检出 $\Delta\text{Recall} < 0$ 返回非零退出码阻断 CI，产出的 SARIF 文件 100% 通过官方 SARIF 2.1.0 JSON Schema 校验 | 退化未阻断或 SARIF Schema 校验报错 | 本地/CI Node + 检测容器 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V10** | 紫队统一事件关联与 `AGENT_COMPROMISED` 成绩作废联动 | 碎片告警无法关联回红队动作；或宿主机沦陷后伪造日志仍计入正式成绩 | 模拟紫队全链演练 + 注入 `AGENT_COMPROMISED` 信号 | ① 正常跑通红队攻击→Zeek/Suricata→关联 `IncidentCase`→Timeline；② 注入 `AGENT_COMPROMISED` 标记重算成绩 | ① 单次攻击多条碎片告警收敛为 1 个 `IncidentCase` 并精确算 `TTD`/`MTTR`；② 失陷后场次自动置 `COMPROMISED_SESSION_SCORE_VOID` | 告警无法关联回攻击动作，或失陷场次仍颁发有效成绩 | 本地集成 + 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V11** | MITRE ATT&CK STIX 2.1 过滤、版本锁定与 Navigator 导出 | 废弃/撤销 Technique 污染矩阵；升级 STIX 版本导致历史成绩漂移；静态标签冒充实证覆盖 | 官方 `attack-stix-data` 两版本样本（如 v15 与 v16） | ① 加载 STIX Bundle 检查 `revoked`/`x_mitre_deprecated` 过滤；② 校验仅贴标签规则 vs 回放实证规则的覆盖分级；③ 导出 Navigator Layer JSON 导入校验 | 废弃项自动过滤且 `revoked_by` 兼容历史读；静态标注标黄（`Declared`）、实证达标标绿（`Verified`）；导出 JSON 符合 Navigator Layer Schema | 废弃 Technique 混入新题、历史成绩因版本漂移或静态标签标绿 | 本地 Vitest 单元测试 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V12** | 企业多租户隔离（Cohort/成绩/画像/资源计量） | Org A 教官/学员尝试读取 Org B 技能画像、团队成绩或资源账单 | 双组织（Org A/B）多角色沙箱数据 | 执行跨 `orgId` 读取画像、排行榜、资源统计与课程模板负向请求 | 100% 返回 `403`/`404`；资源统计精确归集至各自 `orgId` 与 `sessionId` | 任一跨组织数据泄露或资源用量串账 | 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V13** | 业务数据保留删除 vs WORM 审计保留期不冲突验证 | 组织触发合规删除业务数据时企图或误触发删除 WORM 审计对象 | 沙箱业务桶 + Firestore 业务库 + 1 天测试保留期 Locked 审计桶 | 触发租户业务数据擦除流程，检查业务数据清除状态与 WORM 审计桶对象状态 | 业务沙盘、`.pcapng` 与个人业务记录按策略清除；Locked WORM 审计对象在保留期内完整留存（0 删除尝试报错）且保留期满后由生命周期自动过期 | 业务数据删不干净，或擦除流程误调审计桶删除导致异常 | 沙箱 GCP 项目（隔离测试桶） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **TRAIN-V14** | 控制面数据库备份与恢复演练（RPO/RTO 实测） | 宣称支持备份恢复但从未实际演练恢复流程 | 沙箱 `netsketch-app-db` 定时托管导出备份 | 在独立临时恢复测试库执行从备份全量还原，核验用户/课程/版本头完整性并记录真实 RTO | 100% 数据一致恢复并记录实测 RPO/RTO 指标（不编造未测数值） | 备份无法还原、关键索引缺失或业务数据损坏 | 沙箱 GCP Firestore 导出/导入 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |

---

## 七、未解决风险台账（`RISK-E01` ～ `RISK-E08` · 全量 8 字段 · 均为 `OPEN / UNVERIFIED`）

| 风险 ID | 1. 风险描述 | 2. 影响范围 | 3. 触发条件 | 4. 当前缓解措施（`DESIGNED`） | 5. 剩余风险 | 6. 验证方式 | 7. 关闭条件 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **RISK-E01** | 高质量带真值标注的良性+恶意基准 PCAP 语料构建与维护成本高，易出现良性流量过于单调导致 FPR 失真 | 蓝队检测基准可信度与防过拟合能力 | 仅凭极少量合成流量充当基准集 | 建立自动化靶场流量录制管线（多服务正常背景噪声 + Atomic Red Team 多变体注入）+ 强制 Dev/Held-Out 拆分 | 合成良性流量与大型企业现网复杂噪声仍存在分布差距 | `TRAIN-V07` + `TRAIN-V08` | 至少建成 3 套覆盖多协议良性噪声与绕过变体的版本化基准集并实测区分度 | `OPEN` / `UNVERIFIED` |
| **RISK-E02** | 离线多引擎检测回放容器（Suricata 7 + Zeek + `pySigma` + YARA-X）单次运行耗时与云端算力开销未测 | 检测工作台交互体验与 GCP 预算 | 多名蓝队学员高频点击“提交规则回放 500 MB PCAP” | 分层评测：客户端先跑轻量级本地语法预检 → 服务端先跑轻量 Dev PCAP（≤20 MB）→ 仅最终提交触发 Held-Out 全量盲测 + 限频队列 | 大体积 PCAP 并发回放可能推高 Cloud Run/Job CPU 费用 | `TRAIN-V04` + `TRAIN-V06` + `GATE-01-G` | 实测单次 Dev 回放耗时与单次云端算力成本可控 | `OPEN` / `UNVERIFIED` |
| **RISK-E03** | 恶意学员在提交的自定义 Suricata/Sigma/YARA-X 规则中构造解析器漏洞利用或 CPU/内存耗尽载荷（ReDoS / 无限递归） | 服务端检测回放容器安全与可用性 | 学员向评测引擎提交恶意畸形规则文本 | 规则执行器运行于独立无网、无 SA、只读根文件系统、严格 `memory`/`cpu`/`timeout` 硬上限的隔离短命沙盒容器（严禁在主控制面进程内直接执行外部二进制） | 底层开源引擎本身若爆出 0-day 内存破坏仍需容器沙盒兜底 | `TRAIN-V05` + 畸形规则 Fuzz 测试 | 确认恶意规则超时即杀、不拖垮宿主且沙盒零外联/零凭据 | `OPEN` / `UNVERIFIED` |
| **RISK-E04** | 红队隐蔽评分权重或蓝队规则去重窗口参数设计不当，可能诱发“应试刷分”偏离真实攻防习惯 | 训练教学质量与企业客户采购认可度 | 权重失衡导致学员钻评分规则漏洞 | 将评分规则设为版本化可配置 Rubric，由安全教官结合真实红蓝对抗复盘迭代校准，并始终同时展示原始分项与时间线而非单一黑盒总分 | 初期 Rubric 需多轮真实队伍试训微调 | `TRAIN-V02` + 内部红蓝试训 | 经真实高水平攻防队员试跑验证评分与人工教官评估高度一致 | `OPEN` / `UNVERIFIED` |
| **RISK-E05** | 多源事件关联（Suricata + Zeek + 主机日志）在容器/宿主机时钟漂移或 NAT 转换后可能出现关联断裂 | 紫队时间线准确性与 `TTD` 计算 | 靶场内多跳 NAT 改写源 IP 或容器时钟不同步 | 宿主机统一 NTP 时钟源 + 关联键融合五元组、NAT 转换记录、主机 ID 与文件 SHA-256 + 明确时间容忍窗 | 多层 NAT + 加密隧道叠加场景下自动关联仍可能需人工补充研判 | `TRAIN-V10` | 典型跨 NAT + 多引擎场景关联准确率实测达标 | `OPEN` / `UNVERIFIED` |
| **RISK-E06** | MITRE ATT&CK STIX 2.1 半年更新（新增/拆分/撤销 Technique）导致跨年度团队技能画像口径变化 | 企业历史趋势与技能矩阵连续性 | 导入新版 `attack-stix-data` Bundle | 场景与历史成绩单锁定 `attackSpecVersion`，并维护 `revoked_by` 映射桥接旧 ID 至新 ID | 拆分为多个子技术的旧记录无法自动细化回溯，只能按原父技术聚合 | `TRAIN-V11` | 跨版本导入实测零报错且历史成绩可追溯 | `OPEN` / `UNVERIFIED` |
| **RISK-E07** | v6.0 企业纯内网私有化交付涉及离线镜像搬运、离线 STIX/Sigma 包同步与客户本地 Keycloak/AD 联调复杂度高 | v6.0/v7.0 企业大客户交付周期 | 客户环境完全离线隔离（Air-Gapped 无外网内网） | 提前通过 `IRepository`/`IIdentityProvider`/`IRangeHostAdapter` 保持脱云解耦，构建离线 Bundle 打包规范 | 尚未完成真实离线内网安装演练 | v6.0 私有化部署 PoC | 在模拟无外网测试环境跑通完整私有化拉起与训练闭环 | `OPEN` / `UNVERIFIED` |
| **RISK-E08** | 业务数据擦除与 WORM 审计保留期的边界若未向企业客户清晰披露，可能引发合规误解 | 企业采购法务与合规验收 | 客户要求删除某离职学员全部痕迹（含安全审计日志） | 审计日志仅记录最小化 pseudonymous `userId`（不直接写入明文个人敏感 PII 姓名/邮箱），使业务库擦除个人映射后即实现合规匿名化，同时不破坏 WORM 审计完整性 | 需在正式商业隐私与合规文档中明文说明匿名化与审计保留策略 | `TRAIN-V13` + 法务审阅 | 证实审计对象 0 冗余 PII 明文且擦除流程零冲突 | `OPEN` / `UNVERIFIED` |

---

## 八、跨文档冲突登记表（`CON-09` ～ `CON-12` · 统一留待 `GATE-01-F` / `GATE-01-H` 修订）

承接 `GATE-01-C-R3` 已登记的 `CON-01` ～ `CON-08`，本阶段识别出既有规划文档与专业训练/检测工程标准之间的 4 项新增冲突（本轮不擅自修改原有 Roadmap/Blueprint，登记待 `GATE-01-F` 与 `GATE-01-H` 统一闭合）：

| 冲突 ID | 冲突位置 | 原有表述问题 | 修订建议（落地门禁） |
| :-: | :--- | :--- | :--- |
| **`CON-09`** | `docs/ROADMAP_V3_V7_200_MICROSTAGES.md` `MS-126`/`MS-127`/`MS-135` | `MS-126` 将 `sigma-cli` 笼统描述为“转译 Suricata/Lucene/EQL”，混淆 Sigma 日志检测域与 Suricata 网络包引擎；`MS-127`/`MS-135` 使用非原生单位“μs 耗时”，忽略 Suricata `profiling.rules` 需 `--enable-profiling` 且以 CPU `Ticks` 报告 | 在 `GATE-01-F` 细化 `MS-126`–`MS-135`：严格分清 4 引擎输入域、要求验证 `suricata --build-info` 含 `PROFILING`、按引擎原生指标（Suricata `Ticks/%`、YARA-X `--profiling`）展示性能 |
| **`CON-10`** | `docs/ROADMAP_V3_V7_200_MICROSTAGES.md` `MS-130`/`MS-132` | `DetectionBenchmarkRunner` 缺少 `evalUnit`、告警去重窗、零除守卫、`FP+TN=0` 拒算 FPR/Precision、以及 **Dev Split vs Held-Out Blind Split** 防过拟合盲测规格 | 在 `GATE-01-F` 将 `TRAIN-V07`、`TRAIN-V08`、`TRAIN-V09` 写为 `MS-132`/`MS-133` 强验收门禁，并将 `pySigma` 离线执行后端选型显式标为 PoC 待验证 |
| **`CON-11`** | `docs/ROADMAP_V3_V7_200_MICROSTAGES.md` `MS-144`–`MS-149` | 未强制过滤 STIX `revoked`/`x_mitre_deprecated` 项、未锁定 `attackSpecVersion`、未区分 `Declared` 与 `Replay-Verified Coverage`，亦未联动 `AGENT_COMPROMISED` 废除失陷场次成绩 | 在 `GATE-01-F` & `GATE-01-H` 将 `UnifiedPurpleEventV1`、`TRAIN-V10`、`TRAIN-V11` 合并进 `MS-144`–`MS-150` 与蓝图数据契约 |
| **`CON-12`** | `docs/ROADMAP_V3_V7_200_MICROSTAGES.md` `MS-119`–`MS-125` | v5.0 实战模板尚未嵌入动态 HMAC 每场次 Flag（`serverSessionSecret` 留存控制面）、Objective DAG 与多维隐蔽评分；且需与 `GATE-01-C-R3` 保持一致（v5.0 单 VM 仅用于同组织受信任切磋，互不信任高对抗留待 v6.0 双 VM） | 在 `GATE-01-F` 修订 `MS-119`–`MS-125` 的前置依赖、验收标准与信任边界声明 |
