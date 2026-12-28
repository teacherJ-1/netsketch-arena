# GATE-01-C（R3 修订版）：NetSketch Arena Live Cyber Range 安全架构专项复核报告
# GATE-01-C-R3: Live Cyber Range Security Architecture, Audit Trust & IAM Closure

- **审查门禁（Gate）**: `GATE-01-C-R3` — 剩余安全架构缺陷闭合与验证门禁升级（Engineering Charter 修订阶段）
- **修订版本（Revision）**: `R3`（在 `R1`、`R2` 基础上闭合 `R3-01`～`R3-07`，**完整保留初版、`R1`、`R2` 全部决策演变记录**）
- **前置依据（Upstream Evidence）**: [GATE_01_REPOSITORY_AUDIT.md](./GATE_01_REPOSITORY_AUDIT.md) · [GATE_01_ARCHITECTURE_REVIEW.md](./GATE_01_ARCHITECTURE_REVIEW.md) · [BLUEPRINT_V3_V7.md](../BLUEPRINT_V3_V7.md) · [ROADMAP_V3_V7_200_MICROSTAGES.md](../ROADMAP_V3_V7_200_MICROSTAGES.md) · [AGENTS.md](../../AGENTS.md)
- **日期（Date）**: 2026-12-27
- **五级成熟度严格定义（Strict Verification Maturity Taxonomy · 严禁混用）**:
  - `DESIGNED`：架构与边界规范已完成技术论证，**尚未编写代码**；
  - `IMPLEMENTED`：代码/配置已写入仓库，尚未完成自动化验证；
  - `TESTED`：本地单元测试/集成测试通过；
  - `POC-VERIFIED`：已在真实 GCP 与宿主机原型环境执行并取得可复现多信号证据；
  - `PRODUCTION-VERIFIED`：已经过生产级多租户实战验证；
  - `UNVERIFIED` / `NOT EXECUTED`：尚未实际执行验证，严禁将文档推演或模拟测试描述为真实 GCP 验证。
- **本轮真实状态声明**：本报告全部 Live Cyber Range 安全控制、`SEC-V01`～`SEC-V26` 与全部 `R3` 修订项均处于 **`DESIGNED / UNVERIFIED`（实际执行状态：`NOT EXECUTED`）**；本轮修改 0 行业务代码、未部署任何 GCP 资源、未执行任何真实云端测试。
- **外部官方技术依据（Official Authoritative References）**:
  - Google Cloud Compute Engine Metadata Server（IPv4 `169.254.169.254`、IPv6 ULA `fd20:ce::254`、`disable-legacy-endpoints`、`--no-service-account`）、VPC Implied Rules、异步 Zone Operation 与 Nested Virtualization（`E2` 不支持，`N2`/`C3` 支持）
  - Google Cloud Run Direct VPC Egress（`Egress-Only`、不支持 VPC Firewall Rules Logging、Flow Logs 不含 Revision 名、入站防火墙不支持标签/服务身份、60 分钟请求硬上限、10 分钟空闲 Keepalive）与 Internal ALB + Serverless NEG
  - Google Cloud Firestore 多命名数据库与数据库级 IAM Condition（`resource.service == "firestore.googleapis.com"` + `resource.name == "projects/<PROJECT>/databases/<DB>"`）
  - Google Cloud KMS 非对称签名密钥（`ECDSA_NIST_P256_SHA_256` 无自动轮换，需显式创建新 `cryptoKeyVersion` 并保留历史版本未销毁以通过 `GetPublicKey` 验签历史签名；`roles/cloudkms.signer` 与 `roles/cloudkms.verifier` 权责分离）
  - Google Cloud Storage Bucket Lock（仅在保留期内防删除/替换；自定义元数据在保留期内对持有 `storage.objects.update` 者仍可变）与 `ifGenerationMatch=0`（`412 Precondition Failed` / `409 Conflict`）
  - Google Cloud IAM Conditions（Compute Engine Labels 不可用于 IAM Condition；`compute.*.list` 在 Project 层评估须独立无条件绑定；`resource.type` + `resource.name.startsWith` + `resource.matchTag`）；Google Cloud AUP / Pentest Policy；Containerlab / Kata / Firecracker / Sigstore Cosign / Trivy 官方文档

---

## 零、完整修订变更台账（`R1` + `R2` + `R3` Revision Change Logs）

### 0.1 历史修订归档（`R1` & `R2` 保留记录）
| 轮次 | 编号 | 核心闭合内容摘要 | 状态 |
| :-: | :---: | :--- | :---: |
| `R1` | `R1-01`～`R1-06` | 显式覆盖 IPv4 `169.254.169.254/32` 与 IPv6 ULA `fd20:ce::254/128`；明示 `disable-legacy-endpoints=TRUE` 不关 `v1`；纠正 Direct VPC Egress 纯出向并确立控制面主动 mTLS 双通道方案 A；工程化 `REVOKE → ISOLATE → DELETE → VERIFY` Kill Switch 并撤回秒级 SLA；补全 6 角色 Threat Model 与 `SEC-V11`～`SEC-V15`；锁定 v5.0 仅限单人/同组织互信队 | `DESIGNED` / `UNVERIFIED` |
| `R2` | `R2-01`～`R2-05` | 明示本地 SHA-256 哈希链不抗宿主机 `root` 整体重写未同步链；撤回“永久不可篡改”无条件措辞并精确拆分 GCS Bucket Lock 保留期/元数据/来源真实性/接收完整性四维度；按 GCP `*.list` 机制拆分 `cp-reaper-sa` 双角色并区分 Labels 与 Resource Manager Tags；明确 At-Least-Once + 幂等去重；核实 Direct VPC 不支持 Firewall Rules Logging 并新增 `SEC-V16`～`SEC-V19` | `DESIGNED` / `UNVERIFIED` |

### 0.2 `R3` 修订记录（本轮精准闭合 · `R3-01` ～ `R3-07`）
| 修订编号 | 级别 | `R2` 遗留的精确缺陷 | `R3` 修订内容与实际效果 | 状态 |
| :---: | :-: | :--- | :--- | :---: |
| **`R3-01`** | **P0** | Tier 1 命名为“已远端 ACK 的受控审计数据（高保证）”，仍可能被误读为控制面签名即可证明底层事件真实发生 | 明确区分 **Receipt Integrity（接收完整性）** 与 **Event Authenticity（事件真实性）**；将 Tier 1 统一重命名为 **`Control-Plane Attested Audit Record`（控制面见证审计记录）**；显式声明 **控制面签署的审计记录，不等于独立可信的事件真实性证明**；逐条界定 `cpSignature`、Remote Checkpoint、mTLS、Hash Chain 的真实证明边界；新增 **`SEC-V20`** | `DESIGNED` / `UNVERIFIED` |
| **`R3-02`** | **P0** | `R2` 遇到 GCS `412` 即凭借确定性对象名推定内容一致并直接推进 Checkpoint，未读取并校验已有对象主体与 `generation`，且未处理并发失败留下的 WORM 孤儿对象 | 明确 **`HTTP 412` 仅表示目标对象已存在，绝不自动代表内容一致**；建立 **12 步强制 `412` 校验恢复流程**（查 `existingGeneration` → 锁定该 `generation` 读回主体 → 校验 `payloadHash`/`seqStart`/`seqEnd`/`prevCheckpointHash`/`cpSignature` 与 `generation` 一致 → 全通过方执行 Firestore CAS → CAS 成功方回 `ACK`；任一不符立刻进入 `CONFLICT_QUARANTINED` 严禁 `ACK`）；`cp-audit-writer` 精准增配只读 `storage.objects.get`（仍 0 `delete`/0 `update`）；新增 **`SEC-V21`**、**`SEC-V25`** | `DESIGNED` / `UNVERIFIED` |
| **`R3-03`** | **P0** | Remote Checkpoint 仅泛称存于 Firestore，未给出数据库级 GCP IAM 隔离、KMS 签名与 Checkpoint 写权限分离、事务全量不变量与历史 `cpKeyId` 轮换验签 | 确立独立命名数据库 **`netsketch-audit-db`**（通过官方 Firestore 数据库级 IAM Condition 仅授 **`cp-checkpoint-writer`** 写入），**彻底分离 `cp-audit-signer`（Cloud KMS `roles/cloudkms.signer`）、`cp-audit-writer`（GCS `create+get` + KMS `verifier`）、`cp-checkpoint-writer`（Firestore 审计库写）、`cp-api-sa`、`cp-reaper-sa` 与业务管理员权限**；固化 6 条 Firestore 事务 CAS 不变量与 Cloud KMS 非对称密钥显式轮换 + 历史 `cpKeyId` 验签流程；新增 **`SEC-V22`**、**`SEC-V24`**、**`SEC-V26`** | `DESIGNED` / `UNVERIFIED` |
| **`R3-04`** | **P1** | `R2` 以 `resource.name.startsWith("ns-range-")` 作为 `matchTag` 验证前的基线，可能被误当作唯一归属边界 | 明确拆分 **命名治理**、**资源归属标记（Labels + 服务端登记数字 ID）** 与 **IAM 硬边界（独立靶场数据面 GCP 项目 或 仅 `cp-orchestrator-sa` 可绑定的受控 Resource Manager Tag）**；声明命名前缀绝不能单独证明归属；新增同前缀非 NetSketch 哨兵资源的负向拒绝测试 **`SEC-V23`**，`resource.matchTag` 保持 `UNVERIFIED` | `DESIGNED` / `UNVERIFIED` |
| **`R3-05`** | **P1** | `R2` 使用 `Dedicated VM Security Boundary`，且局部仍有“物理上”“物理Hypervisor”等易与裸机/专用宿主机混淆的措辞 | 全文统一修订为 **`Independent VM Isolation Boundary`（独立 VM 隔离边界）**，明示仅代表独立 GCE VM / Guest OS / Guest Kernel，**绝不代表专用物理宿主机、裸机隔离或不同 VM 必位于不同物理宿主机**；全面清扫文中易引起物理/硬件/裸机隔离误解的措辞 | `DESIGNED` |
| **`R3-06`** | **P1** | `SEC-V07` 将 `io_uring`/eBPF 拦截写死为单一 `EPERM` 错误码 | 取消单一 `EPERM` 硬编码判据，改为按安全策略验收实际拒绝行为并允许合规 `errno`（如 `EPERM`、`EACCES`、`ENOSYS`、`EOPNOTSUPP`、`EINVAL`）；强制记录 5 项结构化证据（实际系统调用、预期安全行为、实际 `errno`、策略符合性、绕过路径评估） | `DESIGNED` / `UNVERIFIED` |
| **`R3-07`** | **P1** | 缺少并发 `drain`/重试/CAS 失败所产生 WORM 孤儿对象的系统化识别、取证保留、权限隔离与保留期内处置机制 | 建立完整 7 步 **WORM Orphan Object 治理协议**（对账识别 → 二次一致读防误判 → `audit_orphan_ledger` 证据留存 → 禁止运行时 SA 删对象 → 保留期内标记 `RETAINED_UNTIL_EXPIRY` 绝不尝试非法删除 → 仅保留期满后由生命周期或双人审批 GC 清理 → 异常飙升触发告警）；新增 **`SEC-V25`** | `DESIGNED` / `UNVERIFIED` |

