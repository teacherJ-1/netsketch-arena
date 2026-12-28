> **归档说明**：历史草稿归档（Pre-GATE-01 初版整改方案，已被统一后的 `docs/ROADMAP_V3_V7_200_MICROSTAGES.md` 取代，已脱敏）

# NetSketch Arena 长期工程实施总纲（v3.0.0 → v7.0.0 · 五大阶段 × 200 个微阶段）

> **配套架构蓝图**：[netsketch_v3_v7_architecture_blueprint.md](./artifacts/INITIAL_BLUEPRINT_DRAFT_PRE_GATE01.md)（全系统组件、协议、26 项成熟开源技术栈、跨端联动与托管/预算分析详版）  
> **目标规模**：**5 大版本代际（v3.0.0 / v4.0.0 / v5.0.0 / v6.0.0 / v7.0.0）× 硬性 200 个专一微阶段（`MS-001` ～ `MS-200`）**  
> **六大工程铁律（第一优先原则，适用于所有人类与 AI Agent）**：
> 1. **深度 OOP 独立解耦**：本地、云端 Web、控制面、真机代理、用户登录、同步引擎、检测内核、官网全线贯彻 OOP 聚合根 + 抽象接口 + 依赖注入，任何基础包可直接抽出复用到贵司新项目；
> 2. **开源成熟现货第一（Mature OSS First）**：每个大模块动工前必先执行 `[开源调研]` 微阶段，优选社区最成熟方案与参考案例，排错优先查社区方案，最小幅度精修共存、绝不魔改成熟技术栈；
> 3. **最小幅度精修共存**：通过 OOP Adapter/Facade 让成熟体系和平共存，绝不大刀阔斧改造；
> 4. **架构勘误透明原则**：如发现架构中存在错误，允许修改，但修改后**必须详细说明修改原因以及改之后的效果**；
> 5. **逐微阶段全方位复测、即改即停与标准汇报**：每个微阶段完成后**必须自己仔细全方位复测一遍，有错立刻改正，复测通过后立刻停止继续**，完整总结做了什么、达到了什么效果、用了哪些东西、涉及哪些技术栈、以及双语化核查情况，经审核通过后再启动下一微阶段；
> 6. **实时彻底双语化（Per-Stage Strict Bilingual i18n）**：本地应用、用户登录、云端 Web 与官网的所有展示型 UI/文案必须随步同步完成双语化——英文版 100% 纯英文（0 中文残留），中文版以地道中文为主可留必要专业英文缩写，且每步汇报必说明是否涉及双语化及 EN/ZH 双版本完成度。

---

## 总览：五大阶段分配表（精确 200 个微阶段）

| 大阶段 | 目标版本 | 战略里程碑主题 | 微阶段编号 | 数量 | 目标采购评分 |
| :--- | :---: | :--- | :---: | :---: | :---: |
| **大阶段一** | **v3.0.0** | 全景蓝图深研、全栈开源调研 ADR、P0 止血、OOP 真接线、手绘科技视觉重塑、真实攻防底座与正规桌面安装器 | `MS-001` ～ `MS-040` | **40** | **63.6 → 82** |
| **大阶段二** | **v4.0.0** | 独立 OOP 用户认证包（Google 登录 + 解耦三态策略）、本地+云端双轨同步、NestJS 云端权威控制面与高颜值手绘科技 Cloud Web 平台 | `MS-041` ～ `MS-080` | **40** | **82 → 89** |
| **大阶段三** | **v5.0.0** | 混合数据面驱动、`@xterm/xterm` 真终端、Containerlab/FRR/Suricata/Zeek/Samba4 AD 真机容器代理、GCP 按需 Spot 编排与**双用户云端真机对抗实测** | `MS-081` ～ `MS-125` | **45** | **89 → 94** |
| **大阶段四** | **v6.0.0** | 蓝队检测工程工作台（Suricata/Sigma/YARA-X）、C2/DPI 行为对抗、官方 MITRE ATT&CK STIX 2.1 + 紫队编排、现网反向导入、无头 CI CLI 与 Keycloak 企业 SSO | `MS-126` ～ `MS-165` | **40** | **94 → 96** |
| **大阶段五** | **v7.0.0** | 公司首个商业旗舰产品官网（Astro + Starlight · GCP Cloud CDN）、生产 `prod_auth_required` 锁死、全平台签名安装实测与 98+ 商业总验收 | `MS-166` ～ `MS-200` | **35** | **96 → 98+** |
| **合计** | **v3→v7** | **完整商业级精英网络安全实战靶场产品矩阵** | **`MS-001` ～ `MS-200`** | **200** | **98+ / 100** |

---

## 🔷 大阶段一（v3.0.0）：蓝图深研、开源选型、P0 止血、手绘科技视觉与正规桌面底座（`MS-001` – `MS-040`）

### 1A · 未来全景架构蓝图与全栈开源社区调研 ADR（`MS-001` – `MS-012`）
- **MS-001** `[架构设计]` 固化仓库级《全景未来架构蓝图》至 `docs/BLUEPRINT_V3_V7.md` 与 `docs/adr/README.md` 索引，锁定全仓 OOP 包依赖矩阵与 400 行护栏基线。
- **MS-002** `[开源调研]` 调研成熟 Monorepo 包治理方案（npm workspaces vs pnpm vs Turborepo）及业界案例，沉淀 `docs/adr/ADR-001-monorepo-oop.md`（优先采用零侵入 `npm workspaces` 保持最小改动共存）。
- **MS-003** `[开源调研]` 调研成熟用户认证体系（Firebase Auth / Google Identity Platform vs Better Auth vs Keycloak + RFC 8252 Loopback PKCE 案例），沉淀 `docs/adr/ADR-002-identity-auth.md`。
- **MS-004** `[开源调研]` 调研标准 X.509 / JWT 开源库（`@peculiar/x509` + `jose` vs `node-forge`），验证 WebCrypto + Node 双端兼容与许可证，沉淀 `docs/adr/ADR-003-x509-jose.md`。
- **MS-005** `[开源调研]` 调研真交互式终端与图形表格成熟组件（`@xterm/xterm` + `Rough.js` + `TanStack Table` + `ECharts`），沉淀 `docs/adr/ADR-004-ui-terminal-stack.md`。
- **MS-006** `[开源调研]` 调研 NestJS + Fastify + Socket.IO + Yjs + Zod + Pino + OpenTelemetry 云端控制面成熟参考架构，沉淀 `docs/adr/ADR-005-cloud-control-plane.md`。
- **MS-007** `[开源调研]` 调研真实容器靶场生态（Containerlab + FRR + Suricata 7 + Zeek + Samba4 AD/GOAD + OWASP Juice Shop + OpenCanary）与隔离安全模型，沉淀 `docs/adr/ADR-006-live-cyber-range.md`。
- **MS-008** `[开源调研]` 调研蓝紫队检测标准工具链（Suricata 离线校验、`pySigma`/`sigma-cli`、YARA-X、`attack-stix-data`、Atomic Red Team、SARIF 2.1.0），沉淀 `docs/adr/ADR-007-detection-attack.md`。
- **MS-009** `[开源调研]` 调研 Google Cloud 托管策略（GitHub Pages vs Cloud Run/Firebase Hosting + OpenTofu/Terraform + Spot GCE TTL 防失控），沉淀 `docs/adr/ADR-008-gcp-hosting-budget.md`。
- **MS-010** `[开源调研]` 调研正规桌面应用打包与安全权限标准（`electron-builder` NSIS/DMG/`.deb`、`electron-updater`、`safeStorage`、Authenticode 签名），沉淀 `docs/adr/ADR-009-desktop-packaging.md`。
- **MS-011** `[开源调研]` 调研官方旗舰产品官网成熟框架（Astro 5 + `@astrojs/starlight` vs Next.js，对标 HTB Enterprise / Tailscale / Fly.io），沉淀 `docs/adr/ADR-010-official-website.md`。
- **MS-012** `[架构设计]` 制定《手绘科技漫绘战术蓝图设计规范书》（`docs/DESIGN_SYSTEM_SKETCH_TECH.md`），定义色彩令牌、线稿规范、Gemini 生图 Prompt 模板与三端复用契约。

