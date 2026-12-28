# Architecture Decision Records (`docs/architecture/ADR/` · 统一编号 `ADR-001` ～ `ADR-020`)

本目录为 NetSketch Arena 经 `GATE-01-H-R2` 统一后的**唯一权威架构决策记录库（零编号碰撞）**。每份正式决策均按 `GATE-01` 第十节标准强制包含全部 10 项字段：`Decision ID`、`原始方案`、`发现的问题`、`候选替代方案`、`技术对比`、`最终决定`、`决策依据`、`风险`、`验证状态`、`未来重新评估条件`。

> 历史过渡提示：`MS-002`/`MS-003` 早期形成的初版调研笔记留存于 [../../adr/README.md](../../adr/README.md)（含历史初稿 `docs/adr/ADR-001-monorepo-oop.md` → 已升级至本目录 `ADR-001`；`docs/adr/ADR-002-identity-auth.md` → 已升级至本目录 `ADR-002`）仅作历史留档；**自 `GATE-01-H-R2` 起，全仓统一以本目录 `ADR-001` ～ `ADR-020` 为唯一权威编号体系**。

## 一、已确立核心架构 ADR（`GATE-01` & `MS-004` 正式签收 · `ADR-001` ～ `ADR-007`）

| ADR 编号与文档 | Decision IDs | 覆盖主题 | 来源门禁 / 阶段 | 当前验证状态 |
| :--- | :--- | :--- | :---: | :---: |
| [ADR-001-monorepo-oop-boundaries.md](./ADR-001-monorepo-oop-boundaries.md) | `DEC-ARCH-01` | Monorepo 包治理、六范式务实 OOP、状态归属、Layer 0 `cloud-sync-kit`、`sketch-ui-kit` CSS 副作用与 `IDataPlaneDriver` 8+3 ISP | `GATE-01-B` / `H-R2` | `DESIGNED / UNVERIFIED` |
| [ADR-002-identity-auth-and-sync.md](./ADR-002-identity-auth-and-sync.md) | `DEC-CLD-03`～`09` | Web BFF CSRF/Session 轮换、Provider vs App Token (15m/14d RT Family)、Step-Up 三拆分、Schema Allowlist 脱敏、RFC 8785 JCS 与业务 Blob GC | `GATE-01-D-R2` | `DESIGNED / UNVERIFIED` |
| [ADR-003-live-cyber-range-isolation.md](./ADR-003-live-cyber-range-isolation.md) | `DEC-SEC-01`～`06` | Packer 黄金镜像、零 SA/零 NAT/零公网 IP、IPv4+IPv6 Metadata 纵深防护、控制面发起 mTLS、`Independent VM Isolation Boundary` 与 4 阶段 Kill Switch | `GATE-01-C-R3` | `DESIGNED / UNVERIFIED` |
| [ADR-004-audit-integrity-and-worm-ack.md](./ADR-004-audit-integrity-and-worm-ack.md) | `DEC-SEC-07`～`10` | `Control-Plane Attested Audit Record`（Receipt Integrity ≠ Event Authenticity）、12 步 GCS `412` 读回、**`cp-audit-signer` / `cp-audit-writer` / `cp-checkpoint-writer` 三权分离**与 WORM 孤儿账本 | `GATE-01-C-R3` / `H-R2` | `DESIGNED / UNVERIFIED` |
| [ADR-005-gcp-architecture-and-cost-governance.md](./ADR-005-gcp-architecture-and-cost-governance.md) | `DEC-CLD-01`/`02`/`07`, `DEC-COST-01`/`02` | `asia-east1` Tier 1 选型、Cloud Run 活跃 WS 计费与 20m 空闲断连、双命名 Firestore 计费、延迟 Memorystore Redis + `skipMiddlewares: false`、`HK$1,000` 基线与五道硬控 | `GATE-01-D-R2` + `G` | `DESIGNED / UNVERIFIED` |
| [ADR-006-detection-engineering-and-purple-stix.md](./ADR-006-detection-engineering-and-purple-stix.md) | `DEC-TRN-01`～`07` | 4 大检测引擎输入域分治（Suricata `PROFILING`/Zeek/Sigma/YARA-X `yr`）、`evalUnit`/良性基准/Dev-HeldOut 盲测、`UnifiedPurpleEventV1` + STIX 2.1 + 动态 HMAC Flag | `GATE-01-E` | `DESIGNED / UNVERIFIED` |
| [ADR-007-x509-jose.md](./ADR-007-x509-jose.md) | `DEC-CRYPTO-01` | 标准 X.509 v3 (`@peculiar/x509@3.1.0` + 精确 19 包审计，回退 `pkijs@4.0.1`，RFC 9525) 与 JWT/JOSE (`jose@6.3.1`，必需声明/有效期策略) 选型 | `MS-004`（正式签收） | `DESIGNED / UNVERIFIED`（正式工程集成待 `MS-031`/`033`） |

