# GATE-01 最终验收与架构复核总裁决报告（`R2` 终版收口）
# GATE-01 Final Acceptance & Executive Verdict Report (Revision H-R2)

- **审查程序（Review Program）**: `GATE-01` — NetSketch Arena v3.0.0 → v7.0.0 独立架构复核与工程治理升级（`GATE-01-A` ～ `GATE-01-H-R2`）
- **修订基线（Base Commit）**: `63e0be4`（响应独立技术审查方 Codex 提出的 A～G 七项整改与 10 项终版收口要求）
- **日期（Date）**: 2027-01-01（`MS-013` 签收封存同步更新；原 `GATE-01-H-R2` 终版日期 `2026-12-28`）
- **最终裁决结论（Final Verdict）**: **`CONDITIONAL PASS`（有条件通过 · `MS-013` 已于 2027-01-01 封存为 `ACCEPTED · TESTED · 1b6854d` · `MS-014` 及后续阶段战略冻结）**
  - **正式审批状态（基于 commit `e113b59` 的 Codex 独立复核与 `2027-01-01` `MS-013` 签收令）**：`GATE-01` 已关闭；`MS-001`～`004` 为 `ACCEPTED · DOC-ONLY`；**`MS-013` 经 Codex 独立复核 `PASS · TESTED` 及项目负责人书面追认 `tests/unit/ms013.security.test.ts` 单次范围例外后，正式登记为 `ACCEPTED · TESTED · 1b6854d`（见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)）**；独立复核 `R-01`、`R-02` 已闭合，`R-03`～`R-06` 保留 `OPEN`；**`MS-014` 不予授权启动，旧路线图其余未启动微阶段进入战略冻结状态（Hard Stop）**。
  - **后续分阶段解锁红线**：即便 v3.0.0 获准启动，**v4+ 控制面上云（`MS-079`）仍受 `COST-V01` + `MS-078` 阻断；v5+ 靶场 VM（`MS-117`）仍受 `MS-116` 阻断；v5+ 真实演练（`MS-119`～`125`）仍受 `MS-118`（26/26 `SEC-V01`～`V26`）绝对阻断；v7 生产公开放量（`MS-189`）严格受受控预发门禁（`MS-192`/`193`/`194`/`187` → `MS-188`）阻断；严禁执行任何不可逆生产 Bucket Lock**。

---

## 一、`GATE-01-H-R2` 修订变更台账（完整闭合独立审查问题 A ～ G 与 10 项要求）