### 1B · P0 致命漏洞清零、OOP 核心全量真接线与安全联机（`MS-013` – `MS-020`）
- **MS-013** `[安全修复]` 清理仓库误提交的 `Microsoft/Windows/PowerShell/ModuleAnalysisCache` 垃圾文件；同步 `SECURITY.md` 版本矩阵与真实安全边界说明。
- **MS-014** `[缺陷修复]` 修复 `src/workspaces/pvp-arena/PvpArenaWorkspace.tsx` 5/5 失效的 `ARENA_PRESET_IDS`，新增单元测试锁定所有工作台引用预设 ID 100% 存在。
- **MS-015** `[安全修复]` 在 `src/engine/arena/sealedChallenge.ts` 与 `sealedVaultRuntime.ts` 彻底删除静态密钥派生函数 `deriveCapsuleKey` 与明文泄露的 `blackBoxCapsule`，升级至 `version: 2` 严格主密钥归档 + 服务端权威内存盲测，并诚实重写 `SealedChallengePanel.tsx` 文案。
- **MS-016** `[核心OOP]` 在 `src/engine/arena/types.ts`、`permissions.ts`、`arenaIntentExecutor.ts` 新增权威 `pentest_op` Intent，解除 `ProPentestSection.tsx` 远程客户端禁用锁，让所有渗透动作均发射真实可抓包 `SimPacket` 并权威裁决 `room.flagCaptured`。
- **MS-017** `[核心OOP]` 完善 `src/core/arena/ArenaMatchSession.ts` 并正式接入 `useLanArena.ts` 与 `PvpArenaWorkspace.tsx`，实现**房主参战也严格走双世界脱敏投影**，彻底根除房主透视作弊。
- **MS-018** `[核心OOP]` 将 `src/core/network/NetworkWorld.ts` 与 `src/core/compute/ComputeClusterRuntime.ts` 正式接入生产工作台（`net-sim` 与 `compute-grid`），消灭孤岛类，补齐 OOP 生命周期 `dispose()` 回收单测。
- **MS-019** `[安全加固]` 新增 `electron/lanTlsCert.cjs`（基于 `@peculiar/x509` 或纯 Node 合法 X.509 自签名 ECDSA P-256 证书与指纹），升级 `electron/lanArenaServer.cjs` 与 `lanNodeBridge.cjs` 为 HTTPS 优先 + Fragment `#t=` + `POST /api/arena/auth` 交换 `HttpOnly; Secure; SameSite=Strict` Cookie。
- **MS-020** `[测试验收]` 编写 `tests/unit/m3.p0.security.test.ts` 全量锁定本批次全部 P0/双世界/HTTPS 回归，`npm run check && npm run build` 绿灯验收。

### 1C · 视觉高颜值重塑：彻底替换红狐/猫头鹰，落地手绘科技漫绘风（`MS-021` – `MS-028`）
- **MS-021** `[视觉UI]` 抽离并重构 `src/styles/tokens.css`、`primitives.css`、`layout.css`：打造高密度「暗夜蓝图黑板」与「复古工程手绘稿纸」双主题令牌，收紧圆角、微墨影与等宽遥测字体层级。
- **MS-022** `[视觉UI]` 接入成熟开源 `roughjs` 封装轻量化手绘科技矢量装饰原语（工程图纸折角、微手绘分割线与战术框选边框），严控 60 FPS 渲染开销。
- **MS-023** `[视觉UI]` 使用官方 Gemini API（`gemini-nano-banana-3`, `1K`）生成并目检验收全新 16:9 手绘科技漫绘风主视觉横幅 `public/assets/tactical_blueprint_banner.png`（替代童话风 `comic_banner.png`）。
- **MS-024** `[视觉UI]` 使用 Gemini API（`gemini-nano-banana-3`, `1K`）生成并验收红/蓝战术阵营手绘科技徽记 `red_ops_crest.png` 与 `blue_soc_crest.png`，彻底下线并替换原卡通红狐狸 / 蓝猫头鹰。
- **MS-025** `[视觉UI]` 分批使用 Gemini API（`gemini-nano-banana-3`, `1K`）重绘核心网络与攻防设备等距手绘科技线稿（第一批 7 枚：`red_attacker`、`blue_firewall`、`router`、`switch`、`server`、`vpn_gateway`、`pc`）并逐张目检去瑕疵。
- **MS-026** `[视觉UI]` 重绘云原生与无线/IoT 硬件手绘科技线稿（第二批 6 枚：`load_balancer`、`cdn_edge`、`dns_root`、`wifi_ap`、`cellular_5g`、`iot_hub`），更新 `deviceCatalog.ts` 与视觉一致性校验。
- **MS-027** `[视觉UI]` 改造 `CanvasNodeLayer.tsx`、`TopBar.tsx`、`ArenaMatchHud.tsx`、`HubWorkspace.tsx`、`WelcomeModal.tsx` 与中英 i18n（`en-US.ts`、`zh-CN.ts`、`scenarioLabels.ts`、`detectLocale.ts`）：全面去幼稚 Emoji 与红狐/猫头鹰称谓，替换为手绘矢量微型角标与专业攻防术语。
- **MS-028** `[测试验收]` 同步更新 RTL 组件与 i18n 测试，通过 Playwright 抓取亮/暗双主题 5 大工作台真实截图并人工逐屏视觉验收。

### 1D · 攻防内核真实化重构与成熟密码学库接入（`MS-029` – `MS-035`）
- **MS-029** `[核心OOP]` 构建 `src/core/security/HostSecurityModel.ts`：为 `HostNode` 建模显式 CVE 漏洞清单（含修补态）、账户口令策略/SSH 公钥/锁定阈值/MFA 与红队凭证库（Credential Loot），完全向后兼容既有拓扑存档。
- **MS-030** `[核心OOP]` 重构 `src/engine/pentest/exploitEvaluator.ts`、`pentestEngine.ts`、`pentestPolicy.ts`：按真实漏洞与服务端口（SSH:22/SMB:445/RDP:3389/HTTP/S）评估利用，彻底废除「开 HTTPS 修目录穿越」「任意端口开放即横向必成」等失真逻辑。
- **MS-031** `[核心OOP]` 改造 `src/engine/terminalNetCommands.ts` 与 `httpServiceHandler.ts`：实现真实 SSH 22 端口 + 口令/私钥/凭证鉴权；引入成熟 `jose` 库重构 JWT 鉴权与 `alg:none`/弱密钥演练；升级 CSPRNG 128-bit Session Token 与结构化模拟数据库 SQL 注入表。
- **MS-032** `[核心OOP]` 构建 `src/core/security/BehaviorAnomalyTracker.ts` 重构 `ipsSpanStage.ts`：用滑动窗口真实行为检测（SYN 速率、多端口扫描、认证爆破）彻底替代 `ctx.attackKind` 上帝视角标签；严格锁死 `canInspectL7` TLS 解密代理 CA 边界。
- **MS-033** `[核心OOP]` 引入成熟开源 **`@peculiar/x509`** 构建 `src/core/crypto/PkiX509Authority.ts` 与 `electron/pkiX509.cjs`：实现真实 ASN.1/PEM X.509 v3 证书链签发（Root → Intermediate → Leaf SAN/CN/EKU）与密码学验签，与现有 `pkiEngine.ts` 无缝共存。
- **MS-034** `[核心OOP]` 升级 `src/engine/pcapExporter.ts`、`pcapPayloads.ts` 与 `CryptoRuntime.ts`：导出合规 TLS 1.3 记录帧（ClientHello + AppData）、真 HMAC-SHA256-96 ESP ICV 及 Wireshark 标准 **`SSLKEYLOGFILE`** 一键导出。
- **MS-035** `[测试验收]` 编写 `tests/unit/m3.realism.x509.test.ts` 全量锁定真实渗透、纯行为 IPS、TLS 边界、真 X.509 验签与 `SSLKEYLOGFILE` 导出回归。

