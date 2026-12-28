# GATE-01-G：NetSketch Arena Google Cloud 成本治理与资源生命周期复核报告
# GATE-01-G: GCP Cost Governance & Resource Lifecycle Review

- **审查门禁（Gate）**: `GATE-01-G` — 云端成本治理、硬性资源控制与分阶段预算上限（Engineering Charter 修订阶段）
- **前置依据（Upstream Evidence）**: [GATE_01_CYBER_RANGE_SECURITY.md](./GATE_01_CYBER_RANGE_SECURITY.md)（`R3`）· [GATE_01_CLOUD_IDENTITY_SYNC.md](./GATE_01_CLOUD_IDENTITY_SYNC.md)（`R2`）· [GATE_01_TRAINING_PLATFORM_REVIEW.md](./GATE_01_TRAINING_PLATFORM_REVIEW.md) · [GATE_01_ROADMAP_ENGINEERING.md](./GATE_01_ROADMAP_ENGINEERING.md)
- **日期（Date）**: 2026-12-28
- **预算基线与诚实原则（Strict Budget Honesty）**:
  - **唯一确定可用调试预算**：**`HK$1,000`**（按参考汇率 `1 USD ≈ 7.80 HKD` 折合约 **`$128.21 USD`**；实际结算币种与汇率波动以 GCP Billing Console 账单为准）。
  - **额外 GCP 赠金（约 `HK$2,000+`）**：余额、过期时间及适用 SKU 范围当前均标为 **`UNVERIFIED`**；**严禁将未核实赠金当作确定可用资金纳入预算分母或放松止损线！** 即使后续在只读账单核查中证实存在有效赠金，所有阶段限额仍严格锁死在 `HK$1,000` 基线内（账单核算须区分「毛费用 / 赠金抵扣 / 净实付」）。
  - **成熟度声明**：本文全部费用测算基于 Google Cloud 公开价目表（2026 年查核）推演，尚未在目标项目执行真实扣费实测，全部成本模型与自动化清理门禁均标为 **`DESIGNED / UNVERIFIED (NOT EXECUTED)`**；本轮修改 0 行业务代码、创建 0 个云端资源。

---

## 一、区域选型与全栈 GCP SKU 单价模型（承接 `GATE-01-D-R2` 修正项）

### 1.1 区域成本架构决策（`DEC-COST-01`：`asia-east1` 优先于 `asia-east2`）
- **`asia-east1`（台湾）** 属于 Cloud Run **Tier 1** 计价区（计算单价基准），`pd-balanced` 磁盘为 `$0.10/GiB-月`，且距香港/华南延迟低；
- **`asia-east2`（香港）** 属于 Cloud Run **Tier 2** 计价区（按请求活跃 vCPU/内存单价较 Tier 1 **高出约 40%**），`pd-balanced` 磁盘为 `$0.11/GiB-月`，GCS 区域存储亦有小幅溢价。
- **决策**：调试与默认生产控制面/靶场优先部署在 **`asia-east1`**（仅当企业客户明确要求香港本地数据驻留时按需选用 `asia-east2` 并加计 Tier 2 溢价；具体端到端 RTT 标 `UNVERIFIED`，待 `MS-079` 实测）。

### 1.2 全服务公开单价核对表（标明已知计费陷阱 · 以官方定价计算器实时价为准）