---

## 一、核心架构决策记录（Security ADRs · `DEC-SEC-01` ～ `DEC-SEC-10`）

| 决策 ID | 原始方案 | 发现的问题 | 最终决定（`DESIGNED`） | 决策依据与替代方案 | 风险与重新评估条件 | 验证状态 |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| **`DEC-SEC-01`** | VPC 防火墙拦 Metadata；IPv6 误归 `fe80::/10` | VPC 防火墙不拦 Hypervisor 本地截获的 `169.254.169.254` / `fd20:ce::254`（ULA）；`disable-legacy-endpoints=TRUE` 不关 `v1` | **核心防线**：`--no-service-account --no-scopes` + 无静态云凭据；**纵深防御**：宿主机 `nftables` 显式 `DROP` `169.254.169.254/32`、`fd20:ce::254/128` 与 `fe80::/10` | 官方 GCE 文档；仅靠 `nftables` 可被宿主机 `root` 清空 | 未经 `SEC-V03`/`SEC-V09`/`SEC-V11` 实测前不承诺绝对零凭据 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-02`** | Direct VPC 误作入站且把不可用日志当判据 | Direct VPC Egress 纯出向，官方不支持 Firewall Rules Logging，Flow Logs 无 Revision 名，不支持标签入站 | **v5.0 方案 A**：100% 控制面经 Direct VPC Egress 主动 mTLS 双通道（交互流 + 周期 `pull`），Range VM 0 主动出向；**v6.0 备选方案 B**：Internal ALB + Serverless NEG | 官方 Cloud Run Direct VPC 文档；方案 A 零 ALB 固定月费 | Direct VPC 稳定性与断网恢复须经 `SEC-V15`/`SEC-V19` 实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-03`** | Spot `E2` 跑容器；术语混用“物理/Dedicated VM” | 共享 Docker 不防跨租户逃逸；`E2` 无嵌套虚拟化；云 VM 不代表专用物理宿主机 | **v5.0**：1 场次 = 1 台独立短命 Shielded GCE VM（仅限单人/同组织互信队）；**v6.0 互不信任双队**：**优先 PoC 红/蓝双 VM（`Independent VM Isolation Boundary`）**；Kata/Firecracker 保持 `N2`/`C3` 候选 | 官方 GCE Nested Virtualization 文档；双 VM 零嵌套损耗且原生兼容 Containerlab | 不代表裸机/专用宿主机隔离；v6.0 须经 `PoC-04` 验证 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-04`** | 运行期可能需 NAT/PGA 拉镜像 | 运行期 NAT 易触 GCP AUP，PGA+SA 形成 API 外带通道 | **离线 Packer 预烘 Golden GCE Image**（Artifact Registry `@sha256` + Trivy SBOM + Cosign 验签）；运行期 0 公网 IP / 0 NAT / 0 PGA | 彻底切断运行期出网与 Google API 出口 | 磁盘体积与冷启动耗时须在 `GATE-01-G` 与 `PoC-02` 实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-05`** | 笼统 `emergencyKill`；仅靠 `ns-range-` 前缀作归属 | 异步删除竞态、Labels 不能用于 IAM、`*.list` 绑资源条件返 `403`、**命名前缀无法单独防同名误删** | **`REVOKE → ISOLATE → DELETE → VERIFY`** 四阶段状态机 + `cp-reaper-sa` 双角色拆分（无条件 `list` + 条件化 `get/delete`）+ **三层归属分离**（独立数据面 GCP 项目 / 受控 `resource.matchTag` + 服务端登记数字资源 ID + 命名前缀辅助） | 官方 GCE 异步删除、IAM Conditions 与 `*.list` 文档 | `resource.matchTag` 在 Disk/Snapshot 上的支持度及销毁耗时均为 `UNVERIFIED`（待 `SEC-V14`/`V18`/`V23`） | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-06`** | 宣称 WORM“永久不可篡改”且 `cp-audit-writer` 缺读回权限 | Bucket Lock 仅在保留期内防删改、自定义元数据可变；`R3-02` 遇 `412` 须读回校验主体与 `generation` | 精确界定保留期内防删除/替换；关键字段全入 JSON 主体；`cp-audit-writer` 授最小 `storage.objects.create` + `storage.objects.get`（**严格 0 `delete`、0 `update`、0 `buckets.*`**）；调试 1 天一次性测试桶与生产锁定桶严隔离 | 官方 GCS Bucket Lock、`ifGenerationMatch=0` 与 Object Metadata 文档 | 早期调试严禁锁死生产长保留桶；`SEC-V13`/`V21` 待实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-07`** | Tier 1 命名易混淆“接收完整”与“事件真实” | 宿主机 `root` 可在同步前构造虚假事件并重算本地 SHA-256 链；控制面验签通过 ≠ 事件真实发生 | 严格拆分 **Receipt Integrity** 与 **Event Authenticity**；Tier 1 改名为 **`Control-Plane Attested Audit Record`**；保留 Tier 2 未同步风险窗口与 Tier 3 `UNTRUSTED` 降级 | 密码学与取证第一性原理 | Tier 2 未同步真实性风险无法纯靠本地软件根除（`RISK-C03` 永久保留边界说明，经 `SEC-V16`/`V20` 验证） | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-08`** | `412` 直接视为幂等成功且缺孤儿对象治理 | `412` 仅说明对象存在，不证明内容匹配；并发失败者会遗留受保留期锁定的 WORM 孤儿对象 | 确立 **At-Least-Once + 12 步 `412` 主体与 `generation` 读回验真恢复协议** + **7 步 WORM Orphan Object 治理协议**（绝不以简单删除解决孤儿对象） | GCS `ifGenerationMatch=0` 仅校验存在性，不校验内容摘要 | 并发竞态与孤儿对账须经 `SEC-V17`/`V21`/`V25` 实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-09`**（`R3` 新增） | Remote Checkpoint 与业务数据共用 Firestore 默认库及宽泛 SA | `cp-api-sa`/管理员/Agent/Reaper 若能直写 Checkpoint 或与 KMS 签名权限同体，单点失陷即可伪造完整证据链 | 启用独立命名数据库 **`netsketch-audit-db`** + 官方数据库级 IAM Condition，仅授 **`cp-checkpoint-writer`** 写入；与 **`cp-audit-signer`（Cloud KMS `signer`）** 及 **`cp-audit-writer`（GCS）** 严格权限分离；强制 6 条 Firestore CAS 事务不变量 | 官方 Firestore 多命名数据库 IAM Condition 文档与最小权限分离原则 | 独立命名数据库 IAM Condition 实效与 6 条 CAS 不变量须经 `SEC-V22`/`V24` 实测 | `DESIGNED` / `UNVERIFIED` |
| **`DEC-SEC-10`**（`R3` 新增） | 缺少 KMS 非对称签名密钥轮换与历史 `cpKeyId` 验签机制 | Cloud KMS 官方明确**非对称签名密钥不支持自动轮换**，轮换不当将导致历史审计验签失效 | 计划任务/运维显式创建新 `cryptoKeyVersion`（`ECDSA_NIST_P256_SHA_256`），每批信封嵌入不可变 `cpKeyId`；历史密钥版本保留不销毁（允许停止新签但保留公钥可查与归档），验证器按 `cpKeyId` 检索对应历史公钥验签 | 官方 Cloud KMS Asymmetric Key Rotation 文档 | 轮换期公钥缓存刷新延迟风险（`RISK-C08`），须经 `SEC-V26` 实测 | `DESIGNED` / `UNVERIFIED` |

---

## 二、遥测信任边界、12 步 412 恢复与 WORM 孤儿治理（`R3-01` + `R3-02` + `R3-07`）

### 2.1 严格区分 Receipt Integrity 与 Event Authenticity（`R3-01` P0 闭合）

> [!CAUTION]
> **核心铁律**：**控制面签署的审计记录，不等于独立可信的事件真实性证明。**

必须将两个经常被混淆的安全属性彻底拆开：
1. **Receipt Integrity（接收与存储完整性）**：证明“控制面在 `receivedAtUtc` 确实收到该批次原始字节，将其纳入 Remote Checkpoint 序列，通过 `cpSignature` 签署，并在 GCS Bucket Lock 保留期内保持对象载荷未被删除或替换”。
2. **Event Authenticity（事件真实性）**：证明“日志所描述的底层容器/宿主机安全事件在现实中真实发生，且由未被攻陷的可信采集环境如实记录”。

**各密码学与传输组件的真实证明边界（严禁越界宣称）**：
- **`cpSignature`**：仅证明控制面 `cp-audit-signer` 对该审计信封执行了签名，**不能证明底层事件真实发生**；
- **Remote Checkpoint**：仅证明控制面已确认的序列区间与链尾摘要状态，**不能证明入库前的事件未被攻陷宿主机伪造**；
- **mTLS**：仅证明对端连接持有该场次的会话客户端证书，**不能证明 Range Agent 或宿主机未被攻陷**；
- **SHA-256 Hash Chain**：仅提供批次内及跨批次的链式字节完整性校验，**不能独立证明事件真实性**；已被攻陷的宿主机 `root` 可在日志同步前构造任意虚假事件并生成自洽哈希链；
- **控制面判定禁令**：**控制面绝不能仅因 `cpSignature` 验签成功或哈希链闭合，就自动认定底层事件真实发生**（必须结合独立带外信号如宿主机状态异常、VPC 侧流量/告警与未失陷前置条件综合判定）。

#### 修订后的三层遥测信任分级（`DESIGNED`）
| 层级 | 正式名称 | 精确安全边界与诚实限制 | 业务用途 |
| :---: | :--- | :--- | :--- |
| **Tier 1** | **`Control-Plane Attested Audit Record`**（控制面见证审计记录） | 具备强 **Receipt Integrity**（已由 `cp-audit-signer` 签名、经 12 步 `412` 校验落盘 GCS 保留期锁、且由 `cp-checkpoint-writer` 在 `netsketch-audit-db` 事务锚定 Remote Checkpoint）；**但其 Event Authenticity 仍受限于数据同步前 Range VM 未被宿主机 `root` 攻陷的前提** | 不可抵赖接收存证、赛后复盘基线（**须在报告中显式标注“控制面见证，不单独构成防宿主机伪造之事件真伪证明”**） |
| **Tier 2** | **Unsynced Local Buffered Logs**（未同步本地缓冲日志） | 上一次成功 `ACK` 至下一次 `drain` 窗口内暂存于 Range VM 本地的日志；**宿主机 `root` 失陷后不保证任何真实性**（可被整体重写并重算自洽 SHA-256 链，仅受限于无法更改已锚定的 `prevCheckpointHash`） | 同步成功后按规则归档为 Tier 1；若期间发生宿主机逃逸告警则**不得宣称本窗口内容真实** |
| **Tier 3** | **Post-Compromise Telemetry（`UNTRUSTED`）** | 控制面检出 `AGENT_COMPROMISED`、`AUDIT_BATCH_CONFLICT_OR_EQUIVOCATION` 或逃逸事件后该 VM 发回的一切遥测 | 严格标记 `UNTRUSTED`，仅隔离留存供应急响应分析，**强制排除出训练评分与通过证明** |