### 1E · OOP 独立包抽离预演与正规桌面应用安装器（`MS-036` – `MS-040`）
- **MS-036** `[架构设计]` 初始化 `npm workspaces`（`packages/` 目录 + 根 `tsconfig.base.json` + 全仓 ESLint 单向锁扩展），将手绘科技主题与通用原语沉淀为独立包 `packages/sketch-ui-kit` 并验证零循环依赖。
- **MS-037** `[安全加固]` 新增 `electron/permissionCenter.cjs` 与 `src/components/modals/PermissionCenterModal.tsx`：建立正规应用内 **权限与隐私批准中心**（目录访问、局域网服务、容器编排、云同步明示审批与撤销审计）。
- **MS-038** `[安全加固]` 新增 `electron/secureVault.cjs`：封装 Electron 官方 `safeStorage`（Windows DPAPI / macOS Keychain / Linux Secret Service），确保所有认证令牌与私密配置硬盘零明文。
- **MS-039** `[工程打包]` 完善正规多平台打包配置：安装并配置 `electron-builder` + `electron-updater`、升级 `electron-builder.yml`（Windows NSIS 向导安装包、`.netsketch`/`.nschallenge` 文件关联、`netsketch://` 深度链接、macOS `build/entitlements.mac.plist` DMG、Linux `.deb` + AppImage）与代码签名脚本联调。
- **MS-040** `[测试验收]` **v3.0.0 里程碑总验收**：全量 `npm run check`、`npm run test:coverage`、`npm run build`、Electron 20+ 步 E2E 扩充与正规 Windows NSIS 安装包本地静默/安装验证，出具阶段一验收汇报。

---

## 🔶 大阶段二（v4.0.0）：独立可复用用户体系、双轨云同步与 GCP 权威 Web 平台（`MS-041` – `MS-080`）

### 2A · 独立可复用认证包 `packages/auth-kit`（`MS-041` – `MS-048`）
- **MS-041** `[开源调研]` 实测对比 Firebase Auth Web SDK、`google-auth-library`、`openid-client` 与 Electron RFC 8252 Loopback PKCE 完整交互细节，确定最小依赖组合与接口边界。
- **MS-042** `[核心OOP]` 创建独立可复用包 `packages/auth-kit`：定义纯抽象契约 `IIdentityProvider`、`AuthSession`、`UserProfile`、`AuthError` 与 `TypedAuthEventBus`（零 React/Electron 耦合，未来新项目直接复用）。
- **MS-043** `[核心OOP]` 实现核心解耦控制器 `packages/auth-kit/src/SyncPolicyGuard.ts`：完整实现 `offline_only` / `debug_anon_cloud` / `prod_auth_required` 三态策略（本地历史永久开放，上线关闭匿名传云仅需切 1 个配置开关）。
- **MS-044** `[核心OOP]` 实现 `WebGoogleIdentityProvider`（对接 Google Identity Platform / Firebase Auth 弹出与重定向登录 + 静默续签）。
- **MS-045** `[核心OOP]` 实现 Electron 桌面端 `electron/authOAuthLoopback.cjs`（严格遵循 **RFC 8252**：拉起系统默认浏览器 + PKCE S256 + `127.0.0.1` 随机端口一次性回调页 + `safeStorage` 加密存盘）与 `ElectronLoopbackPkceProvider`。
- **MS-046** `[核心OOP]` 实现服务端令牌验签器 `GoogleJwtSessionVerifier`（基于官方 `google-auth-library` / `firebase-admin` 校验签名、签发者、受众与撤销状态）。
- **MS-047** `[视觉UI]` 构建手绘科技风账号中心组件 `src/store/authStore.ts`、`src/components/modals/AccountAuthModal.tsx`（Google 登录、当前同步策略徽章、已登录设备状态、离线安全提示），接入 Hub 与顶栏。
- **MS-048** `[测试验收]` 编写 `packages/auth-kit/tests/` 全量单测（覆盖 PKCE 状态防 CSRF、三态 `SyncPolicyGuard` 严密矩阵、令牌过期刷新与降级离线零报错）。

### 2B · 独立可复用本地+云端双轨同步包 `packages/cloud-sync-kit`（`MS-049` – `MS-055`）
- **MS-049** `[开源调研]` 调研客户端本地/云端内容寻址同步与冲突合并成熟模式（IndexedDB `idb` 封装 + ETag/SHA-256 乐观锁 + 三向合并策略），固化设计文档。
- **MS-050** `[核心OOP]` 创建独立可复用包 `packages/cloud-sync-kit`：定义 `ILocalSaveStore`、`ICloudSaveAdapter`、`SyncManifest` 与 `SyncConflict` 接口契约。
- **MS-051** `[核心OOP]` 实现 `CloudVaultSyncEngine` 核心聚合根：计算沙盘规范化 SHA-256 摘要、双向差异比对、增量上传下载与指数退避重试队列。
- **MS-052** `[核心OOP]` 实现客户端适配器：`ElectronLocalSaveStore`、`WebIndexedDbSaveStore` 与 `HttpCloudSaveAdapter`（严格前置调用 `SyncPolicyGuard`，并内置上传前敏感凭据自动脱敏钩子）。
- **MS-053** `[视觉UI]` 升级 `SaveManagerModal.tsx` 与 `useScenarioPersistence.ts`：清晰分区展示「本地永久历史」与「云端跨设备历史」，支持一键上传、异地拉取、批量同步与同步状态角标。
- **MS-054** `[视觉UI]` 构建 `SyncConflictModal.tsx`（可视化差异预览：节点/链路/规则数变化，支持「保留本地」「采用云端」「另存新副本」三选一）。
- **MS-055** `[测试验收]` 编写 `packages/cloud-sync-kit/tests/` 完整单测，重点验证 `offline_only` 断网无损、`debug_anon_cloud` 免登可传、`prod_auth_required` 未登录必拒 401 且本地历史完全不受影响。

### 2C · Google Cloud 权威控制面 `cloud/control-plane/`（NestJS OOP 从 0 构建）（`MS-056` – `MS-067`）
- **MS-056** `[开源调研]` 验证 NestJS 11 + `@nestjs/platform-fastify` + `@nestjs/websockets` (Socket.IO) + `nestjs-zod` + `nestjs-pino` + `@nestjs/swagger` + `@opentelemetry/sdk-node` 最佳实践与严格 ESLint 架构锁集成方案。
- **MS-057** `[云端工程]` 从 0 初始化 `cloud/control-plane/` 扁平工程骨架（`tsconfig.json` `strict + noUncheckedIndexedAccess`、`eslint.config.mjs` 单向依赖锁与 400 行红线、多阶段精简 `Dockerfile`、健康探针 `/healthz` `/readyz`）。
- **MS-058** `[云端工程]` 抽离并共享 `packages/net-core`（让控制面直接复用本地同一套 `ArenaMatchSession` / `NetworkWorld` / `DpiEngine` / `CryptoRuntime` OOP 核心，零双份逻辑漂移！）。
- **MS-059** `[云端工程]` 构建 `AuthModule`：集成 `packages/auth-kit` 的 `GoogleJwtSessionVerifier` 与 `SyncPolicyGuard`，颁发同源 `HttpOnly; Secure; SameSite=Strict` 会话 Cookie、短期 WS Ticket 与 RBAC Guard。
- **MS-060** `[云端工程]` 构建 `PersistenceModule`（OOP `IRepository` 抽象）：实现零依赖 `InMemoryRepository`（供本地/CI 毫秒级单测）与生产级 `FirestoreRepository`（`@google-cloud/firestore`）+ `GcsArtifactStore`（`@google-cloud/storage`）。
- **MS-061** `[云端工程]` 构建 `VaultModule`：提供个人与战队云端沙盘分页检索、SHA-256 摘要比对、版本快照上传/下载、16MB 体积上限与跨设备历史回溯 REST API。
- **MS-062** `[云端工程]` 构建 `ArenaModule`（核心权威裁判）：基于 `ArenaMatchSession` + Socket.IO Room 命名空间，强制每角色独立通道投影防透视、防重放/防越权 Intent 校验、断线重连状态恢复与自动清理僵尸房间。
- **MS-063** `[云端工程]` 构建 `BlindChallengeModule`：实现**真正零泄露的云端黑盒盲测系统**——蓝方上传完整布防存入加密服务端存储，红队仅能通过权威接口投递载荷与提交 Flag 核验，蓝方拓扑内部规则与明文 Flag 永不离开服务端内存。
- **MS-064** `[云端工程]` 构建 `AuditModule` & `QuotaGuardModule`：全链路不可篡改操作审计（脱敏记录 Pino JSON → Cloud Logging）、按用户/IP 速率限制（`@nestjs/throttler`）与云资源/并发配额硬熔断。
- **MS-065** `[云端工程]` 集成 `@nestjs/swagger` 自动生成 OpenAPI 3.1 契约与强类型 SDK，集成 `@opentelemetry/sdk-node` 输出 Cloud Trace / Metrics。
- **MS-066** `[核心OOP]` 在桌面端 `src/hooks/useCloudArena.ts` 对接 `cloud/control-plane` 的 Socket.IO 权威房间与云端盲测 API，实现「本地 LAN」与「GCP 云端权威房间」一键切换。
- **MS-067** `[测试验收]` 编写 `cloud/control-plane/tests/` 全套单元测试与 Supertest/Socket.IO 集成测试（覆盖双用户隔离、盲测防泄露、三态同步锁与并发安全）。