| GCP 服务 / 组件 | `asia-east1`（Tier 1 参考单价） | `asia-east2`（Tier 2 参考单价） | 免费层实情与必须防范的计费陷阱 | 架构落地状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Cloud Run v2（Request-Based）** | 活跃 vCPU `$0.00002400/vCPU-s`；活跃内存 `$0.00000250/GiB-s`；请求 `$0.40/百万` | 活跃 vCPU `$0.00003360/vCPU-s`（+40%）；活跃内存 `$0.00000350/GiB-s`；请求 `$0.40/百万` | 账单账户月免费 `180k vCPU-s / 360k GiB-s / 2M req`；**陷阱：存在打开的 WebSocket 长连接时实例持续视为活跃并按秒计费，绝非空闲 \$0！** | `v4.0+` |
| **Cloud Run Direct VPC Egress** | **无独立网关小时费**（仅按标准网络流量规则计费） | 同左 | 取代传统 Serverless VPC Access Connector 常驻 VM 费用；**注意**：Egress-Only 且不支持 Firewall Rules Logging | `v4.0+` |
| **Firestore 双命名库**（`netsketch-app-db` + `netsketch-audit-db`） | 读 `~$0.06–0.07/10万`；写 `~$0.18/10万`；删 `~$0.02/10万`；存 `~$0.18/GiB-月` | 同左区域档位（亚洲区略高于美区基线） | **核心修正（`GATE-01-D-R2`）**：每项目至多 1 个库可获免费额度，后续命名库从第 1 笔计费；**保守预算按双命名库均从第 1 笔全额计费测算**；TTL 删除、备份、恢复与复合索引放大写入均收费 | `v4.0+` |
| **Compute Engine `e2-standard-4`**（4 vCPU / 16 GiB） | Standard `~$0.134/小时`（`~$97.84/月`）；Spot 动态折后 `~$0.04–0.05/小时`（约 60–70% 折扣） | 同左 | **最大失控源**：遗忘 1 台 Standard VM 运行 1 月即烧 `HK$763`；Spot 价动态波动且可随时被抢占（`UNVERIFIED` 实时价） | `v5.0+` |
| **Persistent Disk（`pd-balanced`）** | `$0.10/GiB-月`（60 GB 挂 1 小时约 `$0.0082`，满月 `$6.00`） | `$0.11/GiB-月` | **孤儿盘陷阱**：必须配 `autoDelete: true` + 外部清道夫扫除解绑孤儿盘与遗留快照 | `v5.0+` |
| **Compute Custom Image（Packer 黄金镜像）** | `$0.05/GiB-月`（40 GB 镜像月费 `$2.00` ≈ `HK$15.6`） | 同左 | 即使 0 台 VM 运行仍按月收镜像存储费；**硬限最多保留 2 个镜像版本（≤ 80 GB → ≤ `$4/月`）** | `v5.0+` |
| **Cloud Storage（Standard 区域桶）** | 存 `~$0.023–0.026/GB-月`；Class A `$0.005/千次`；Class B `$0.0004/千次` | 略有小幅区域溢价 | **早删惩罚陷阱**：调试期 1 天保留 WORM 审计桶与临时 `.pcapng` **必须用 Standard 类型**（严禁误选 Nearline/Coldline 触发 30–90 天最低计费期惩罚） | `v4.0+` |
| **Artifact Registry** | `$0.10/GB-月`（账单账户首 `0.5 GB` 免费）；同区拉取免流 | 同左 | 必须配置 Cleanup Policy（保留最新 3 个带标签版、3 天删除无标签镜像，目标 `≤ 5 GB` → `≤ $0.45/月`） | `v4.0+` |
| **Cloud KMS（软件密钥 `ECDSA_NIST_P256`）** | 活跃密钥版本 `$0.06/版本/月`；签名操作 `$0.03/万次` | 全球统一价 | 密钥轮换后须及时停用/销毁不再用于签名的旧版本（历史公钥缓存验签），防止版本无限累积 | `v5.0+` |
| **Cloud Scheduler**（15m 孤儿清道夫调度） | 账单账户首 `3` 个 Job/月免费，超出 `$0.10/Job-月` | 全球统一价 | 调试期仅需 1–2 个定时任务（`cp-reaper-sa` 与 `cp-blob-gc-sa`），可控在免费额度内 | `v5.0+` |
| **Cloud Logging & Monitoring** | 日志摄入首 `50 GiB/项目/月` 免费，超出 `$0.50/GiB`；超 30 天保留 `$0.01/GiB-月` | 全球统一价 | 必须配日志排除过滤器（丢弃 `/healthz`、高频调试日志），严控在 `50 GiB/月` 免费内 | `v4.0+` |
| **互联网出向流量（Internet Egress）** | Premium `~$0.12/GiB`；Standard 首 `200 GiB/月` 免费，超出 `$0.085/GiB` | 同左 | 控制大体积 `.pcapng` 频繁下载（单场限额 + 按需打包下载）；Cloud Run 默认走 Premium 级出网 | `v4.0+` |
| **已移除 / 延迟高固定成本组件** | **Cloud NAT**：已移除（省 `$0.0014–0.044/h` + `$0.005/h` IP + `$0.045/GB`）<br/>**Memorystore Redis 1 GB**：延迟至多实例生产（省 `~$35.77/月` ≈ `HK$279/月`）<br/>**Global HTTPS LB + Cloud Armor**：延迟至 v7.0 评估（省 `~$18–30+/月`） | 同左 | 调试阶段坚决禁止引入任何 24×7 常驻闲置网关、内存缓存或企业级 LB | `REMOVED / DEFERRED` |