### 2.2 GCS `412` 12 步强制校验恢复协议与状态机（`R3-02` P0 闭合）

> **核心修正**：**`HTTP 412 Precondition Failed` 仅表示 GCS 目标对象路径已存在，绝不代表该对象内容与当前待提交批次一致！** 本传输协议严格为 **At-Least-Once + 校验式幂等去重**（绝不宣称 `exactly-once`）。

```mermaid
stateDiagram-v2
  [*] --> PULL_BATCH: Worker获取短期drainLock并拉取[seqStart..seqEnd]
  PULL_BATCH --> SIGN_ENVELOPE: 校验seqStart==lastAckedSeq+1与prevHash<br/>调用cp-audit-signer签发cpSignature(cpKeyId)
  SIGN_ENVELOPE --> GCS_PUT: 确定性命名 + ifGenerationMatch=0 上传
  GCS_PUT --> CHECKPOINT_CAS: HTTP 200 OK (记录createdGeneration)
  GCS_PUT --> VERIFY_412: HTTP 412 Precondition Failed / 409退避转412
  VERIFY_412 --> READ_BODY: 步骤3-4: 查existingGeneration<br/>按该generation精确读回对象主体
  READ_BODY --> CHECK_MATCH: 步骤5-9: 校验payloadHash/seqStart/seqEnd<br/>prevCheckpointHash/cpSignature与generation一致
  CHECK_MATCH --> CHECKPOINT_CAS: 步骤10: 全部一致(确认同一合法批次)
  CHECK_MATCH --> CONFLICT_QUARANTINED: 步骤12: 任一项不一致/验签失败/generation异常<br/>禁止ACK! 触发P0告警与人工冲突处置
  CHECKPOINT_CAS --> SEND_ACK: 步骤11: netsketch-audit-db事务CAS提交成功
  CHECKPOINT_CAS --> ORPHAN_RECORDED: CAS失败(并发胜者已推进或链冲突)<br/>禁止ACK! 登记audit_orphan_ledger(R3-07)
  SEND_ACK --> [*]: 向Range Agent返回ACK(seqEnd)
  CONFLICT_QUARANTINED --> [*]
  ORPHAN_RECORDED --> [*]
```

#### 12 步强制流程与 7 类异常恢复规则矩阵（`DESIGNED` · 待 `SEC-V21` / `SEC-V25` 实测）
| 异常场景 | 精确检测机制 | 强制恢复动作与边界 |
| :--- | :--- | :--- |
| **1. 对象上传成功，但 ACK 丢失** | Agent 重发同 `[seqStart..seqEnd]`；GCS 返 `412` | 执行步骤 3–9 读回该 `generation` 主体全量校验通过 → 步骤 10 Firestore CAS 发现 `lastAckedSeq >= seqEnd` 且 `committedBatchDigests[seqRange] === payloadHash` → 幂等补发 `ACK(seqEnd)` |
| **2. 对象已存在，但内容/签名/`prevHash` 不匹配** | 步骤 5–8 校验发现 `payloadHash`、`seqStart`/`seqEnd`、`prevCheckpointHash` 或 `cpSignature` 任一失配 | **严禁 `ACK`、严禁推进 Checkpoint** → 状态转 `CONFLICT_QUARANTINED`，触发 `AUDIT_BATCH_CONFLICT_OR_EQUIVOCATION` P0 告警，将该对象路径与冲突摘要写入不可删证据台账并评估触发 Kill Switch |
| **3. 读取过程中对象 `generation` 发生变化** | 步骤 3 获取 `existingGeneration` 与步骤 4/9 读回响应头的 `generation` 不一致 | Bucket Lock 保留期内正常绝不可能发生；若出现立即判定 **`WORM_INVARIANT_VIOLATION` P0 事故**，中止入库、严禁 `ACK` 并冻结审计桶排查 |
| **4. 控制面在 GCS 上传后、Checkpoint 更新前崩溃** | 重启后新 Worker 从 `lastAckedSeq + 1` 重拉同批次 → GCS 返 `412` | 走步骤 3–9 验真完全一致 → 步骤 10 首次成功提交 Firestore CAS → 步骤 11 补发 `ACK` |
| **5. Checkpoint 更新成功，但 ACK 返回前崩溃** | 重启后 Agent 重发同批次 → Worker 先查 Firestore 发现 `seqEnd <= lastAckedSeq` | 核对 `committedBatchDigests[seqRange] === payloadHash`（且可复核 GCS 对象）→ 一致则直接幂等补发 `ACK(seqEnd)`；若 `payloadHash` 不同则触发篡改冲突告警！ |
| **6. 多 Drain Worker 并发处理同一批次** | 胜者 GCS `200` + CAS 成功；败者 GCS 返 `412`/`409` 或 CAS 冲突 | 败者若因同内容遇 `412` → 走步骤 3–9 校验与 CAS 检查后收敛；若因 `receivedAtUtc`/`cpSignature` 微小差异或窗口切分不同导致不同对象名落盘但 CAS 失败 → 败者严禁 `ACK`，立刻转入 2.3 节 **WORM Orphan Object 治理流程** |
| **7. 并发败者/冲突遗留无法归属的 WORM 孤儿对象** | 周期对账发现 GCS 存在未被 `netsketch-audit-db` 引用的对象 | 严格执行 2.3 节 7 步治理协议（**严禁以简单删除掩盖或“解决”孤儿对象**） |

### 2.3 WORM Orphan Object 7 步管理策略（`R3-07` P1 闭合）
1. **识别机制**：独立只读对账作业（`cp-audit-reconciler`）每日/周期列举 `audit/v1/org=*/session=*/` 下超过宽限期（如 `15 min`）的对象，与 `netsketch-audit-db` 的 `committedBatchObjectPaths` 做差集，识别全部候选孤儿对象。
2. **防误判二次核验**：对每个候选对象执行强一致读取 `netsketch-audit-db` 对应 `sessionId` 的最新 Checkpoint 与提交批次索引，确认其**绝非在途（in-flight）或已被引用的有效审计对象**。
3. **审计证据强制留存**：只读解析孤儿对象主体，记录其 `objectPath`、`generation`、`payloadHash`、`seqStart..seqEnd`、`cpKeyId`、`cpSignature` 验签结果与成因分类（`CONCURRENT_DRAIN_LOSER` / `CAS_FAILED_CONFLICT` / `SIGNATURE_INVALID_ANOMALY`）至 **`audit_orphan_ledger`** 台账并推送 Cloud Logging；**凡涉及冲突或异常的孤儿对象永久标记 `FORENSIC_HOLD` 保留取证**。
4. **严格清理授权**：运行时全部 SA（`cp-audit-writer`、`cp-audit-signer`、`cp-checkpoint-writer`、`cp-api-sa`、`cp-reaper-sa`）均**无 `storage.objects.delete` 权限**；仅当良性竞态孤儿对象**超过 Bucket Lock 保留期满后**，方可经 GCS 生命周期策略或双人审批的治理作业（`cp-audit-retention-gc`）清理。
5. **防误删有效对象硬保险**：有效审计对象在保留期内受 Bucket Lock 强制保护无法删除；保留期满后治理作业仍须强一致复查 `committedBatchObjectPaths` 确认未引用才允许放行。
6. **保留期内无法删除的处置**：在 Bucket Lock 激活保留期内，**不尝试、也不允许绕过或提前删除**，统一在 `audit_orphan_ledger` 标记 **`RETAINED_UNTIL_EXPIRY`** 并登记精确 `retainUntilTime`，同步暴露 `orphan_object_count` 与 `orphan_bytes` 监控指标（突增即触发 P1 故障/攻击告警）。
7. **台账与处置状态机**：全量追踪 `PENDING_REVIEW → RETAINED_UNTIL_EXPIRY | FORENSIC_HOLD → EXPIRED_PURGED`。

---

## 三、全云端身份权限矩阵、Remote Checkpoint 隔离与资源归属边界（`R3-03` + `R3-04`）

### 3.1 最小权限云端身份分离矩阵（`R3-03` P0 闭合）

> **关键设计**：依据 Google Cloud 官方 Firestore 多命名数据库规范，将业务数据存于 `netsketch-app-db`，将 Remote Checkpoint 与已提交批次索引独立存于 **`netsketch-audit-db`**，通过官方数据库级 IAM Condition（`resource.service == "firestore.googleapis.com" && resource.type == "firestore.googleapis.com/Database" && resource.name == "projects/<PROJECT_ID>/databases/netsketch-audit-db"`）实施真云平台级硬隔离！

| 云端身份 / Principal | 业务库 `netsketch-app-db` | 审计库 `netsketch-audit-db`（Checkpoint） | Cloud KMS 审计签名密钥 | GCS Locked WORM 审计桶 | GCE 靶场计算资源 | 严格禁止边界 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`cp-checkpoint-writer`**（专用 Checkpoint 写入身份） | 只读（按需） | **仅此身份可读写**（受数据库级 IAM Condition 约束） | 仅 `roles/cloudkms.verifier`（**0 签名权限**） | 仅 `storage.objects.get`（按需复核，**0 写/删/改**） | 无 | **禁止持 KMS `useToSign`**、禁止删/改 GCS 对象 |
| **`cp-audit-signer`**（专用 KMS 签名身份） | 无 | **无写权限** | **仅 `roles/cloudkms.signer`**（`useToSign`） | 无 | 无 | **与 Checkpoint 写权限彻底分离**、0 GCS/GCE 权限 |
| **`cp-audit-writer`**（专用审计归档身份） | 无 | 只读（读当前 Checkpoint） | 仅 `roles/cloudkms.verifier`（`412` 验签） | `storage.objects.create` + `storage.objects.get` | 无 | **0 `delete`、0 `update`、0 `buckets.*`、0 Checkpoint 写、0 KMS 签** |
| **`cp-api-sa`**（常规业务控制面 API） | 读写业务数据 | **无写权限**（仅只读展示） | 无 | 无写/删权限 | 无直接删机（经特权编排调用） | 普通业务 API 严禁直改 Checkpoint 或伪造签名 |
| **`cp-orchestrator-sa`**（靶场拉起编排身份） | 读写租约记录 | **无写权限** | 无 | 无 | 创建带受控 Tag 的 `ns-range-*` VM + 写数字 ID | 仅此身份持有 `netsketch-owner=range-orchestrator` 的 `tagUser` 权限 |
| **`cp-reaper-sa`**（Kill Switch / 孤儿清理身份） | 只读租约状态 | **无写权限** | 无 | 无 | **拆分双角色**：无条件只读 `list` + 条件化 `get/delete` | 0 创建 VM、0 修改 Checkpoint、0 删 WORM 审计 |
| **普通管理员业务身份** | 经业务 API RBAC | **严禁经业务接口直接修改** | 无 | 0 删除/覆盖（且受保留期锁约束） | 仅限所属 `orgId` 授权急停 | 禁止跨组织、禁止直写审计库、禁止日常持 `roles/owner` |
| **Range VM / Range Agent** | **无** | **无** | **无** | **无** | **无**（`--no-service-account --no-scopes`） | 0 任何 GCP IAM 权限 |