### 2D · 高颜值独立手绘科技 Cloud Web 平台 `cloud/web-portal/`（`MS-068` – `MS-075`）
- **MS-068** `[开源调研]` 调研 **Yjs**（CRDT 多人协同）+ **Apache ECharts** + **React Router v7** + **TanStack Query** 在手绘科技 Web 门户中的集成参考案例与最佳分包策略。
- **MS-069** `[云端工程]` 初始化 `cloud/web-portal/` 独立工程（复用 `packages/sketch-ui-kit`、`packages/auth-kit`、`packages/cloud-sync-kit`、`packages/net-core`，严守 ESLint 锁与 400 行红线）。
- **MS-070** `[视觉UI]` 构建手绘科技漫绘风 Cloud Web 首页大厅与 Google 登录引导页（暗夜蓝图黑板/手绘稿纸自由切换，支持离线轻体验 + 联网登录态无缝切换）。
- **MS-071** `[视觉UI]` 构建云端个人/战队沙盘保险库页面（`VaultPage.tsx`：历史版本时间轴、标签检索、一键在 Web 沙盘打开、导出 `.netsketch` 或分享至战队）。
- **MS-072** `[视觉UI]` 构建跨公网红蓝实战大厅与实时大屏观战席（`LobbyPage.tsx` + `SpectatorBoardPage.tsx`：房间筛选、阵营集结、裁判控制台、ECharts 手绘风实时攻防态势与吞吐仪表盘）。
- **MS-073** `[视觉UI]` 构建云端真·零泄露盲测挑战中心与排行榜（`BlindChallengesPage.tsx`：蓝方发布挑战、红队黑盒攻防沙盘、Flag 权威核验与战队积分榜）。
- **MS-074** `[核心OOP]` 集成 **Yjs** CRDT 实现同阵营多队员实时协同画布标注与拓扑编辑原型（光标同屏、协作撤销、与权威房间状态解耦共存）。
- **MS-075** `[测试验收]` 完成 `cloud/web-portal/` 生产构建与端到端浏览器联调（同源对接本地 `cloud/control-plane` 验证登录、双轨同步、双人红蓝实时房间与观战）。

### 2E · Google Cloud 控制面 IaC 编排与首次上云实测（`MS-076` – `MS-080`）
- **MS-076** `[开源调研]` 调研 OpenTofu / Terraform `hashicorp/google` 编排 Cloud Run v2 + Firestore Native + GCS Lifecycle + Artifact Registry 的官方参考模块，沉淀最小权限 Service Account IAM 矩阵。
- **MS-077** `[云端工程]` 编写 `cloud/infra/control-plane/` Terraform/OpenTofu 声明式模板（严格配置 Cloud Run `--min-instances=0`、`--max-instances=3`、GCS 30 天自动过期、Artifact Registry 清理策略）。
- **MS-078** `[安全合规]` 执行 `gcloud` 四步安全协议（**Step 1** 对 `run deploy` / `firestore databases create` / `storage buckets create` / `artifacts repositories create` 逐条执行 `gcloud help` 校验 → **Step 2** 参数核实 → **Step 3** `terraform plan` / `--dry-run` 预演 → **Step 4** 汇总需启用的 API、IAM 与 **HK\$1,000 预算告警配置指引** 呈报您书面授权）。
- **MS-079** `[云端工程]` 获授权后将 `cloud/control-plane` 与同源 `cloud/web-portal` 正式部署至您的 Google Cloud Run，配置 Google OAuth 回调域名与 HTTPS/WSS 连通性实测。
- **MS-080** `[测试验收]` **v4.0.0 里程碑总验收**：实机使用真实 Google 账号从桌面端与 Cloud Web 端双向登录，实测跨设备云沙盘上传/下载/冲突合并、双人跨公网红蓝权威房间与零泄露盲测，核查首轮云端账单接近 \$0 并提交阶段二总验收报告。

---

## 🔶 大阶段三（v5.0.0）：真实 OS / 内核 / 域控 / 容器化实战靶场与双人云端实测（`MS-081` – `MS-125`）

### 3A · 真实容器实战靶场开源生态深研与最小共存适配设计（`MS-081` – `MS-088`）
- **MS-081** `[开源调研]` 深度调研 **Nokia Containerlab** 拓扑声明规范、Docker 网络命名空间与 `veth` 隔离策略，制定无公网外泄的 GCP AUP 绝对安全边界规范。
- **MS-082** `[开源调研]` 调研 **FRRouting (FRR)** 官方容器镜像（`frrouting/frr`）的 `daemons` + `frr.conf` 挂载方式，验证 BGP/OSPF/RPKI 与 `vtysh` 实时查询接口。
- **MS-083** `[开源调研]` 调研 **Suricata 7**（`jasonish/suricata`）+ **Zeek**（`zeek/zeek`）在容器网桥旁路/串联模式下的原生 `eve.json` 与 `conn/dns/http/kerberos.log` JSON 输出格式。
- **MS-084** `[开源调研]` 调研开源 **Samba 4 AD DC** 与 **GOAD (Game of Active Directory)** 精简容器化最佳实践，设计可稳定运行在 16GB RAM Spot VM 内的真实 Kerberos / LDAP / SMB 域控靶机。
- **MS-085** `[开源调研]` 调研开源真实漏洞靶机与蜜罐镜像（**OWASP Juice Shop**、**DVWA/WebGoat**、**OpenCanary/Cowrie**）及精简红队容器镜像（`nmap`、`impacket`、`sqlmap`、`curl`、`tshark`、`xray`/`wireguard-tools`）的资源占用的最优组合。
- **MS-086** `[开源调研]` 调研 **`@xterm/xterm`** + WebSocket 二进制 PTY 复用协议（参考 Kubernetes exec / Docker attach / ttyd 开源实现），确保支持 ANSI 色彩、窗口 Resize、Ctrl+C 与多并发只读观战终端。
- **MS-087** `[开源调研]` 调研 **`tshark`** 实时流抓包与 `-T ek` / `-T json` 结构化输出，设计低带宽增量推送至前端 Mini-Wireshark 的采样与背压控制协议。
- **MS-088** `[架构设计]` 冻结《混合双模数据面与真机遥测契约》`docs/adr/ADR-011-dataplane-telemetry.md`，确保内存仿真与真实容器模式共享同一套画布事件与计分协议。

