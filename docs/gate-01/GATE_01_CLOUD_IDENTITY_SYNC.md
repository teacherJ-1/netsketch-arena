# GATE-01-D（R2 修订版）：NetSketch Arena 云端架构、身份认证与数据同步复核报告
# GATE-01-D-R2: Cloud Architecture, Identity, Auth Security & Local-Cloud Sync Closure

- **审查门禁（Gate）**: `GATE-01-D-R2` — 云端架构、身份认证与数据同步修订闭合（Engineering Charter 修订阶段）
- **修订版本（Revision）**: `R2`（在 `GATE-01-D` 初版基础上逐项闭环独立架构审查提出的 **`D-R2-01` ～ `D-R2-11`** 与 **`CLOUD-V13` ～ `CLOUD-V18`**，保留原始决策演变记录）
- **前置依据（Upstream Evidence）**: [GATE_01_REPOSITORY_AUDIT.md](./GATE_01_REPOSITORY_AUDIT.md) · [GATE_01_ARCHITECTURE_REVIEW.md](./GATE_01_ARCHITECTURE_REVIEW.md) · [GATE_01_CYBER_RANGE_SECURITY.md](./GATE_01_CYBER_RANGE_SECURITY.md)（`R3`）· [ADR-002](../adr/ADR-002-identity-auth.md)
- **日期（Date）**: 2026-12-27
- **成熟度分级契约（Strict Maturity Ladder · 严禁混用）**:
  - `DESIGNED` ｜ `IMPLEMENTED` ｜ `TESTED` ｜ `POC-VERIFIED` ｜ `PRODUCTION-VERIFIED` ｜ `UNVERIFIED` / `NOT EXECUTED`。
  - **本轮真实状态声明**：当前仓库云端控制面、认证与云端同步业务代码均为 **0 行（`PLANNED`）**；本报告全部设计、决策与 `CLOUD-V01`～`CLOUD-V18` 均处于 **`DESIGNED / UNVERIFIED`（`NOT EXECUTED`）**。本轮未修改任何业务源码、未部署任何 GCP 资源、未启动 OAuth/云同步/多用户靶场开发。
  - **Charter 冻结约束**：即使 `GATE-01-D-R2` 审核通过，**也不得据此直接冻结 Engineering Charter 或启动云端部署**，须待 `GATE-01-E/F/G/H` 全门禁交叉冲突核查与总成本治理完成后统一裁决。
- **外部官方技术依据（Authoritative Official References）**:
  - Google Cloud Firestore 定价与多命名数据库官方文档（明确每个项目仅第 1 个 `(default)` 数据库享有 Free Tier，**所有非默认命名数据库不享有 Free Tier，从第 1 笔操作起按量计费**；支持数据库级 IAM Condition）
  - Google Cloud Run WebSockets、计费与 `max-instances` 官方文档（明确打开的 WebSocket 连接使实例保持活跃并持续分配/计费 CPU；`--max-instances` 在滚动发版或流量突刺时可能短暂越界；Direct VPC Egress `--vpc-egress=private-ranges-only` 仅私网段走 VPC，`all-traffic` 访问公网需 Cloud NAT）
  - Google Cloud Memorystore for Redis（1 GB Basic Tier 约 `$0.049/hr` ≈ `$35.77/mo` 24×7 计费，无 HA）、Artifact Registry（0.5 GiB 免费，超出 `$0.10/GiB-月` + Cleanup Policies）、Identity Platform / Firebase Auth（消费 50,000 MAU 免费；企业 SAML/OIDC 50 MAU 免费，超出 `$0.015/MAU`）官方文档
  - Socket.IO 官方文档（`@socket.io/redis-streams-adapter` 支持跨实例 Connection State Recovery，但官方提醒恢复并非总能成功；且须设置 **`skipMiddlewares: false`** 防止断线期间被封禁用户绕过鉴权恢复进房）
  - RFC 8252（OAuth 2.0 for Native Apps）、RFC 7636（PKCE）、RFC 8785（JCS: JSON Canonicalization Scheme）、IETF `draft-ietf-oauth-browser-based-apps`（§ 6.1 BFF）

---

## 零、`GATE-01-D` → `GATE-01-D-R2` 修订变更台账（`D-R2-01` ～ `D-R2-11`）

