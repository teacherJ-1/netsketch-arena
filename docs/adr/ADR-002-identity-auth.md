# ADR-002: 用户身份认证体系、RFC 8252 桌面 Loopback PKCE 与三态解耦同步策略

- **状态**: Accepted
- **对应微阶段**: `MS-003`（阶段一 · v3.0.0）
- **日期**: 2026-12-27
- **遵循宪章**: [AGENTS.md](../../AGENTS.md) · [BLUEPRINT_V3_V7.md](../BLUEPRINT_V3_V7.md) · [ADR-001](./ADR-001-monorepo-oop.md)

---

## 一、背景与核心工程安全诉求

NetSketch Arena 正在从纯离线单机仿真工具演进为支持**「本地离线永久可用 + 云端历史沙盘跨设备漫游 + 公网红蓝对抗 + 未来企业私有化部署」**的商业级网络安全训练平台。身份与同步子系统必须同时满足五项硬性约束：

1. **Google 账号原生低摩擦登录**：无缝协同 Google Cloud 生态，支持队员在桌面端与 Cloud Web 平台一键使用 Google 账号登录并漫游云端历史沙盘；
2. **纯离线本地历史永久开放**：无论是否联网或是否登录，本地沙盘保存、读取与离线演练永不设限；
3. **调试期与正式期一键解耦切换（`SyncPolicyGuard`）**：开发调试阶段允许免登录上传/下载云端沙盘验证联调，正式发版后可通过单一配置开关锁死「仅登录 Google/SSO 账号允许云端同步」，且必须由**客户端 + 云端服务端双层权威校验**（杜绝纯前端 UI 隐藏式伪鉴权）；
4. **严守 Electron 沙盒与零内嵌登录底线**：现行 [electron/main.cjs](../../electron/main.cjs) 已开启 `sandbox: true`、`contextIsolation: true`、`setWindowOpenHandler -> deny` 与外部导航拦截，认证方案必须完全兼容该安全锁并遵守 Google 禁止内嵌 WebView/BrowserWindow 登录的强制政策；
5. **深度 OOP 独立解耦可复用**：沉淀为 Layer 0 零内部依赖独立包 `@netsketch/auth-kit`，未来新项目可直接引入复用，并在 v6.0 零改业务代码无缝插拔企业私有化 Keycloak / SAML 2.0 / AD / LDAP。

---

## 二、开源社区成熟认证体系与标杆案例对比

调研对比了当前业界最成熟的 3 套主流身份认证体系及自研方案（结合 Google 官方 `Sign In With Google` 架构规范、RFC 8252 标准及 NestJS / Cloud Run / Electron 真实生产实践）：