### 3B · 统一数据面驱动层 `packages/dataplane-kit` 与 `@xterm/xterm` 真终端（`MS-089` – `MS-097`）
- **MS-089** `[核心OOP]` 创建独立可复用包 `packages/dataplane-kit`：定义 `IDataPlaneDriver`、`LiveNodeStatus`、`LiveTelemetryEvent`、`PtySessionHandle`、`LabDeploySpec` 接口契约。
- **MS-090** `[核心OOP]` 实现 `InMemorySimDriver`（封装 `NetworkWorld`，保障零容器依赖的 3 秒轻仿真始终完整可用）。
- **MS-091** `[核心OOP]` 实现 `LocalContainerDriver`（通过 Electron IPC 驱动本机 Docker/WSL2 Containerlab，支持优雅降级与环境探测诊断）。
- **MS-092** `[核心OOP]` 实现 `CloudRangeDriver`（通过 Socket.IO + REST 对接 GCP Control Plane 的按需云端真机靶场与 WebSocket PTY 隧道）。
- **MS-093** `[安全加固]` 新增 `electron/containerBridge.cjs` 与 `electron/ipcContainers.cjs`：强制纯参数化 `execFile`（禁用 `shell: true`）、组织级镜像白名单、容器 ID 严格正则校验、`cap-drop=ALL` 最小权限，并强绑定 `PermissionCenter` 审批门禁。
- **MS-094** `[视觉UI]` 引入成熟开源 **`@xterm/xterm`**（+ `fit` / `search` / `webgl` 插件）构建可复用组件 `packages/sketch-ui-kit/src/TacticalTerminal.tsx`，定制手绘科技黑板配色方案。
- **MS-095** `[视觉UI]` 升级 `HostTerminal.tsx`：封装 `SimShellTransport`（本地模拟命令）与 `LivePtyTransport`（真实容器 Bash/`vtysh`）双向适配器，支持双屏分屏同时操控红蓝两台真实容器！
- **MS-096** `[视觉UI]` 构建 `LiveRuntimeBridgeModal.tsx` 与顶栏数据面模式切换器（`[SIM]` / `[LOCAL DOCKER]` / `[GCP LIVE]`），可视化展示容器部署进度、资源占用与剩余 TTL 倒计时。
- **MS-097** `[测试验收]` 编写 `packages/dataplane-kit/tests/` 与 `tests/unit/m5.container.security.test.ts`（覆盖命令注入拦截、镜像越权拒收、双模无缝热切换与 PTY 断线重连）。

### 3C · 真实容器宿主机代理工程 `cloud/range-agent/`（从 0 OOP 构建）（`MS-098` – `MS-109`）
- **MS-098** `[云端工程]` 初始化独立 OOP 工程 `cloud/range-agent/`（`tsconfig.json`、`eslint.config.mjs` 单向锁与 400 行红线、Pino 日志、Zod 校验、`Dockerfile`）。
- **MS-099** `[核心OOP]` 构建 `TopologyCompiler`：将 NetSketch 画布 JSON 无损编译为原生 **Containerlab `.clab.yml`**，按节点类型自动装配真实容器镜像与点对点 `veth` 拓扑。
- **MS-100** `[核心OOP]` 构建配置生成器集群：`FrrConfigGenerator`（生成真实 OSPF/BGP/RPKI `frr.conf`）、`NftablesConfigGenerator`（真内核 ACL/NAT/DNAT）、`SuricataConfigGenerator`（真规则集与 `suricata.yaml`）。
- **MS-101** `[核心OOP]` 构建真实靶机配置编排器：`SambaAdProvisioner`（自动初始化域控域名、SPN 服务账号、可选 `DONT_REQ_PREAUTH` 与 SMB Signing 开关）、`WebTargetProvisioner`（真实可利用 Web/API 容器）与 `HoneypotProvisioner`（OpenCanary）。
- **MS-102** `[安全加固]` 构建 `NetworkIsolationGuard`：部署靶场前自动应用宿主机 `iptables/nftables` 零外泄隔离规则，100% 封死容器业务子网出公网与访问云端 Metadata `169.254.169.254`。
- **MS-103** `[核心OOP]` 构建 `ContainerLabRunner`：通过参数化 `execFile('containerlab', ['deploy', ...])` 管理靶场启动、状态巡检、容器日志拉取与干净销毁（`destroy --cleanup`）。
- **MS-104** `[核心OOP]` 构建 `ContainerPtyManager`：对接本机 Docker Socket (`dockerode` 成熟库) 为每个受管容器创建隔离双向交互式 PTY 流并强制校验控制面颁发的短时 JWT + 阵营 RBAC（红队绝不可直连蓝队容器 PTY！）。
- **MS-105** `[核心OOP]` 构建 `SuricataEveAdapter` 与 `ZeekLogAdapter`：实时监听真实 `eve.json` 与 Zeek JSON 日志，规范化为 `LiveTelemetryEvent`（带精确五元组、SID、协议元数据与时间戳）。
- **MS-106** `[核心OOP]` 构建 `TsharkPcapAdapter`：按需在指定节点 `veth` 触发真实 `tshark` 抓包，实时流式回传摘要帧至前端 Mini-Wireshark，并支持打包标准真 `.pcapng` 上传 GCS 供 Wireshark 离线深度取证。
- **MS-107** `[核心OOP]` 构建 `TtlWatchdogService`：独立心跳与硬超时守护进程（90 分钟硬自毁 + 20 分钟无活跃 PTY/WS 连接自动销毁容器并触发宿主机安全关机，防止云费用失控）。
- **MS-108** `[核心OOP]` 构建 `AgentServer`（Fastify + WebSocket + 双向 mTLS 校验），统一暴露 `/deploy`、`/teardown`、`/pty/:nodeId`、`/telemetry`、`/pcap/:nodeId` 窄接口。
- **MS-109** `[测试验收]` 编写 `cloud/range-agent/tests/` 全量单测与 Mock Docker/Containerlab 集成测试（覆盖拓扑编译、零外泄防火墙规则生成、PTY 阵营越权拦截与 TTL 熔断）。

### 3D · GCP 按需 Spot 真机靶场编排上线（`MS-110` – `MS-118`）
- **MS-110** `[云端工程]` 编写 `cloud/infra/live-range/` Terraform 模块：专用隔离 VPC（`netsketch-range-vpc`）、零外泄出向防火墙规则、Cloud NAT（仅允许拉取镜像阶段受控出向，演练网桥彻底隔离）与最小权限 VM Service Account。
- **MS-111** `[云端工程]` 编写 `cloud/infra/cloud-init-range.yaml` 自动化引导脚本：VM 启动后自动拉起 Docker、Containerlab、预热基础镜像、启动 mTLS `netsketch-range-agent` 与系统级 `systemd` 硬 TTL 自毁定时器，并向控制面注册就绪回调。
- **MS-112** `[云端工程]` 在 `cloud/control-plane/` 构建 `RangeOrchestratorModule`：使用官方 **`@google-cloud/compute`** SDK 按需创建 Spot（默认）或 Standard `e2-standard-4` 实例（`autoDelete: true` 磁盘、强带 TTL 标签、单项目最大并发实例数熔断）。
- **MS-113** `[云端工程]` 在控制面构建 `PtyProxyGateway` 与 `TelemetryRelayService`：将前端用户经认证的 Socket.IO PTY 与遥测通道经 mTLS 透传至对应靶场 VM 的 `range-agent`，并在画布上实时驱动真机流量飞行与红蓝计分。
- **MS-114** `[云端工程]` 构建控制面后台孤儿实例清道夫（Cloud Scheduler + `/internal/reaper` 端点）：每 15 分钟扫描所有超时或失联的 `netsketch-range-*` GCE VM 强制删除，并提供管理台「一键急停销毁全部靶场（Kill Switch）」按钮。
- **MS-115** `[视觉UI]` 在 `cloud/web-portal/` 与桌面端新增 `LiveRangeConsolePage.tsx`：可视化启停 Spot/Standard 真机靶场、查看预估每小时港币费用、剩余 TTL、一键延长/立即销毁与全节点真容器状态监控。
- **MS-116** `[安全合规]` 执行 `gcloud` 四步安全协议（`gcloud help compute networks create`、`compute firewall-rules create`、`compute instances create`、`scheduler jobs create` 语法校验 + `terraform plan` 预演 + 成本明细呈报您书面授权）。
- **MS-117** `[云端工程]` 获授权后部署隔离 VPC、防火墙与 Artifact Registry `range-agent` 镜像，实测单台 Spot VM 从冷启动到 Containerlab 就绪的端到端耗时与自动销毁闭环。
- **MS-118** `[测试验收]` 实机安全边界渗透自测：在拉起的真实靶场 Kali 容器内实测尝试连接公网与 `169.254.169.254` Metadata，验证 100% 物理拦截（满足 GCP AUP 零违规）。

