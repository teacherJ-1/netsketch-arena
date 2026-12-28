# ADR-002：跨端身份认证边界（Web BFF / Electron PKCE）与双轨云同步引擎

- **Decision ID**: `DEC-CLD-03` ～ `DEC-CLD-09`（承接 `MS-003` + `GATE-01-D-R2`）
- **原始方案**：复用单一认证模型覆盖 Web 与 Electron；依赖 `SameSite=Lax` Cookie 承担 CSRF 防护；将 Google 账号 2SV 直接等同应用级 MFA；使用字段黑名单脱敏上传沙盘；仅用简单 SHA-256 摘要做同步，未明确 GCS 孤儿 Blob 回收。
- **发现的问题**：
  1. `SameSite=Lax` 不是完整 CSRF 防护，且缺失 Session Fixation 轮换与严格 CORS；
  2. 混淆了 Google Provider Token 与 NetSketch 服务端自有应用会话令牌（Refresh Token Family 轮换与 Reuse Detection 必须由 NetSketch 控制面维护）；
  3. Google 2SV 无法替代应用侧认证新鲜度（$now - auth\_time \le 900\text{ s}$）与认证强度（`AAL2`/Step-Up）核验；
  4. 黑名单脱敏会在新增字段时发生静默泄漏；
  5. 先写 GCS 再 Firestore CAS 必然在并发失败/重试时产生孤儿 Blob；SHA-256 仅能做内容寻址与完整性校验，不可当加密或防篡改存储。
- **候选替代方案**：
  - 方案 A：纯前端 SPA 存 JWT 于 `localStorage` + 黑名单脱敏；
  - 方案 B：Web 同源 BFF（Cookie + CSRF Token + Origin/Referer + Session 轮换）与 Electron RFC 8252 Loopback PKCE + `safeStorage` 共享抽象契约但隔离凭据生命周期 + NetSketch 独立 15m AT / 14d RT Family + Schema Allowlist 脱敏 + RFC 8785 JCS + `STAGED/COMMITTED/ORPHAN_CANDIDATE` 5 源引用 GC。
- **技术对比**：

| 维度 | 方案 A（SPA Token + 黑名单） | 方案 B（双端隔离 BFF/PKCE + Allowlist + 5 源 GC，选定） |
| :--- | :--- | :--- |
| XSS / CSRF 抗性 | 差（XSS 直接窃取长命 Token） | 高（HttpOnly Cookie + CSRF Token + Origin + 轮换） |
| 令牌盗用发现 | 无法检测 RT 重放 | 14d RT Family 轮换 + Reuse Detection 全族吊销 |
| 隐私泄漏防护 | 黑名单易被新字段绕过 | Zod Schema Allowlist 默认拒绝未知与敏感字段 |
| 孤儿存储安全 | 易误删有效版本或无限堆积 | 5 源引用核查 + 宽限期后由 `cp-blob-gc-sa` 幂等清理 |

- **最终决定**：采纳**方案 B**，保留解耦三态 `SyncPolicyGuard`（调试期 `debug_anon_cloud`，生产锁死 `prod_auth_required`，本地离线历史永久开放）。
- **决策依据**：IETF OAuth 2.0 for Browser-Based Apps (BFF)、RFC 8252 (Native Apps)、RFC 8785 (JCS) 及 `GATE-01-D-R2` 独立审查结论。
- **风险**：本机 `safeStorage` 仅保护静态磁盘不防本机活跃恶意进程；大规模拓扑（>500 节点）三向语义合并延迟需压测（`RISK-D03`～`D09`）。
- **验证状态**：`DESIGNED / UNVERIFIED`（`CLOUD-V05`～`V11`, `V14`, `V16`, `V17` 均为 `NOT EXECUTED`）。
- **未来重新评估条件**：若 v6.0 企业大客户要求原生硬件 FIDO2 WebAuthn 绑定本机设备证书，可在 `IIdentityProvider` 与 `StepUpEvidence` 扩展新 Assurance 等级而零破坏既有契约。