| 对比维度 | **方案 A：Google Identity Services (GIS) / Identity Platform + `google-auth-library` + `openid-client`** | **方案 B：Better Auth（开源 TS 框架）** | **方案 C：Keycloak（CNCF / Red Hat 自托管 IAM）** | **方案 D：自研账号密码表 + 手写 OAuth/JWT** |
| :--- | :--- | :--- | :--- | :--- |
| **定位与许可** | Google 官方标准身份体系 + Apache-2.0 / MIT 标准客户端库 | MIT 开源 TypeScript 认证框架（`@better-auth/electron` + NestJS 适配） | Apache-2.0 企业级全功能 IAM（Java/Quarkus） | 无成熟维护（**最差选择，明确否决**） |
| **业界标杆案例** | Duolingo、NYTimes、Lyft；桌面 RFC 8252 Loopback PKCE 标杆：**VS Code、Postman、GitHub Desktop、Linear、`gcloud` CLI** | 新兴 Next.js / Drizzle / Postgres TypeScript SaaS 项目 | 金融/政府/军工/大型安全公司内网靶场、Red Hat OpenShift | 易出现时序/重放/凭据泄露 CVE |
| **GCP 云端成本与运维（对标 HK\$1,000 预算）** | ✅ **极优**：Google/邮件等消费级登录 **50,000 MAU/月永久免费**；零自建数据库与常驻实例运维，与 Cloud Run Scale-to-Zero + Firestore 完美契合 | ⚠️ **隐性基础设施成本高**：强依赖关系型数据库（PostgreSQL 连接池 + 定时清理过期 Session），Cloud SQL 24×7 常驻将无谓消耗调试预算 | ❌ **v4.0 过重**：需常驻 JVM/Quarkus 容器 + PostgreSQL + TLS/CVE 维护；但对 **v6.0 私有化内网**不可替代 | ❌ 安全维护与合规审计成本极高 |
| **Electron 桌面端安全模型** | ✅ **RFC 8252 黄金标准**：系统浏览器 + `http://127.0.0.1:<port>` 临时回环 + PKCE `S256` + `safeStorage`，零破坏现有沙盒锁 | ⚠️ `@better-auth/electron` 默认依赖自定义协议深链（`app://`），需 OS 注册表配置且存在协议抢注面（需叠加 PKCE 防护） | ✅ 标准 OIDC 公开客户端，与方案 A 共享完全相同的 RFC 8252 Loopback PKCE 桌面链路 | ❌ 高风险 |
| **与 NestJS 控制面共存摩擦** | ✅ **零摩擦**：标准 NestJS Guard + `google-auth-library` / `openid-client` 验签，不干预 Fastify/Swagger 管线 | ⚠️ NestJS 集成须全局关闭 `bodyParser: false` 让 Better Auth 接管原始流，与常规 NestJS/Fastify 校验管线存在摩擦 | ✅ 标准 OIDC JWKS 验签，NestJS 侧零侵入 | ❌ 高耦合 |
| **企业 SAML 2.0 / AD / LDAP 私有化能力** | ⚠️ Identity Platform 支持云端 OIDC/SAML（50 MAU 免费，超出 \$0.015/MAU），但无法直连纯内网断网 AD/LDAP | ⚠️ 依赖企业插件与自建 Postgres | ✅ **行业唯一王者**：原生一等公民支持 SAML 2.0、OIDC、Active Directory / LDAP / Kerberos 联邦与数据零出境 | ❌ 无法交付企业客户 |

---

## 三、最终架构决策（Accepted）：双态渐进认证 + 统一 `IIdentityProvider` 抽象

严格遵循「**开源成熟现货第一**」与「**最小幅度精修共存**」原则，采取**协议标准化、两端各取最优、云端与私有化插拔共存**策略：

### 决策 1（Cloud Web 端 · v4.0）：采用 IETF `draft-ietf-oauth-browser-based-apps` Pattern A（BFF § 6.1）
- **认证闭环**：`cloud/web-portal/` 动态按 `onload` 加载官方 **Google Identity Services (GIS)** SDK（`https://accounts.google.com/gsi/client`）→ 用户点击登录（或 One Tap / FedCM）获取 ID Token → 立即 `POST /api/v1/auth/session` 发往同源 NestJS Cloud Run 控制面 → 服务端使用官方 **`google-auth-library`**（开启 Google Identity Platform 多源登录时切换为官方 `firebase-admin`）针对 Google 公钥 JWKs 校验签名、`iss`、`aud`、`exp`、`nonce` 及可选企业域名 `hd` → 建立服务端会话并下发首方 **`HttpOnly; Secure; SameSite=Lax`**（同源纯 API 场景可收敛为 `SameSite=Strict`）会话 Cookie。
- **硬性防 XSS / 防重登死循环红线**：
  - **严禁**把任何 ID Token / Access Token / Refresh Token 写入 `localStorage` 或 `sessionStorage`；
  - **严禁**引入已废弃的 `gapi.auth2` 或过期参数 `use_fedcm_for_prompt`（FedCM 已在 GIS 中默认开启）；
  - 服务端响应头**必须**同时配置精确 CSP 与 COOP，避免 GIS 弹窗静默失败：
    ```http
    Content-Security-Policy: script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/;
    Cross-Origin-Opener-Policy: same-origin-allow-popups
    ```
  - 用户主动登出时，**必须**调用 `google.accounts.id.disableAutoSelect()` 并请求 `POST /api/v1/auth/logout` 吊销服务端会话（彻底解除账号绑定时追加 `google.accounts.id.revoke()`），防止 One Tap / FedCM 触发自动重登死循环。