### 3E · 真实双用户走 Google Cloud 红蓝实战对抗全链路实测（HK\$1,000 经费验收）（`MS-119` – `MS-125`）
- **MS-119** `[真机实战]` 构建实战靶场模板 1：**企业零信任多层攻防真机模板**（真 Kali + 真 FRR 边界路由 + 真 Suricata 7/nftables NGFW + 真 OWASP Web 靶机 + 真 OpenCanary 蜜罐 + 真内网数据金库）。
- **MS-120** `[真机实战]` 构建实战靶场模板 2：**Samba 4 AD 域控红蓝攻防真机模板**（真 Kerberos/LDAP/SMB 域控 + 加域 Linux/工具节点，支持真实 `impacket-GetNPUsers` / `GetUserSPNs` / NTLM Relay / SMB Signing 实操）。
- **MS-121** `[真机实战]` 构建实战靶场模板 3：**云原生微服务与 K8s/IMDS 隔离真机模板**（模拟 IMDSv1 vs IMDSv2 元数据代理 + Nginx SSRF 靶机 + 容器间 NetworkPolicy / nftables 微隔离）。
- **MS-122** `[真机实战]` 构建实战靶场模板 4：**真机抗审查 DPI 对抗模板**（真 Xray-core/WireGuard/AmneziaWG 客户端与服务端容器 + 中间真实 Suricata 7 + Zeek + NetSketch USENIX-23 镜像审计节点）。
- **MS-123** `[真机实战]` **真实双用户走 Google Cloud 端到端对抗演练实测（实跑验收）**：两个独立测试账号分别以 Red Ops 与 Blue SOC 身份连接 Cloud Run + Spot GCE 真机靶场；验证真双世界迷雾、红队真 Kali 实操渗透与横向、蓝队真 `nft`/Suricata 实时阻断、手绘科技画布同步遥测飞行与真 `.pcap` 下载后 `tshark` 无错解包。
- **MS-124** `[测试验收]` 实测异常容错与成本护栏：验证 VM 断线恢复、20 分钟闲置自动销毁、Kill Switch 一键清场零残留磁盘/IP，并核算本轮真实 GCP 账单消耗（严控远低于 HK\$1,000 调试经费）。
- **MS-125** `[测试验收]` **v5.0.0 里程碑总验收**：输出《真机容器实战靶场实机联调与双人对抗验收报告》，确认平台已达到高水平安全公司日常实战训练标准（≥ 94/100）。

---

## 🔶 大阶段四（v6.0.0）：检测工程工作台、ATT&CK v16 紫队编排、现网数字孪生与企业 SSO（`MS-126` – `MS-165`）

### 4A · 独立可复用检测工程包 `packages/detection-kit`（`MS-126` – `MS-133`）
- **MS-126** `[开源调研]` 深度调研 Suricata 7 官方规则测试工作流（`suricata -T` + `suricata -r`）、SigmaHQ **`pySigma` / `sigma-cli`**（转译 Suricata/Lucene/EQL）与 **YARA-X** CLI/WASM 能力，设计零魔改双模共存封装。
- **MS-127** `[核心OOP]` 创建独立可复用包 `packages/detection-kit`：定义 `IDetectionEngine`、`DetectionRuleSet`、`ConfusionMatrixReport`（TP/FP/TN/FN/Precision/Recall/F1/μs 耗时）接口契约。
- **MS-128** `[核心OOP]` 实现浏览器侧快速静态规则校验器与轻量匹配器 `BrowserSuricataLiteAdapter`（支持常用 `http.uri`/`http.header`/`tls.sni`/`content`/`pcre`/`sid` 即时编辑反馈）。
- **MS-129** `[核心OOP]` 实现真机/云端原生 Suricata 7 执行适配器 `NativeSuricataEngineAdapter`（直接调用容器/服务端真实 `suricata -r <pcap> -S <rules> -k none` 解析原生 `eve.json`，零自研偏差！）。
- **MS-130** `[核心OOP]` 实现 Sigma YAML 适配器 `SigmaDetectionAdapter`（采用成熟 `eemeli/yaml` 解析校验 + 云端/容器侧无缝桥接官方 `sigma-cli`/`pySigma`，浏览器侧提供核心 `selection`/`filter`/`condition` 即时演练）。
- **MS-131** `[核心OOP]` 实现 YARA-X 文件/载荷扫描适配器 `YaraXAdapter`（支持针对 HTTP 抓包重组载荷与靶机提取样本跑真实 YARA 规则回归）。
- **MS-132** `[核心OOP]` 构建 `DetectionBenchmarkRunner`：支持导入带标注样本集（恶意 PCAP + 正常业务背景 PCAP）一键批量回归，生成逐条规则精确率、误报率（FPR）与性能热点排行。
- **MS-133** `[测试验收]` 编写 `packages/detection-kit/tests/` 全量单测（含 Suricata/Sigma 语法边界、ReDoS 防护与标准测试样本混淆矩阵精确性验证）。

### 4B · 蓝队 Detection Bench UI 与 C2/DPI 行为对抗进阶（`MS-134` – `MS-142`）
- **MS-134** `[视觉UI]` 在 `dpi-range` 与 `cloud/web-portal` 新增「Detection Bench（蓝队检测工程工作台）」主标签页（规则编辑器、语法实时校验、一键上传 PCAP 跑回归）。
- **MS-135** `[视觉UI]` 集成 ECharts 手绘科技主题绘制混淆矩阵仪表盘、ROC/PR 指标卡与单规则匹配微秒耗时火焰条，帮助蓝队精准优化误报与性能瓶颈。
- **MS-136** `[视觉UI]` 实现红蓝规则对抗沙盒（紫队模式）：蓝队写 Suricata/Sigma 规则，红队实时构造编码变异/分块/HTTP 走私载荷做 Bypass 压测，即时验证检测盲区。
- **MS-137** `[核心OOP]` 构建 `src/core/dpi/BeaconAnalyzer.ts`：在既有 USENIX-23 引擎之上新增多包流级 **IAT（到达时间间隔）周期自相关 / FFT 与 Jitter 抖动检测**，识别 Cobalt Strike / Sliver 典型心跳特征。
- **MS-138** `[核心OOP]` 扩展 `BeaconAnalyzer.ts` 支持 **DNS Tunneling 专项检测**（子域名香农熵、标签长度分布、TXT/NULL/CNAME 异常频次与上下行字节比）。
- **MS-139** `[核心OOP]` 接入官方 **JA4 / JA4S / JA4H** 指纹规范库并新增 **TLS ECH（Encrypted Client Hello）** 与 **Malleable C2 Profile** 对抗仿真配置。
- **MS-140** `[视觉UI]` 在 `dpi-range` 新增 C2 流量行为分析面板（ECharts 绘制 IAT 散点图、包长分布直方图与 DNS 熵值热图）。
- **MS-141** `[核心OOP]` 增强内置内存仿真层的 AD/Kerberos 推演引擎 `ActiveDirectoryEngine.ts`（与真机 Samba 4 容器模式共享同一套 ATT&CK 事件模型，实现无容器也能快速桌面推演 Kerberoasting / NTLM Relay / Golden Ticket）。
- **MS-142** `[测试验收]` 完成 `tests/unit/m6.detection.c2.test.ts` 与真机 PCAP 实测验证（导入公开合法安全研究 C2/攻击样本 PCAP 跑 Suricata + Beacon 检测验收）。

