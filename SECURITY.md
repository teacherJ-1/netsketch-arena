# Security Policy / 安全策略与边界说明

## Supported Versions / 支持版本

| Version | Supported | Notes / 说明 |
| --- | --- | --- |
| `2.0.x` / `3.0.0-dev` (`main`) | Yes | Active security hardening & v3.0.0 engineering track / 活跃安全加固与 v3.0.0 工程主线 |
| `< 2.0` | No | End of life / 已停止维护 |

---

## Desktop Security Architecture / 桌面端安全架构（已实现基线）

NetSketch Arena is engineered for professional security teams, red/blue/purple operators, and enterprise instructors running local simulations and controlled cyber ranges:

NetSketch Arena 面向专业网络安全攻防团队、红蓝紫实战队员与企业安全教官，现行桌面端已落地以下基础安全护栏：

- **Electron Process Sandbox / Electron 进程沙盒 (`IMPLEMENTED`)**: Renderer windows run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation guards (`will-navigate`), and blocked popup/external window creation (`setWindowOpenHandler`), served over the privileged `app://netsketch` custom protocol with path-traversal canonicalization checks.
- **Main-App Content Security Policy / 主应用严格 CSP (`IMPLEMENTED · MS-013`)**: `electron/appProtocol.cjs` serves the main application HTML document with `script-src 'self' app: blob:` (**no `'unsafe-eval'`**) and `X-Content-Type-Options: nosniff`, neutralizing dynamic script evaluation in the main renderer DOM.
- **Supply-Chain Remediation / 供应链基线加固 (`IMPLEMENTED · MS-013`)**: Core desktop runtime and test toolchain dependencies (`electron`, `vitest`, `@vitest/coverage-v8`, `vite`, `jsdom`) are upgraded to patched releases with automated `npm audit` verification; local untracked tool caches are excluded via `.gitignore`.
- **Declarative Extension Safety / 声明式扩展安全 (`IMPLEMENTED`)**: Community Extension Packs (`netsketch-pack/v1`) are declarative JSON only, validated against strict enum and URI allowlists (blocking `javascript:` URLs). Built-in DPI micro-scripts execute in a zero-`eval`, zero-`Function`, bounded AST interpreter (`src/engine/dpi/dpiScriptVm.ts`).
- **Private Update Safety / 私有更新完整性校验 (`IMPLEMENTED`)**: Optional intranet update manifests enforce `https?://` URL allowlists and `SHA-256` binary verification.
- **Diagnostic Privacy / 诊断包递归脱敏 (`IMPLEMENTED`)**: Exporting a diagnostic bundle recursively scrubs local user home paths, tokens, and secret fields before atomic write to disk.

---

## Honest Scope & Roadmap Security Boundaries / 诚实边界与分阶段安全路线（严禁越级宣称）

The following security capabilities are tracked in [ROADMAP_V3_V7_200_MICROSTAGES.md](./docs/ROADMAP_V3_V7_200_MICROSTAGES.md) and are **explicitly `NOT EXECUTED` as of `MS-013`**:

以下安全能力已在路线图中明确分工，截至 `MS-013` 尚未完成实施与实测（严格标注 `NOT EXECUTED`）：

1. **LAN Bridge CSP & HTTPS (`MS-019` / `MS-020`)**: Tightening `electron/lanNodeBridge.cjs` CSP (removing `'unsafe-eval'`) together with `electron/lanNodePage.cjs` non-`eval` Worker refactoring, X.509 HTTPS, and `HttpOnly; Secure; SameSite=Strict` cookies are scoped to `MS-019` and jointly regressed in `MS-020`.
2. **Sealed Challenge v2 & PvP Host Fog-of-War (`MS-015`–`MS-017`)**: Removing the legacy deterministic `sealedChallenge.ts` capsule derivation and enforcing host-side fog-of-war projection via `ArenaMatchSession` are scoped to `MS-015`–`MS-017`.
3. **OS-Backed Credential Vault (`MS-038`) & Signed Installers (`MS-039`–`MS-040`)**: Electron `safeStorage` encryption (`electron/secureVault.cjs`) and multi-platform NSIS/DMG/`.deb` installer verification are scoped to `MS-038`–`MS-040`.
4. **Live Cyber Range Isolation (`MS-118`, v5.0.0)**: Cloud/VM isolation controls (`SEC-V01`–`SEC-V26`) remain `DESIGNED / UNVERIFIED` until real sandbox verification.

---

## Reporting a Vulnerability / 漏洞报告渠道

Please **do not** open a public issue for security vulnerabilities. Report vulnerabilities privately via GitHub Security Advisories ("Report a vulnerability" in the repository's **Security** tab) or by emailing **`cj698221@gmail.com`**, and include:

请**勿**通过公开 Issue 披露安全漏洞。请通过 GitHub Security Advisories（仓库 **Security** 标签页的 "Report a vulnerability"）或发送邮件至 **`cj698221@gmail.com`** 私密提交，并附上：

1. Affected version and platform (Windows / macOS / Linux / Web Demo) / 受影响版本与操作系统平台；
2. Minimal reproduction steps or sample topology/pack JSON / 最小复现步骤或样例拓扑/扩展包 JSON；
3. Expected vs. actual security boundary behavior / 预期与实际安全边界表现。
