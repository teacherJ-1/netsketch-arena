# ADR-005：GCP 区域选型、实时一致性架构与 `HK$1,000` 五道硬控成本治理

- **Decision ID**: `DEC-CLD-01`, `DEC-CLD-02`, `DEC-CLD-07`, `DEC-COST-01`, `DEC-COST-02`（承接 `GATE-01-D-R2` + `GATE-01-G`）
- **原始方案**：在 `asia-east2`（香港）或未区分区域阶梯部署；假定双命名 Firestore 数据库各自享有免费层；将 Cloud Run WebSocket 简化为“空闲即 \$0”；早期引入 Cloud NAT 与 Memorystore Redis；将未核实 `HK$2,000+` GCP 赠金视为可用资金且把 Billing Budget 告警视作硬止损。
- **发现的问题**：
  1. `asia-east2` 属 Cloud Run Tier 2 计价区（活跃计算高出 ~40%）；
  2. Firestore 每项目至多 1 个库享免费额度，后续命名库无免费层；保守预算须按 `netsketch-app-db` 与 `netsketch-audit-db` 均从第 1 笔计费；
  3. 存在打开 WebSocket 连接的 Cloud Run 实例持续活跃计费（忘关 1 个浏览器标签页 24×7 运行月烧约 `HK$536`）；且 `--max-instances=1` 在发布/尖峰期可能短暂略超，不能充当单实例安全锁；
  4. Socket.IO Redis Streams Adapter 的 Connection State Recovery 并非总能成功，且跳过中间件会使断连期被封禁用户绕过权限检查；
  5. GCP Billing Budget 告警**绝不会自动停机或封顶扣费**，真正击穿 `HK$1,000` 的是忘关 VM（`~HK$763/月`）、常驻 Redis（`~HK$279/月`）、孤儿磁盘与未清理 Packer 镜像。
- **候选替代方案**：
  - 方案 A：合并业务库与审计库以蹭免费层 + 长期开启 Memorystore Redis + 依赖 Budget 邮件告警；
  - 方案 B：保留双命名库安全隔离但诚实全额预算 + 优选 **`asia-east1`（Tier 1）** + 零 Cloud NAT（`--vpc-egress=private-ranges-only`）+ 通过 `IRealtimeBroker` 延迟 Memorystore Redis 至多实例生产（启用时强制 `skipMiddlewares: false` + 3 层 `roomSeq` 恢复）+ 3 级房间写入防 Firestore 热点 + **严格按已确认 `HK$1,000` 五阶段封顶（隔离未核实 `HK$2,000+` 赠金）+ 五道真实硬控制（Service Quotas + 20m WS 空闲断连 + 15m Reaper + 生命周期清理 + Pub/Sub 软熔断）** + 切分 v7 商业生产 OPEX。
- **技术对比**：

| 维度 | 方案 A | 方案 B（选定） |
| :--- | :--- | :--- |
| 安全边界 vs 诚实账单 | 为省钱破坏审计隔离，仍藏隐性常驻费 | 保留双库强隔离，单场 60m 真机约 `HK$1.40–2.10` 且账目零隐瞒 |
| 24×7 闲置底租 | 高（Redis + NAT + 未控镜像 > `HK$400/月`） | 极低（全调试期固定存储底租 `≤ HK$60/月`） |
| 防失控真实性 | 仅靠告警邮件无法阻止暴涨 | 事前配额硬顶 + 20m WS 断连 + 15m 外部清道夫自动止损 |

- **最终决定**：采纳**方案 B**。
- **决策依据**：Google Cloud 官方定价文档（Cloud Run Tier 1/2 & WebSockets、Firestore Named Databases、Compute Engine `e2-standard-4`/PD/Custom Images、Memorystore、Cloud NAT、Billing Budgets）与 Socket.IO 官方文档。
- **风险**：Billing 上报存在分钟至小时级延迟（`RISK-G01`）；Spot VM 价格动态波动与抢占（`RISK-G04`）；Firestore 索引写入放大倍数待实测（`RISK-G06`）。
- **验证状态**：`DESIGNED / UNVERIFIED`（`CLOUD-V01`～`V04`, `V13`, `V15`, `V18` 与 `COST-V01`～`V08` 均为 `NOT EXECUTED`）。
- **未来重新评估条件**：当线上并发进入多实例阶段或企业客户指定香港本地数据驻留（`asia-east2`）时，依据真实监控指标重新核准 Memorystore Redis、Global LB 与区域溢价月度 OPEX。