### 4C · 官方 MITRE ATT&CK STIX 2.1 映射与紫队自动化剧本编排（`MS-143` – `MS-150`）
- **MS-143** `[开源调研]` 调研官方 **MITRE `attack-stix-data`（Enterprise ATT&CK v16 JSON）**、**MITRE ATT&CK Navigator Layer JSON 格式** 与 **Atomic Red Team** YAML 规范，确立零手写映射表的自动同步脚本。
- **MS-144** `[核心OOP]` 构建 `packages/detection-kit/src/attack/MitreStixCatalog.ts`：直接解析加载官方 ATT&CK Enterprise 14 战术 × 全部 Technique / Sub-Technique 元数据（含 ID、描述、数据源与缓解措施）。
- **MS-145** `[核心OOP]` 重构 `postMortemEngine.ts` 接入 `MitreStixCatalog` 与精准 `attackChainId` 关联引擎：彻底废弃旧 7 战术正则猜测，精确计算每条攻击链的 **MTTD、MTTR、Dwell Time 与逐 Technique 检测覆盖率**。
- **MS-146** `[核心OOP]` 支持一键导出标准 **MITRE ATT&CK Navigator Layer (`.json`)**，队员可直接拖入官方 ATT&CK Navigator 汇报与归档！
- **MS-147** `[核心OOP]` 构建 `PurplePlaybookRunner`：兼容 **Atomic Red Team** 风格 YAML 剧本（使用 `eemeli/yaml` + `zod` 强校验），支持在内存仿真与真机容器靶场上一键自动化执行多阶段紫队回归演练。
- **MS-148** `[视觉UI]` 全面升级 `PostMortemModal.tsx` 与 Cloud Web 战报页：手绘科技风 **14 战术 ATT&CK 覆盖热力图**、链级时间线与可导出高管级 HTML/PDF 复盘报告。
- **MS-149** `[云端工程]` 在 `cloud/control-plane` 持久化历史演练 ATT&CK 覆盖率趋势，支持按战队与按个人统计技能成长雷达图。
- **MS-150** `[测试验收]` 编写 `tests/unit/m6.mitre.playbook.test.ts`，验证官方 ATT&CK Navigator Layer JSON 导入兼容性与紫队剧本端到端断言。

### 4D · 现网生产配置反向导入与无头 DevSecOps CI CLI（`MS-151` – `MS-158`）
- **MS-151** `[开源调研]` 调研现网配置解析器（`nft -j list ruleset` JSON 标准格式、FRR `vtysh -c "show running-config"` / BGP JSON、Kubernetes NetworkPolicy YAML），确立高准确度双向导入边界。
- **MS-152** `[核心OOP]` 构建 `packages/net-core/src/importers/NftablesImporter.ts`：支持导入真实 Linux `nftables`（文本与官方 `-j` JSON 格式）自动转换为 NetSketch 防火墙与 NAT 规则。
- **MS-153** `[核心OOP]` 构建 `FrrConfigImporter.ts` 与 `SuricataRuleImporter.ts`：反向解析现网 FRR OSPF/BGP/RPKI 配置与 Suricata `.rules` 注入拓扑节点。
- **MS-154** `[核心OOP]` 构建 `K8sNetPolImporter.ts`：反向解析真实 Kubernetes `NetworkPolicy` YAML 映射为微服务微隔离 ACL 策略供变更前推演。
- **MS-155** `[核心OOP]` 创建独立可复用包 `packages/netsketch-cli`（使用成熟 `commander` 解析命令行）：提供 `netsketch assert`、`netsketch detect`、`netsketch import`、`netsketch export` 子命令。
- **MS-156** `[核心OOP]` 实现标准 **OASIS SARIF 2.1.0** 报告生成器（`SarifFormatter.ts`），输出符合 GitHub Code Scanning / GitLab Security 标准的 JSON 报告。
- **MS-157** `[工程CI]` 编写标准 GitHub Actions / GitLab CI 接入示例模板（变更生产防火墙/BGP 规则前自动跑 `netsketch assert` 拦截路由黑洞、BGP 泄露与高危放通）。
- **MS-158** `[测试验收]` 编写 `packages/netsketch-cli/tests/` 端到端 CLI 测试，用真实 SARIF Schema 校验器检验输出 100% 合规。

### 4E · 企业级多租户治理与私有化 Keycloak / SAML SSO 扩展（`MS-159` – `MS-165`）
- **MS-159** `[开源调研]` 调研 **Keycloak** 官方 OIDC/SAML 2.0 集成最佳实践与企业离线内网 Docker Compose / Helm 编排规范。
- **MS-160** `[核心OOP]` 在 `packages/auth-kit` 新增 `OidcSamlIdentityProvider`（基于标准 `openid-client`），零修改业务代码即可对接企业自建 **Keycloak / ADFS / Okta / Azure AD**。
- **MS-161** `[云端工程]` 在 `cloud/control-plane` 扩展多租户组织模型（Organization / Team / Cohort）与细粒度 RBAC（超级管理员 / 教官裁判 / 红队队长 / 红队队员 / 蓝队队长 / SOC 分析师 / 审计员）。
- **MS-162** `[视觉UI]` 在 `cloud/web-portal` 新增教官排课与正式考核管理台（定时开考/收卷、盲测防作弊锁定、学员 ATT&CK 个人能力成长曲线）。
- **MS-163** `[云端工程]` 编写 `cloud/onprem/` 企业纯内网私有化一键交付套件（`docker-compose.yml`：Control Plane + Web Portal + Keycloak + PostgreSQL/MinIO 替代云端存储 + 本地 Range Agent），支持 100% 断网内网运行！
- **MS-164** `[合规文档]` 编写 `docs/COMMERCIAL_LICENSE_GUIDE.md` 与私有化运维手册，清晰界定开源版与企业商业授权版边界。
- **MS-165** `[测试验收]` **v6.0.0 里程碑总验收**：验证企业私有化 Compose 栈 + Keycloak SSO 适配 + `netsketch-cli` SARIF + Detection Bench 全链路绿灯（目标评分 ≥ 96/100）。

---

## 🟣 大阶段五（v7.0.0）：公司首个旗舰商业产品官网（GCP 托管）与全矩阵商业化总验收（`MS-166` – `MS-200`）

### 5A · 顶级安全品牌官网规划与视觉定稿（`MS-166` – `MS-171`）
- **MS-166** `[开源调研]` 深度对标一线安全与开发者产品官网（Hack The Box Enterprise、Tailscale、Fly.io、Cloudflare），确定 **Astro 5 + `@astrojs/starlight` + React Islands** 官网工程骨架与性能目标（Lighthouse 95+）。
- **MS-167** `[架构设计]` 设计公司首个旗舰产品官网信息架构（`docs/WEBSITE_IA_SPEC.md`）：品牌故事定位、核心卖点叙事、多语言 EN/ZH 路由、与 `app.*` 正式云端 Web 平台的统一导航与单点登录衔接。
- **MS-168** `[视觉UI]` 使用官方 Gemini API（`gemini-nano-banana-3`, `1K`）定制官网专属手绘科技漫绘插画集（Hero 全景指挥台、真机容器透视图、USENIX DPI 原理漫绘、企业零信任蓝图插画），逐张目检验收。
- **MS-169** `[架构设计]` 设计官网开放 API 与下载源联动方案（自动读取 GitHub/GCS Release Manifest 动态展示最新版本号、各平台安装包下载链接与 `SHA256SUMS.txt` 校验命令）。
- **MS-170** `[架构设计]` 设计官网安全与合规基线（严格 CSP、HSTS、防机器人联系表单 Turnstile/速率限制、隐私政策与 Cookie 透明声明）。
- **MS-171** `[云端工程]` 初始化 `website/` 独立工程骨架（Astro 5 + Starlight + 复用 `packages/sketch-ui-kit` 手绘科技视觉令牌 + 严格 TypeScript + ESLint 400 行护栏）。