| 修订编号 | 级别 | 初版存在的问题或事实误差 | `R2` 修订闭合内容 | 对应验证项 | 状态 |
| :---: | :-: | :--- | :--- | :---: | :---: |
| **`D-R2-01`** | **P0** | 误将两个命名 Firestore 库（`netsketch-app-db`、`netsketch-audit-db`）均按享受免费层估算 | 依据官方文档修正：**非默认命名数据库无 Free Tier，从第 1 笔操作起按量计费**；在 `DEC-CLD-07` 明确列出双命名库（推荐，安全边界优先、两库全按量预算）vs `(default)` + 命名审计库备选方案，并将审计库写入频率、保留与索引预算移交 `GATE-01-G` | `CLOUD-V15` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-02`** | **P0** | 笼统描述 Cloud Run“空闲缩容至 0 时 `$0`”，未区分 WebSocket 长连接持续活跃计费与 `--max-instances=1` 瞬时越界 | 拆清 4 种 Cloud Run 计费状态（无连接缩零 / WS 活跃持续计 CPU+内存 / 断开尾流与 `min-instances` / `--max-instances=1` 仅作成本护栏而非绝对单实例安全保证）；移交“单场双人 60m WS 会话实算成本”至 `GATE-01-G` | `CLOUD-V02` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-03`** | **P0** | ① Direct VPC `private-ranges-only` 公网/私网/GCP API 路径描述过于笼统；② 易将 Redis Streams Adapter 误读为业务级持久化交付保证 | ① 将网络可达性拆清为 4 条独立路径并升级 `CLOUD-V01`（含 DNS/TLS/路由/GCE 防火墙证据）；② 严格划分三层状态边界（Firestore 权威持久源 / Redis Streams 跨实例转发与有限恢复 / 客户端 `RESYNC` 兜底），绝不宣称 Adapter 提供业务级持久化 At-Least-Once | `CLOUD-V01`, `CLOUD-V03` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-04`** | **P1** | Web BFF 仅写 `HttpOnly; Secure; SameSite=Lax`，缺少完整 CSRF、CORS、Session Fixation 与旧 Cookie 立即失效规格 | 补全非安全方法 CSRF 校验（Origin/Referer + 服务端绑定 CSRF Token）、严格 CORS 源白名单、登入/提权/Step-Up 强制轮换 Session ID 防 Session Fixation 与服务端立即删会话使旧 Cookie 失效 | `CLOUD-V05`, `CLOUD-V14` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-05`** | **P1** | 未明确区分 Google 签发的 Provider Token 与 NetSketch 签发的应用会话令牌，也未声明 `safeStorage` 的设备可信边界 | 明确区分 **Google Provider Token** 与 **NetSketch Application Session Token**（15m Access / 14d Refresh Family 轮换与 Reuse Detection 明确归属 NetSketch 服务端维护）；明示 `safeStorage` 仅保磁盘静态加密，不等于设备可信 | `CLOUD-V06` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-06`** | **P1** | 将 Google 账号 2SV 直接类比为 NetSketch MFA，且 `auth_time ≤ 15m` 表述不够严谨 | 拆分为 **Authentication Freshness**（精确表达 $now - auth\_time \le 900\text{ seconds}$）、**Authentication Assurance** 与显式 **Application Step-Up** 重认证流程（绝不凭缺失或未重验证的旧 `auth_time` 放行高危操作） | `CLOUD-V07` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-07`** | **P1** | 未处理 Socket.IO Connection State Recovery 默认跳过中间件导致已封禁用户借 `socket.recovered === true` 绕过重验的风险 | 强制设置 **`skipMiddlewares: false`**、有限恢复窗口（≤120s），每次恢复（含 `socket.recovered === true`）强制复验会话、`tokenVersion`、组织关系、角色与房间授权；封禁时主动调用 `io.to(socketId).disconnect(true)` | `CLOUD-V13` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-08`** | **P1** | 业务桶先写 GCS Blob 后 Firestore CAS 失败会累积未治理的孤儿对象 | 新增业务桶 Blob 三态生命周期（`STAGED → COMMITTED | ORPHAN_CANDIDATE`）、24h 安全宽限期、删除前全量引用检查（版本 DAG/快照/回滚/审计引用缺一不可）与幂等清理审计（与 WORM 审计桶严格隔离） | `CLOUD-V16` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-09`** | **P1** | `SyncRedactionPipeline` 偏向黑名单剥离且未规定 `canonicalDigestSha256` 规范化标准 | 升级为 **Schema-Based Allowlist**（未知字段默认不上传，直接对最终序列化 Payload 测试）；`canonicalDigestSha256` 统一采用国际标准 **RFC 8785（JCS）** 并随摘要记录 `canonicalizationVersion`；补充 `ScenarioMigrationService` 失败回滚与兼容矩阵 | `CLOUD-V11`, `CLOUD-V17` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-10`** | **P1** | 房间状态仅定义 `roomSeq`，未区分事务操作/持久化事件/瞬态广播，存在 Firestore 单文档热点竞争风险 | 划分三类写入分级（瞬态广播 0 写入 / 聚合批次写入 / 权威单文档 CAS 事务）+ 房间写串行化队列与子集合事件分片；在 `CLOUD-V02`/`V04`/`V18` 增加并发规模、事务重试率、写入量与延迟指标 | `CLOUD-V02`, `CLOUD-V04`, `CLOUD-V18` | `DESIGNED` / `UNVERIFIED` |
| **`D-R2-11`** | **P1** | 仅写“承接 R3 八身份分离”，未在本文内嵌完整机器服务身份权限矩阵 | 在第六节完整内嵌 **9 大服务与人类身份权限矩阵**（含新增业务桶孤儿清理专用 `cp-blob-gc-sa`，与 WORM 审计桶零交集），逐项映射数据库/KMS/GCS/GCE 与禁止权限 | `CLOUD-V07`, `CLOUD-V16` | `DESIGNED` / `UNVERIFIED` |

---

## 一、Google Cloud 八大组件客观复核与真实计费/网络边界（`D-R2-01` ～ `D-R2-03`）

| GCP 组件 | 实际职责 | 部署与通信 | 可用性与扩展性 | 真实成本模型（官方口径，零虚假“免费”） | 安全边界与资源清理 | 评估与替代方案 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Cloud Run** | 托管 NestJS 权威控制面（REST + Socket.IO WSS + Direct VPC Egress）与同源 Cloud Web 入口 | `--timeout=3600`、`--session-affinity`、`--vpc-egress=private-ranges-only`（详见 1.1 四路径拆分） | 单请求/WS 硬上限 **60m**；**`--max-instances=1` 在滚动发版或流量突刺时可能短暂越界，绝非绝对单实例保证** | **分四态精确计费（`D-R2-02`）**：① 0 HTTP 且 0 WS 时缩容至 0（`$0`）；② **存在打开的 WS 连接期间实例保持活跃、持续分配并按 vCPU-s + GiB-s 计费**；③ 断连尾流或 `min-instances>0` 持续计费；④ 单场双人 60m WS 实算归入 `GATE-01-G` | 独立服务身份隔离（见第六节）；旧 Revision 自动清理 | ✅ **保留主选**（替代：GKE 固定集群成本过高；裸 GCE 缺托管扩缩与 TLS） |
| **2. Compute Engine (GCE)** | 数据面短命单租户靶场 VM（v5.0 单场单 VM；v6.0 互不信任双队优先双 VM `Independent VM Isolation Boundary`） | 离线 Packer Golden Image 按需拉起 Shielded Spot/Standard VM；仅接 Direct VPC `ens4:9443` 入站，0 主动出向 | Spot 存在抢占风险（声明式基线恢复耗时 `UNVERIFIED`）；按场次独立扩展 | 按秒计费（含 Boot Disk 与镜像存储费，由 `GATE-01-G` 精算） | `--no-service-account --no-scopes`、0 公网/NAT/PGA、`autoDelete=true` + 四阶段 Kill Switch + `cp-reaper-sa` | ✅ **保留主选**（遵循 `GATE-01-C-R3`） |
| **3. Cloud Storage (GCS)** | 双桶职责分离：① **业务对象桶**（加密沙盘 Blob、短命 `.pcapng`）；② **WORM 审计桶**（Bucket Lock 保留期内防删改） | 控制面私有读写，业务附件经短命 V4 Signed URL（≤5m）下载；Range VM 0 访问 | 区域高可用，近无限扩展 | 按 GB 存储 + 操作费计费 | 业务桶采用 `STAGED/COMMITTED/ORPHAN_CANDIDATE` 治理（`D-R2-08`）+ `.pcapng` 生命周期自动过期；审计桶仅 `cp-audit-writer` 具 `create+get`（0 `delete`/`update`） | ✅ **保留主选**（替代：存 Firestore 违背 1 MiB 文档上限且贵） |
| **4. Firestore** | **双命名数据库硬隔离（`D-R2-01`）**：① `netsketch-app-db`（用户/RBAC/沙盘版本头/房间权威状态/Blob 索引）；② `netsketch-audit-db`（Remote Checkpoint） | Native Mode；经官方数据库级 IAM Condition 严格按库路径隔离 | 托管高可用，ACID 事务（单文档写吞吐受限，须防热点竞争） | ⚠️ **官方定价纠偏**：**每个项目仅第 1 个 `(default)` 数据库有 Free Tier；所有非默认命名数据库无 Free Tier，从第 1 笔读写/存储/索引操作即按量计费！** 详细单价、索引与 Checkpoint 写入预算移交 `GATE-01-G` | `netsketch-audit-db` 仅 `cp-checkpoint-writer` 可写；业务库与审计库 TTL 清理过期临时记录 | ✅ **保留双库安全边界（`DEC-CLD-07`）**，绝不为蹭免费层合并；备选 Cloud SQL 24×7 固定实例费过高 |
| **5. Redis（Memorystore）** | 多实例生产期跨 Cloud Run 的 Socket.IO 转发与有限连接恢复（`@socket.io/redis-streams-adapter`）、分布式限流与吊销热缓存 | 私有 VPC 内网，Cloud Run 经 Direct VPC Egress 连接 | Basic 1 GB **无 HA**；Standard Tier 才有高可用副本 | 最小 1 GB Basic Tier 约 **`$0.049/hr` ≈ `$35.77/月` 24×7 计费**（空转也扣费） | VPC 私有访问 + AUTH + TLS；不暴露公网 | ⚠️ **`DEC-CLD-01`**：早期调试期不常驻 Memorystore；多实例生产扩容期按需接入，且**绝不替代 Firestore 权威状态** |
| **6. Cloud NAT** | 原规划用于私有子网出网 | 经 `GATE-01-C-R3` 与本节 1.1 核实：靶场离线预烘零出网 + Cloud Run `private-ranges-only` 公网不经 VPC | 托管网关，但多余出口面增加风险 | 网关时费 + 外部 IP `$0.005/hr` + `$0.045/GiB` 数据处理费 | 移除后消除非必要公网出口 | ❌ **`DEC-CLD-02`：v4.0–v5.0 彻底移除 Cloud NAT**（仅 v6.0+ 固定出口 IP 白名单诉求再评估） |
| **7. Artifact Registry** | 托管控制面容器与经 Digest/Trivy/Cosign 验签的靶场基础镜像 | CI 推送，Cloud Run 与离线 Packer 构建机拉取 | 区域高可用 | 0.5 GiB 免费，超出 `$0.10/GiB-月` | 强制配置 **Cleanup Policies**（先 `--dry-run` 校验，保留最新 N 个签名版本，清 >14 天旧层） | ✅ **保留主选** |
| **8. Identity Platform / Firebase Auth** | 消费级 Google / 邮件身份提供方 + 云端 OIDC/SAML 企业联邦（v6.0 私有化 Keycloak 并存） | Web 走 GIS + BFF Pattern A；桌面走 RFC 8252 Loopback PKCE | Google 托管高可用 | 消费 50,000 MAU 免费；企业 SAML/OIDC 50 MAU 免费，超出 `$0.015/MAU` | 服务端验签，且严格区分 Google Provider Token 与 NetSketch 应用会话令牌 | ✅ **保留主选** |

### 1.1 Direct VPC Egress（`private-ranges-only`）四条独立网络路径拆分（`D-R2-03`）
严禁笼统宣称“配置 `private-ranges-only` 后一切自动可达”，必须逐条独立设计与验证：
1. **路径 A（公网 OAuth / Google JWKS 出向）**：发往公网 `accounts.google.com` / `www.googleapis.com/oauth2/v3/certs` 的流量**不经过 VPC**，走 Cloud Run 默认公网 DNS 解析与 HTTPS 出口（若未来改为 `--vpc-egress=all-traffic` 且需访问公网，则**必须配置 Cloud NAT**）；
2. **路径 B（私有 VPC 内部 Range Agent 连接）**：发往 RFC 1918 私网段（Range VM `ens4:9443` 或未来 Memorystore）的流量经 Direct VPC Egress 子网（如 `10.240.0.0/24`）进入 VPC，受 Range VM 入站防火墙源 CIDR 过滤；
3. **路径 C（Cloud Run → GCP APIs：`firestore`/`storage`/`cloudkms`/`compute`）**：`private-ranges-only` 下默认走 Cloud Run 标准路由访问 Google APIs 公共 VIP；若未来为企业合规启用私有 Google 访问（`private.googleapis.com` / `restricted.googleapis.com`），则必须显式配置私有 DNS 区域、自定义路由与对应子网 PGA，不可默认假定自动生效；
4. **路径 D（VPC 防火墙与日志硬限制）**：承接 `GATE-01-C-R3`，Direct VPC Egress **不支持**入站防火墙匹配 Cloud Run 网络标签/服务身份/Resource Manager Tags，且**不支持** Direct VPC 侧 VPC Firewall Rules Logging（仅 GCE 侧支持防火墙日志）。

---

## 二、Cloud Run 实时状态一致性、三层交付边界与 Firestore 防热点设计（`D-R2-03` + `D-R2-07` + `D-R2-10`）

### 2.1 三层职责清晰分离（杜绝将 Redis Streams Adapter 夸大为持久化业务保证）
1. **第 1 层 · Firestore（`netsketch-app-db`）— 唯一权威持久状态源**：持久化房间权威状态、单调 `roomSeq`、`clientOpId` 幂等记录与定期脱敏快照。即使 Cloud Run 全部重启或 `--max-instances=1` 瞬时越界拉起第 2 实例，权威正确性 100% 由 Firestore 原子事务兜底。
2. **第 2 层 · `@socket.io/redis-streams-adapter`（多实例生产期）— 跨实例转发与有限断线恢复**：仅负责跨 Cloud Run 实例广播与有界窗口内的连接状态恢复；**依据 Socket.IO 官方警告，Connection State Recovery 并非总能成功，绝不构成业务级持久化 At-Least-Once 交付保证**。
3. **第 3 层 · 客户端 `RESYNC(roomId, lastSeenSeq)` — 强制状态对齐兜底**：客户端检测 `incoming.seq > lastSeenSeq + 1` 或恢复失败时，向服务端拉取缺失增量（≤200 条）或最新按角色脱敏权威快照强制对齐。

### 2.2 Socket.IO 恢复期强制重鉴权红线（`D-R2-07`）
- 强制显式配置 `connectionStateRecovery: { maxDisconnectionDuration: 120_000, skipMiddlewares: false }`；
- **绝不因 `socket.recovered === true` 跳过鉴权或沿用旧 `socket.data` 权限！** 每次重连恢复必经鉴权中间件重新校验：① 服务端会话未被撤销；② `tokenVersion` 未递增；③ 用户仍属于目标 `orgId`；④ 角色与阵营未降级；⑤ 仍有权留驻恢复的每个房间；
- 发生封禁、踢人或组织移除时，服务端除撤销会话外，立即广播指令调用 `io.to(activeSocketIds).disconnect(true)` 实时踢出在线连接。

### 2.3 Firestore 房间写入三级分类与防热点竞争设计（`D-R2-10`）
为防止高频动作打爆 Firestore 单文档写入上限（单文档持续写竞争与事务重试风暴），所有房间事件按三类严格分治：

| 写入层级 | 涵盖事件类型 | 持久化策略 | 热点与成本控制机制 |
| :---: | :--- | :--- | :--- |
| **Tier A · 纯瞬态广播** | 60 FPS 数据包飞行插值帧、画布光标移动、正在输入状态、实时终端按键回显 | **0 Firestore 写入**（仅经 WS / Redis Streams 内存转发） | 彻底剥离高频 UI 噪音，零数据库费用与零锁竞争 |
| **Tier B · 聚合批次写入** | 抓包摘要表、流量统计指标、周期 DVR 帧 | 按时间窗（如 5–10 秒）或条数阈值聚合为单条批次写入独立事件子集合 `rooms/{id}/events/{batchId}` | 避免更新房间根文档，消除单文档热点 |
| **Tier C · 权威单文档 CAS 事务** | 阶段切换（`prep→live→ended`）、Flag 捕获裁决、成员加入/踢出、防守规则权威提交、`clientOpId` 幂等判定、Kill Switch 跃迁 | 单次 Firestore 事务校验 `clientOpId` 并递增 `roomSeq` | 控制面侧按 `roomId` 做轻量写队列串行化 + 严格限流，目标将单房间根文档事务写维持在低频安全区间，并在 `CLOUD-V18` 实测事务重试率、写量与 P95 延迟 |

---

## 三、用户身份认证与会话安全深度规格（`D-R2-04` + `D-R2-05` + `D-R2-06`）

### 3.1 严格区分 Google Provider Token 与 NetSketch Application Session Token（`D-R2-05`）

| 令牌类别 | 签发方与维护方 | 真实生命周期与存储边界 | 严禁混淆的误区 |
| :--- | :--- | :--- | :--- |
| **Google Provider Token**（Google ID Token / OAuth Token） | **Google OAuth 2.0 / OIDC / Identity Platform** | 仅用于在登录或显式 Step-Up 时刻向 NetSketch 控制面证明 Google 账号身份；其有效期、签发与吊销完全受 Google 侧政策约束；桌面端仅在主进程完成首次交换后即交由控制面换发应用令牌，**不依赖 Google Refresh Token 承担应用内 RBAC 轮换逻辑** | 绝不把应用侧的 14 天轮换与 Reuse Detection 规则错误描述为 Google Refresh Token 的行为 |
| **NetSketch Application Session Token** | **NetSketch 控制面（`AuthModule`）自主签发并在 `netsketch-app-db` 维护状态** | **Web 端**：服务端不透明 Session ID 写入 `HttpOnly; Secure; SameSite=Lax`（纯同源 API 可 `Strict`）Cookie（滑动 24h、空闲 4h、绝对 7d），浏览器 JS 零接触 Token；<br/>**Electron 端**：15 分钟短期 Access Token（主进程内存）+ **14 天应用级 Refresh Token Family**（主进程经 `safeStorage` 加密存盘，每次刷新强制轮换，若旧令牌被重放立即吊销整个 Family 并强制重登） | 明确声明 **Electron `safeStorage` 仅提供本机磁盘静态加密保护，不等于本机设备可信，也无法阻止同 OS 用户权限下的本机恶意软件在会话活跃期滥用应用接口** |

### 3.2 Web BFF 完整 CSRF、CORS 与 Session Fixation 防护规格（`D-R2-04`）
`HttpOnly; Secure; SameSite=Lax` 仅为基础 Cookie 属性，**绝不是完整 CSRF 防线**。针对 `/api/v1/auth/session`、沙盘上传/删除、组织管理、Kill Switch 等全部有状态接口，强制实施 5 层协同防护（由 `CLOUD-V14` 负向验真）：
1. **CSRF Token 强校验**：所有非安全方法（`POST`/`PUT`/`PATCH`/`DELETE`）必须携带服务端会话绑定的高熵加密 CSRF Token（经自定义请求头 `X-NetSketch-CSRF` 传入，服务端用 `timingSafeEqual` 比对），并拦截缺失或失配请求返 `403 CSRF_TOKEN_INVALID`；
2. **Origin / Referer 严格校验**：校验 `Origin` 头（若同源请求省略 `Origin` 则降级核验 `Referer`）必须精确匹配受控允许源列表；
3. **严格 CORS 策略**：仅允许显式登记的同源/官方受控 Web 域，**全局禁止 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Credentials: true` 共存**；
4. **防 Session Fixation（会话固定）**：在**登录成功、Step-Up 重认证成功、角色提权或会话轮换**时，服务端必须原子签发全新高熵 Session ID 并立即作废旧 Session ID（绝不复用登录前或低权限期的 Session ID）；
5. **登出与撤销即刻失效**：登出/撤销立即删除服务端会话记录并递增 `tokenVersion`，旧 Cookie 即使被攻击者截获重放也立刻返回 `401`；前端同步调用 `google.accounts.id.disableAutoSelect()` 防 One Tap 重登循环。