### 决策 2（Electron 桌面端 · v4.0）：采用 RFC 8252 Loopback（`127.0.0.1`）+ PKCE `S256` + `safeStorage`
- **零削弱既有桌面安全锁**：绝不在 `BrowserWindow` 中内嵌第三方登录页，完全维持 [electron/main.cjs](../../electron/main.cjs) 现有 `sandbox: true`、弹窗拒绝与外部导航封锁；
- **为何首选 Loopback `127.0.0.1` 而非 Custom URI Scheme**：
  1. 桌面操作系统上任意第三方程序均可抢注自定义协议（Scheme Squatting），而 `127.0.0.1:<ephemeral-port>` 由主进程独占绑定，登录结束或超时立即关闭端口；
  2. Google OAuth Desktop Client 原生符合 RFC 8252，自动放行 `http://127.0.0.1` 任意临时端口，开发态与生产态一致，无注册表/Info.plist 污染；
  3. 强制启用 **PKCE `S256` + 高熵随机 `state` + `nonce`**，由成熟开源 **`openid-client`** 统一驱动——即便本机有恶意软件截获回调 `code`，缺少仅存于主进程内存的 `code_verifier` 也绝无法换取令牌。
- **加密凭据落盘**：独立模块 `electron/authOAuthLoopback.cjs` 完成系统浏览器（`shell.openExternal`）授权与令牌交换后，仅将 Refresh Token 交由 `electron/secureVault.cjs` 调用 Electron 官方 **`safeStorage`**（Windows DPAPI / macOS Keychain / Linux `libsecret`）加密存储；渲染进程永远只拿到最小化会话摘要，不接触明文长期 Refresh Token。

### 决策 3（v6.0 企业私有化部署）：Keycloak 通过同一 `IIdentityProvider` 无缝插拔
- 面向金融/政府/涉密安全团队私有化交付时，在 `cloud/onprem/` 随 Docker Compose / Helm 一键拉起 **Keycloak**（对接客户现网 SAML 2.0 / Active Directory / LDAP / Kerberos）；
- 因为桌面端与控制面均基于标准 OIDC (`openid-client`) 构建，只需在 `@netsketch/auth-kit` 启用 `OidcSamlIdentityProvider` 并配置客户 `issuerUrl`，**同步引擎、战报、云沙盘与 UI 零行改动即可切换至企业 SSO**。

---

## 四、深度 OOP 独立解耦架构：`@netsketch/auth-kit` 与三态 `SyncPolicyGuard`

依据 [ADR-001](./ADR-001-monorepo-oop.md)，`@netsketch/auth-kit` 位于 **Layer 0（零内部业务依赖）**，确保未来任意新项目均可 `npm install @netsketch/auth-kit` 开箱即用：

```mermaid
classDiagram
  class IIdentityProvider {
    <<interface>>
    +readonly providerId: string
    +signIn(options?: SignInOptions) Promise~AuthSession~
    +refresh(session: AuthSession) Promise~AuthSession~
    +signOut(session: AuthSession) Promise~void~
    +verifyAccessToken?(token: string) Promise~VerifiedPrincipal~
  }

  class ITokenVault {
    <<interface>>
    +save(key: string, secret: string) Promise~void~
    +load(key: string) Promise~string | null~
    +delete(key: string) Promise~void~
  }

  class WebGoogleBffProvider
  class ElectronLoopbackPkceProvider
  class OidcSamlIdentityProvider
  class ElectronSafeStorageVault
  class MemoryOnlySessionVault

  class SyncPolicyGuard {
    -policy: CloudSyncPolicyMode
    +evaluate(op: SyncOperation, session: AuthSession | null) SyncPolicyDecision
    +assertCloudAllowed(op: SyncOperation, session: AuthSession | null) void
  }

  class AuthSessionManager {
    -provider: IIdentityProvider
    -vault: ITokenVault
    -guard: SyncPolicyGuard
    +getSession() AuthSession | null
    +signIn() Promise~AuthSession~
    +signOut() Promise~void~
    +canAccessCloud(op: SyncOperation) SyncPolicyDecision
    +dispose() void
  }

  IIdentityProvider <|.. WebGoogleBffProvider
  IIdentityProvider <|.. ElectronLoopbackPkceProvider
  IIdentityProvider <|.. OidcSamlIdentityProvider
  ITokenVault <|.. ElectronSafeStorageVault
  ITokenVault <|.. MemoryOnlySessionVault
  AuthSessionManager --> IIdentityProvider
  AuthSessionManager --> ITokenVault
  AuthSessionManager --> SyncPolicyGuard
```