### 5B · 独立官方产品官网 `website/` 精细化开发（`MS-172` – `MS-184`）
- **MS-172** `[视觉UI]` 开发官网全局手绘科技导航栏、亮/暗主题切换、中英双语切换与页脚（含产品矩阵扩展位，方便贵司未来上架第 2、第 3 个产品！）。
- **MS-173** `[视觉UI]` 开发官网高冲击力 Hero 首页区块：手绘科技漫绘主视觉 + 一键直达「启动云端实战平台（`app.*`）」「下载正规桌面版」「查看架构白皮书」。
- **MS-174** `[视觉UI]` 开发首页交互式微型沙盘体验岛（React Island 复用 `packages/net-core` 轻量预览）：访客在官网首页无需登录即可 3 秒点击体验一次真实的 AEAD 篡改拦截或 USENIX-23 DPI 阻断！
- **MS-175** `[视觉UI]` 开发五大核心工作台与真实容器实战靶场深度展示区块（图文并茂 + 真实录屏/GIF 演示 + 技术参数实证）。
- **MS-176** `[视觉UI]` 开发 `/architecture` 架构与安全白皮书专页（交互式双模架构图、GCP AUP 隔离原理、真零泄露盲测机制、开源技术栈致谢清单）。
- **MS-177** `[视觉UI]` 开发 `/download` 多平台正规安装器下载中心（自动识别访客 OS：Windows NSIS 安装包 / macOS Universal DMG / Linux `.deb` & AppImage，附一键复制 PowerShell/macOS/Linux `SHA-256` 验签命令与历史 Release Changelog）。
- **MS-178** `[视觉UI]` 开发 `/enterprise` 商业授权与企业私有化专页（开源个人版 / 云端团队版 / 企业私有化部署版能力对比表、安全合规认证清单与客户案例位）。
- **MS-179** `[云端工程]` 开发官网商务咨询与企业试用申请表单（前后端 Zod 强校验 + 防滥用限流 + 接入 GCP 通知通道或独立轻量 Cloud Run 接收服务）。
- **MS-180** `[视觉UI]` 基于 **`@astrojs/starlight`** 建设 `/docs` 中英双语官方产品文档中心：快速开始、桌面安装与权限说明、五大工作台操作手册。
- **MS-181** `[视觉UI]` 扩充 `/docs` 高阶工程文档：真机容器靶场编排指南、Suricata/Sigma 检测工程指南、Google Cloud 自部署与成本管控手册、`netsketch-cli` CI 集成手册与 OpenAPI 接口文档。
- **MS-182** `[视觉UI]` 开发官网博客/更新日志 `/changelog` 与安全公告 `/security`（规范化发布版本迭代与漏洞披露响应机制）。
- **MS-183** `[视觉UI]` 全面打磨响应式适配（桌面 4K / 1080p / 平板 / 手机）、SEO Meta/Sitemap/OpenGraph 社会化分享卡片（Gemini 定制手绘科技 OG 图）与 WCAG 无障碍键盘导航。
- **MS-184** `[测试验收]` 对 `website/` 执行全量构建、死链检查、Playwright 视觉回归与 Lighthouse 性能/SEO/无障碍 ≥ 95 验收。

### 5C · 官网与正式产品全矩阵 Google Cloud 生产上线（`MS-185` – `MS-191`）
- **MS-185** `[云端工程]` 编写 `cloud/infra/website/` Terraform 模块：配置 Google Cloud Storage / Firebase Hosting / Cloud Run + Global HTTPS Load Balancer + Cloud CDN + Google-managed SSL 证书与自定义域名映射（`www.*` + `app.*` + `api.*`）。
- **MS-186** `[安全加固]` 配置 **Google Cloud Armor** 基础 WAF 策略与速率限制，防御针对官网与公开登录端点的 CC/DDoS 与常见 Web 探测扫描。
- **MS-187** `[云端工程]` 配置 Cloud Monitoring 全球拨测（Uptime Check）+ Cloud Logging 错误告警 + OpenTelemetry 延迟面板。
- **MS-188** `[安全合规]` 执行 `gcloud` 四步安全协议（`gcloud help` 校验 + `terraform plan` 预演 + 汇总费用与 DNS 解析记录呈报您授权）。
- **MS-189** `[云端工程]` 获授权后将 `website/` 正式部署上线 Google Cloud，并打通 `www.*` 官网 ↔ `app.*` 正式云端实战平台 ↔ 桌面端一键跳转闭环。
- **MS-190** `[工程CI]` 建立 GitHub Actions / Cloud Build 自动化发布流水线：合并 `main` 或打 `v*` Tag 自动构建并验证桌面安装器 + Cloud Run 控制面 + Website 静态资源。
- **MS-191** `[测试验收]` 全球公网 HTTPS、TLS 1.3 SSL Labs A+ 配置、安全响应头（CSP/HSTS/XFO）与跨端单点跳转全量实测验收。

### 5D · 正式商业化收口与 98+ 分终极总验收（`MS-192` – `MS-200`）
- **MS-192** `[安全加固]` 将生产云端环境变量正式切换为 **`CLOUD_SYNC_POLICY=prod_auth_required`**（关闭调试期免登传云开关），端到端验证「仅 Google/SSO 登录可传云 + 本地离线历史永久开放」。
- **MS-193** `[安全加固]` 全仓依赖安全审计（`npm audit` + SBOM CycloneDX 生成 + 许可证合规清单自动化检查），清零所有 High/Critical 已知漏洞。
- **MS-194** `[安全加固]` 对自家全矩阵（桌面 Electron + Cloud Control Plane + Web Portal + Range Agent + Official Website）执行一次**完整红队黑盒+白盒自测渗透审计**，发现任何问题当场根治。
- **MS-195** `[工程打包]` 生成并验证正式多平台签名安装包（Windows NSIS 安装包实机全新安装/文件双击打开/协议唤醒/自动更新/干净卸载验收；macOS DMG / Linux `.deb` 打包流水线校验 + `SHA256SUMS.txt`）。
- **MS-196** `[文档对齐]` 全面刷新根 `README.md`、`README_zh.md`、`docs/ARCHITECTURE.md`、`CHANGELOG.md`（升级至 `v7.0.0`），确保每一项宣称与真实代码、测试、云架构 **100% 实事求是零虚标**。
- **MS-197** `[测试验收]` 运行全仓终极 CI 质量门禁矩阵（桌面端 + 全部 `packages/*` + `cloud/control-plane` + `cloud/range-agent` + `cloud/web-portal` + `website/`：`lint` + `typecheck` + `test:coverage` + `build` + `tshark` + Electron E2E + Cloud E2E 全绿）。
- **MS-198** `[云端验收]` 核查 Google Cloud 总调试账单报表（确认消耗严格在 HK\$1,000 经费以内且全部走赠金优先抵扣，确认无孤儿 GCE VM / 孤儿磁盘 / 冗余公网 IP）。
- **MS-199** `[架构复评]` 重新切换回「高级网络安全公司 CISO × 首席实战攻防架构师」严厉采购评审视角，对 v7.0.0 完整产品矩阵重新执行六维从 0 复评打分，验证达到 **≥ 98 / 100（强烈推荐采购纳入企业核心训练栈）**。
- **MS-200** `[里程碑交付]` 出具《NetSketch Arena v7.0.0 商业旗舰产品终审交付与运维交接报告》，完成从「个人开源仿真 Demo」到「公司首个商业级精英网络安全实战靶场平台」的完整蜕变！

---

## 核对与启动确认

- **微阶段硬性指标校验**：`40 (v3.0.0) + 40 (v4.0.0) + 45 (v5.0.0) + 40 (v6.0.0) + 35 (v7.0.0) = 200` 个独立微阶段（`MS-001` ～ `MS-200` 完整编号，零省略）。
- **阶段一硬性规定校验**：已同步产出万字级全景架构与开源选型规格书 [netsketch_v3_v7_architecture_blueprint.md](./artifacts/INITIAL_BLUEPRINT_DRAFT_PRE_GATE01.md)，并在 `MS-001` ～ `MS-012` 固化为仓库内正式架构蓝图与 10 份开源选型 ADR 文档。
- **等待您的审核指示**：请审阅这两份蓝图与 200 步实施总纲。您审核确认后，请指示我是**从 `MS-001` 开始逐微阶段精雕细琢推进**（还是允许我将同类紧密相邻的调研微阶段按 2–3 个一组交付汇报，代码改动阶段则严格逐个汇报）？同时可一并确认后续 GCP 阶段优先绑定的项目 ID 与偏好区域。