### 3.3 MFA 与 Step-Up 三概念解耦与精确新鲜度判据（`D-R2-06`）
**明确纠正**：Google 账号侧可能开启的 2SV/Passkeys **不能直接等同于 NetSketch 对高危操作的 MFA 保证**（用户可能正复用多日前已登录的 Google 浏览器会话而未重新完成二次验证，且消费级 Google OIDC 不保证向第三方暴露 `amr` 二次认证方法）。因此强制拆分为三个可验证维度：
1. **Authentication Freshness（认证新鲜度）**：对高危操作强制执行精确时间差校验：
   $$now - auth\_time \le 900\text{ seconds}$$
   其中 `auth_time` 必须来自**最近一次经过 NetSketch 服务端显式核验的交互重认证事件**（缺失 `auth_time` 或来自静默刷新令牌一律拒收！）；
2. **Authentication Assurance（认证强度）**：按操作风险等级定义最低认证强度（`AAL1` 常规训练 vs `AAL2` 组织管理/Kill Switch/审计导出/策略切换）；当外部 IdP 未提供可信强认证断言（如消费级 Google 账号）时，对 `org_admin` 及高危权限启用 **NetSketch 应用原生 TOTP / WebAuthn（Passkey）二步验证** 作为确凿 `AAL2` 依据；
3. **Application Step-Up（应用层显式重认证）**：触发高危动作时，若不满足 Freshness 或 Assurance，服务端返回 `403 STEP_UP_REQUIRED`，引导用户完成显式交互重认证（IdP `prompt=login` + `max_age=900` 及/或 NetSketch 原生 TOTP/Passkey 挑战），签发**绑定单次高危操作作用域的短命 Step-Up 凭证（≤5 分钟）**并轮换 Session ID！

