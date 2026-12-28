# ADR-003：Live Cyber Range 零凭据宿主机隔离、控制面发起 mTLS 与 Kill Switch

- **Decision ID**: `DEC-SEC-01` ～ `DEC-SEC-06`（承接 `GATE-01-C-R3`）
- **原始方案**：靶场 VM 使用 Cloud NAT 在 `cloud-init` 阶段拉取公网镜像、携带最小权限 VM Service Account、启动后主动向 Cloud Run 回调就绪；仅拦截 IPv4 `169.254.169.254`；使用单角色 `cp-reaper-sa` 按 `netsketch-range-*` 前缀删除实例；将 v6 双 VM 误称为“物理隔离”。
- **发现的问题**：
  1. Cloud NAT + 携带 VM SA 使被攻陷靶场宿主机仍可能窃取云凭据或滥用公网出口违背 GCP AUP；
  2. 遗漏 IPv6 Metadata ULA 地址 `fd20:ce::254`（并非 `fe80::/10` 链路本地）；`disable-legacy-endpoints=TRUE` 并未关闭 `v1` Metadata Server；
  3. Cloud Run Direct VPC Egress 是单向出站（Egress-Only），不能充当普通 Cloud Run 服务的私有入站通道，且不支持 VPC Firewall Rules Logging；
  4. 单靠资源名称前缀无法防止误删同项目非 NetSketch 同前缀资源，且 `compute.*.list` 在项目级求值不能与条件 `get/delete` 混放同一 IAM 绑定；
  5. 普通容器共享宿主机内核，无法隔离互不信任的红蓝高对抗对手；“物理隔离”用词不严谨（共享公有云物理宿主机）。
- **候选替代方案**：
  - 方案 A：普通单 VM Docker 容器 + Cloud NAT + VM SA；
  - 方案 B：在 GCE E2 上直接启用 Kata Containers / Firecracker；
  - 方案 C：专用靶场项目隔离 + Packer 离线预烘焙黄金镜像 + **`--no-service-account --no-scopes` / 0 NAT / 0 公网 IP / 0 PGA** + 宿主机双栈 `nftables`（IPv4 `169.254.169.254` + IPv6 `fd20:ce::254`）纵深防御 + **控制面经 Direct VPC Egress 主动发起双向 mTLS** + 4 阶段 Kill Switch（`REVOKE→ISOLATE→DELETE→VERIFY`）与 **`cp-reaper-sa` 拆分双角色** + 明确 v5 单 VM 仅限同组织受信任切磋、v6 升级双 VM **`Independent VM Isolation Boundary`**（Kata/Firecracker 维持候选 `UNVERIFIED`）。
- **技术对比**：

| 维度 | 方案 A（旧方案） | 方案 B（E2 跑 Kata/Firecracker） | 方案 C（Packer 零 SA + 控制面发起 mTLS + v6 双 VM，选定） |
| :--- | :--- | :--- | :--- |
| 宿主机失陷云凭据风险 | 高（带 VM SA） | 依赖嵌套虚拟化 | 极低（核心防护无 SA/无静态云凭据 + 双栈 nft 纵深） |
| GCE E2 硬件兼容性 | 兼容 | **不兼容**（GCE E2 不支持嵌套虚拟化，需 N2/C3） | 完全兼容标准 GCE E2 Spot，成本可控 |
| 高对抗红蓝隔离边界 | 仅容器命名空间（不足） | 强（但运维与兼容未验） | v5 明示单 VM 受信任边界；v6 双 VM 独立 Guest OS/Kernel |

- **最终决定**：采纳**方案 C**；强制 `MS-118` 实测全部 `SEC-V01`～`V26` 作为解锁真实攻防演练的绝对硬阻断门禁。
- **决策依据**：Google Cloud GCE Metadata/IAM Conditions/Direct VPC Egress/Nested Virtualization 官方文档及 `GATE-01-C` R1–R3 独立安全审查。
- **风险**：Packer 黄金镜像体积与冷启动耗时未测（`RISK-C05`）；加固内核下 Suricata/FRR/Samba4 兼容性未测（`RISK-C04`）；Direct VPC Egress 长连接稳定性未测（`RISK-C02`）；Resource Manager Tags 对 GCE 磁盘/快照条件支持未测（`RISK-C03`）。
- **验证状态**：`DESIGNED / UNVERIFIED`（`SEC-V01`～`V26` 均为 `NOT EXECUTED`）。
- **未来重新评估条件**：当 v6/v7 客户需要单 VM 内同时运行互不信任微靶场且愿承担 N2/C3 机器溢价时，再启动 Kata/Firecracker 专项 PoC。