---

## 二、典型单场训练与误操作失控场景精算（回应 `GATE-01-D-R2` `P0-2`）

### 2.1 单场「双用户 60 分钟」全链路真实可变成本测算（`asia-east1`，保守不计免费层）
| 计费要素 | 测算假设（保守上界） | 单场 60 分钟费用（USD） | 折合港币（`HK$`） |
| :--- | :--- | :---: | :---: |
| **Cloud Run 活跃 WebSocket** | 1 vCPU + 1 GiB 内存持续活跃 `3,600 s` + ~100 HTTP/WS 握手 | `$0.0954` | `HK$0.74` |
| **GCE 靶场 VM（`e2-standard-4`）** | 单 VM Spot（`~$0.045/h`）｜ Standard 兜底（`$0.134/h`）｜ v6 双 VM Spot（`~$0.090/h`） | `$0.045` / `$0.134` / `$0.090` | `HK$0.35` / `HK$1.05` / `HK$0.70` |
| **启动盘 `pd-balanced`（60 GB）** | 挂盘 1 小时按月折算（`60 × $0.10 / 730`；双 VM ×2） | `$0.0082`（双 VM `$0.0164`） | `HK$0.06`（双 VM `HK$0.13`） |
| **双命名 Firestore 读写与索引放大** | `app-db` 2k 读 + 1k 写 + `audit-db` 240 批次 checkpoint 写（每 15s 批写，按 4× 索引放大保守估 `~5k` 计费写） | `$0.0106` | `HK$0.08` |
| **GCS 业务 + WORM 审计操作** | ~240 次审计对象上传 + 校验读 + 100 MB `.pcapng` 暂存 | `$0.0020` | `HK$0.02` |
| **Cloud KMS 签名 + 互联网出流** | ~240 次非对称签名（`$0.0007`）+ 150 MB 遥测/抓包下载（`$0.018`） | `$0.0187` | `HK$0.15` |
| **单场 60 分钟合计（不含月度镜像底租）** | **v4 纯仿真云对战**（仅 Cloud Run + Firestore + 出流）<br/>**v5 单 VM Spot 真机实战**（同组织切磋）<br/>**v5 单 VM Standard 兜底**<br/>**v6 双 VM Spot 独立隔离高对抗** | **`$0.115`**<br/>**`$0.180`**<br/>**`$0.269`**<br/>**`$0.233`** | **`HK$0.90 / 场`**<br/>**`HK$1.40 / 场`**<br/>**`HK$2.10 / 场`**<br/>**`HK$1.82 / 场`** |

> **关键洞察**：单场 60 分钟真实对抗本身的边际成本极低（**`HK$1.40 ～ HK$2.10`**），**真正会击穿 `HK$1,000` 预算的不是正常训练，而是遗忘销毁的 24×7 闲置资源！** 例如：1 台忘关的 Standard VM 跑满月烧 **`HK$763`**，1 个忘关的浏览器常开 WebSocket 标签页跑满月烧 **`HK$536`**，10 个未清理的 60 GB 孤儿盘跑满月烧 **`HK$468`**！

---

## 三、Budget 告警不是硬上限：五道真实资源控制与自动清理体系