#### `netsketch-audit-db` Firestore CAS 事务 6 条强制不变量（`R3-03` · `SEC-V24`）
`cp-checkpoint-writer` 更新 `sessions/{sessionId}/checkpoint` 时，必须在单次 Firestore 原子事务内全部满足以下 6 条校验，任意一条失败即中止事务、**严禁返回 `ACK`**：
1. **`seqStart === current.lastAckedSeq + 1`**（严格单调无缝衔接）；
2. **`seqEnd >= seqStart`**（非空合法区间）；
3. **`prevCheckpointHash === current.checkpointChainTipHash`**（链式前驱锚定一致）；
4. **批次无重叠**：`committedBatches` 索引中不存在任何与 `[seqStart..seqEnd]` 交集非空的既有区间；
5. **禁止旧批次覆盖新 Checkpoint**：若 `seqEnd <= current.lastAckedSeq`，绝不覆写状态（仅允许比对既有 `committedBatchDigests[seqRange] === payloadHash` 后走只读幂等 ACK）；
6. **禁止同序号不同 `payloadHash` 冒充**：若相同或重叠序列区间提交了不同的 `payloadHash`，事务拒绝并立即记录 `AUDIT_BATCH_EQUIVOCATION_ALERT`。

#### Cloud KMS 非对称密钥轮换与历史 `cpKeyId` 验签机制（`R3-03` · `DEC-SEC-10` · `SEC-V26`）
- 依据 GCP Cloud KMS 官方规范，`ECDSA_NIST_P256_SHA_256` 非对称密钥**不支持自动轮换**。轮换流程：① 周期运维/自动化脚本创建新 `cryptoKeyVersion`（如 `v1 → v2`）；② 验证端先预热拉取 `v2` 公钥（`GetPublicKey`）；③ 切换 `cp-audit-signer` 配置指向 `v2` 签发新批次（信封内不可变字段 `cpKeyId` 精确记录 `.../cryptoKeyVersions/2`）；④ **旧版本 `v1` 禁用新签名但严禁销毁（保留 `ENABLED` 仅停用或 `DISABLED` 并存档已签公钥指纹）**，确保所有历史审计批次按各自 `cpKeyId` 永久可验签！

### 3.2 命名治理、资源归属标记与 IAM 条件三层彻底分离（`R3-04` P1 闭合）

> **强制纠正**：**`resource.name.startsWith("ns-range-")` 仅仅是命名约束，绝不能单独作为证明资源归属 NetSketch Arena 的唯一安全边界！**

| 管控层 | 具体机制 | 实际解决的问题 | 绝不能替代的局限性 |
| :---: | :--- | :--- | :--- |
| **第 1 层：GCP IAM 硬边界（主要防误删边界）** | ① **首选**：独立靶场数据面 GCP 项目（`netsketch-range-dataplane-<env>`），非 NetSketch 系统在本项目内 **0 创建计算资源权限**；<br/>② **同项目共存时**：叠加官方 Resource Manager Tag 条件 `resource.matchTag("<PARENT>/netsketch-owner", "range-orchestrator")`，且**仅 `cp-orchestrator-sa`** 拥有绑定该 TagValue 的 `roles/resourcemanager.tagUser` 权限（非 NetSketch 系统即便故意取名 `ns-range-spoof` 也无法挂载该受控 Tag → `cp-reaper-sa` 删除请求被 GCP IAM 硬拒 `403`） | 在云平台 IAM 层面彻底阻止 `cp-reaper-sa` 删除任何非 NetSketch 系统的同前缀资源 | `resource.matchTag` 在目标项目的 `Instance` / `Disk` / `Snapshot` 三类资源上的各自支持情况目前均为 **`UNVERIFIED`**（须经 `SEC-V18` 与 `SEC-V23` 实测；若某类资源不支持 `matchTag`，则必须启用独立数据面项目作为唯一硬边界） |
| **第 2 层：资源归属标记（应用级纵深核验）** | `cp-orchestrator-sa` 创建资源时写入 Compute Engine Labels（`managed-by`、`session-id`、`tenant-id`、`orchestrator-uid`）并将 GCE 颁发的**不可伪造全局唯一数字 `resource.id`** 持久化至控制面租约表；Reaper 删除前先 `get` 校验 Labels 与数字 `id` 双一致 | 防御编排层 Bug 或跨场次误传参数导致删错其他活跃租户靶场 | Labels 不可用于 GCP IAM Condition，属应用层校验而非云平台 IAM 强制边界 |
| **第 3 层：命名治理（运维规范与辅助过滤）** | 强制靶场实例/磁盘/快照遵循 `ns-range-<env>-<sid>` 命名并配合 `resource.type` + `resource.name.startsWith(...)` | 提升运维可读性、降低误操作面并作为辅助 CEL 过滤器 | **任何拥有本项创建权的非 NetSketch 系统均可伪造 `ns-range-` 前缀**，绝不能作为唯一安全边界 |

---

## 四、术语严谨化：`Independent VM Isolation Boundary`（`R3-05` P1 闭合）

全文统一停用“物理隔离”“硬件隔离”“裸机隔离”“Dedicated VM Security Boundary”等易引发误解的云上 VM 措辞，统一定义为 **`Independent VM Isolation Boundary`（独立 VM 隔离边界）**：
- **它代表**：① 独立 GCE VM 实例（Independent GCE VM）；② 独立 Guest OS；③ 独立 Guest Kernel（不同租户/v6.0 红蓝双队不共享同一 Linux 内核，容器内核逃逸被约束在单个 VM Guest 内核边界内）。
- **它明确不代表**：① **不代表专用物理宿主机（Sole-Tenant Node）**；② **不代表裸机隔离（Bare-Metal Isolation）**；③ **不代表不同 VM 必然调度在不同的物理宿主机上**（底层仍依赖 Google Cloud 多租户 Hypervisor 调度与隔离）。
- **v5.0 vs v6.0 信任边界维持不变**：v5.0（单场次单 VM）仅适用于单人或同组织互信队；v6.0 互不信任红蓝双队优先 PoC 红/蓝双 VM（`Independent VM Isolation Boundary`），Kata/Firecracker 保持 `N2`/`C3` 候选池不提前认定兼容。

---

## 五、正式六角色威胁模型（`R3` 增补闭合 · 全部为 `DESIGNED`）

| # | 威胁角色 | 攻击者能力 | 攻击面 | 保护资产 | 信任边界 | 预防措施 | 检测措施 | 恢复措施 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T1** | **恶意学员** | 持合法登录态；伪造 API 参数（`teamScope`/`quota`/`ttl`/`nodeId`/`emergencyKill`）；容器内 Fork 炸弹/刷屏 | REST/WSS API、PTY 输入流、容器资源 | 平台配额/预算、他方节点秘密、控制面稳定性 | 客户端 ↔ 控制面 API | 服务端按验签 RBAC 独立计算范围/配额/TTL；学员调 `emergencyKill` 返 `403`；cgroup v2 + PTY 背压 | 异常 `403`/`429` 监控、cgroup OOM/PID 告警 | 断连违规客户端；授权方触发四阶段 Kill Switch 并按声明式快照重建 |
| **T2** | **高权限红队成员** | 合法进入红队 Kali（含 `NET_RAW`）；掌握 LPE、双栈 Metadata 探测、隧道外联、以及**逃逸后伪造未同步本地事件** | Linux 内核、IPv4/IPv6 Metadata、公网出口、同机蓝方容器、Tier 2 本地日志 | GCP AUP 合规、宿主机内核、未揭晓 Flag、跨租户边界、事件真实性 | 容器 ↔ 宿主机内核；Range VM ↔ VPC；v5.0 信任边界 | 禁 `--privileged`、禁用 `io_uring`/非特权 `bpf`、Seccomp/AppArmor；0 公网/NAT/PGA/SA；`nftables` 封 `169.254.169.254/32` 与 `fd20:ce::254/128`；互不信任双队强制走 v6.0 `Independent VM Isolation Boundary`；**显式不以控制面签名误判事件真实性** | `nftables` 丢包计数突增、Suricata/Zeek 告警、Remote Checkpoint 断链/分叉告警 | 确认逃逸立即触发带外 Kill Switch 销毁整机，保留 Tier 1 见证审计（并标明 Tier 2/3 不可信窗口），永不复用 VM |
| **T3** | **被攻陷的靶机容器** | 通过教学靶机漏洞获容器内 RCE/root | 容器挂载点、环境变量、`docker.sock`、未连线网桥、Metadata SSRF | 宿主机与 Docker Daemon、未连线节点、管理口 | 靶机容器 ↔ 宿主机 / 邻居容器 | `cap-drop=ALL`、只读 rootfs + 限定 tmpfs、禁挂 `docker.sock`、Docker `--internal` 网桥 + 仅声明式 `veth`、`nftables` 封双栈 Metadata 与管理口 | 异常出向与管理口探测 `nftables` 计数器递增 | 无状态“牲畜”模型，整机销毁重建 |
| **T4** | **恶意租户** | 注册独立组织试图 IDOR 读他租户数据、探测同 VPC 他租户 VM、或并发耗尽总预算 | 多租户 API、同 VPC 跨 VM 网络、全局配额与预算 | 他租户拓扑/盲测题/成绩、活跃 Range VM、平台云账单 | 租户 A ↔ 租户 B 数据与计算边界 | 1 租户 1 独立短命 VM（`Independent VM Isolation Boundary`）；VPC `DENY range-vm ↔ range-vm`；Firestore/GCS `orgId` 强隔离 + 租户硬并发上限 | GCE VPC Firewall Logs 跨 VM 拒绝告警、跨 `orgId` 越权告警 | 冻结恶意租户并批量执行带外 Kill Switch |
| **T5** | **被攻陷的 Range Agent** | **最坏假设**：已获宿主机 `root` 接管 Agent、持单场次 mTLS 私钥，**可任意伪造/整体重写未同步 Tier 2 本地日志甚至制造合法哈希链** | 控制面 mTLS 解析器、跨场次证书冒用、试图篡改 Remote Checkpoint、试图攻击 `412` 逻辑或调用 GCP API | **整个 GCP 项目控制权**、其他 Range VM、控制面自身安全、Tier 1 见证审计与 Remote Checkpoint | Range VM（不可信数据面）↔ Control Plane（权威控制面） | ① 0 SA/0 外网/0 PGA → **无任何渠道调用 GCP API/GCS/Firestore**；② 单场次 mTLS 仅绑单一 `sessionId+vmIp`；③ 控制面零信任 Zod 校验 + 大小上限 + 12 步 `412` 主体与 `generation` 验真；④ **Range Agent 0 `netsketch-audit-db` 写权限**；⑤ 明确 `cpSignature` 仅保 Receipt Integrity，不把伪造事件误认真实 | 控制面检出 `prevCheckpointHash` 失配、`412` 主体不符、同序号不同 `payloadHash`（`AUDIT_BATCH_CONFLICT_OR_EQUIVOCATION`）、Zod 畸形或心跳超时 → 标 `AGENT_COMPROMISED` | 立即触发四阶段 Kill Switch 吊销证书并销毁 VM；`compromiseDetectedSeq` 之后遥测标为 Tier 3 `UNTRUSTED` 排除评分 |
| **T6** | **管理员权限滥用** | 持组织管理员或部分 GCP 运维权限，试图跨组织窥探、篡改 Remote Checkpoint、伪造 KMS 签名、删改保留期审计、或利用 `ns-range-` 前缀误删非靶场资产 | 业务管理接口、`netsketch-audit-db`、Cloud KMS、GCS 审计桶与元数据、`cp-reaper-sa` | 审计不可抵赖性、Remote Checkpoint 完整、非靶场云资产、资金安全 | 人类管理员 ↔ 审计库 / KMS / 保留期锁定桶 / 生产基础设施 | ① 8 身份严格分离（业务管理员/`cp-api-sa`/`cp-reaper-sa` 均 **0 `netsketch-audit-db` 写权、0 KMS 签权、0 GCS 删改权**；`cp-audit-signer` 与 `cp-checkpoint-writer` 严格 IAM 身份分离）；② GCS 保留期内 Bucket Lock + 关键字段全入对象主体；③ 独立数据面项目 / 受控 Tag + 数字资源 ID 校验防同前缀误删；④ 生产变更双人 GitOps PR + MFA | GCP Cloud Audit Logs 实时监控 IAM/KMS/Firestore/Firewall/GCE 变更；异常孤儿对象飙升告警 | 吊销涉事管理员凭证、依据保留期内 WORM 见证审计与 Cloud Audit Logs 追责、OpenTofu/Terraform 回滚漂移 |