| 修订编号 | 对应审查要求 / 问题 | 修订前缺陷 | `H-R2` 具体闭合内容 | 涉及权威文档 |
| :---: | :--- | :--- | :--- | :--- |
| **`H-R2-01`** | **问题 C（P0）** | 蓝图与 `MS-110`/`113`/`ADR-004` 误用 `cp-audit-writer-sa`/`cp-kms-signer-sa`，破坏 `C-R3` `SEC-V22` 权限分离 | 全仓彻底统一为十身份权威矩阵：**`cp-audit-signer`**（KMS）、**`cp-audit-writer`**（仅 WORM GCS 创建/读回，禁写审计库）、**`cp-checkpoint-writer`**（唯一写 `netsketch-audit-db` 6 不变量 CAS）、`cp-audit-reconciler`、`cp-audit-retention-gc`、`cp-reaper-sa`、`cp-api-sa`、`cp-orchestrator-sa`、`cp-blob-gc-sa`、`cp-inquiry-sa`、Range VM `NONE`；全仓 `0` 残留旧混淆名 | `BLUEPRINT`, `ROADMAP`, `ADR-004`, `FINAL_REPORT` |
| **`H-R2-02`** | **问题 D（P0）+ Req 7** | `MS-189` 官网公开上线早于 `MS-192` 锁死 `prod_auth_required`、`MS-193` SBOM 与 `MS-194` 红队渗透 | 重排 DAG 依赖：**强制 `MS-192` + `MS-193` + `MS-194` + `MS-187` 在受控预发通过后，方可解锁 `MS-188` 上线授权与 `MS-189` 公开放量**；新增机检不变量 `INV-11 PASS` | `ROADMAP`, `GATE_01_ROADMAP_ENGINEERING`, `BLUEPRINT` |
| **`H-R2-03`** | **问题 A（P1）+ Req 6** | `MS-040` DAG 祖先缺失 6 项 v3 调研阶段（仅 33/39） | 补齐 `MS-040` 前置依赖，经脚本证明全部 5 代里程碑累计祖先 **100% 完备**（`MS-040: 39/39`, `MS-080: 79/79`, `MS-125: 124/124`, `MS-165: 164/164`, `MS-200: 199/199`） | `ROADMAP`, `GATE_01_ROADMAP_ENGINEERING` |
| **`H-R2-04`** | **问题 B（P1）+ `MS-018`** | `MS-036` 绑死 `MS-028` 视觉与 `MS-035` 真实化阻塞下游；`MS-018` 单步过载 | `MS-036` 脱离 `MS-028`/`MS-035`（`INV-12 PASS`）并内分 `36a/36b`，最长链缩至 `60` 跳；`MS-018` 保持编号并内分 `18a/18b/18c` 落实 6 类运行时状态唯一归属 | `ROADMAP`, `BLUEPRINT`, `GATE_01_ROADMAP_ENGINEERING` |
| **`H-R2-05`** | **问题 E（P1）** | `OPEN-05` 写 v6 封板须 14/14，与 `MS-165`（`V01`～`V13`）和 `MS-187`（`V14`）矛盾 | 明确 **v6.0.0 (`MS-165`) 验收 `TRAIN-V01`～`V13`（13/13）**，**`TRAIN-V14`（托管库恢复演练）归属 v7.0.0 预发 (`MS-187` → `MS-188`)** | `ROADMAP`, `FINAL_REPORT` |
| **`H-R2-06`** | **问题 F（P1）** | 误引 `package.json` 下界（`34.2.0`/`6.0.7`）、误将未跟踪缓存称“误提交”、未区分运行时环与类型环 | 依据实机复核校准：`package-lock.json` 实为 `electron@34.5.8`、`vite@6.4.6`、`vitest@2.1.9`、`typescript@5.9.3`（`npm audit` 14 项含 4 Crit/4 High）；`src/engine/` 7 静态 SCC 中**仅 1 组为真实 ESM 运行时值循环**（`auditReport.ts <-> missions.ts`）；`ModuleAnalysisCache` 为本机未跟踪磁盘残留（`git ls-files` 空） | `GATE_01_REPOSITORY_AUDIT`, `BLUEPRINT`, `ROADMAP`, `FINAL_REPORT` |
| **`H-R2-07`** | **问题 G（P1）** | `MS-163` 低估 PostgreSQL/MinIO 私有化适配器与迁移工程量 | `MS-060` 增加可移植 `IRepository` 约束；`MS-163` 升为 `P0-Critical` 并显式扩充 PG/MinIO 适配器、CAS/ACID 与 Object-Lock 语义对齐、迁移及离线备份恢复验证范围，同时纳入滚动规划框架 | `BLUEPRINT`, `ROADMAP`, `FINAL_REPORT` |
| **`H-R2-08`** | **Req 2 & 3（产品定位）** | 缺乏防止受众漂移的宪章级定位约束 | 确立 `Elite Red/Blue/Purple Operators` 与企业安全教官为 `P0`、`SOC/CISO` 为 `P1`、高校学习者为 `P3`；更新竞品对标与五代战略定位；将 **`Product Positioning Guardrail`** 正式写入 `AGENTS.md` | `AGENTS.md`, `BLUEPRINT` |
| **`H-R2-09`** | **Req 4 & 8（治理与双验收）** | `AGENTS.md` 重复云架构细节；缺专业安全用户价值验收标准与 8h Soak Test | 剥离 `AGENTS.md` 冗余云实现细节；明确**全阶段单步 Hard Stop + 风险分级审查深度（不自动放宽审批）**；建立 9 维工程门禁 + 12 项专业安全用户价值验收指标（明示 v3 内存检测基线 vs v6 四引擎真实 PCAP 分界 + `MS-040` 8h 自动化 Soak Test） | `AGENTS.md`, `BLUEPRINT`, `ROADMAP` |
| **`H-R2-10`** | **Req 5（统一 ADR 编号）** | `ADR-003`～`006` 在 GATE-01 决策与 `MS-004`～`007` 之间编号碰撞 | 全仓统一零碰撞编号 **`ADR-001` ～ `ADR-020`**（`001`～`006` 为 GATE-01 核心决策，`007`～`020` 为各微阶段专项 ADR） | `docs/architecture/ADR/README.md`, `ROADMAP` |

