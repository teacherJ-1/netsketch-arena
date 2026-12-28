# ADR-006：红蓝对抗闭环、四引擎检测工程基准与 MITRE ATT&CK STIX 2.1

- **Decision ID**: `DEC-TRN-01` ～ `DEC-TRN-07`（承接 `GATE-01-E`）
- **原始方案**：静态硬编码 Flag 与单维 Flag 算分；将 Suricata/Sigma/YARA-X 笼统混合，按 `μs` 统计单规则耗时，未要求良性背景流量与隐藏盲测集；用静态 ATT&CK 标签计算覆盖率热力图；未明确企业运营能力在 v3–v7 的分期边界及业务删除与 WORM 的冲突。
- **发现的问题**：
  1. 静态 Flag 易抄题解、唯 Flag 论诱导暴力全端口扫描而非专业低噪渗透；
  2. Sigma 是面向结构化日志（Zeek/`eve.json`/`auditd`）的引擎而非 PCAP 引擎；YARA-X 面向雕刻文件/载荷且官方命令为 `yr compile`/`yr fmt --check`/`yr scan --profiling --timeout`（不存在 `yr check`）；Suricata `rule_perf.log` 报 CPU `Ticks` 且须确认编译了 `--enable-profiling`（核验 `suricata --build-info` 含 `PROFILING`）；
  3. 无良性背景流量（`FP+TN=0`）时计算 `FPR=0%`/`Precision=100%` 属统计造假；无 Dev vs Held-Out 盲测拆分极易通过硬编码源 IP 过拟合刷满分；
  4. STIX 未过滤 `revoked`/`x_mitre_deprecated` 或不锁 `attackSpecVersion` 会破坏跨年度技能画像；宿主机失陷后的伪造日志若计入成绩会污染考核公信力。
- **候选替代方案**：
  - 方案 A：仅展示 Suricata 告警计数 + 静态 Flag + 手写 ATT&CK 映射表；
  - 方案 B：红队 11 维闭环（控制面独占 `serverSessionSecret` 动态 HMAC Flag + Objective DAG + 多维隐蔽分 + 观战只读 PTY）+ **蓝队 4 引擎物理输入域分治**（隔离无网只读沙盒执行 Suricata `-k none -r` / Zeek `-C -r`+雕刻 / Sigma `sigma check`+`convert` / YARA-X `yr`）+ 严格统计基准（`evalUnit`、去重窗、零除 `N/A`、无良性集拒算 `FPR`/`Precision`、Dev vs Held-Out Blind Split、SARIF 2.1.0）+ `UnifiedPurpleEventV1`（透传 `attestationTier`、`AGENT_COMPROMISED` 自动废除成绩、官方 STIX 2.1 + Navigator Layer `4.5` 区分 `Declared` vs `Replay-Verified`）+ 12 项企业运营严控分期 v4→v7（0 塞入 v3.0.0）且审计对象仅存伪匿名 `userId` 实现业务擦除与 WORM 零冲突。
- **技术对比**：

| 维度 | 方案 A（工具拼装玩具） | 方案 B（检测工程与闭环训练平台，选定） |
| :--- | :--- | :--- |
| 防作弊与防过拟合 | 差（静态题解/硬编码 IP 满分） | 强（动态会话 Flag + Held-Out 盲测 + 失陷作废） |
| 统计与引擎真实性 | 伪造 `FPR=0%`、混淆引擎域 | 严格遵循 4 大引擎原生 CLI 与混淆矩阵统计口径 |
| 合规与范围纪律 | 易致 v3 失焦、擦除冲突 WORM | v3 专注单机底座，企业能力逐代演进且合规解耦 |

- **最终决定**：采纳**方案 B**。
- **决策依据**：Suricata 7、Zeek、SigmaHQ (`sigma-cli`/`pySigma`)、VirusTotal YARA-X、MITRE `attack-stix-data` / Navigator Layer `4.5` 与 OASIS SARIF 2.1.0 官方规范及 `GATE-01-E` 审查。
- **风险**：高质量含良性噪声与绕过变体的基准 PCAP 建设成本高（`RISK-E01`）；`pySigma` 轻量离线执行后端覆盖率与多引擎回放云端算力耗时未测（`RISK-E02`）；恶意规则解析器 DoS 需靠无网超时沙盒兜底（`RISK-E03`）。
- **验证状态**：`DESIGNED / UNVERIFIED`（`TRAIN-V01`～`V14` 均为 `NOT EXECUTED`）。
- **未来重新评估条件**：在 `MS-126`（`PoC-03`）实测 `pySigma` 后端与 Suricata Profiling 容器耗时后，如单次全量回放超过预算耗时上限，可切换异步 Cloud Run Jobs 队列并调整 Dev 样本上限。