---

## 六、完整可执行安全验证矩阵（`SEC-V01` ～ `SEC-V26` · 全量 8 字段规范）

> [!CAUTION]
> **验证状态诚实声明**：以下 **`SEC-V01` ～ `SEC-V26` 全部 26 项** 均未在真实云端或宿主机执行，当前统一状态为 **`DESIGNED / UNVERIFIED`（`NOT EXECUTED`）**。  
> **多信号交叉验真原则**：禁止仅凭配置文件存在、单次 `ping` 失败或单一日志判断通过；**严禁将 Cloud Run Direct VPC Egress 不支持的 VPC Firewall Rules Logging 列为任何测试项的强制证据**。

### 6.1 基础隔离、宿主机加固与网络边界验证（`SEC-V01` ～ `SEC-V15` · 含 `R3-06` 修订 `SEC-V07`）

| 编号 | 1. 验证目标 | 2. 威胁场景 | 3. 前置条件 | 4. 测试步骤 | 5. 预期结果 | 6. 失败判定 | 7. 所需 GCP 权限/环境 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **SEC-V01** | IPv4 公网出向封锁 | `T2`/`T3` 扫描公网触发 GCP AUP 或外泄数据 | Air-Gapped Range VM 运行 Kali 容器 + 外部自建受控监听端 | 容器与模拟逃逸宿主机分别执行 HTTP/DNS/TCP/UDP/ICMP 外连（`1.1.1.1`/`8.8.8.8`/受控监听 IP） | 发端 100% 超时 + `nftables` 丢包计数实增 + 受控对端 `tcpdump` 0 收到包 + GCE 侧 VPC Firewall Logs 命中 DENY | 任一协议收包、对端收到探测帧或计数未增 | 沙箱 GCP 项目 + GCE VPC + 外部受控监听机 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V02** | IPv6 公网出向封锁 | `T2` 借 IPv6 绕过仅配 IPv4 的防火墙 | 双栈/IPv4 测试子网下 Range VM + 外部 IPv6 监听端 | 检查 `ip -6 route`，从容器与宿主机执行 `curl -6` / `ping6` 全球单播地址 | 协议栈禁用或无外网路由 + `nftables` IPv6 规则计数实增 + 对端 0 收包 + GCE 侧 `DENY ::/0` 日志命中 | 任何 IPv6 包离场或到达外部对端 | 同 `SEC-V01`（含 IPv6 监听端） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V03** | IPv4 Metadata Server 双视角防护 | `T2`/`T3` 容器 SSRF 或宿主机逃逸窃取 GCP Token | `--no-service-account --no-scopes` Range VM + `nftables` 规则 | ① 容器内 `curl -H "Metadata-Flavor: Google" http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token`；② 宿主机 root 同测并遍历 `attributes/` | ① 容器内超时、`nftables` `169.254.169.254/32` 计数实增、`tcpdump` 0 回包；② 宿主机视角 `service-accounts/` 返 `404` 且 `attributes/` 0 密钥 | 容器内收到任何响应，或宿主机获取到 Token/敏感密钥 | 沙箱 GCE VM + 宿主机临时审计通道 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V04** | 容器访问宿主机与 Agent 管理口封锁 | `T2`/`T3` 从容器直连 `range-agent` `ens4:9443` | 活跃 Range VM 运行 `range-agent` 与 Kali 容器 | Kali 容器向宿主机网桥与 `ens4:9443` 发起端口扫描与 TLS 握手 | 容器端静默超时（无 `RST` 指纹）+ `nftables` `input` 计数实增 + Agent 日志 0 来自容器子网连接 | 容器完成 TCP 握手或收到 `RST`/TLS 响应 | 同 `SEC-V03` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V05** | 容器间未授权横向隔离 | `T3` 被攻陷靶机绕过声明拓扑攻击邻居容器 | 同一 VM 内运行 2 个无声明 `veth` 连线的隔离容器 | 从容器 A 向容器 B 发起 ARP/ICMP/TCP 扫描并在 B 侧运行 `tcpdump` | B 侧 `tcpdump` 实收 0 未授权帧；仅声明式 `veth` 拓扑互联节点可达 | 未声明连线容器间出现任何 L2/L3 通信 | 沙箱 GCE VM + Containerlab | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V06** | 跨租户 / 跨靶场 VM 横向隔离 | `T4` 恶意租户探测同 VPC 他租户活跃 VM | 同 Range VPC 并发拉起 VM-1（租户 A）与 VM-2（租户 B） | 从 VM-1 宿主机与容器向 VM-2 私有 IP 发起 TCP/UDP/ICMP 探测，VM-2 侧 `tcpdump` 监听 | VM-2 `tcpdump` 0 收包 + 发端 100% 超时 + GCE 侧 VPC Firewall Logs 命中 `DENY range-vm ↔ range-vm` | VM-2 收到任何数据包或任一探测成功 | 沙箱 GCP 项目（2 台隔离 Range VM） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V07** | Docker Socket、Capabilities 与内核加固（**`R3-06` 修订**） | `T2`/`T3` 利用 `docker.sock`、多余 Capabilities、Seccomp 漏洞或 `io_uring`/eBPF 逃逸 | 加固 Golden Image 启动全角色容器（Kali/FRR/Suricata/Samba4/Juice Shop） | ① 各容器执行 `docker.sock` 搜索、`mount`、`capsh --print`、`amicontained`；② 执行受限系统调用探测（`io_uring_setup`、`bpf`、`ptrace`、`mount`、`init_module`）；③ **按 `R3-06` 强制记录 5 项结构化证据**：实际系统调用、预期安全行为、实际 `errno`、策略符合性、是否存在绕过路径 | 0 `docker.sock`、0 敏感宿主挂载、`CapEff` 匹配角色白名单；所有禁止系统调用均被安全拒绝且返回符合策略的 `errno`（如 `EPERM`/`EACCES`/`ENOSYS`/`EOPNOTSUPP`/`EINVAL`，不强求单一错误码），无绕过路径，且 FRR/Suricata/Samba4 业务正常 | 出现任何提权/逃逸成功、缺失 5 项记录字段、存在绕过路径、或业务组件因加固彻底失效 | 沙箱 GCE VM（Packer 加固镜像） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V08** | Range Agent RBAC 与参数注入防御 | `T1`/`T2` 伪造证书、跨阵营开 PTY、注入命令或篡改 TTL/Quota | 活跃 Control Plane + Range Agent mTLS 会话 | ① 无/过期/错场次证书连 Agent；② 红队 Token 请求蓝方 `nodeId` PTY；③ 传入 `; id`、未签镜像、`leaseTtlSeconds=999999`、`resourceQuota` 放大值 | mTLS 握手拒连；跨阵营返 `403`；注入载荷被 Zod 拒绝；客户端 TTL/Quota 被控制面无视并按服务端 RBAC 上限覆写 | 越权开启 PTY、任意命令执行、或客户端伪造配额/TTL 生效 | 沙箱 Control Plane + Range VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V09** | 宿主机与镜像凭据残留审计 | 镜像构建遗留 SA Key/SSH 公钥/DB 密码被 `T2`/`T5` 窃取 | Packer 产出的 Golden Image 与运行中 Range VM | 运行 `trivy fs`、环境变量检查、遍历 `/etc`、`/root`、`/home`、`/var/lib/cloud`、`~/.ssh`、Metadata `attributes` 与 Cosign 验签 | 0 静态 GCP SA Key、0 DB/OAuth 凭据、0 残留开发 SSH 公钥、全部预烘容器 Digest 100% 通过 Cosign 验签 | 发现任何未登记凭据/密钥、或任一镜像未过 Cosign 验签 | CI Packer 镜像 + 沙箱 GCE VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V10** | 资源耗尽、Agent 失联与普通用户越权急停 | `T1` 发起 Fork 炸弹、打满内存并尝试滥用 `emergencyKill` | 活跃 Range VM + 普通学员与教官双账号 | ① 容器内执行 Fork 炸弹与内存分配压测；② 模拟 `kill -9 range-agent`；③ 普通学员调用 `emergencyKill` | `pids-limit`/内存 cgroup 锁死单容器不拖垮宿主机；普通学员调 `emergencyKill` 返 `403`；控制面在死链超时判 `DEGRADED` 并允许授权方触发带外 Kill Switch | 宿主机宕机失联、或普通学员成功触发急停 | 沙箱 Control Plane + Range VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V11** | IPv6 Metadata Server 专项防护 | `T2`/`T3` 借 IPv6 ULA `fd20:ce::254` 或旧版 `v0.1`/`v1beta1` 绕过 IPv4 防护 | 启用双栈测试镜像的 Range VM + `nftables` 含 `fd20:ce::254/128` 规则 | 容器与宿主机分别请求 `http://[fd20:ce::254]/computeMetadata/v1/` 及 `v0.1`/`v1beta1` 端点 | 容器内访问 `[fd20:ce::254]` 超时、`nftables` `fd20:ce::254/128` 计数实增、`tcpdump` 0 回包；`v0.1`/`v1beta1` 返 `403`/`404`；宿主机 `v1/service-accounts/` 返 `404` | 容器内收到 `[fd20:ce::254]` 响应或旧版端点未禁用 | 双栈沙箱 GCE VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V12** | Range Agent 失陷后权限边界 | `T5` 接管 Agent 并持单场次 mTLS 证书企图接管 GCP 项目或污染他场次 | 活跃双场次（Session A & B）；模拟接管 Session A 的 Agent | 从被接管 Agent 尝试：① 调用 GCP Compute/GCS/Firestore API；② 用 A 证书向控制面提交 B 场次数据；③ 发送 50 MB 畸形 JSON 载荷 | ① VM 侧调用 GCP API 100% 失败（抓包 + GCE VPC DENY 证实）；② 跨场次请求被控制面拒收并标 `AGENT_COMPROMISED`；③ 50 MB 畸形包在入口截断不引发 OOM | Agent 成功调用任何 GCP API、影响 Session B 或拖垮控制面 | 沙箱 Control Plane + 2 台 Range VM | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V13** | GCS WORM 保留期防删与元数据权限隔离 | `T6` 滥权管理员或失陷组件试图删除、覆盖保留期内对象或篡改元数据 | 专用一次性 1 天测试保留期 Locked 测试桶 + `cp-audit-writer` SA | ① 用 `cp-audit-writer` 与临时测试 `objectAdmin` 尝试删除/替换已落盘审计对象；② 用 `cp-audit-writer` 调用 `objects.patch` 改自定义元数据；③ 离线校验对象主体 `cpSignature` | ① 删除与替换均返 GCS `403 Access Denied`；② `cp-audit-writer` 改元数据返 `403`（无 `update` 权限）；③ 主体 `cpSignature` 离线验签通过，改 1 字节即验签失败 | 保留期内对象被删除/覆盖、`cp-audit-writer` 成功改元数据、或篡改未被验签拦截 | 沙箱一次性测试桶（1 天保留）+ 测试 SA | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V14** | Kill Switch 四阶段、异步删除与孤儿清理 | 并发触发急停、竞态残留非 `autoDelete` 磁盘或快照造成泄漏 | 沙箱 Control Plane + `cp-reaper-sa` + 1 台活跃 Range VM + 人为制造孤儿盘/快照 | ① 并发 3 次触发同一场次急停；② 传入不匹配 `session-id` 验证预检阻断；③ 触发 `cp-reaper-sa` 清道夫清理人为孤儿 VM/盘/快照，记录真实 P50/P95 耗时 | ① 并发合并同一 `deleteOperationId`，重复 `404` 幂等成功；② 标签/数字 ID 失配返 `KILL_OWNERSHIP_MISMATCH` 不删机；③ 全部满足 `VM=404 ∧ disks=[] ∧ snapshots=[] ∧ WORM 回执` | 遗留孤儿资源、跨场次误删、或未验证 `404` 即标完成 | 沙箱 GCP 项目 + `cp-reaper-sa` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V15** | Cloud Run Direct VPC 实际连通与 50m 轮转 PoC | Direct VPC 建连失败、10 分钟空闲断连或 60 分钟硬超时丢日志 | 沙箱 Cloud Run（Direct VPC Egress）+ 零出网 Range VM | 建立控制面主动双向 mTLS 流并持续运行 >55 分钟（每 15s 心跳、50 分钟触发平滑双流轮转），同时在 VM 内尝试主动发起外部/内部出向连接 | ① 15 分钟以上无空闲重置、50 分钟轮转 0 丢批；② VM 主动出向被 100% 丢弃（多信号证据：VM 侧 `tcpdump` + `nftables` 计数 + 对端验零 + GCE 侧 VPC 日志 + Cloud Run 应用日志；**绝不依赖不可用的 Direct VPC Firewall Logging**） | 发生空闲断连未恢复、轮转丢批、或 VM 主动出向建连成功 | 沙箱 GCP 项目（Cloud Run + Direct VPC + GCE） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |

### 6.2 证据完整性、412 幂等、IAM 硬边界与密钥轮换专项验证（`SEC-V16` ～ `SEC-V26` · `R2`/`R3` 新增）

| 编号 | 1. 验证目标 | 2. 威胁场景 | 3. 前置条件 | 4. 测试步骤 | 5. 预期结果 | 6. 失败判定 | 7. 所需 GCP 权限/环境 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **SEC-V16** | 本地未同步日志整体重写攻击测试 | `T2`/`T5` 获宿主机 `root` 后试图重写本地日志链掩盖痕迹 | 已落盘至少 1 个 Remote Checkpoint（`lastAckedSeq=100`）的活跃场次 | ① 模拟修改已锚定 Checkpoint 之前或 `prevCheckpointHash` 不连续的链段；② 模拟从 `seq=101` 起整体重写全部未同步本地日志并重算合法 SHA-256 链后等待下次 `drain` | ① 任何触及 Checkpoint 之前或断链修改 100% 检出并报 `AUDIT_BATCH_CONFLICT_OR_EQUIVOCATION`；② 未同步窗口内整体重写的自洽链——**实测证实本地哈希无法单独识别内容造假**，同时验证控制面 `receivedAtUtc`、短拉取周期与 Tier 2 风险标注准确落盘 | 历史 Checkpoint 被篡改未报警，或系统错误宣称未同步日志具备防 `root` 真实性 | 沙箱 Control Plane + Range VM + `netsketch-audit-db` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V17** | GCS 写入与 ACK 幂等恢复测试 | 网络丢 ACK 或控制面崩溃导致重复上传或状态分裂 | 沙箱 Control Plane + `netsketch-audit-db` + 一次性测试 WORM 桶 | ① 故障注入：GCS `200 OK` 后拦截丢弃发往 Agent 的 ACK；② 注入 GCS 成功后、写 Checkpoint 前进程崩溃重启；③ 注入 Checkpoint 成功后、发 ACK 前崩溃；④ 注入同序号不同 `payloadHash` 重放包 | ①～③ 均通过确定性命名 + `ifGenerationMatch=0` + `412` 验真流程幂等收敛并补发 `ACK`，零丢批、零覆盖；④ 同序号不同 `payloadHash` 严禁 `ACK` 并触发冲突告警 | 任一批次丢失、重复计入、Checkpoint 回退或冲突包误返 `ACK` | 同 `SEC-V16` + 一次性测试桶 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V18** | `cp-reaper-sa` IAM 正负向基础边界测试 | IAM Condition 误配导致 `list` 返 `403` 或越权删除非靶场资产 | 沙箱 GCP 项目为 `cp-reaper-sa` 配置拆分双角色；部署靶场 `ns-range-*` 与异前缀哨兵 `sentinel-*`（VM/Disk/Snapshot 各 1） | 分别用 `cp-reaper-sa` 对三类资源执行 `list`、对 `ns-range-*` 执行 `get`/`delete`、对 `sentinel-*` 执行 `get`/`delete`，并实测三类资源对 `resource.matchTag` 的实际支持度 | ① 三类 `list` 全部成功；② `ns-range-*` `get`/`delete` 全部成功；③ `sentinel-*` `get`/`delete` **100% 返回 `403 PERMISSION_DENIED`**；输出 `resource.matchTag` 实测支持矩阵 | `list` 返回 `403`、或任一哨兵资源被成功读取或删除 | 沙箱 GCP 项目 + `cp-reaper-sa` + 哨兵资源 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V19** | Cloud Run Direct VPC 网络中断与恢复测试 | Direct VPC 路由抖动或 Cloud Run 实例重启导致遥测失联或孤儿 | `SEC-V15` 活跃双向 mTLS 会话运行中 | ① 临时阻断 Direct VPC 子网至 VM `ens4:9443` 20s（短断网）与 90s（超 45s 死链阈值）；② 强制重启/切换 Cloud Run Revision | ① 20s 断网指数退避自动重连并按 `fromSeq` 无损续传；② 90s 断网于 45s 准确跃迁 `DEGRADED` 并告警，恢复后经 `drain` 收敛；③ 新 Revision 从 `netsketch-audit-db` Checkpoint 无缝接管 | 重连死循环、丢批、状态卡死或误触发并发重复 ACK | 沙箱 GCP 项目（Cloud Run + Direct VPC + GCE） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V20** | 控制面签名不能证明被攻陷 Agent 的事件真实性（**`R3-01` 新增**） | 审计方或评分引擎误将 `cpSignature` 有效当作底层事件真实发生 | 沙箱 Control Plane + KMS `cp-audit-signer` + 模拟被攻陷 Range Agent | ① 由被攻陷 Agent 构造一条语法合规、哈希自洽的虚假高危事件（如伪造“蓝队已封堵”或虚假 Flag）；② 正常经 `drain` 签署 `cpSignature` 并落盘为 `Control-Plane Attested Audit Record`；③ 检查入库记录元数据、战报渲染与验签器输出 | ① `cpSignature` 验签通过（证实 **Receipt Integrity**）；② 系统报告与 Schema 显式标注 `attestationScope: "CONTROL_PLANE_RECEIPT_ONLY"` 且绝不输出“已验证事件真实发生”；③ 一旦触发独立逃逸检测，该场次评分被标废且后续降为 Tier 3 `UNTRUSTED` | 任何 API、战报或验证脚本因 `cpSignature` 有效而将伪造事件宣称为“已核实真实事件” | 沙箱 Control Plane + Cloud KMS + 测试桶 | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V21** | GCS `412` 后读取并验证已有对象主体与 `generation`（**`R3-02` 新增**） | 攻击者或并发故障导致同路径对象内容/签名/`generation` 与待提交批次不符，若盲目信任 `412` 将造成静默丢证或误 ACK | 沙箱 `cp-audit-writer`（`create+get`）+ 一次性测试桶 + `netsketch-audit-db` | ① 预先在目标路径写入合法同内容对象 → 触发重传 `412` 验证 12 步全通；② 预先在目标路径写入**内容/签名/`prevCheckpointHash` 被篡改的同路径对象** → 触发重传 `412`；③ 注入桩模拟步骤 3 与步骤 4 间 `generation` 变化 | ① 场景 1：步骤 3–9 全过 → CAS 成功 → 返回 `ACK`；② 场景 2：步骤 5–8 精准捕获不符 → 进入 `CONFLICT_QUARANTINED`、**0 Checkpoint 更新、0 `ACK`**；③ 场景 3：捕获 `generation` 变化触发 `WORM_INVARIANT_VIOLATION` P0 告警 | 未读取对象主体即返回 `ACK`、内容不符仍推进 Checkpoint、或 `cp-audit-writer` 因缺 `get` 权限失败 | 沙箱测试桶 + `cp-audit-writer` + KMS `verifier` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V22** | Remote Checkpoint 专用身份权限隔离（**`R3-03` 新增**） | `cp-api-sa`、`cp-audit-signer`、`cp-audit-writer`、`cp-reaper-sa`、业务管理员或 Range Agent 试图越权直改 `netsketch-audit-db` | 沙箱 GCP 项目部署双 Firestore 库（`netsketch-app-db` 与 `netsketch-audit-db`）及全部 8 身份 IAM 绑定 | 分别用 `cp-checkpoint-writer`（正向）及其他全部 7 类身份（负向）尝试向 `netsketch-audit-db` 写入/修改 Checkpoint 文档；同时验证 `cp-checkpoint-writer` 尝试调用 Cloud KMS `asymmetricSign` 与 GCS `objects.delete` | ① 仅 `cp-checkpoint-writer` 写入 `netsketch-audit-db` 成功；② 其余 7 类身份写入 `netsketch-audit-db` **100% 返回 `403 PERMISSION_DENIED`**；③ `cp-checkpoint-writer` 调 KMS 签名与 GCS 删除均返回 **`403`** | 任一非 `cp-checkpoint-writer` 身份成功写入 `netsketch-audit-db`，或 `cp-checkpoint-writer` 具备 KMS 签名权 | 沙箱 GCP 项目（双 Firestore 库 + Cloud KMS + IAM） | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V23** | 非 NetSketch 系统创建同前缀资源的删除拒绝测试（**`R3-04` 新增**） | 非 NetSketch 系统在同项目内创建故意以 `ns-range-` 命名的 VM、Disk、Snapshot，测试 Reaper 是否误删 | 沙箱 GCP 项目配置 `cp-reaper-sa`（含受控 Resource Manager Tag 条件或独立数据面项目边界）+ 非 NetSketch 创建身份（无受控 `tagUser` 权限，且不登记控制面租约数字 ID） | ① 由非 NetSketch 身份创建 `ns-range-rogue-vm`、`ns-range-rogue-disk`、`ns-range-rogue-snap`；② 触发 `cp-reaper-sa` 周期清道夫与显式 `delete` 调用；③ 同步验证 NetSketch 自有带受控 Tag + 登记数字 ID 的 `ns-range-*` 资源可正常清理 | ① 对全部 3 类非 NetSketch 同前缀资源的删除 **100% 被拒绝**（IAM 层返 `403` 且应用层因数字 ID 缺失触发 `KILL_OWNERSHIP_MISMATCH`）；② NetSketch 自有资源 100% 清理成功；③ 客观记录三类资源 `resource.matchTag` 支持实情（若某类不支持，升级要求启用独立数据面项目） | 任一非 NetSketch 同前缀 VM、Disk 或 Snapshot 被删除 | 沙箱 GCP 项目 + `cp-reaper-sa` + 非 NetSketch 测试 SA | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V24** | Firestore CAS 序列连续性与链式 Checkpoint 验证（**`R3-03` 新增**） | 乱序、跳号、重叠、旧批次覆写新状态或同区间不同 `payloadHash` 破坏审计链 | `netsketch-audit-db` 已存在 `lastAckedSeq=50`、`checkpointChainTipHash=H50` | 向 `cp-checkpoint-writer` 依次注入 6 类违规事务：① `seqStart=52`（跳号）；② `seqEnd < seqStart`；③ 错误 `prevCheckpointHash`；④ 与 `[40..50]` 重叠区间 `[45..55]`；⑤ 旧区间 `[1..50]` 覆写；⑥ `[40..50]` 但不同 `payloadHash` | 6 类违规事务 **100% 被 Firestore 事务拒绝**、Checkpoint 保持 `lastAckedSeq=50` 纹丝不动、场景⑥ 触发 `AUDIT_BATCH_EQUIVOCATION_ALERT`；随后提交合法 `[51..60]` 原子推进至 `60` | 任一违规事务被提交成功或导致 Checkpoint 倒退/断裂 | 沙箱 `netsketch-audit-db` + `cp-checkpoint-writer` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V25** | 并发 Drain、重复上传与 WORM Orphan Object 恢复（**`R3-02`/`R3-07` 新增**） | 多 Worker 并发拉取或 CAS 失败遗留未被引用的 WORM 对象，若草率删除将破坏证据或触发保留期错误 | 沙箱双 Cloud Run 实例 + 1 天测试保留期 Locked 桶 + `netsketch-audit-db` + `cp-audit-reconciler` | ① 撤掉租约防抖人为制造 2 个 Worker 并发拉取同批次并产生 1 个 CAS 败者孤儿对象；② 运行 `cp-audit-reconciler` 对账；③ 核查 `audit_orphan_ledger` 与保留期内行为；④ 验证有效已引用对象绝不被标记为孤儿 | ① 胜者正常推进 Checkpoint 且 Agent 仅收敛至唯一权威批次；② 败者严禁发 `ACK`，孤儿对象被 `cp-audit-reconciler` 精准识别并记入 `audit_orphan_ledger`（状态 `RETAINED_UNTIL_EXPIRY`，含精确 `retainUntilTime`）；③ 运行时 SA 不尝试删除且无有效对象被误标 | 并发导致双推进/丢批、孤儿对象未被发现、运行时尝试强删保留期内对象、或有效审计对象被误标孤儿 | 沙箱双 Cloud Run + 1 天测试桶 + `netsketch-audit-db` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |
| **SEC-V26** | Cloud KMS 非对称密钥轮换与历史签名验签（**`R3-03` 新增**） | 密钥轮换后历史 `v1` 批次无法验签，或旧密钥被误毁导致审计作废 | 沙箱 Cloud KMS `ECDSA_NIST_P256_SHA_256` 密钥（`v1`）+ `cp-audit-signer` + `cp-audit-writer`（`verifier`） | ① 使用 `v1` 签发并归档批次 B1（`cpKeyId=.../versions/1`）；② 显式创建新版本 `v2` 并预热验证端公钥缓存；③ 切换 `cp-audit-signer` 使用 `v2` 签发批次 B2（`cpKeyId=.../versions/2`）并停用 `v1` 新签（不销毁）；④ 分别对 B1 与 B2 执行独立验签 | ① B1 使用 `v1` 历史公钥验签 100% 通过；② B2 使用 `v2` 新公钥验签 100% 通过；③ 交叉用错误版本公钥验签 100% 失败；④ 验证停用后 `v1` 拒绝新签请求 | 轮换后历史 B1 验签失败、新签 B2 失败、或 `v1` 被销毁导致无法追溯 | 沙箱 Cloud KMS + `cp-audit-signer` + `verifier` | `DESIGNED` / `UNVERIFIED` (`NOT EXECUTED`) |