---

## 二、最终验收十问（`R2` 客观实证总答）

1. **原有架构哪些部分值得保留？**  
   强静态护栏（`strict` + `noUncheckedIndexedAccess` + ESLint 隔离锁 + 27/27 测试文件 204/204 绿灯 + Vite 6 生产构建）、Electron `sandbox: true`/`app://` 与原子落盘底座、USENIX-23 纯字节态 DPI 与 BGP/OSPF/RPKI 控制面算法、真密码学原语（`@noble/*`/`sm-crypto`），以及七大独立能力包矩阵与手绘工程工具美学基因。
2. **哪些部分需要修改？**  
   - 现行 v2 源码止血（`MS-013`–`020`）：修复 `electron@34.5.8`/`vitest@2.1.9` 等 14 项 `npm audit` 受影响包告警条目（4 Critical / 4 High / 6 Moderate，非 14 个独立 CVE）、分阶段移除两处 `'unsafe-eval'` CSP（`electron/appProtocol.cjs:23` 归 `MS-013`、`electron/lanNodeBridge.cjs:43` 归 `MS-019`、`MS-020` 联合回归）、清理本机未跟踪缓存、根治 4 项 P0 功能/安全缺陷、切断 `auditReport.ts <-> missions.ts` 运行时循环与 `src/engine/` 经 `src/i18n` 对 React/Store 的反向依赖、清零 11 个单例并落地 6 类运行时状态唯一归属；
   - 架构与路线图已在本轮 `GATE-01`（含 `H-R2`）完成全部 7 项纠偏（A～G）与精英安全团队双重验收体系升级。
3. **哪些技术方案存在重大风险？**  
   ① 宿主机 root 失陷后的 Tier 2 事件真实性边界（`RISK-C01`，Receipt Integrity ≠ Event Authenticity）；② v5 单 VM 不可用于互不信任红蓝对抗、v6 双 VM 待 PoC、Kata/Firecracker 在 GCE E2 硬件不兼容（`RISK-C06`）；③ Cloud Run Direct VPC Egress 长连稳定性、GCE Resource Manager Tags 支持度、加固内核下 Samba4/FRR/Suricata 兼容性、Packer 镜像体积与冷启耗时均未实测（`RISK-C02`～`C05`）；④ GCP Budget 告警非硬上限且存在上报延迟，24×7 忘关 VM/WS 可击穿 `HK$1,000` 调试预算（`RISK-G01`～`G06`）；⑤ 高质量良性+恶意基准 PCAP 建设、`pySigma` 离线后端覆盖率与恶意规则 DoS 隔离（`RISK-E01`～`E03`）；⑥ v6 离线私有化 PG/MinIO 存储语义等价工程量与 `AGPL-3.0-only` 商业双许可法务边界（`RISK-F06`/问题 G）。
4. **哪些问题已经通过证据验证？（严格仅列有实跑证据的项）**  
   - 仓库静态与构建实测（`npm run lint`/`typecheck`/`test:coverage`/`build`、实时 `npm audit --json`、`package-lock.json` 版本核验、运行时 1 环 vs 静态 7 环 Tarjan SCC、本地未跟踪缓存核查）；
   - 官方技术文档核实（GCP Cloud Run Tier 1/2 & WS 计费、Direct VPC Egress 单向且无 Firewall Logs、Firestore 命名库无免费层、GCE IPv4/IPv6 Metadata & E2 无嵌套虚拟化、GCS Bucket Lock/`412`、Cloud KMS 非对称无自动轮换、Billing Budgets 非硬上限；Socket.IO `skipMiddlewares`；Suricata 7 `--enable-profiling`、SigmaHQ `sigma-cli`、YARA-X `yr`、MITRE STIX 2.1 & Navigator `4.5`）；
   - 200 微阶段 DAG 静态图与跨文档程序化校验（`200/200` 阶段、`3,000/3,000` 字段、`435` 边 `ACYCLIC=true`、5/5 里程碑累计祖先 100% 完备、12/12 安全与架构不变量 `PASS`、十身份 SA 名零漂移、20 项 ADR 编号零碰撞）。