### 三态解耦策略契约（`SyncPolicyGuard` — 本地永久开放，云端双端受控）

| 策略模式 (`CloudSyncPolicyMode`) | 适用阶段 | 本地离线历史 (`ILocalSaveStore`) | 云端上传 / 异地下载 (`ICloudSaveAdapter`) | 服务端 NestJS 权威守卫行为 |
| :--- | :--- | :---: | :---: | :--- |
| **`offline_only`** | 纯离线 / 断网演练 | ✅ **永久开放** | ❌ 禁止（不发起任何网络请求） | 本地模式不连接云端 |
| **`debug_anon_cloud`** | v3.0–v4.0 开发调试期（默认） | ✅ **永久开放** | ✅ 允许已登录实名同步；**同时开放未登录调试同步** | 未登录请求隔离写入 `anon:<device-hash>` 调试命名空间，施加速率/体积上限，绝不污染实名用户云保险库 |
| **`prod_auth_required`** | 正式商业发布（单一环境变量切换） | ✅ **永久开放** | 🔒 **仅允许通过 Google / Enterprise SSO 验签的会话** | 未携带有效服务端会话 Cookie 或已验签 Bearer Token 的云同步请求**一律直接返回 `HTTP 401 Unauthorized`** |

---

## 五、安全威胁防护矩阵、双语化契约与回退方案

### 5.1 关键威胁与架构级防护
| 潜在威胁 | 架构级根治措施 |
| :--- | :--- |
| XSS 窃取 Web 端 JWT / Refresh Token | Web 端严格采用 BFF Pattern A + `HttpOnly; Secure; SameSite` Cookie，前端 JS 零持有长期令牌 |
| Electron 恶意本地程序抢注协议或偷取 `code` | 放弃全局自定义协议作为首选，改用 `127.0.0.1` 临时独占端口 + 强制 PKCE `S256` + 单次 `state` 校验 + 超时自毁 |
| 绕过前端隐藏按钮直调云端上传接口 | `SyncPolicyGuard` 同时作为客户端策略门禁与 NestJS `CloudSyncPolicyGuard` 服务端守卫，配置 `prod_auth_required` 后服务端硬拒 `401` |
| 本地磁盘明文泄露桌面登录凭据 | 强制通过 Electron `safeStorage`（OS DPAPI / Keychain / `libsecret`）加密落盘，不支持明文降级写盘 |
| 登出后 One Tap / FedCM 死循环重登 | 登出钩子强制先执行 `google.accounts.id.disableAutoSelect()` 再吊销服务端会话 Cookie |

### 5.2 实时彻底双语化前置契约
- `@netsketch/auth-kit` 作为纯逻辑 OOP 能力包，**严禁在异常或状态对象中硬编码中英文 UI 文案**，全部输出强类型标准机器码（如 `AUTH_CLOUD_LOGIN_REQUIRED`、`AUTH_PKCE_TIMEOUT`、`AUTH_CALLBACK_STATE_MISMATCH`、`AUTH_WORKSPACE_DOMAIN_DENIED`）；
- 上层桌面端与 Cloud Web 在 `MS-041`–`MS-050` 阶段落地登录组件与权限提示时，必须同步写入 `en-US`（**100% 纯英文，0 中文字符残留**）与 `zh-CN`（**极客友好中文**）双语词典并由单测锁死。

### 5.3 回退方案
- 若未来某商业分支完全脱离 Google Cloud 且主库全面迁至 PostgreSQL，可在**不修改任何上层业务代码、不破坏 `SyncPolicyGuard` 与本地离线历史**的前提下，新增 `BetterAuthIdentityProvider` 实现 `IIdentityProvider` 并替换后端认证模块，保持极低的迁移与维护成本。