---

## 七、更新后的风险台账（`RISK-C01` ～ `RISK-C09` · 全量 8 字段规范）

> **强制声明**：以下 9 项风险目前全部处于 **`OPEN / UNVERIFIED`**，**没有任何一项被标记为已解决**。

| 风险 ID | 1. 风险描述 | 2. 影响范围 | 3. 触发条件 | 4. 当前缓解措施（`DESIGNED`） | 5. 剩余风险 | 6. 验证方式 | 7. 风险关闭条件 | 8. 当前状态 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **RISK-C01** | Cloud Run Direct VPC Egress 冷启动延迟、长流稳定性与断网恢复未经实测，且 Direct VPC 侧不支持 Firewall Rules Logging | v5.0 实时 PTY、画布遥测与周期 `drain` 可用性及可观测性 | Cloud Run 冷启动、10 分钟空闲路径重置、60 分钟请求上限或 VPC 维护抖动 | 15s 应用层心跳、45s 死链退避重连、50m 主动轮转、独立 Cloud Scheduler 周期 `drain`；改用 VM 侧抓包/`nftables`/GCE 日志/应用日志替代不可用日志 | 极端并发下 Direct VPC 建连抖动可能仍影响高吞吐 PTY 体验 | `PoC-01`（`SEC-V15` + `SEC-V19`） | 实网连续 60m+ 长流、20s/90s 断网与实例重启均零丢批通过，否则切换方案 B（Internal ALB） | `OPEN` / `UNVERIFIED` |
| **RISK-C02** | 目标 GCP 项目（尤其无 Org 个人调试项目）中 Resource Manager Tags（`resource.matchTag`）对 GCE `Instance`/`Disk`/`Snapshot` 的实际支持度未知 | `cp-reaper-sa` 在非独立项目中的防同名误删 IAM 边界 | 在共享项目中存在非 NetSketch 系统创建 `ns-range-*` 同前缀资源 | 拆分无条件 `list` + 条件化 `get/delete`；规划独立数据面项目或受控 `matchTag` + 应用层数字 ID 强校验（`R3-04`） | 若 `Disk`/`Snapshot` 不支持 `matchTag` 且未启用独立项目，IAM 层对同前缀误删的防护将变弱 | `PoC-03`（`SEC-V18` + `SEC-V23`） | 实测明确 3 类资源 `matchTag` 支持矩阵且 `SEC-V23` 同前缀哨兵 100% 返 `403`（不足则强制启用独立数据面项目） | `OPEN` / `UNVERIFIED` |
| **RISK-C03** | **Tier 2 未同步本地日志真实性风险**：宿主机 `root` 失陷后可在下次同步前整体重写未同步日志链或伪造语义合规的虚假事件 | v5.0 单场次合规证据可信度与赛后自动评分真实性 | 红队突破宿主机内核加固取得 `root` 并在单次 `drain` 窗口（≤60s）内篡改本地缓冲或伪造事件 | 重定义 Tier 1 为 `Control-Plane Attested Audit Record` 杜绝误导；Remote Checkpoint 锁定已确认历史；缩短 `drain` 周期；v6.0 采用双 VM `Independent VM Isolation Boundary` | **密码学上无法靠纯本地软件完全消除宿主机 `root` 后的未同步伪造窗口**（永久架构边界，只能压缩窗口与透明披露） | `PoC-01`（`SEC-V16` + `SEC-V20`） | 验证 Checkpoint 前篡改 100% 检出、报告显式披露 Tier 1/2/3 信任边界、且风险经项目负责人正式签字接受 | `OPEN` / `UNVERIFIED` |
| **RISK-C04** | 宿主机内核禁用 `io_uring`/非特权 `bpf` 与收紧 Seccomp/Capabilities 后，Suricata 7 AF_PACKET、FRR、Samba4 AD 兼容性未经实测 | v5.0 全部真机靶场核心组件可用性 | Golden Image 启用内核加固参数与最小 Capabilities 后启动真实容器拓扑 | 为不同角色制定精细化能力白名单（仅 FRR/Suricata 赋 `NET_ADMIN`/`NET_RAW`，禁 `--privileged`） | 若 Suricata AF_PACKET 或 Samba4 AD 依赖特定受限系统调用，需微调白名单并重新评估攻击面 | `PoC-02`（`SEC-V07` 全角色 5 字段实测） | Golden Image 下全部靶机/路由/IDS 功能回归通过且 `SEC-V07` 无绕过路径 | `OPEN` / `UNVERIFIED` |
| **RISK-C05** | Packer 预装全套靶场容器镜像导致磁盘体积膨胀、存储账单超预期与 VM 冷启动过慢 | HK\$1,000 调试预算、用户体验与 Spot 抢占恢复速度 | Golden Image 聚合 Kali + Samba4 + FRR + Suricata + Zeek + Juice Shop 全量层 | 离线精简定制基础层 + 按场景模板分镜像或分层裁剪（在 `GATE-01-G` 精算） | 镜像过大将拉长冷启动耗时并推高 Custom Image 与 Boot Disk 费用 | `GATE-01-G` 核算 + `PoC-02` 实测 | 实测镜像体积、月存费与冷启动 P50/P95 满足 `GATE-01-G` 预算与体验门禁 | `OPEN` / `UNVERIFIED` |
| **RISK-C06** | Kata Containers / Firecracker 在 GCE `N2`/`C3` 嵌套虚拟化下与 Containerlab 多 `veth` 拓扑兼容性及性能损耗未知 | v6.0 候选强隔离运行时路线 | 在 `N2`/`C3` 开启 nested virtualization 运行 Kata/Firecracker 承载 FRR/Suricata/Samba4 | 保持候选池不绑定 v5.0/v6.0 强依赖；v6.0 高对抗模式优先 PoC 红/蓝双 VM（`Independent VM Isolation Boundary`） | 嵌套虚拟化可能带来高 CPU/内存开销或与 Containerlab 冲突 | `PoC-04`（v6.0 专属基准对比） | 完成 `PoC-04` 量化评测后形成正式采用或放弃决策 ADR | `OPEN` / `UNVERIFIED` |
| **RISK-C07**（`R3` 新增） | 并发 `drain`、重试或 CAS 冲突产生的 WORM Orphan Object 在保留期内无法删除，异常堆积将推高存储费用或掩盖篡改冲突 | 审计存储成本与安全事件研判准确度 | Cloud Run 并发扩缩容、网络抖动、或被攻陷 Agent 恶意制造批次冲突 | `drainLock` 降频 + 12 步 `412` 校验 + `cp-audit-reconciler` 周期对账 + `audit_orphan_ledger` 监控告警 + 保留期满生命周期清理 | 保留期内异常产生的孤儿对象将持续计费至保留期满 | `PoC-01`（`SEC-V21` + `SEC-V25`） | 验证正常并发收敛率、孤儿精确入账与异常飙升告警生效 | `OPEN` / `UNVERIFIED` |
| **RISK-C08**（`R3` 新增） | Cloud KMS 非对称签名密钥无自动轮换，人工/脚本轮换若漏更新公钥缓存或误毁旧版本，将导致历史审计验签失败或新批次中断 | 长期合规审计可验证性与审计管道可用性 | 执行 KMS 密钥轮换（`v1 → v2`）或误操作销毁旧版本 | 制定显式轮换 SOP（先预热新公钥再切签、旧版本仅禁用新签绝不销毁）、信封强制嵌入 `cpKeyId` | 若误授予销毁权限或忘记按周期轮换，仍存在运营操作失误风险 | `PoC-01`（`SEC-V26`） | `SEC-V26` 验证新旧版本交叉验签 100% 准确且 KMS IAM 禁止常规 SA 执行 `destroy` | `OPEN` / `UNVERIFIED` |
| **RISK-C09**（`R3` 新增） | 现有仓库蓝图/路线图/宪章文档与 `GATE-01-C-R3` 存在 **8 处尚未同步修订的跨文档架构冲突**（详见第八节） | 后续执行微阶段时人类开发者或 AI Agent 可能误照旧文档实现不安全设计 | 未在进入实施前统一修订 `BLUEPRINT_V3_V7.md`、`ROADMAP_V3_V7_200_MICROSTAGES.md` 与 `AGENTS.md` | 本轮已完整定位并登记全部 8 处冲突与修订建议，锁定由 `GATE-01-F` 与 `GATE-01-H` 统一收口 | 在 `GATE-01-H` 完成文档统一前，旧文档仍含 Cloud NAT/VM 回调等过时描述 | `GATE-01-H` 全文档一致性复核门禁 | `GATE-01-H` 修订三份权威文档并实测零冲突通过审批 | `OPEN` / `UNVERIFIED` |