5. **哪些问题仍然需要 PoC？（全部 66 项技术验证 + 12 项产品指标均 `NOT EXECUTED`）**  
   - `PoC-01`（`MS-078`/`079`/`117`）：Direct VPC Egress mTLS 长连与双命名 Firestore/Active WS 真实计费（`CLOUD-V01`～`V18` [18] + `COST-V01`～`V08` [8]）；
   - `PoC-02`（`MS-117`/`118`）：Packer 黄金镜像、零 SA/零 NAT 双栈 Metadata、三权分离审计写入、GCS `412` 12 步读回、`cp-reaper-sa` 跨前缀负向拒删（`SEC-V01`～`V26` [26]）；
   - `PoC-03`（`MS-126`–`133`）：Suricata `PROFILING`、`pySigma` 离线后端、YARA-X `yr` 与 Dev/Held-Out 盲测（`TRAIN-V01`～`V13` [13]）；
   - `PoC-04`（`MS-159`–`165`, `MS-187`）：v6 双 VM `Independent VM Isolation Boundary`、PG/MinIO 离线私有化与 v7 `TRAIN-V14` 灾备恢复演练（RPO/RTO 实测）；
   - **产品价值试训验证**：v3.0 8h 自动化 Soak Test 与首轮专业网络安全团队真实试用留存指标（`DESIGNED / UNVERIFIED`）。
6. **当前项目真实完成度如何？**  
   v2.0.0 基线已完成 `MS-013`（`ACCEPTED · TESTED · 1b6854d`：`electron@45.8.2`、主应用去 `'unsafe-eval'` CSP、全量审计 `0 Critical / 0 High / 2 Moderate`、`--omit=dev: 0`）；但其余已知 P0 缺陷（`MS-014`～`020`）尚未处理，v3–v7 业务扩展与全部 66 项验证 + 12 项产品指标仍为 `NOT EXECUTED`（`MS-014` 及后续旧路线图已战略冻结）。
7. **200 个微阶段是否具备工程可执行性？**  
   在静态规划、依赖完备性与验收门禁层面上已具备高度可执行性（`3,000/3,000` 字段、`435` 边无环、`5/5` 累计里程碑、`12/12` 不变量），且通过滚动规划与 `MS-018`/`MS-036` 内部分解降低了过早锁死与单步过载风险；后续仍受 v5/v6 Linux 容器环境准备（`RISK-F05`）与 4 项 PoC 实测结果约束。
8. **GCP 预算是否合理？**  
   在严格执行 `asia-east1` Tier 1、五道硬控制、隔离未核实 `HK$2,000+` 赠金与切分 v7 商业月费 OPEX 的前提下，`HK$1,000` 调试模型在理论精算上可行，但**在 `COST-V01`～`V08` 与真实账单导出前一律保持 `DESIGNED / UNVERIFIED` 成本模型属性**。
9. **Live Cyber Range 的安全边界是否足够明确？**  
   架构与权限模型已彻底闭合（含 `H-R2` 修复后的 `cp-audit-signer` / `cp-audit-writer` / `cp-checkpoint-writer` 严格三权分离与预发门禁先于公开放量），但全部 26 项安全测试尚未实跑，受 `MS-118` 绝对阻断。