> [!CAUTION]
> **官方机制红线**：Google Cloud Billing Budgets **仅发送通知告警（Email / Pub/Sub），绝不会自动停止扣费或关停资源！** 且账单统计存在分钟至小时级上报延迟。因此必须建立**以事前硬配额与事中自动清理为主、以 Pub/Sub 软急停为辅**的五道真实防线：

| 防线层级 | 控制机制（`DESIGNED`） | 精确落点与参数阈值 | 为何能真正止损 |
| :---: | :--- | :--- | :--- |
| **Layer 1 · 项目级硬配额（Preventive）** | 通过 GCP IAM & Admin **Service Quotas** 对调试靶场项目硬设上限 | `CPUS ≤ 8`（最多 2 台 `e2-standard-4`）；`PREEMPTIBLE_CPUS ≤ 8`；`DISKS_TOTAL_GB ≤ 200 GB`；`IN_USE_ADDRESSES = 0`（靶场项目零公网 IP）；Cloud Run `--max-instances=1`（知悉并发尖峰可能短暂略超） | 从 GCP API 层硬配额阻断代码死循环误开 50 台 VM 或刷爆硬盘 |
| **Layer 2 · 应用层服务端硬护栏** | 控制面 `QuotaGuardModule` + WebSocket 空闲断连 + 频率限制 | 忽略客户端配额/TTL 入参；单场最大 TTL `90m`；**WebSocket 无活跃训练动作 `20m` 自动断开且前端禁无限自动重连**；单用户最大并发真机靶场 `= 1`；每 `.pcapng` 抓包硬限 `≤ 100 MB` | 根治“忘关标签页烧干 Cloud Run”与恶意高频启停 |
| **Layer 3 · 双层独立自动清理（TTL + Reaper）** | ① 宿主机 `systemd` 90m 自毁 + `TtlWatchdogService` 20m 闲置关机<br/>② 外部 Cloud Scheduler 每 `15m` 触发 `cp-reaper-sa`（`REVOKE→ISOLATE→DELETE→VERIFY`） | 所有 VM 启动盘强制 `autoDelete: true`；`cp-reaper-sa` 同步清扫全部超时/孤儿 VM、未挂载磁盘与测试快照（经项目/Tag + 前缀 + 数值 ID 归属核验） | 即使宿主机失陷或控制面重启，外部定时清道夫最多 15m 内自动回收计费实体 |
| **Layer 4 · 存储与日志生命周期自动化** | GCS Lifecycle + `cp-blob-gc-sa` + Artifact Registry Cleanup + Custom Image 留存 + Logging 过滤 | 调试 WORM 桶仅在独立隔离桶用 `1 天` 保留期 + 满期自动过期；业务孤儿 Blob 经 5 源引用检查回收；Artifact Registry 仅留最新 3 版且 3 天清无标签层；Packer 镜像仅留最新 2 版（≤80 GB）；Logging 过滤 `/healthz` 与 debug 日志守住 `50 GiB/月` 免费额度 | 消灭月度静默累积存储底租（控制全调试期固定存储底租 `≤ HK$60/月`） |
| **Layer 5 · Budget Pub/Sub 软熔断与项目级环境隔离** | Billing Budget 设 `25% / 50% / 75% / 90% / 100%` 阶梯告警 + Pub/Sub 通知；**Dev/Sandbox 与 Production 分独立 GCP 项目隔离** | Pub/Sub 达 `90%` 自动向控制面触发**软停机**（锁死新开靶场接口 + 触发 `cp-reaper-sa` 清空全部活跃调试 VM）；**仅限纯隔离调试项目经人工确认才评估 `updateBillingInfo` 极端解绑**（生产项目严禁自动解绑账单防灾难性丢数据） | 兼顾自动止损与避免误伤数据完整性；生产与调试绝不混账 |

---

## 四、五阶段云端开发预算分配、上限与强制停止条件（严格锁死 `HK$1,000` 基线）