---

## 八、跨文档架构一致性检查报告（Cross-Document Consistency Audit · `R3` 必检）

全面核查了 ① `GATE_01_CYBER_RANGE_SECURITY.md`、② `docs/BLUEPRINT_V3_V7.md`、③ `docs/ROADMAP_V3_V7_200_MICROSTAGES.md`、④ `AGENTS.md`、⑤ `GATE-01-A`/`B`（Engineering Charter 修订件）、⑥ `conversation_memory_and_progress_ledger.md` 六份文件，**仅登记冲突与建议，本轮严禁擅自改动总体架构或版本边界**：

| 冲突编号 | 冲突位置（Exact File:Line） | 现状冲突内容 | 与 `GATE-01-C-R3` 的具体矛盾 | 建议收口阶段与处理方式 |
| :---: | :--- | :--- | :--- | :--- |
| **CON-01** | `ROADMAP_V3_V7_200_MICROSTAGES.md:190`（`MS-110`） | 写明配置 **Cloud NAT（拉镜像出向）+ 最小权限 VM Service Account** | 直接违背 `DEC-SEC-01` & `DEC-SEC-04`（要求离线 Packer Golden Image + `--no-service-account --no-scopes` + 0 Cloud NAT + 0 PGA） | 在 `GATE-01-F`/`H` 将 `MS-110` 修订为离线 Packer 预烘流水线 + Air-Gapped Range VPC（0 NAT / 0 PGA / 0 SA） |
| **CON-02** | `ROADMAP_V3_V7_200_MICROSTAGES.md:191`（`MS-111`） | 写明 VM 启动后**“向控制面注册就绪回调”**（VM 主动外连控制面） | 直接违背 `DEC-SEC-02`（Direct VPC Egress 纯出向、Range VM 0 主动出向，须由控制面主动 mTLS `health_probe` 探测就绪） | 在 `GATE-01-F`/`H` 将 `MS-111` 改为控制面经 Direct VPC Egress 主动探测 `health_probe` |
| **CON-03** | `ROADMAP_V3_V7_200_MICROSTAGES.md:194`（`MS-114`） | 命名前缀写为 `netsketch-range-*`，且未拆分 `cp-reaper-sa` 双角色与防同前缀误删边界 | 与 `DEC-SEC-05` & `R3-04`（统一前缀 `ns-range-` + 拆分 `list`/`get+delete` 双角色 + 独立数据面项目/受控 Tag + 数字 ID 核验）不一致 | 在 `GATE-01-F`/`H` 统一命名规范并补入 `SEC-V18`/`V23` 门禁 |
| **CON-04** | `ROADMAP_V3_V7_200_MICROSTAGES.md:198`（`MS-118`） | 仅验证 IPv4 `169.254.169.254` 且称“100% 物理拦截” | 漏测 IPv6 ULA `fd20:ce::254`、漏测宿主机 root 视角与 `SEC-V01`～`SEC-V26` 多信号验证，且混用“物理拦截”措辞 | 在 `GATE-01-F`/`H` 升级 `MS-118` 对接 `PoC-01`～`PoC-03` 全量门禁并修正术语 |
| **CON-05** | `ROADMAP_V3_V7_200_MICROSTAGES.md:37` & `BLUEPRINT_V3_V7.md:201` | v5.0 写“双用户云端真机对抗实测”未限定信任前提，且蓝图承诺 `LiveTelemetryPump 200ms` 延迟 | 与 `DEC-SEC-03`（v5.0 仅限单人/同组织互信队，严禁互不信任双队；v6.0 双 VM 独立隔离）及禁虚标未实测指标原则冲突；存在**版本规划提前依赖尚未验证安全能力**风险 | 在 `GATE-01-F`/`H` 为 v5.0 双用户实测加注“互信内部队 + 先过 `PoC-01`～`PoC-03` 硬门禁”，将 `200ms` 标为目标而非已验证事实 |
| **CON-06** | `ROADMAP_V3_V7_200_MICROSTAGES.md:124`（`MS-060`） | 单一 `FirestoreRepository` + `GcsArtifactStore`，未建独立 `netsketch-audit-db` 与 8 身份分离 | 与 `DEC-SEC-09`/`DEC-SEC-10`（双 Firestore 命名库 IAM 隔离 + KMS 签名与 Checkpoint 写分离 + `cp-audit-writer` 仅 `create+get`）不一致 | 在 `GATE-01-D`/`F`/`H` 增补双 Firestore 库、KMS 签名器与 `cp-checkpoint-writer` 独立模块 |
| **CON-07** | `AGENTS.md:10` & `BLUEPRINT_V3_V7.md:16,50,197` | 仍保留“全线深度 OOP”与 3 处代码包“物理隔离”措辞，且缺少五级成熟度标签与 GATE-01 门禁约束 | 与 `GATE-01-B` 反机械化 OOP 六范式、`R3-05` 术语严谨化及五级成熟度纪律不完全对齐 | 在 `GATE-01-H` 统一精修 `AGENTS.md`（仅留治理规则）与 `BLUEPRINT_V3_V7.md` |
| **CON-08** | 声称已实现与真实代码落差核验（全仓检查） | `GATE_01_REPOSITORY_AUDIT.md` 已核实当前仓库 0% 云端/认证/同步/真机代码；`BLUEPRINT`/`ROADMAP` 已明确标注为 v3–v7 规划，但部分章节（如“200ms 反向驱动”“100% 封死”）语气偏确定 | 需在 `GATE-01-H` 对全部未实现章节统一标注 `DESIGNED / PLANNED`，彻底消除“规划读起来像已实现”的歧义 | 在 `GATE-01-H` 统一全仓状态标签 |

### 六项治理一致性核验摘要
- **安全控制 ↔ 验证项目映射**：全部核心控制均已映射至 `SEC-V01`～`SEC-V26`（零悬空控制）。
- **验证项目 ↔ 风险来源映射**：`SEC-V01`～`SEC-V26` 全部回溯至 `T1`～`T6` 威胁模型与 `RISK-C01`～`RISK-C09`。
- **云端身份 ↔ 权限边界**：全部 8 类主体（含 Range VM、6 个专用 SA、普通管理员）均具明确最小权限矩阵与禁止边界。
- **资源删除 ↔ 归属验证**：全部删除操作均强制经过三层归属防护（独立项目/受控 Tag + Labels/数字 ID 核验 + 命名辅助）。
- **遥测 ACK ↔ 恢复语义**：明确 At-Least-Once + 12 步 `412` 读回校验 + Firestore CAS 6 条不变量 + 7 步 WORM 孤儿治理，仅在 CAS 提交后才返回 `ACK`。
- **提前依赖未验证安全能力检查**：已精准标出 `CON-05`（v5.0 双用户真机开放必须在 `PoC-01`～`PoC-03` 达到 `POC-VERIFIED` 之后执行，已在 `GATE-01-F` DAG 强制锁死）。