10. **是否具备启动 v3.0.0 实施阶段的条件？（三维度统一状态）**  
    - **总门禁状态**：项目负责人已于 2026-12-28 正式批准 **`GATE-01-APPROVAL`**（接受 Codex 对 `e113b59` 的 `CONDITIONAL PASS`），正式关闭 `GATE-01` 架构规划审查，有条件解锁 **v3.0.0 本地工程实施（云端开销严格保持 `HK$0`，全 200 阶段维持单步 Hard Stop）**；
    - **微阶段交付状态**：`MS-001`～`004`（含 `ADR-007`）已正式签收接纳（`ACCEPTED · DOC-ONLY`）；**`MS-013` 已于 `2027-01-01` 正式签收封存（`ACCEPTED · TESTED · 1b6854d`，详见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)）**；**`MS-014` 不予授权启动，旧路线图其余未启动阶段（`MS-005`～`012`、`MS-014`～`200`）全部保持战略冻结（`FROZEN / HARD STOP`）**；
    - **技术能力成熟度**：`MS-013` 范围项（`electron@45.8.2`、`appProtocol.cjs` CSP、供应链高危清零）为 **`TESTED`（`1b6854d`）**；`MS-019`/`020`/`038`/`039`/`040` 与其余 v3～v7 全部技术架构及工程/产品验证仍严格处于 **`DESIGNED / UNVERIFIED (NOT EXECUTED)`**。

---

## 三、全项目未解决问题与优先级清单（`H-R2` 校准版）

| 优先级 | 编号 | 未解决问题 | 责任阶段 / 阻塞范围 | 关闭判据 |
| :---: | :--- | :--- | :--- | :--- |
| **`P0`** | `OPEN-01` | **`MS-013` 已封存（`ACCEPTED · TESTED · 1b6854d`）**：已升级 `electron@45.8.2`、`vitest@5.1.2`、`jsdom@31.3.0`（顶层 `vite@6.4.6` 锁定未变，移除两份嵌套 `vite@5.4.21`），`2027-01-01` 复扫旧锁 `15`（4C/4H/7M）→ 新锁 **`2`（0C/0H/2M，ESLint 工具链 `minimatch@11.0.21` 与 `@isaacs/nonrecursive-glob-match@1.1.9`）**，生产依赖 `0`，`electron/appProtocol.cjs:23` 已移除 `'unsafe-eval'`，并书面追认 `tests/unit/ms013.security.test.ts` 单次范围例外（4 安全 + 4 工具/仿真测试，`84.17% → 85.28%`）。**`OPEN-01` 整体保持 `OPEN`**：尚余 `MS-014`～`020`（含 `lanNodeBridge.cjs:43` & `lanNodePage.cjs:40` CSP/回归、`MS-020` 双 CSP 联合回归、4 项 P0 缺陷、1 运行时值环 + 6 类型环、11 单例与跨层状态耦合）；另登记非阻塞维护项（`ci.yml` 显式 `npm run audit`、固定 `tsx`、v4 Actions Node 20 弃用警告、`SECURITY.md` 中文细化及 TShark 帧协议识别断言范围） | `MS-014` ～ `MS-020`（当前战略冻结；`MS-019`/`020`/`038`/`039`/`040` 保持 `NOT EXECUTED`） | `MS-020` 实跑全绿、0 High/Crit 受影响包告警、`electron/` 0 `'unsafe-eval'`、真实浏览器 LAN 节点初始化回归全绿、0 运行时/静态环、0 状态串污染 |
| **`P0`** | `OPEN-02` | `SEC-V01` ～ `SEC-V26` 全部 26 项 Live Cyber Range 安全边界与 `PoC-01/02` 尚未在真实 GCP 实测 | `MS-117` ～ `MS-118`（**绝对阻塞 `MS-119`–`125`**） | 26/26 实机渗透、抓包、nft 计数与 `cp-checkpoint-writer`/`cp-reaper-sa` 负向拒绝全绿 |
| **`P0`** | `OPEN-03` | `CLOUD-V01` ～ `CLOUD-V18` 认证/CSRF/Socket 恢复重验/双命名库真实计费/Allowlist 脱敏尚未实测 | `MS-059` ～ `MS-080`（阻塞 v4 封板） | 18/18 集成与云端实测通过并归档账单 |
| **`P0`** | `OPEN-04` | `HK$2,000+` 赠金余额/有效期/适用 SKU 未核实；`COST-V01`～`V08` 五道真实止损机制未在沙箱实测 | `MS-078` 前 & `MS-116`（阻塞一切云部署） | 只读 Billing 核实快照 + `COST-V01`～`V08` 实测通过 |
| **`P1`** | `OPEN-05` | `TRAIN-V01` ～ `TRAIN-V13`（v6 检测工程 4 引擎、`pySigma` 后端、Dev/Held-Out 盲测与紫队关联）与 `TRAIN-V14`（v7 `MS-187` 托管库灾备还原演练）均未执行 | v6 封板 `MS-165`（`V01`～`V13`）；v7 预发 `MS-187`（`V14`） | v6 13/13 实测通过；v7 预发 `TRAIN-V14` 实测记录真实 RPO/RTO |
| **`P1`** | `OPEN-06` | v6.0 双 VM `Independent VM Isolation Boundary` 与加固内核下 Samba4/FRR/Suricata 兼容性未验证 | `MS-120`, `MS-159`～`165` | 实机兼容记录 + 双 VM 高对抗 PoC 实测通过 |
| **`P1`** | `OPEN-07` | 本机开发宿主未安装 `docker`/`containerlab`/`tshark`（`RISK-F05`） | 进入 v5 前（`MS-091`/`109`/`126`） | 配齐 WSL2/Docker 或 Linux CI Runner 实跑容器集成 |
| **`P1`** | `OPEN-08` | `AGPL-3.0-only` 商业双许可、商业代码签名证书采购与 WORM 匿名化法务审阅（`RISK-F06`/`RISK-E08`） | `MS-039`（证书）、`MS-164`（法务） | 项目负责人联合法务定案并在公开文档诚实披露 |
| **`P1`** | `OPEN-09` | 企业离线私有化 PostgreSQL + MinIO 适配器、CAS/ACID 与 Object-Lock 语义对齐及迁移恢复工程量（问题 G） | `MS-060` 预留接口 → `MS-163`（按滚动规划评估是否拆独立支线） | 通过全套 `IRepository`/CAS/WORM 契约回归与离线恢复演练 |
| **`P1`** | `OPEN-10` | v3.0 专业安全用户价值验证（8h 自动化 Soak Test + 首轮精英安全团队试用与复训率校准） | `MS-040`（v3 双重封板门禁） | 8h Soak Test 0 崩溃 + 首轮企业安全团队真实试用复盘报告 |
| **`P2`** | `OPEN-11` | Kata Containers / Firecracker（需 GCE N2/C3 嵌套虚拟化）与 Confidential VM 硬件证明维持远期候选 | v6/v7 之后按需评估 | 客户提出明确强隔离/硬件证明需求并获批专项预算 |