---

## 四、本地与云端双轨同步、业务桶孤儿治理与 Allowlist 脱敏（`D-R2-08` + `D-R2-09`）

### 4.1 Layer 0 零依赖包解耦（`DEC-CLD-06`）与四大核心服务
- **`@netsketch/cloud-sync-kit` 零直接依赖 `@netsketch/auth-kit`**：内部定义极简无依赖端口 `ISyncAuthorizationPolicy`，由宿主注入 `SyncPolicyGuard` 适配器，本地离线历史（Electron 原子落盘 / Web IndexedDB）永久开放；
- **四大服务保持精炼分工**：`ScenarioVersioningService`（不可变版本 DAG + 非破坏性前向回滚）、`ScenarioSemanticDiffEngine`（实体 ID 级 6 类语义冲突纯函数核）、`ScenarioConflictResolver`（`base/local/remote` 真三向合并 + 4 种无损策略）、`ScenarioMigrationService`（Zod 双向校验 + 迁移前自动快照备份与失败原子回滚 + 跨版本兼容矩阵：旧客户端遇云端更高 `schemaVersion` fail-closed 拒写返 `SCHEMA_VERSION_UNSUPPORTED`，绝不静默裁切新版字段）。

### 4.2 业务桶 GCS 孤儿 Blob 三态生命周期与安全清理协议（`D-R2-08`）
> **严格区分**：本机制仅适用于**可变业务对象桶（Scenario Blobs）**，绝不触碰受 Bucket Lock 保护的 WORM 审计桶（审计孤儿归 `GATE-01-C-R3` `R3-07` 管理）。

