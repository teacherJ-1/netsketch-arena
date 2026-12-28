# Architecture Decision Records (`docs/architecture/ADR/`)

本目录为 NetSketch Arena 经 `GATE-01` 独立架构复核后确立的**唯一权威架构决策记录库**。每份核心决策均按 `GATE-01` 第十节标准强制包含全部 10 项字段：`Decision ID`、`原始方案`、`发现的问题`、`候选替代方案`、`技术对比`、`最终决定`、`决策依据`、`风险`、`验证状态`、`未来重新评估条件`。

> 历史过渡提示：`MS-002`/`MS-003` 早期形成的初版调研笔记仍留存于 [../../adr/README.md](../../adr/README.md) 作为历史轨迹留档；**自 `GATE-01-H` 起，所有权威技术决策一律以本目录为唯一事实来源**。

## 一、已确立核心 ADR 索引（`GATE-01` 架构复核沉淀）

| ADR 文档 | Decision IDs | 覆盖主题 | 来源门禁 | 当前验证状态 |
| :--- | :--- | :--- | :---: | :---: |
| [ADR-001-monorepo-oop-boundaries.md](./ADR-001-monorepo-oop-boundaries.md) | `DEC-ARCH-01` | Monorepo 包治理、六范式务实 OOP、七大包边界、Layer 0 `cloud-sync-kit`、`sketch-ui-kit` CSS 副作用与 `IDataPlaneDriver` 8+3 ISP | `GATE-01-B` | `DESIGNED / UNVERIFIED` |
| [ADR-002-identity-auth-and-sync.md](./ADR-002-identity-auth-and-sync.md) | `DEC-CLD-03`～`09` | Web BFF CSRF/Session 轮换、Provider vs App Token (15m/14d RT Family)、Step-Up 三拆分、Schema Allowlist 脱敏、RFC 8785 JCS 与业务 Blob GC | `GATE-01-D-R2` | `DESIGNED / UNVERIFIED` |
| [ADR-003-live-cyber-range-isolation.md](./ADR-003-live-cyber-range-isolation.md) | `DEC-SEC-01`～`06` | Packer 黄金镜像、零 SA/零 NAT/零公网 IP、IPv4+IPv6 Metadata 纵深防护、控制面发起 mTLS、`Independent VM Isolation Boundary`（v5 单 VM vs v6 双 VM）与 4 阶段 Kill Switch | `GATE-01-C-R3` | `DESIGNED / UNVERIFIED` |
| [ADR-004-audit-integrity-and-worm-ack.md](./ADR-004-audit-integrity-and-worm-ack.md) | `DEC-SEC-07`～`10` | `Control-Plane Attested Audit Record`（Receipt Integrity ≠ Event Authenticity）、12 步 GCS `412` 读回校验、`netsketch-audit-db` 6 不变量 CAS、KMS 轮换与 WORM 孤儿账本 | `GATE-01-C-R3` | `DESIGNED / UNVERIFIED` |
| [ADR-005-gcp-architecture-and-cost-governance.md](./ADR-005-gcp-architecture-and-cost-governance.md) | `DEC-CLD-01`/`02`/`07`, `DEC-COST-01`/`02` | `asia-east1` Tier 1 选型、Cloud Run 活跃 WS 计费与 20m 空闲断连、双命名 Firestore 计费、延迟 Memorystore Redis + `skipMiddlewares: false`、`HK$1,000` 基线与五道硬控 | `GATE-01-D-R2` + `G` | `DESIGNED / UNVERIFIED` |
| [ADR-006-detection-engineering-and-purple-stix.md](./ADR-006-detection-engineering-and-purple-stix.md) | `DEC-TRN-01`～`07` | 4 大检测引擎输入域分治（Suricata `PROFILING`/Zeek/Sigma/YARA-X `yr`）、`evalUnit`/良性基准/Dev-HeldOut 盲测、`UnifiedPurpleEventV1` + STIX 2.1 + 动态 HMAC Flag | `GATE-01-E` | `DESIGNED / UNVERIFIED` |

## 二、后续按微阶段渐进补齐的专项 ADR（`PLANNED / NOT STARTED`）
- `MS-004`～`MS-011`：`ADR-003-x509-jose` ～ `ADR-010-official-website`（注：落地时按本目录延续编号或归入对应域子编号，避免编号碰撞并在本表登记）。
- `MS-049`/`068`/`088`/`143`/`151`/`159`：同步、Web 门户、数据面遥测、STIX、导入器与企业双 VM/Keycloak 实测补充记录。