按要求将云端开发切分为 5 个渐进阶段，**严格不把未核实的 `HK$2,000+` 赠金计入可用额度**，五阶段上限 + 应急储备精确等于 **`HK$1,000`**（按 `1 USD ≈ 7.80 HKD`）：

| 开发阶段 | 对应里程碑与范围 | 允许开启的云端资源 | 预计消耗构成（参考上界） | 阶段硬上限（`HK$`） | 强制停止条件（Stop Condition） | 阶段结束必做清场清单 |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| **Stage 1 · 本地开发** | `v3.0` (`MS-001`–`040`) + `v4/v5` 本地编码单测 | **无（0 个 GCP 资源）** | 本地 Node / Vitest / Firestore Emulator / Mock | **`HK$0`** (`0%`) | 发现任何脚本尝试调用真实 GCP 写接口即刻中止 | 确认 GCP 控制台 0 新建项目/资源 |
| **Stage 2 · 最小云端控制面** | `v4.0` (`MS-078`–`080`) 控制面 + Web Portal + `CLOUD-V01`～`V18` | Cloud Run（`--min=0 --max=1`）、双命名 Firestore、双 GCS Standard 桶、Artifact Registry（≤2 GB）、Cloud KMS | ~20h 活跃 WS 调试（`~$2`）+ 双命名库联调读写/索引与热点压测 `CLOUD-V18`（`~$3`）+ 存储/镜像/出流（`~$2`）+ 2.5× 调试冗余 | **`HK$150`** (`~$19.23`, `15%`) | ① 阶段实花达 **`HK$120`（80%）** 触发人工账单复盘；② 达 **`HK$150`（100%）** 强制暂停联调、断开全部 WS 核查泄漏源 | 核查 0 活跃 WS 连接、清 Artifact Registry 旧层、导出阶段账单 CSV 与预估对账 |
| **Stage 3 · 单用户真实靶场** | `v5.0` (`MS-116`–`122`) Packer 黄金镜像 + `PoC-01/02` + `SEC-V01`～`V26` + 4 模板单机验证 | Stage 2 资源 + 隔离靶场 VPC（0 NAT/0 公网 IP）+ Packer 临时构建 VM + 黄金镜像（≤2 版）+ 单台 `e2-standard-4`（Spot 优先） | Packer 3–5 次构建与镜像月存（`~$6`）+ ~40h 单机调试/安全渗透测试（混用 Spot/Standard，`~$8`）+ KMS/审计/抓包（`~$3`）+ 冗余 | **`HK$250`** (`~$32.05`, `25%`) | ① 达 **`HK$200`（80%）** 触发预警并停新启构建；② 达 **`HK$250`（100%）** 触发软急停销毁全部 VM；③ **`MS-118` 未全绿禁止进 Stage 4** | 确认 0 活跃 GCE VM、0 孤儿磁盘/快照、黄金镜像 ≤ 2 份、删除临时 Packer 残留 |
| **Stage 4 · 双用户红蓝联调** | `v5.0` (`MS-123`–`125`) 真实双用户红蓝对抗 + 观战 + 容错/Reaper 实测 | Stage 3 资源 + 多轮 60–90m 双人红蓝会话（Spot + 必要时 Standard 对比）+ `.pcapng` 取证下载 + WORM 审计验证 | ~30 场 60–90m 对抗联调与压测（`~$10–14`）+ 重试/断连/Standard 兜底实验（`~$8`）+ 抓包出流与存储（`~$4`）+ 冗余 | **`HK$300`** (`~$38.46`, `30%`) | ① 达 **`HK$240`（80%）** 暂停非必要复演；② 达 **`HK$300`（100%）** 强制收尾清场并向项目负责人呈报详细账单 | 实跑 `gcloud` 全区只读盘点（instances/disks/snapshots/addresses 均为 0）、归档 `MS-124` 账单对账报告 |
| **Stage 5 · 小规模多用户验证** | `v6.0` (`MS-126`/`159`–`165`) 4 引擎容器基准 + v6 双 VM 独立隔离 PoC + 3–5 并发小规模压测 | Stage 4 资源 + 临时双 VM 并发（≤2 台 `e2-standard-4` 受 8 vCPU 配额限制）+ 隔离检测回放容器 | ~15–20 场双 VM 并发验证 + 离线检测 PCAP 回放压测（`~$10–14`）+ 镜像与出流（`~$4`）+ 冗余 | **`HK$200`** (`~$25.64`, `20%`) | ① 达 **`HK$160`（80%）** 预警；② 达 **`HK$200`（100%）** 强制销毁全部并发 VM；③ 累计总耗逼近 `HK$900` 触发全局冻结 | 销毁全部多用户测试 VM、缩容非必要调试服务、执行全项目资源清零核查 |
| **应急缓冲储备（未分配）** | 仅用于经项目负责人书面审批的不可预见重试/汇率波动 | 禁止默认动用 | 预留 10% 弹性空间 | **`HK$100`** (`~$12.82`, `10%`) | 动用前必须先提交超支根因分析并获项目负责人书面签字 | 若未使用则结余归零 |
| **研发调试总基线合计** | **Stage 1 ～ Stage 5 + 储备** | **严格受配额与清理护栏约束** | **目标实际消耗 `HK$350–650`，硬封顶 `HK$1,000`** | **`HK$1,000`** (`100%`) | **累计净/毛费用触及 `HK$900` 强制全局暂停并等人工审批；绝不挪用未核实赠金作默认预算** | 进入 `MS-198` 终极账单与 0 孤儿资源审计 |

