# ADR-004：控制面见证审计记录、GCS `412` 12 步幂等恢复与 WORM 孤儿治理

- **Decision ID**: `DEC-SEC-07` ～ `DEC-SEC-10`（承接 `GATE-01-C-R3` `R2`/`R3` 修订）
- **原始方案**：在 Range Agent 本地用 SHA-256 哈希链直接承诺防篡改；将 Bucket Lock 笼统描述为“永久不可篡改”；遇到 GCS `ifGenerationMatch=0` 返回 `412` 时直接假定上传已成功并向 Agent 返回 ACK；用普通业务库和统一服务账号记录审计 checkpoint；简单删除并发产生的孤儿对象。
- **发现的问题**：
  1. 宿主机 root 失陷的攻击者可在日志同步前整体重写本地未同步哈希链并伪造事件——**Receipt Integrity（接收完整）绝不等同于 Event Authenticity（事件真实发生）**；
  2. Bucket Lock 仅在设定保留期内保护对象不被删除或替换，自定义对象元数据对 `storage.objects.update` 持有者仍可变，且绝非无条件“永久不可篡改”；
  3. HTTP `412` 仅表示目标对象名已存在，**绝不证明已有对象主体内容、摘要或签名与待提交批次一致**；
  4. 共享业务身份或允许业务/Reaper 修改 checkpoint 会破坏审计证据独立性；
  5. WORM 保留期内孤儿对象无法删除，简单删除既不可行也可能误删仍被有效引用的审计对象。
- **候选替代方案**：
  - 方案 A：仅靠本地哈希链 + 遇 412 直接 ACK；
  - 方案 B：确立 Tier 1 为 **`Control-Plane Attested Audit Record`**（明示不等于独立事件真实性证明，联动 `AGENT_COMPROMISED` 废除场次成绩）+ Cloud KMS（`ECDSA_NIST_P256_SHA_256`，专用 **`cp-audit-signer`** + 历史 `cpKeyId` 轮换）+ 专用 **`cp-audit-writer`** 执行 **12 步 GCS `412` 读回主体与 `generation`/`payloadHash`/`seq`/`prevCheckpointHash`/`cpSignature` 全量核验（对 `netsketch-audit-db` 零写权）** + 唯一授权 **`cp-checkpoint-writer`** 执行独立 `netsketch-audit-db` 6 条不变量事务 CAS 与 `audit_orphan_ledger` 登记（`SEC-V22`）+ **`cp-audit-reconciler`** 只读对账 + **`cp-audit-retention-gc`** 满期清理。
- **技术对比**：

| 维度 | 方案 A（旧方案） | 方案 B（12 步读回 + 专用审计库 CAS + 孤儿账本，选定） |
| :--- | :--- | :--- |
| 信任声明诚实度 | 过度承诺抗宿主 root | 严格区分 Receipt Integrity vs Event Authenticity |
| 并发 `412` 安全性 | 可能对不一致/被覆盖对象误发 ACK | 读回校验全部一致且 CAS 成功后方返 ACK，冲突立即阻断 |
| 权限隔离 | 业务/KMS/审计权限混同 | **`cp-audit-signer` / `cp-audit-writer` / `cp-checkpoint-writer` 三权彻底分离**，Agent 与业务 API 零写权 |
| 交付语义 | 虚称 `exactly-once` | 诚实声明至少一次交付（At-Least-Once）+ 幂等去重 |

- **最终决定**：采纳**方案 B**，并在调试环境仅使用 1 天测试保留期隔离桶验证（严禁在调试期锁死长周期生产 Bucket Lock）。
- **决策依据**：Google Cloud Storage Bucket Lock / Preconditions (`ifGenerationMatch`)、Cloud KMS Asymmetric Signing（无自动轮换需显式轮换）与 `GATE-01-C-R2`/`R3` 审计要求。
- **风险**：Tier 2 未同步本地缓冲在宿主机 root 失陷瞬间仍可能丢失或被伪造（残余风险 `RISK-C01`，只能通过缩短批处理窗口 + 失陷作废成绩缓解）。
- **验证状态**：`DESIGNED / UNVERIFIED`（`SEC-V16`/`V17`/`V20`～`V26` 均为 `NOT EXECUTED`）。
- **未来重新评估条件**：若未来企业客户要求硬件级宿主机完整性证明（Attestation），可评估 GCP Confidential VMs（AMD SEV-SNP）+ 远程证明服务增强 Event Authenticity。