1. **三态转换（`STAGED → COMMITTED | ORPHAN_CANDIDATE`）**：
   - **`STAGED`**：控制面先在 `netsketch-app-db` 的 `blob_ledger/{blobDigest}` 登记 `STAGED` 记录（含 `createdAt`, `orgId`, `uploaderId`, `objectPath`），再以 `ifGenerationMatch=0` 上传不可变内容寻址 Blob 至 GCS 业务桶；
   - **`COMMITTED`**：推进 `headRevisionId` 与写入 `revisions/{revId}` 的**同一 Firestore CAS 事务内**，原子将 `blob_ledger/{blobDigest}` 置为 `COMMITTED` 并登记 `referencedBy` 引用集合；
   - **`ORPHAN_CANDIDATE`**：若 Firestore CAS 因并发冲突返回 `409` 或客户端断连导致 Blob 滞留 `STAGED`，超过保守安全宽限期（如 **24 小时**）后由专用清理服务 **`cp-blob-gc-sa`** 标记为 `ORPHAN_CANDIDATE`。
2. **删除前全量引用硬检查（严禁仅凭对象较旧或当前头指针未引用即删除！）**：
   - 执行对象删除前，必须跨全部 5 类引用源确认 **0 引用**：① 当前活跃 `headRevisionId`；② 全部历史 `revisions/*` 版本 DAG；③ 房间/演练快照表；④ 回滚历史记录；⑤ 任何审计引用的快照索引；
   - 仅当 5 项全为 0 引用且超宽限期，由 **`cp-blob-gc-sa`** 执行幂等删除（`404` 判成功）并写入结构化清理审计日志。

### 4.3 基于 Schema Allowlist 的 `SyncRedactionPipeline` 与 RFC 8785 摘要规范（`D-R2-09`）
- **彻底废除黑名单脱敏，强制采用 Schema-Based Allowlist**：
  - 定义严格白名单 DTO `SyncableScenarioPayloadV2`（Zod 显式白名单枚举全部允许同步的实体与字段），**任何未在白名单中声明的未知字段或未来新增本地字段默认直接丢弃（Fail-Safe 不上传）**；
  - 敏感字段（本地路径、调试令牌、局域网密钥、未加密 Master Key、私钥等）结构上无法进入同步 DTO；上传前再对**最终序列化后的真实 JSON 字节流**执行纵深正则/高熵密钥扫描，测试也直接针对最终序列化 Payload 断言（不止测单个脱敏函数）；
- **确定性 `canonicalDigestSha256` 标准（RFC 8785 JCS）**：
  - 采用成熟国际标准 **RFC 8785（JSON Canonicalization Scheme）** 规范化 JSON（确定性 UTF-16 键序、IEEE-754 数值格式、统一 Unicode 序列化），并随摘要落盘 `canonicalizationVersion: "jcs-rfc8785/v1"`，消除 Windows/macOS/Linux/Browser 多端摘要漂移。
- **安全机制职责分离铁律（保留强化）**：SHA-256 仅作内容寻址、变更检测与损坏校验，**绝不是加密、身份认证或防篡改存储**（机密性靠 TLS 1.3 + GCP 静态加密/可选客户端 AEAD；鉴权靠 OAuth/BFF/RBAC；保留期不可删改靠 GCS Bucket Lock + KMS 签名）。

---

## 五、架构决策记录更新（`DEC-CLD-01` ～ `DEC-CLD-09` · 全部为 `DESIGNED / UNVERIFIED`）