## 二、规划中的分阶段开源调研与专项 ADR（`ADR-008` ～ `ADR-020` · `PLANNED / NOT STARTED`）

| ADR 编号 | 对应微阶段 | 目标文件名 | 调研/决策主题 | 状态 |
| :---: | :---: | :--- | :--- | :---: |
| **`ADR-008`** | `MS-005` | `ADR-008-ui-terminal-stack.md` | 真终端 (`@xterm/xterm`)、手绘原语 (`roughjs`) 与 ECharts/TanStack 选型 | `PLANNED` |
| **`ADR-009`** | `MS-006` | `ADR-009-cloud-control-plane-stack.md` | NestJS 11 + Fastify + Socket.IO + Zod/Pino/OTel 实测兼容基线 | `PLANNED` |
| **`ADR-010`** | `MS-007` | `ADR-010-live-range-oss-stack.md` | Containerlab + FRR + Suricata 7 + Zeek + Samba4 AD + Packer 细节 | `PLANNED` |
| **`ADR-011`** | `MS-008` | `ADR-011-detection-toolchain.md` | Suricata `PROFILING`、`pySigma` 离线后端、`yr` 与 SARIF 工具链选型 | `PLANNED` |
| **`ADR-012`** | `MS-009` | `ADR-012-gcp-iac-budget-guardrails.md` | OpenTofu/Terraform 模块结构与 GCP 配额/清理代码落点 | `PLANNED` |
| **`ADR-013`** | `MS-010` | `ADR-013-desktop-packaging-signing.md` | `electron-builder` NSIS/DMG/`.deb`、权限中心与签名流水线 | `PLANNED` |
| **`ADR-014`** | `MS-011` | `ADR-014-official-website-stack.md` | Astro 5 + `@astrojs/starlight` + React Islands 官网工程基线 | `PLANNED` |
| **`ADR-015`** | `MS-049` | `ADR-015-sync-jcs-merge.md` | IndexedDB (`idb`)、RFC 8785 JCS 与大规模拓扑三向语义合并 | `PLANNED` |
| **`ADR-016`** | `MS-068` | `ADR-016-web-portal-yjs.md` | Cloud Web 门户分包与 Yjs CRDT 协同草图隔离边界 | `PLANNED` |
| **`ADR-017`** | `MS-088` | `ADR-017-dataplane-telemetry-contract.md` | 混合双模数据面与真机遥测/PTY 契约冻结 | `PLANNED` |
| **`ADR-018`** | `MS-143` | `ADR-018-mitre-stix-sync.md` | 官方 `attack-stix-data` 与 Navigator Layer `4.5` 自动同步规范 | `PLANNED` |
| **`ADR-019`** | `MS-151` | `ADR-019-config-importers.md` | `nft -j` / FRR / Suricata / K8s NetPol 反向解析与不支持告警子集 | `PLANNED` |
| **`ADR-020`** | `MS-159` | `ADR-020-dual-vm-keycloak-onprem.md` | v6.0 双 VM 独立隔离、Keycloak OIDC/SAML 与 PG/MinIO 私有化架构 | `PLANNED` |