---

## 四、Codex 独立复核（基线 `e113b59`）后续整改台账（`R-01` ～ `R-06`）

遵照项目负责人 `GATE-01-APPROVAL` 正式授权令，将独立技术审查方（Codex）在 `e113b59` 复核中发现的 6 项跨文档/治理剩余问题正式登记入库并按责任阶段逐项闭合：

| 整改编号 | 级别 | 问题描述（Codex 独立实证） | 最迟闭合门禁 | 整改方案与落实落点 | 当前状态 |
| :---: | :---: | :--- | :---: | :--- | :---: |
| **`R-01`** | **P0** | `ROADMAP` `QA-DESKTOP-SEC` 在 `MS-013` 引入对 `MS-038`（`safeStorage`）与 `MS-039`（安装器）的隐性验收循环；且存在两处 `'unsafe-eval'` CSP（`electron/appProtocol.cjs:23` 与 `electron/lanNodeBridge.cjs:43`）未完整拆分归属 | **`MS-013` 开工前** | 已在 `ROADMAP v2.2`（`RM-CHG-16`）明确 `QA-DESKTOP-SEC` 分阶段适用：`MS-013` 验 `appProtocol.cjs:23` + 供应链、`MS-019` 验 `lanNodeBridge.cjs:43`、`MS-020` 联合回归两处、`MS-038` 验 `safeStorage`、`MS-039`/`040` 验安装器，未达子项标 `NOT EXECUTED` | **`CLOSED (DOC ERRATA · 2026-12-28)`** |
| **`R-02`** | **P1** | `ROADMAP` 统一 DoD 仍对全部文件套用 400 行红线（`package-lock.json` 7,357 行），且 `MS-022`/`031`/`033`/`036`/`039` 改 `package.json` 未列入 `package-lock.json`；另 `QA-DETECTION` 未标按阶段适用且 `npm audit` 14 项需校准为受影响包条目 | **`MS-013` 开工前** | 已在 `ROADMAP v2.2`（`0.1`/`0.2`/`RM-CHG-16`）、`BLUEPRINT`（`ERR-009`）、`GATE_01_REPOSITORY_AUDIT` 与本报告统一对齐 `AGENTS.md`（400 行仅限手写业务源码模块），为 5 阶段补列 `package-lock.json`，并完成 `QA-DETECTION` 分阶段适用与 `npm audit` 术语校准 | **`CLOSED (DOC ERRATA · 2026-12-28)`** |
| **`R-03`** | **P1** | `cp-blob-gc-sa` 存在跨文档冲突（`BLUEPRINT:140` 禁访审计库 vs `GATE_01_CLOUD_IDENTITY_SYNC.md:164` 允许只读核对审计引用）；且各文档/门禁身份验收名单口径不一（`BLUEPRINT` 10 SA+0-SA VM / `D-R2` 9 类 / `SEC-V22` 8 类 / `MS-110` 10 / `MS-117` 9） | **`MS-060` 之前**（不阻塞 v3） | 维持蓝图最小权限原则（`cp-blob-gc-sa` 零审计库访问，由授权服务提供引用核验且任一来源无法核查时 Fail-Closed 禁删），并统一显式列明各阶段具名身份覆盖子集 | **`OPEN`** |
| **`R-04`** | **P1** | `MS-078` 仍写 `HK$1,000` 阶段预算上限，未与蓝图最小云控制面分期上限 `HK$150` 对齐；`OPEN-04` 未区分上云前只读账单核查与部署后沙箱实际成本验证 | **`MS-078` 之前**（不阻塞 v3） | 修订 `MS-078` 为「全调试周期总上限 `HK$1,000` + 当前控制面阶段上限 `HK$150`」，并在 `OPEN-04` 明确拆分上云前只读核查与部署后实测成本验证 | **`OPEN`** |
| **`R-05`** | **P2** | 蓝图 1.3 节 10 行复合指标需拆分为独立可追踪项；8h Soak Test 需提前定义量化失败判据 | **`MS-040` 验收前** | 拆分为独立编号 `PROD-V01`～`PROD-V12`（含样本/口径/自动化证据/实测值/未达标处置/是否阻断发布），并为 8h Soak Test 锁定内存持续增长、句柄增长与定时器漂移失败判据 | **`OPEN`** |
| **`R-06`** | **P2** | `MS-185`/`186`/`187`/`192` 预发布独立操作授权与清理流程待细化；`MS-189` 官网放量下载闭环早于 `MS-195` 安装包验收 | **v7 实施前**（不阻塞 v3） | 补齐预发布环境独立操作授权与清理流程，并明确 `MS-189` 放量时提供的已验收基线安装包版本 | **`OPEN`** |

---

> [!IMPORTANT]
> **战略冻结边界声明（`2027-01-01` · `MS-013` 已封存，旧路线图继续冻结）**：
> `MS-013` 已登记为 **`ACCEPTED · TESTED · 1b6854d`**，脱敏验收索引与 SHA-256 清单见 [MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md](./MS_013_SIGNOFF_AND_EVIDENCE_INDEX.md)；`R-01` 与 `R-02` 已闭合，`R-03`～`R-06` 保留 `OPEN`。**`MS-014` 不予授权启动，旧路线图其余未启动微阶段保持严格冻结（Hard Stop）**；下一阶段仅在项目负责人另行授权后开展**真实多 OS、独立桌面、分布式协同及开源组件解耦战略**的架构评审，严禁擅自开展工程实施或创建任何云端资源（`HK$0`）。