| 决策 ID | 主题与修订要点 | 最终决定（`DESIGNED`） | 状态 |
| :---: | :--- | :--- | :---: |
| **`DEC-CLD-01`** | Redis 分阶段接入 + 三层状态边界 | 调试期 Cloud Run `--max-instances=1`（非绝对单实例保证）+ Firestore 权威状态省去 `$35.77/月` 空转费；生产多实例切 Memorystore + `@socket.io/redis-streams-adapter`（仅作转发与有限恢复，绝不替代 Firestore 持久源与 `RESYNC`） | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-02`** | 移除 Cloud NAT + 四路径拆分 | v4.0–v5.0 彻底移除 Cloud NAT；显式拆分 Direct VPC `private-ranges-only` 4 条网络路径并逐项实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-03`** | Cloud Run WS 计费模型 + 房间写入三级分类 | 计费模型如实计入活跃 WS 持续 CPU/内存消耗；房间事件拆 Tier A 瞬态广播 / Tier B 聚合批次 / Tier C 权威单文档 CAS 防热点 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-04`** | Electron vs Web 认证分离 + CSRF + Provider/App Token 拆分 | Web BFF 补齐 CSRF Token/Origin/严格 CORS/Session Fixation 轮换；Electron 明确 NetSketch 服务端签发 15m AT + 14d RT Family 轮换与 Reuse Detection（区分 Google Provider Token），明示 `safeStorage` 静态边界 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-05`** | Sync 4 服务 + Allowlist 脱敏 + RFC 8785 JCS | 4 大同步服务 + Schema-Based Allowlist（未知字段默认不上传）+ RFC 8785 JCS 规范化摘要 + Web IndexedDB + 迁移失败回滚与跨版本兼容矩阵 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-06`** | `cloud-sync-kit` 晋升 Layer 0 零依赖 | 移除对 `auth-kit` 的直接包依赖，内置 `ISyncAuthorizationPolicy` 端口由宿主注入适配器 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-07`** | 双命名 Firestore 数据库真实计费决策（`D-R2-01` 核心修订） | **推荐选项 A**：保持 `netsketch-app-db` 与 `netsketch-audit-db` 均为命名数据库（安全隔离优先，防隐式回落 `(default)`），**预算模型诚实按两库均无 Free Tier、从第 1 笔操作起计费核算**（备选方案 B：业务库用 `(default)` 享免费层，仅在 `GATE-01-G` 预算超限时由负责人权衡启用） | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-08`**（`R2` 新增） | MFA / Step-Up 三概念解耦 + Socket.IO 恢复重鉴权 | 拆分 Freshness（$now - auth\_time \le 900\text{ s}$）、Assurance（原生 TOTP/Passkey 补足消费级 Google 缺口）与显式 Step-Up；Socket.IO 强制 `skipMiddlewares: false` + 封禁主动 `disconnect(true)` | `DESIGNED` / `UNVERIFIED` |
| **`DEC-CLD-09`**（`R2` 新增） | 业务桶 GCS 孤儿 Blob 三态生命周期治理 | 业务桶采用 `STAGED / COMMITTED / ORPHAN_CANDIDATE` + 24h 宽限期 + 5 源全量引用核验 + 独立 `cp-blob-gc-sa` 幂等清理审计（与 WORM 审计桶零权限交集） | `DESIGNED` / `UNVERIFIED` |

---

## 六、完整机器服务与人类身份 IAM 权限矩阵（`D-R2-11` 内嵌闭合 · 同步 `GATE-01-C-R3`）

| 身份 / Principal | `netsketch-app-db`（业务库） | `netsketch-audit-db`（Checkpoint 库） | Cloud KMS（审计签名） | GCS 业务桶（沙盘/PCAP） | GCS WORM 审计桶 | GCE 靶场计算 | 严格禁止边界 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`cp-api-sa`**（常规业务控制面） | 读写业务数据（受租户 `orgId` 逻辑强校验） | 仅只读展示（**0 写权**） | 无 | `create` + `get` + 签发短命 Signed URL（**0 `delete`**） | 无写/删权限 | 仅触发受控编排/授权急停 | 0 审计库写权、0 KMS 签权、0 删 GCS 对象 |
| **`cp-audit-signer`**（专用 KMS 签名） | 无 | **0 写权** | **仅 `roles/cloudkms.signer`** | 无 | 无 | 无 | 与 Checkpoint 写权完全分离；0 数据库/GCS/GCE 权限 |
| **`cp-audit-writer`**（专用审计归档） | 无 | 只读 Checkpoint | 仅 `roles/cloudkms.verifier` | 无 | `storage.objects.create` + `storage.objects.get` | 无 | **0 `delete`、0 `update`、0 `buckets.*`、0 审计库写权、0 KMS 签权** |
| **`cp-checkpoint-writer`**（专用 Checkpoint 写） | 只读（按需） | **唯一写权限**（受数据库级 IAM Condition 锁定） | 仅 `roles/cloudkms.verifier`（**0 签权**） | 无 | 仅 `storage.objects.get`（复核） | 无 | 0 KMS 签权、0 删/改 GCS 对象 |
| **`cp-orchestrator-sa`**（靶场拉起编排） | 读写租约与数字 ID | **0 写权** | 无 | 无 | 无 | 创建带受控 Tag 的 `ns-range-*` VM（唯一 `tagUser`） | 0 删非自建资源、0 审计库写权、0 KMS 签权 |
| **`cp-reaper-sa`**（Kill Switch / 孤儿清理） | 只读租约 | **0 写权** | 无 | 无 | 无 | **拆分双角色**：无条件只读 `list` + 条件化 `get/delete` | 0 创建 VM、0 修改审计库、0 访问 GCS/KMS |
| **`cp-blob-gc-sa`**（`R2` 新增 · 业务桶孤儿清理） | 只读 5 类引用源 + 更新 `blob_ledger` | **0 写权**（仅只读核对审计引用） | 无 | 仅业务桶 `get` + `list` + `delete`（经 5 源 0 引用核验后） | **0 任何权限** | 无 | **绝不可访问或删除 WORM 审计桶任何对象** |
| **Range VM / Range Agent** | **无** | **无** | **无** | **无** | **无** | **无**（`--no-service-account --no-scopes`） | 0 任何 GCP IAM 权限 |
| **Human `org_admin`**（业务管理员） | 仅经业务 API + RBAC + Step-Up | **严禁经业务接口修改** | 无 | 仅本 `orgId` 业务读写 | 0 删除/覆盖（且受保留期锁约束） | 仅本 `orgId` 授权急停 | 0 跨组织权限、禁日常持 `roles/owner` |

---

## 七、完整可执行验证矩阵（`CLOUD-V01` ～ `CLOUD-V18` · 全量 8 字段 · 均为 `NOT EXECUTED`）

| 编号 | 1. 验证目标 | 2. 威胁/故障场景 | 3. 前置条件 | 4. 测试步骤 | 5. 预期结果 | 6. 失败判定 | 7. 所需环境/权限 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **CLOUD-V01** | Direct VPC `private-ranges-only` 4 路径实测（`R2` 升级） | 移除 Cloud NAT 后公网 OAuth、私网 Agent 或 GCP API 路径中断 | 沙箱 Cloud Run（`private-ranges-only`、0 Cloud NAT）+ 私有 VPC Range VM | 分别验证：① 公网 Google JWKS DNS 解析 + TLS 握手；② 私有 VPC `ens4:9443` mTLS；③ GCP API（Firestore/GCS/KMS）DNS+TLS+路由；④ 核查 GCE 侧防火墙日志与确认 0 Cloud NAT 资源 | 3 条业务路径均正常且产出 DNS、TLS 证书链、私网路由与 GCE 防火墙日志交叉证据；项目内 0 NAT 资源 | 仅靠 HTTP 200 无路径证据、任一路失败或被迫建 NAT | 沙箱 GCP（Cloud Run + VPC + GCE） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V02** | WS 50m 轮转、实例重启、`resync` 与并发写指标（`R2` 升级） | 60m 超时、滚动发版或高并发房间写引发丢事件或热点重试 | 活跃双人/多房间（Cloud Run + `netsketch-app-db`） | 持续发包+权威动作推进 `roomSeq`，触发 50m 轮转与实例重启，记录断线补齐、并发事务重试率、Firestore 写量与 P95 延迟 | 增量/快照补齐 100% 一致，瞬态帧 0 写入 Firestore，权威写重试率与延迟在阈值内，实测单场 60m WS 活跃实例计费时长 | 丢事件、未脱敏泄露、或高频帧误写入导致写爆表 | 沙箱 Cloud Run + Firestore | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V03** | 多实例 `@socket.io/redis-streams-adapter` 有限恢复 + `RESYNC` 兜底 | 客户端切容器实例或 Redis 恢复超窗失败 | Cloud Run `min=2` + 临时测试 Redis + Streams Adapter | ① 2 分钟内跨实例重连验证 Streams 恢复；② 故意断线超 `maxDisconnectionDuration` 使恢复失败，验证客户端降级 `RESYNC` 对齐 Firestore 权威状态 | 窗内跨实例恢复正常；超窗恢复失败时 `RESYNC` 100% 兜底对齐权威状态，`SIGTERM` 优雅关闭 | 依赖 Adapter 作唯一持久源导致超窗后状态永久分裂 | 沙箱多实例 Cloud Run + 临时 Redis | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V04** | 操作幂等性（`clientOpId`）与并发事务竞争 | 弱网重发同 `clientOpId` 或多成员同毫秒修改同房间 | 活跃房间 + `netsketch-app-db` | 并发发 3 条同 `clientOpId` 请求 + 10 并发不同动作压测，记录事务冲突重试率与 P95 延迟 | 同 `clientOpId` 仅执行 1 次；不同动作严格序列化递增 `roomSeq` 无丢更新 | 重复扣分/重复建资源或事务死锁超时 | 本地 + 沙箱 Cloud Run + Firestore | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V05** | Web BFF 安全边界（零前端 Token + COOP + 登出防死循环） | XSS 窃取本地存储 Token；登出后 One Tap 自动重登 | Cloud Web + NestJS BFF + Google OAuth 测试客户端 | 检查 `localStorage`/`sessionStorage`/`document.cookie`、CSP、`COOP: same-origin-allow-popups` 与登出后刷新行为 | 前端存储 0 Token、Cookie 带 `HttpOnly; Secure; SameSite`；登出调用 `disableAutoSelect()` 且旧 Cookie 立即返 `401` | 任一 Token 泄露至 JS 存储或登出后自动重登 | 沙箱 Cloud Web + Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V06** | Electron RFC 8252 PKCE + 应用 RT 家族轮换与重放吊销 | 截获回调 `code` 或重放已轮换的 NetSketch 应用 Refresh Token | Electron 桌面端 + 沙箱 Control Plane | ① 验证 `BrowserWindow` 0 外部页加载；② 无 `code_verifier` 换令牌；③ 刷新得应用 RT-2 后重放旧 RT-1；④ 检查无 keyring Linux 回退内存会话 | ② 被拒；③ 重放 RT-1 触发服务端整个应用令牌家族吊销（RT-2 同步失效）；④ 0 明文写盘 | 无 verifier 换令牌、RT-2 未失效或明文存盘 | 本地 Electron + 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V07** | Step-Up 新鲜度（$now - auth\_time \le 900\text{ s}$）、强度与多租户 RBAC | 复用旧登录态调高危接口、跨 `orgId` IDOR 或伪造客户端配额 | 双组织（Org A/B）+ 全部 6 人类角色 | ① Org A 访 Org B 资源；② `now - auth_time > 900s` 或缺 `AAL2` 调组织级 Kill Switch；③ 客户端传伪造 `teamScope`/`quota`/`ttl` | ① 100% 返 `403`/`404`；② 返 `403 STEP_UP_REQUIRED`，显式重认证后放行；③ 伪造参数被服务端完全忽略 | 过期/低强度认证放行高危操作或跨租户越权 | 本地集成 + 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V08** | 三态 `SyncPolicyGuard` 前后端双门禁与匿名限流 | 未登录绕过 UI 直调云同步，或刷爆 `debug_anon_cloud` 存储 | `prod_auth_required` / `debug_anon_cloud` / 离线模式 | ① `prod_auth_required` 未登录直调云上传；② `debug_anon_cloud` 超频/超 2 MB 压测；③ 断网本地保存历史 | ① 硬拒 `401`；② 隔离 `anon/` 且超限返 `429`/`413`；③ 断网本地历史 100% 可用 | 生产模式未登录写入成功或断网阻断本地保存 | 本地 + 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V09** | `ScenarioSemanticDiffEngine` 6 类语义冲突与真三向合并 | 异地并发修改产生悬空引用/CIDR 重叠/IP 冲突 | `@netsketch/cloud-sync-kit` 测试套件 | 运行正交编辑用例 + 6 类语义冲突用例 + 500 节点 Worker 性能基准 | 正交编辑自动无损合并；6 类冲突 100% 检出；500 节点不阻塞 UI 线程 | 静默覆盖或合并产出悬空引用损坏拓扑 | 本地 Vitest 单元/基准测试 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V10** | 云端并发上传 CAS、非破坏性回滚与 `412` 校验 | 双设备基于同 `baseRevisionId` 同时上传；回滚引发历史分叉 | 沙箱 `netsketch-app-db` + GCS 业务桶 | 双客户端同时提交基于 `rev-1` 的不同改动；执行回滚至 `rev-1` 并同步至第二设备 | 胜者推 `rev-2`，败者收 `409` 进入三向合并；回滚产生新前向 `rev-3` 两端无损收敛 | 后写覆盖先写或回滚破坏历史 DAG | 本地 + 沙箱 Control Plane | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V11** | `ScenarioMigrationService` 跨版本保护、失败回滚与 RFC 8785 摘要 | 旧客户端拉新版 `schemaVersion`；迁移中途报错；跨 OS 摘要不一致 | `v1`/`v2`/模拟 `v99` 拓扑 + Windows/Linux/Browser 环境 | ① `v1→v2` 幂等迁移与故障注入回滚；② 旧客户端拉 `v99`；③ 跨平台对不同键序/Unicode 拓扑算 RFC 8785 JCS 摘要 | ① 故障自动回滚无损原档；② `v99` 返 `SCHEMA_VERSION_UNSUPPORTED` 绝不覆写；③ 跨平台 SHA-256 比特完全一致 | 迁移失败损坏本地档、旧版覆写新版或摘要漂移 | 本地 Vitest 跨平台测试 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V12** | `cloud-sync-kit` Layer 0 零内部依赖独立抽离 | 核验 `DEC-CLD-06` 解耦承诺 | Monorepo `packages/cloud-sync-kit` | 在无 `auth-kit`/`net-core` 的独立目录编译并运行注入 Mock `ISyncAuthorizationPolicy` 的单测 | `package.json` 0 内部依赖，独立编译与单测 100% 通过 | 存在对 `auth-kit` 或 `net-core` 的任何导入 | 本地 Monorepo CI | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V13** | Socket.IO 恢复期间权限撤销与角色降级（**`D-R2` 新增**） | 学员在断线 2 分钟内被封禁、踢出组织或角色由教官降为学员，试图借 `socket.recovered === true` 恢复特权 | Cloud Run + Socket.IO（`skipMiddlewares: false`）+ 活跃对战房间 | ① 客户端断网 30s；② 期间服务端封禁该用户/降级角色/递增 `tokenVersion`；③ 客户端恢复网络尝试带 `pid` 恢复连接；④ 同步测试在线时封禁立即被 `disconnect(true)` 踢出 | ① 恢复请求强制过鉴权中间件并 100% 拒绝封禁用户（`Unauthorized`）；② 降级用户按新权限重算房间/动作授权，绝不沿用旧 `socket.data`；③ 在线封禁立即断连 | `socket.recovered === true` 跳过鉴权使封禁用户重新进房或保留旧权限 | 本地集成 + 沙箱 Cloud Run | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V14** | Web BFF CSRF 与 Session Fixation 负向测试（**`D-R2` 新增**） | 恶意第三方页面发起跨站 POST/DELETE；攻击者预设登录前 Session ID 实施会话固定 | 沙箱 Cloud Web + NestJS BFF | ① 伪造恶意外域 `Origin` / 缺失 `X-NetSketch-CSRF` / 错 CSRF Token 请求上传、删档、Kill Switch；② 检查非法 CORS 预检；③ 记录登录前、登录后、Step-Up 前后的 Session ID 并在登录后重放登录前旧 Cookie | ① 所有恶意跨站请求 100% 返 `403`；② 非白名单 CORS 预检无 `Allow-Credentials`；③ 登录与 Step-Up 后 Session ID 必然变更，重放旧 Session ID 返 `401` | 任一跨站修改成功或登录后沿用原 Session ID | 本地集成 + 沙箱 Cloud Web/API | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V15** | 双命名 Firestore 数据库真实计费验证（**`D-R2` 新增**） | 核实 `netsketch-app-db` 与 `netsketch-audit-db` 均无 Free Tier 的真实账单消耗 | 沙箱 GCP 项目建双命名库 + Billing Export | 对两库各执行定额 1,000 次读写/索引操作，次日核对 GCP Billing 导出明细（SKU 级读/写/存储费用） | 账单证实两命名库按量计费且单场演练读写成本匹配 `GATE-01-G` 模型上限 | 预算表仍错误将任一命名库计为 `$0` 免费或实际写量超模型 2× 以上 | 沙箱 GCP 项目 + Billing Export | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V16** | 业务桶 GCS 孤儿 Blob 回收与 5 源引用完整性（**`D-R2` 新增**） | 并发 `409` 产生孤儿 Blob 堆积，或清理器误删仍在历史版本 DAG/回滚记录中引用的有效 Blob | 沙箱 GCS 业务桶 + `netsketch-app-db` + `cp-blob-gc-sa` + 测试 WORM 审计桶 | ① 人为制造 1 个 CAS 失败的 `STAGED` 孤儿 Blob（超宽限期）与 1 个仅被旧版本 `rev-1`（非当前头）引用的有效 Blob；② 运行 `cp-blob-gc-sa`；③ 用 `cp-blob-gc-sa` 尝试列举/删除 WORM 审计桶 | ① 真正无引用孤儿 Blob 被幂等清理并写入清理审计；② 仅被 `rev-1` 引用的历史有效 Blob 100% 保留不被误删；③ `cp-blob-gc-sa` 访问 WORM 审计桶返 `403` | 误删历史 DAG 有效 Blob、孤儿未回收或越权触及审计桶 | 沙箱 GCP（双 GCS 桶 + Firestore + `cp-blob-gc-sa`） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V17** | `SyncRedactionPipeline` Allowlist 未知字段与敏感字段负向测试（**`D-R2` 新增**） | 未来新增未登记本地字段或敏感凭据混入拓扑对象绕过黑名单上传至云端 | `@netsketch/cloud-sync-kit` 测试套件 | 构造含未登记未知字段（`x_experimentalLocalSecret`）、本机路径、`debugToken`、`lanKey`、`masterKey`、嵌套私有字段的脏拓扑，执行同步序列化并**直接检查最终待发 HTTP JSON 字符串** | 最终序列化 Payload 中 0 未知字段、0 敏感字段、0 本机路径残留，且合法白名单字段 100% 完整保留 | 任一未知或敏感字段出现在最终发送的 JSON 字符串中 | 本地 Vitest 单元/模糊测试 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **CLOUD-V18** | 多设备并发修改下 Firestore 事务冲突与热点压测（**`D-R2` 新增**） | 多客户端并发写同一沙盘或对战房间引发 Firestore 事务中止风暴与延迟劣化 | 沙箱 `netsketch-app-db` + 并发压测脚本（5–20 并发虚拟客户端） | 对同一房间与同一沙盘发起持续 5 分钟并发事务写压测，采集事务冲突率、重试次数、总写入量、P50/P95/P99 延迟与数据最终一致性 | 0 数据损坏、0 序号断裂，事务冲突按退避收敛且 P95 延迟与写入量处于可接受工程基线（结果回填 `GATE-01-G` 与架构调优） | 出现序号错乱、大面积超时失败或单文档写吞吐击穿上限无退避 | 沙箱 GCP（Cloud Run + `netsketch-app-db`） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |

---

## 八、更新后的未解决风险台账（`RISK-D01` ～ `RISK-D09` · 全量 8 字段 · 均为 `OPEN / UNVERIFIED`）

| 风险 ID | 1. 风险描述 | 2. 影响范围 | 3. 触发条件 | 4. 当前缓解措施（`DESIGNED`） | 5. 剩余风险 | 6. 验证方式 | 7. 关闭条件 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **RISK-D01** | Cloud Run `--max-instances=1` 调试期非绝对单实例保证且存在滚动发版重连与活跃 WS 持续计费风险 | 调试预算与单实例并发上限 | 滚动发版、连接突刺或长时忘关 WS 页面 | 权威状态全归 Firestore 事务、客户端 20m 空闲自动断 WS 提醒 + 退避重连、`GATE-01-G` 精算 60m WS 成本 | 长时间挂机未关标签页会持续产生 Cloud Run CPU 计费 | `CLOUD-V02` + `GATE-01-G` | 实测空闲自动断连生效且单场 60m WS 费用符合预算 | `OPEN` / `UNVERIFIED` |
| **RISK-D02** | 双命名 Firestore 数据库均无 Free Tier，高频房间写入或复合索引可能推高按量账单 | HK\$1,000 调试预算与生产成本 | 业务库与审计库开启过多复合索引或高频单文档写 | 写入三级分类（Tier A 0 写入）+ 禁用不必要自动索引 + 审计批次聚合 + 移交 `GATE-01-G` 建预算告警 | 并发压测期间写入费用可能超出预期 | `CLOUD-V15` + `CLOUD-V18` | Billing Export 实测单场读写费用在模型 1.5× 内 | `OPEN` / `UNVERIFIED` |
| **RISK-D03** | Google OAuth Consent Screen 未过生产审核前仅限测试白名单账号且 Google 侧测试令牌 7 天过期 | v4.0 公测与 v7.0 正式上线登录 | 未提交 Google OAuth Verification 即对外开放 | 仅申请最小非敏感 Scope（`openid email profile`），提前配套官网隐私页与域名验证 | Testing 阶段外部用户无法直接登录 | GCP OAuth 审核流程 | 正式发版前获批 Production 状态 | `OPEN` / `UNVERIFIED` |
| **RISK-D04** | 无桌面钥匙串的精简 Linux 发行版上 Electron `safeStorage` 不可用；且活跃期本机恶意程序可滥用桌面权限 | Linux 桌面体验与端点安全边界 | 无 `gnome-keyring`/`kwallet` 环境或终端本身已染毒 | 禁止明文降级写盘（自动退回内存会话并双语提示）；明示 `safeStorage` 不等于设备可信 | 终端失陷时仍需靠服务端 Step-Up 与令牌家族吊销止损 | `CLOUD-V06` 负向用例 | 无 keyring 环境证实 0 明文写盘且提示准确 | `OPEN` / `UNVERIFIED` |
| **RISK-D05** | Web 端历史 `localStorage` 迁移至 IndexedDB 及隐私模式下持久化受限 | 现存 v2.0 网页用户历史沙盘 | 升级后首次打开 Web 端或在无痕窗口使用 | 自动无损迁移保留只读备份；隐私模式优雅降级并提示导出 JSON | 无痕窗口关闭后本地暂存消失 | `CLOUD-V11` 前端集成测试 | 实测旧档 100% 无损迁移 | `OPEN` / `UNVERIFIED` |
| **RISK-D06** | 500+ 节点超大规模拓扑下 `ScenarioSemanticDiffEngine` 三向合并与 RFC 8785 规范化计算耗时未测 | 大型靶场同步流畅度 | 并发同步超大规模拓扑 | 纯函数核放入 Web Worker 异步运行不卡主线程 | 未经 500 节点实测基准 | `CLOUD-V09` + `CLOUD-V11` | 实测 500 节点三向合并 + JCS 摘要 `< 200 ms` | `OPEN` / `UNVERIFIED` |
| **RISK-D07** | `debug_anon_cloud` 调试期免登录同步可能遭自动化脚本刷写耗尽调试配额 | 调试期云存储安全与预算 | 公网调试期开放匿名上传 | IP/设备限流 + 单文件 ≤2 MB + `anon/` 总容量硬顶 100 MB + 7 天自动清理 + 可选调试码 | 仍需上线前严格切 `prod_auth_required` | `CLOUD-V08` 负向压测 | 超频超量 100% 返 `429`/`413` | `OPEN` / `UNVERIFIED` |
| **RISK-D08**（`R2` 新增） | 业务桶 GCS 孤儿清理器若引用扫描不完备，存在误删历史版本 DAG 或回滚指针所需 Blob 的高危风险 | 用户历史沙盘不可恢复损失 | `cp-blob-gc-sa` 漏扫回滚/快照/历史版本表 | 24h 安全宽限期 + 强制 5 源全量引用核验 + 零权限触及 WORM 审计桶 + 清理审计 | 代码缺陷仍可能导致边缘引用漏检 | `CLOUD-V16` 专项负向测试 | 实测历史非头版本 Blob 100% 免删且孤儿精确回收 | `OPEN` / `UNVERIFIED` |
| **RISK-D09**（`R2` 新增） | 高并发对战房间下 Firestore 单文档事务写竞争可能触发高频重试或延迟突增 | 多人实时对战响应体验 | 多名红蓝队员高频并发提交权威动作 | 房间写三级分治 + 服务端房间级串行队列 + 子集合事件分片 | 超过单文档持续写限额时需进一步拆分状态文档 | `CLOUD-V18` 并发热点压测 | 压测证实 20 并发下零数据错乱且延迟/重试率达标 | `OPEN` / `UNVERIFIED` |