> **与 v7.0 正式商业生产运维费用的清晰切分（`DEC-COST-02`）**：上述 `HK$1,000` 为**工程研发与联调调试预算**；v7.0 正式面向外部运营的官网与生产服务（如是否启用固定月费的外部 Global HTTPS LB / Cloud Armor / 生产多实例 Memorystore Redis / 长保留期生产 WORM 桶）属于**独立生产月度 OPEX**，须在 `MS-185`/`MS-188` 生产上线门禁单独呈报月度 TCO 审批，严禁混入调试预算掩盖长期固定成本。

---

## 五、可执行成本治理验证矩阵（`COST-V01` ～ `COST-V08` · 全量 8 字段 · 均为 `NOT EXECUTED`）

| 编号 | 1. 验证目标 | 2. 失控/超支威胁场景 | 3. 前置条件 | 4. 测试步骤 | 5. 预期结果 | 6. 失败判定 | 7. 所需环境/权限 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **COST-V01** | GCP 赠金与结算账户状态只读核实 | 误把已过期或受限 SKU 的赠金当作保底资金 | `MS-078` 上云审批前 | 在 GCP Billing Console 只读核查当前账单账户币种、有效赠金余额、到期日与排除 SKU，记录书面核实快照 | 产出明确核实结果（无论是否有赠金，调试预算红线仍按 `HK$1,000` 锁定） | 未经核实即把 `HK$2,000+` 赠金写入可用余额 | GCP Billing只读权限 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V02** | 项目级 Service Quotas 硬上限拦截测试 | 编排代码死循环企图创建第 3 台 `e2-standard-4`（12 vCPU）或挂公网 IP | `netsketch-range-dev` 已配置 `CPUS=8`、`IN_USE_ADDRESSES=0` | 依次请求创建第 3 台 4 vCPU VM 与带外部 IP 的 VM | GCP Compute API 直接返回 `QUOTA_EXCEEDED` 硬配额拦截，实际运行 vCPU ≤ 8 且公网 IP = 0 | 第 3 台 VM 或公网 IP 创建成功 | 沙箱 Range GCP 项目 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V03** | Cloud Run 活跃 WS 20m 空闲断连与缩容归零 | 开发者忘关浏览器标签页导致 Cloud Run 24×7 活跃计费 | 控制面部署至 Cloud Run（`--min-instances=0`） | 建立 1 条认证 WebSocket 连接后静默 21 分钟不发任何业务动作，观测服务端断连日志、客户端不再重连与 Cloud Run 实例数指标 | 20m 触发服务端主动断连；客户端保持断开不无限重连；宽限期后实例数平滑降至 `0` | 连接无限保活或客户端立即重连使实例永不归零 | 沙箱 Cloud Run + Cloud Monitoring | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V04** | 双命名 Firestore 真实计费核实（联动 `CLOUD-V15`） | 误以为第二个命名库享有免费层导致审计高频写失控 | `netsketch-app-db` 与 `netsketch-audit-db` 上线运行 1 场 60m 会话 | 跑完 1 场含 15s 批次 checkpoint 写入的 60m 会话，次日导出 Billing SKU 明细核对两库独立计费行项与写入放大倍数 | 清晰验证两库实际计费 SKU、单场读写量与索引放大倍数，与本文第 2.1 节估算误差在可解释范围内 | 出现单场数万次失控写入（未批处理）或账单与模型严重背离 | 沙箱 GCP Billing 导出 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V05** | 15m 外部清道夫与 `autoDelete` 零孤儿回收 | VM 异常崩溃或 Spot 抢占后遗留计费磁盘/快照/孤儿实例 | 故意拉起 1 台短 TTL 测试 VM 并模拟宿主机 Agent 进程卡死 | 等待超过 TTL + 15m Cloud Scheduler 周期后，运行只读 `gcloud compute instances/disks/snapshots list` | `cp-reaper-sa` 自动完成 `REVOKE→ISOLATE→DELETE→VERIFY`，实例、磁盘、快照列表均为空 | 遗留任何 `TERMINATED` VM、未删磁盘或残留快照 | 沙箱 Range 项目 + `cp-reaper-sa` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V06** | 存储与镜像自动清理策略校验 | Packer 镜像、Artifact Registry 镜像层与临时调试对象无限堆积 | 在测试仓推送 5 个容器标签 + 构建 3 版测试镜像 + 写 1 天测试 WORM 对象 | 核验 Cleanup Policy、Image 留存脚本与 GCS 生命周期规则执行结果 | Artifact Registry 仅保留最新 3 标签；Custom Image ≤ 2 版；Standard 桶满期自动删除且无早删惩罚费 | 旧镜像无限增长或误选 Nearline/Coldline 产生早删账单 | 沙箱 Artifact Registry + GCE + GCS | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V07** | Budget Pub/Sub 软急停端到端演练 | 真实费用突增时告警无人值守导致持续烧钱 | 在测试项目配置低阈值测试 Budget（如 `HK$10`）绑定 Pub/Sub 软停机处理函数 | 注入模拟 Budget 90% Pub/Sub 消息（或触发测试阈值），核查控制面状态与活跃测试 VM | 控制面自动切入 `BUDGET_FREEZE` 拒收新开靶场请求，并触发 `cp-reaper-sa` 安全回收全部测试 VM | 告警仅发邮件无任何自动止损动作，或误执行生产账单解绑 | 沙箱 Billing Pub/Sub + Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **COST-V08** | 调试 vs 生产环境分账与日志额度监控 | 调试期压测噪声污染生产账单或日志突破 50 GiB 免费层 | 配置 Logging 排除过滤器与 25 GiB 告警 + 项目/Label 分账 | 模拟高频 `/healthz` 与 debug 日志流量 1 小时，核查 Cloud Logging 实际计费摄入字节与 Billing 标签分组 | `/healthz` 与 debug 日志被排除过滤器拦截不计入付费摄入；全部云资源带 `env`/`phase` 清晰归集 | 日志摄入激增突破免费层或存在无归属无标签资源 | 沙箱 Cloud Logging + Billing Export | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |

---

## 六、未解决成本与生命周期风险台账（`RISK-G01` ～ `RISK-G06` · 全量 8 字段 · 均为 `OPEN / UNVERIFIED`）

| 风险 ID | 1. 风险描述 | 2. 影响范围 | 3. 触发条件 | 4. 当前缓解措施（`DESIGNED`） | 5. 剩余风险 | 6. 验证方式 | 7. 关闭条件 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **RISK-G01** | GCP Billing 上报存在分钟至小时级延迟，Budget Pub/Sub 软熔断无法瞬时拦截短时间极端带宽/API 洪峰 | 突发费用超支风险 | 公网接口遭恶意刷取大体积 `.pcapng` 或高频 Firestore 读写攻击 | 事前硬防线为主：项目级 Service Quotas + 应用层 `@nestjs/throttler` 限频 + 单场抓包/下载体积硬限 + 认证锁 | 极端 DDoS 下在触发限流/配额前仍可能产生少量突发账单 | `COST-V02` + `COST-V07` | 实测限流、配额与软熔断三层均生效 | `OPEN` / `UNVERIFIED` |
| **RISK-G02** | `HK$2,000+` 赠金余额、有效期及 SKU 适用范围未核实，且部分 GCP 优惠赠金不支持某些第三方或特定 SKU | 调试资金预期管理 | 未提前核对控制台就按 `HK$3,000` 规划实验规模 | 强制将未核实赠金隔离在 `HK$1,000` 基线之外，全部 5 阶段限额严格总和为 `HK$1,000` | 汇率波动（USD/HKD）可能引起 ±2% 折算误差 | `COST-V01` | `MS-078` 前完成只读账单核实并归档快照 | `OPEN` / `UNVERIFIED` |
| **RISK-G03** | Packer 预烘焙黄金镜像（含 Kali/FRR/Suricata/Zeek/Samba4/Juice Shop）实际体积若超 40 GB，会同时拉高镜像月存、构建耗时与冷启动盘大小 | Stage 3–5 存储底租与体验 | 镜像精简不彻底引入臃肿桌面/多套冗余工具 | 优先选用精简 CLI 红队镜像（非完整 Kali GUI）、多阶段精简并强限最多留存 2 版镜像 | 若单镜像超 60 GB 需重调 `pd-balanced` 启动盘规格与清理频率 | `MS-117` + `COST-V06` | 实测首个黄金镜像体积、存储费与冷启动耗时可控 | `OPEN` / `UNVERIFIED` |
| **RISK-G04** | `asia-east1` Spot `e2-standard-4` 价格随容量动态波动且在高峰期可能遭遇抢占中断，被迫临时切换 Standard 实例将使单场计算费上升 ~2.5× | Stage 3–5 预算消耗与演练体验 | 区域 Spot 容量紧张 | 默认启用 Spot 并实现抢占优雅回收；阶段预算中已预留 2.5× 冗余与 Standard 兜底空间 | 极端连续抢占会降低 60m 连续演练体验并略增成本 | `MS-117` + `MS-124` | 实测 `asia-east1` Spot 真实费率与稳定可用时长 | `OPEN` / `UNVERIFIED` |
| **RISK-G05** | 若未来 v6/v7 过早开启 Memorystore Redis（`~$35.77/月`）或 Global HTTPS LB + Cloud Armor（`~$18–30+/月`），将立即产生可观 24×7 固定月费 | 生产期持续月度 OPEX | 未达多实例/商业规模即开启企业级常驻网关与缓存 | 调试期完全禁用上述常驻组件；将生产月费独立于 `HK$1,000` 调试预算，须在 `MS-188` 单独审批 | 生产正式上线后仍须承担合理商业云固定运维成本 | `MS-185`/`188` TCO 审查 | 生产前出具独立月度 OPEX 报价并获签字 | `OPEN` / `UNVERIFIED` |
| **RISK-G06** | Firestore 复合索引设计与高频房间事件写入若失控，单场写入放大倍数可能显著超过预期 | 双命名 Firestore 费用（无免费层缓冲） | 把高频瞬时光标/心跳写入 `netsketch-app-db`，或每条告警单次落盘 `netsketch-audit-db` | 强制落实 `GATE-01-D-R2` 3 级房间写入分类（瞬态仅广播不落盘）与审计 15s 批处理 checkpoint + 精简复合索引 | 压测期并发写入放大比须以实测账单校准 | `CLOUD-V18` + `COST-V04` | 实测单场 60m 写入量与账单符合预算模型 | `OPEN` / `UNVERIFIED` |
