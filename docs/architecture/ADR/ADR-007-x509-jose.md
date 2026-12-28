# ADR-007：标准 X.509 v3 (`@peculiar/x509`) 与 JWT/JOSE (`jose`) 成熟开源库选型
# ADR-007: Standard X.509 v3 (`@peculiar/x509`) & JWT/JOSE (`jose`) Library Selection

- **Decision ID**: `DEC-CRYPTO-01`（`MS-004` · `v3.0.0` · 面向 `MS-031` 与 `MS-033` 的密码学标准库冻结）
- **遵循宪章（Governing Charter）**: [AGENTS.md](../../../AGENTS.md) · [BLUEPRINT_V3_V7.md](../../BLUEPRINT_V3_V7.md) · [ROADMAP_V3_V7_200_MICROSTAGES.md](../../ROADMAP_V3_V7_200_MICROSTAGES.md) · [ADR-001](./ADR-001-monorepo-oop-boundaries.md)
- **目标受众与定位护栏**: 严格服务 `P0` 精英红蓝紫队攻防人员与企业安全教官——证书链与令牌必须可被 OpenSSL、Wireshark、浏览器与外部标准 JWT 工具实测互操作，严禁使用字符串拼接或弱哈希冒充标准密码学能力。
- **调研日期（Survey Date）**: 2026-12-28（含基于 Codex 独立复核 `0b5a797` 的精确 19 包依赖树、API 行为、RFC 9525 与 JWT 必需声明勘误；只读核查实况：Node `v24.18.0` · npm `11.16.0` · 仓库 `v2.0.0` · 0 业务代码改动 · 0 云端开销）

---

## 1. 原始方案（Original Baseline in `v2.0.0`）

1. **PKI / X.509 现状**（[src/engine/pkiEngine.ts](../../../src/engine/pkiEngine.ts)、[src/engine/types/security.ts](../../../src/engine/types/security.ts)、[src/workspaces/crypto-lab/PkiSandboxTab.tsx](../../../src/workspaces/crypto-lab/PkiSandboxTab.tsx)）：
   - `TlsCertificate` 仅为纯 JSON 元数据模型（`subjectCn`、`issuerCaId`、`validFromTick`、`validToTick`、`revoked`、字符串 `fingerprint`/`pinnedFingerprint`）；
   - `verifyTlsCertificate()` 仅校验整数 `tick` 区间、CA 名称集合包含关系、单级通配符 `CN` 匹配与字符串指纹相等，**完全没有真实 ASN.1/DER/PEM 编码、公钥提取、数字签名密码学验证或 X.509 v3 扩展检查**。
2. **HTTP 会话与 JWT 现状**（[src/engine/pipeline/httpServiceHandler.ts](../../../src/engine/pipeline/httpServiceHandler.ts)）：
   - `makeSessionToken()` 使用可预测的 32-bit FNV-1a 非密码学哈希（`ns_${h}`）构造会话标识，**没有任何标准 JWT（RFC 7519）/ JWS（RFC 7515）/ JWK（RFC 7517）实现，也未使用 CSPRNG**。
3. **已有底座优势**（[src/core/crypto/CryptoRuntime.ts](../../../src/core/crypto/CryptoRuntime.ts)、[electron/cryptoSignatures.cjs](../../../electron/cryptoSignatures.cjs)、[package.json](../../../package.json)）：
   - 仓库已具备 Electron 主进程 `node:crypto`（OpenSSL/BoringSSL）与 WebCrypto/`@noble/curves@^2.5.1`/`@noble/hashes@^2.5.1`/`@noble/ciphers@^2.5.0`/`sm-crypto@^0.5.9` 双端混合架构，为引入 WebCrypto-first 标准库提供了天然分层承接面。

---

## 2. 发现的问题（Identified Problems & Empirical Risks）

1. **无法满足精英攻防训练的可信互操作底线**：
   - 现有 `pkiEngine.ts` 无法签发或解析真实 PEM/DER X.509 v3 证书链（Root → Intermediate → Leaf），无法通过 `openssl verify` 或 Node `crypto.X509Certificate` 校验，也缺少 `SAN`（DNS/IP/URI）、`BasicConstraints`（`cA`/`pathLenConstraint`）、`KeyUsage`、`ExtendedKeyUsage` 与标准 CRL（`X509Crl`）验证；
   - 现有 `httpServiceHandler.ts` 缺乏标准 JWT 签发/验签能力，无法支撑高水平红蓝攻防中真实的 `alg:none` 绕过、`RS256 → HS256` 密钥混淆、弱密钥 `HS256` 离线爆破、`kid` 注入与声明缺失（`exp`/`nbf`/`aud`/`iss`）对抗演练。
2. **关键运行时兼容性边界实测发现（Chromium 132 vs Chromium 137 / Node 24）**：
   - 经官方文档核实，浏览器原生 WebCrypto `Ed25519`（`crypto.subtle`）自 **Chromium 137** 起默认启用（Firefox 129+、Safari 17+ 亦已原生支持）；
   - 本机 **Node `v24.18.0`** 只读实探结果（`TESTED`）：`ECDSA P-256`、`RSASSA-PKCS1-v1_5`、`RSA-PSS`、`Ed25519`、`HMAC SHA-256` 全部 **`SUPPORTED`**；
   - 但现行 `package-lock.json` 锁定的 `electron@34.5.8` 内嵌 **Chromium 132**，其 Renderer 进程原生 `window.crypto.subtle` **不默认支持 `Ed25519`**（需待 `MS-013` 完成 Electron 安全升级至 Chromium 137+ 内核版本，或在桌面端通过 Electron Main IPC 桥接 Node WebCrypto/OpenSSL，严禁静默降级）。
3. **依赖注入与打包副作用陷阱**：
   - 经 2026-12-28 实时 `npm view` 核验，`@peculiar/x509@3.1.0` 为纯 ESM（`engines.node: "^20.19.0 || >=22.12.0"`），强依赖 `tsyringe@^4.10.0` 与对等依赖 `@peculiar/asn1-schema@^3.0.0`，运行时必须在入口处优先加载一次 `import 'reflect-metadata'`；尽管应用自身 `tsconfig.json` 无需开启 `experimentalDecorators`（消费已编译 JS 产物），仍须在 `MS-033` 实测 Vite 6 + Vitest 2 + Electron 打包链路。
4. **演练靶机漏洞逻辑与平台自身认证的污染风险**：
   - 若直接放宽 JWT 验证器来支持 `alg:none` 或 `RS256 → HS256` 教学/对抗演练，极易污染 v4 `@netsketch/auth-kit` 的生产安全边界；必须通过独立适配器与显式靶机缺陷配置进行物理代码路径隔离。

---

## 3. 候选替代方案（Candidate Alternatives）

### 3.1 X.509 v3 证书链与 ASN.1 / PKI 候选库
- **方案 X-A（选定主方案）**：**`@peculiar/x509@3.1.0`** + `@peculiar/asn1-schema@^3.0.0` + `reflect-metadata@^0.2.2`（纯 WebCrypto 原生委托，高级面向对象 X.509/CSR/CRL/链构造 API）。
- **方案 X-B（淘汰）**：**`node-forge@1.5.0`**（纯 JS 实现全套密码学原语与 ASN.1/PEM/TLS 解析，无 WebCrypto 委托）。
- **方案 X-C（保留为一级回退方案）**：**`pkijs@4.0.1`** + `asn1js@^4.0.0`（纯 WebCrypto 委托，无 `tsyringe`/`reflect-metadata` 运行时要求，但 ASN.1 样板代码冗长）。

### 3.2 JWT / JWS / JWE / JWKS 候选库
- **方案 J-A（选定主方案）**：**`jose@6.3.1`**（`panva/jose`，零外部依赖，纯 ESM WebCrypto/Node 同构标准实现）。
- **方案 J-B（淘汰）**：**`jsonwebtoken@9.0.3`**（仅面向 Node.js 的 CommonJS 库，依赖 `node:crypto`/`Buffer` 与 10 个传递依赖）。

---

## 4. 技术对比（Empirical Comparison Matrix · 2026-12-28 实时 `npm view` 取证）

### 4.1 X.509 候选库客观对比

| 评估维度 | `@peculiar/x509@3.1.0`（选定） | `pkijs@4.0.1`（一级回退） | `node-forge@1.5.0`（淘汰） |
| :--- | :--- | :--- | :--- |
| **最新版本与维护状态** | `3.1.0`（2026-10 更新，活跃维护） | `4.0.1`（2026-10 更新，同厂活跃维护） | `1.5.0`（慢速安全维护模式，无新特性演进） |
| **许可证与商业兼容** | **`MIT`**（传递链全为 `MIT` / `BSD-3-Clause` / `Apache-2.0` / `0BSD`，兼容 `AGPL-3.0-only` 与未来商业双许可） | **`BSD-3-Clause`**（全链路宽松许可，完全兼容） | `(BSD-3-Clause OR GPL-2.0)`（可按 BSD-3-Clause 兼容，但非淘汰主因） |
| **Node 与浏览器兼容** | `node: ^20.19.0 \|\| >=22.12.0`（ESM-only）；原生委托 WebCrypto，浏览器与 Node 24 同构 | `node: ^20.19.0 \|\| >=22.12.0`（ESM）；原生委托 WebCrypto | `node >= 6.13.0`（CJS 单体）；纯 JS 算术，不走硬件加速 WebCrypto |
| **算法覆盖（ECDSA / Ed25519 / RSA）** | ECDSA（P-256/P-384/P-521）、Ed25519/Ed448、RSA-PSS、RSASSA-PKCS1-v1_5、PQ ASN.1 schema（依赖宿主 WebCrypto 能力） | ECDSA、RSA-PSS、RSASSA-PKCS1-v1_5、Ed25519（底层手写算法 OID 较繁琐） | 以 RSA/SHA 为主，纯 JS 慢速实现；Ed25519/现代 WebCrypto 集成差 |
| **X.509 v3 扩展与 CRL** | 一等支持 `X509CertificateGenerator`、`X509ChainBuilder`、`X509Crl`、`BasicConstraints`、`KeyUsages`、`EKU`、`SAN`（DNS/IP/URI/Email） | 全覆盖，但构造与校验代码量约为主方案 `3×–5×` | 覆盖基础 X.509 v3，但 ASN.1/PEM 解析器漏洞频发 |
| **安全与 CVE 记录** | 密码学计算全部下沉至平台原生 WebCrypto（BoringSSL/OpenSSL），无自研大数运算侧信道风险 | 同左（底层原生 WebCrypto） | 严重历史与近期漏洞记录：RSA 伪签、原型污染、`CVE-2025-12816`（ASN.1 校验器失同步）、PEM ReDoS；**不适合解析不可信证书输入** |
| **包体积（npm 解包）与 Tree-Shaking** | 本包 **`183,162 B`**；含直接/对等及传递依赖（排除 `jose` 共 18 包）解包精确为 **`1,404,752 Bytes`**（含 `jose` 全 19 包共 **`1,630,844 Bytes`**，含 `.d.ts`/源码映射）；独立仓外 Vite `6.4.6` 最小验证样例产出 `224.75 kB` JS / `62.96 kB` gzip 且 `npm audit` 为 `0` 项；**正式仓库生产打包体积增量仍标记 `UNVERIFIED`（待 `MS-033` 实测）** | 本包 `925.7 kB` + `asn1js` `228.4 kB` + 传递依赖约 `1.3 MB` 解包；ESM | **`1.79 MB`** 单体 CJS，几乎无法有效 Tree-Shaking |
| **工程接入注意点** | 必须显式安装 `@peculiar/asn1-schema@^3.3.0`（其 `peerDependencies` 拉入 `asn1js@^4.0.0`）与 `reflect-metadata@^0.2.2`，并在入口顶部执行 `import 'reflect-metadata'`；**`X509Certificate.verify()` 默认同时校验密码学签名与当前系统时间有效期**（传入 `{ signatureOnly: true }` 可跳过系统时间检查以支持演练虚拟时钟）；完整多跳 RFC 5280 路径约束、**RFC 9525** 严格 SAN 服务身份校验与 SPKI Pinning 由 `PkiX509Authority` 编排 | 零 `reflect-metadata` / `tsyringe` 全局元数据依赖 | 需额外 CJS 兼容与高频 CVE 补丁维护负担 |

### 4.2 JWT / JOSE 候选库客观对比

| 评估维度 | `jose@6.3.1`（选定） | `jsonwebtoken@9.0.3`（淘汰） |
| :--- | :--- | :--- |
| **最新版本与维护状态** | `6.3.1`（2026-12 更新，IETF/OIDC 生态事实标准） | `9.0.3`（2026-07 更新，传统 Node CJS 库） |
| **许可证与传递依赖** | **`MIT`**，**`0` 外部依赖（零供应链传递面）** | `MIT`，`10` 个传递依赖（`jws`、`ms`、`semver`、`lodash.*`） |
| **双端同构与包体积** | `226.1 kB` 解包，纯 ESM Tree-Shakeable；原生支持 Browser WebCrypto、Electron Renderer/Main、Node 24、Edge 与 v4 NestJS 服务端（**可被 `@netsketch/auth-kit` 与 `MS-031` 共用**） | `43.4 kB`（未计依赖），**仅支持 Node.js CJS**，浏览器端需注入重型 Node polyfill，违反跨端 `net-core` 纯净边界 |
| **算法与安全防线** | 完整 RFC 7515–7519（`ES256`/`EdDSA`/`RS256`/`PS256`/`HS256`、`JWE`、`JWKS`）；`jwtVerify` **无条件拒绝 `alg: "none"`**，支持强制 `algorithms` 白名单与密钥类型绑定（天然免疫 `RS256→HS256` 混淆） | 依赖调用方手动配置防误用，历史上多次因未锁 `algorithms` 引发 `alg:none` 与密钥混淆漏洞；无原生 `JWE`/Browser 支持 |
| **攻防演练适配能力** | 内置独立 `UnsecuredJWT` 类用于受控靶场显式构造/解码 `alg:none` 样本，可与严格 `jwtVerify` 形成清晰的“生产级安全验证 vs 显式漏洞靶机”物理代码隔离 | 缺乏独立 `UnsecuredJWT` 安全隔离原语 |

### 4.3 全量解析依赖树与许可证合规核验（2026-12-28 精确锁解析 · 共 19 包 = 4 直接 + 15 传递）

经实时递归解析 npm 注册表元数据并与独立锁文件核对（已剔除实际不在依赖树中的 `pvtsutils`/`pvutils`，补齐 4 个传递 ASN.1 包，校准 `tslib@1.14.1` 精确版本）：

| 依赖包（选定组合） | 层级 | 解析版本 | 许可证 | 精确解包体积（Bytes） | 引入路径与合规说明 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `@peculiar/x509` | 直接 | `3.1.0` | `MIT` | `183,162` | Root；兼容 `AGPL-3.0-only` 与商业双许可 |
| `@peculiar/asn1-schema` | 直接（peer） | `3.3.0` | `MIT` | `56,343` | Root（`@peculiar/x509` 必填 `peerDependencies`） |
| `reflect-metadata` | 直接 | `0.2.2` | `Apache-2.0` | `241,158` | Root（FSF 确认 Apache-2.0 单向兼容 GPLv3/AGPLv3 且商业友好） |
| `jose` | 直接 | `6.3.1` | `MIT` | `226,092` | Root（**`0` 传递依赖**） |
| `asn1js` | 传递（peer） | `4.1.0` | `BSD-3-Clause` | `228,405` | `@peculiar/asn1-schema@3.3.0` `peerDependencies`（npm 7+ 自动安装） |
| `@peculiar/asn1-asym-key` | 传递 | `3.3.0` | `MIT` | `11,875` | `@peculiar/asn1-x509-post-quantum@3.3.0` |
| `@peculiar/asn1-cms` | 传递 | `3.3.0` | `MIT` | `69,439` | `@peculiar/x509` / `-pkcs9` / `-pfx` |
| `@peculiar/asn1-csr` | 传递 | `3.3.0` | `MIT` | `10,607` | `@peculiar/x509@3.1.0` |
| `@peculiar/asn1-ecc` | 传递 | `3.3.0` | `MIT` | `22,822` | `@peculiar/x509@3.1.0` |
| `@peculiar/asn1-pfx` | 传递 | `3.3.0` | `MIT` | `25,094` | `@peculiar/asn1-pkcs9@3.3.0` |
| `@peculiar/asn1-pkcs8` | 传递 | `3.3.0` | `MIT` | `9,329` | `@peculiar/asn1-pfx` / `-pkcs9` / `-asym-key` |
| `@peculiar/asn1-pkcs9` | 传递 | `3.3.0` | `MIT` | `35,261` | `@peculiar/x509@3.1.0` |
| `@peculiar/asn1-rsa` | 传递 | `3.3.0` | `MIT` | `31,269` | `@peculiar/x509` / `-pfx` |
| `@peculiar/asn1-x509` | 传递 | `3.3.0` | `MIT` | `112,838` | `@peculiar/x509` 等多包共享 |
| `@peculiar/asn1-x509-attr` | 传递 | `3.3.0` | `MIT` | `40,136` | `@peculiar/asn1-cms` / `-pkcs9` |
| `@peculiar/asn1-x509-post-quantum` | 传递 | `3.3.0` | `MIT` | `17,809` | `@peculiar/x509@3.1.0` |
| `@peculiar/utils` | 传递 | `4.2.0` | `MIT` | `126,667` | `@peculiar/x509` / `-asn1-x509` / `-asn1-schema` |
| `tsyringe` | 传递 | `4.10.0` | `MIT` | `148,573` | `@peculiar/x509@3.1.0` |
| `tslib` | 传递 | `1.14.1` | `0BSD` | `33,965` | `tsyringe@4.10.0`（声明范围 `^1.9.3`，锁文件精确解析为 `1.14.1`） |
| **合计（19 包：4 直接 + 15 传递）** | — | — | **`MIT: 16` / `BSD-3-Clause: 1` / `Apache-2.0: 1` / `0BSD: 1`** | **`1,630,844 B`**（排除 `jose`：**`1,404,752 B`**） | **19/19 全部为宽松许可，与 `AGPL-3.0-only` 及未来商业双许可无冲突** |

---

## 5. 最终决定（Final Architectural Decision）

1. **正式选定标准组合**：
   - **X.509 v3 / PKI 引擎**：采用 **`@peculiar/x509@^3.1.0`**（显式声明 `@peculiar/asn1-schema@^3.3.0` 与 `reflect-metadata@^0.2.2`）构建真实 Root → Intermediate → Leaf 证书链签发、PEM/DER 解析、扩展校验与 CRL 检查；**严禁引入 `node-forge`**。
   - **JWT / JWS / JWK / JWKS 引擎**：采用 **`jose@^6.3.1`** 覆盖 v3 攻防靶场（`MS-031`）与 v4 跨端认证/控制面（`@netsketch/auth-kit`）；**严禁引入 `jsonwebtoken`**。
2. **务实 OOP 隔离边界与双端运行契约（落实 `ADR-001` 原则）**：
   - 领域层不直接裸调第三方 SDK，在 `src/core/crypto/` 定义清晰接口与适配器（均属 `DESIGNED`，待 `MS-031`/`MS-033` 实施）：
     - **`IX509Authority`（实现：`PkiX509Authority` + 桌面桥接 `electron/pkiX509.cjs`）**：
       - 覆盖算法：**`ECDSA P-256`（默认首选，全浏览器与 Electron 34+ 100% 原生兼容）**、**`Ed25519`**、**`RSA-PSS` / `RSASSA-PKCS1-v1_5`**；
       - 完整 **RFC 5280 + RFC 9525**（正式取代 RFC 6125）验证链路：利用 `X509Certificate.verify()`（默认同时验证签名与当前系统有效期；演练注入可控虚拟时钟 `atDate` 时传 `{ signatureOnly: true }` 并显式执行确定性 `notBefore <= atDate <= notAfter` 判定）+ `BasicConstraints`（CA 标记与 `pathLenConstraint`）+ `KeyUsage`（`keyCertSign`/`digitalSignature`）+ `ExtendedKeyUsage`（`serverAuth`/`clientAuth`）+ **RFC 9525 现代严格服务身份模式（强制校验 `SAN` 中的 `dNSName`/`iPAddress`/`SRV-ID`/`URI-ID`，禁止回退到已废除的 `Subject CN`；旧版 `CN` 回退仅限显式兼容旧存档 `LEGACY_METADATA_CERT` 或显式开启的兼容演练模式）** + `X509Crl` 吊销校验 + SPKI SHA-256 Certificate Pinning；
       - **互操作黄金测试标准（`MS-033` 强制验收）**：签发的 PEM 证书链必须通过 Node 原生 `crypto.X509Certificate`（`verify()` / `checkHost()` / `checkIssued()`）独立复验，且篡改证书任意 1 字节验签必败；
       - 与旧版 `src/engine/pkiEngine.ts` 保持平滑 Adapter 共存（不破坏既有拓扑存档反序列化，旧档标记 `LEGACY_METADATA_CERT`，新档生成标准 PEM 链）。
     - **`IJwtLabEngine`（实现：`JwtLabService`，`MS-031`）**：
       - **严格双通道隔离**：
         1. **标准安全验签通道（Hardened Default）**：强制调用 `jose.jwtVerify(token, key, { algorithms: pinnedAlgorithms, issuer, audience, requiredClaims, maxTokenAge, clockTolerance })`，其中：① 明确按令牌类别强制必需声明 **`requiredClaims`**（如访问令牌必填 `['exp', 'iat', 'sub', 'jti']`，配合 `issuer`/`audience` 覆盖全部核心声明）；② 强制令牌有效期与新鲜度策略 **`maxTokenAge`**（如 Access Token `<= 15m`，对齐 `ADR-002`）及有界时钟偏斜 **`clockTolerance`**（如 `<= 30s`）；③ 强制校验 `exp`/`nbf` 边界与高权令牌 `jti` 防重放检查；④ 无条件拒绝 `alg: "none"` 与跨算法密钥混淆；
         2. **显式靶机缺陷演练通道（Opt-In Vulnerable Target ONLY）**：仅当靶机 `HostNode` 显式开启具名漏洞开关（`allowAlgNone`、`allowRs256Hs256Confusion`、`weakHmacSecret`、`skipExpCheck`、`vulnerableKidLookup`）时激活，使用 `jose.UnsecuredJWT`（构造/解析标准 `alg: "none"` 载荷）与受限演练验证器重现真实红蓝对抗攻击面，并在 Trace 中准确记录命中的漏洞成因（如 `JWT_ALG_NONE_BYPASS`、`JWT_KEY_CONFUSION_RS256_HS256`、`JWT_WEAK_HMAC_CRACKED`）；**此演练通道严禁被 `@netsketch/auth-kit` 或任何控制面代码导入（通过 ESLint `no-restricted-imports` 锁死）**；
       - 普通 HTTP 会话令牌（非 JWT 场景）同步于 `MS-031` 从 32-bit FNV-1a 升级为 `crypto.getRandomValues` 生成的 128-bit CSPRNG 令牌。
3. **Ed25519 跨运行时兼容与防静默降级策略**：
   - 启动期对 `globalThis.crypto.subtle` 执行一次性能力探针（`probeWebCryptoEd25519()`）：
     - **Node 24 / Electron Main（`electron/pkiX509.cjs`）**：原生支持 `Ed25519`（本机实测 `SUPPORTED`），桌面端 `Ed25519` X.509/JWT 操作在 Renderer 不支持时自动路由至 Electron Main IPC；
     - **现代 Web 浏览器（Chromium 137+ / Electron 37+ / Firefox 129+ / Safari 17+）**：原生 WebCrypto `Ed25519` 直通；
     - **旧版纯 Web 浏览器（如 Chromium < 137 且无 Electron Main 宿主）**：**绝不静默降级为无签名或弱算法**，明确返回结构化诊断码 `WEBCRYPTO_ED25519_UNSUPPORTED`（EN/ZH 双语提示切换 `ECDSA P-256` 或升级浏览器/使用桌面版）。
4. **明确回退方案（Rollback & Fallback Plan）**：
   - **文档阶段回退（`MS-004`）**：仅回退/修订本 ADR，零源码影响；
   - **实施阶段回退（`MS-033`）**：若 `@peculiar/x509` 因 `reflect-metadata` / `tsyringe` 在 Vite 6 生产构建、Web Worker 或 Vitest jsdom 环境中暴露不可接受的打包/初始化缺陷，则在保持 **`IX509Authority` 领域接口不变**的前提下，平滑切换底层适配器至一级回退库 **`pkijs@4.0.1` + `asn1js@4.1.0`**（零 `reflect-metadata` 依赖，BSD-3-Clause）；
   - **`jose` 无更优同构替代品**：若未来发现个别旧运行时 WebCrypto 差异，优先通过 `electron` 主进程桥接或调整算法白名单解决，不退回 `jsonwebtoken`。

---

## 6. 决策依据（Authoritative Evidence & References）

1. **精确 19 包 npm 注册表递归解析与独立复核（2026-12-28）**：核验 `@peculiar/x509@3.1.0`、`@peculiar/asn1-schema@3.3.0`、`reflect-metadata@0.2.2`、`jose@6.3.1` 与全部 15 个传递依赖（含 `asn1js@4.1.0` 对等依赖与 `tslib@1.14.1`）的精确版本、许可证与字节级解包体积（`1,630,844 B` / 排除 `jose` `1,404,752 B`）；对照淘汰候选 `node-forge@1.5.0`、`jsonwebtoken@9.0.3` 及一级回退 `pkijs@4.0.1`。
2. **多运行时 WebCrypto 能力实测**：本机 Node `v24.18.0` 只读探针（5 算法全 `SUPPORTED`），叠加独立技术审查方（Codex）在仓外隔离环境对 Node `24.22.3`、Electron `34.5.8` 主进程（`Ed25519` 支持伴实验提示）vs 渲染进程 Chromium `132`（`Ed25519` 原生不支持）、Chromium `156`（`Ed25519` 支持）及 Vite `6.4.6` 样例构建（`224.75 kB` JS / `62.96 kB` gzip、`npm audit` 0 项）的实测交叉印证。
3. **官方规范与上游文档**：
   - IETF RFC 5280（X.509 PKI Certificate and CRL Profile）、**RFC 9525（Service Identity in TLS，正式取代 RFC 6125）**、RFC 7515–7519（JWS/JWE/JWK/JWA/JWT）；
   - PeculiarVentures `@peculiar/x509` 官方文档（含 `X509Certificate.verify()` 默认签名+有效期校验及 `signatureOnly` 参数）、`panva/jose` v6 官方文档（含 `jwtVerify` `requiredClaims`/`maxTokenAge`/`clockTolerance` 与 `UnsecuredJWT`）、Chrome Platform Status（Chromium 137 原生 WebCrypto Ed25519 发布基线）及公开 CVE 记录（`node-forge` `CVE-2025-12816` 等）。
4. **现网代码白盒核查**：[src/engine/pkiEngine.ts](../../../src/engine/pkiEngine.ts)、[src/engine/pipeline/httpServiceHandler.ts](../../../src/engine/pipeline/httpServiceHandler.ts)、[src/core/crypto/CryptoRuntime.ts](../../../src/core/crypto/CryptoRuntime.ts)、[electron/cryptoSignatures.cjs](../../../electron/cryptoSignatures.cjs) 与 [tsconfig.json](../../../tsconfig.json)。

---

## 7. 风险与缓解（Risks & Mitigations）

| 风险 ID | 风险描述 | 缓解措施 | 验证落点 |
| :---: | :--- | :--- | :---: |
| **`RISK-ADR007-01`** | `@peculiar/x509` 依赖 `reflect-metadata` + `tsyringe`，在 Vite 6 生产拆包、Web Worker 或 Vitest jsdom 环境下可能因加载顺序或 Tree-Shaking 引发元数据缺失异常 | 在入口模块顶部强制单点引入 `reflect-metadata` 并在 `MS-033` 实跑 Vite 生产构建 + Vitest + Electron E2E 验证；若阻塞则按第 5.4 节无缝回退至 `pkijs@4.0.1` | `MS-033` |
| **`RISK-ADR007-02`** | 现行 `electron@34.5.8`（Chromium 132）Renderer 缺乏原生 WebCrypto `Ed25519` | `MS-013` 升级 Electron 安全版本至 Chromium 137+；同时 `MS-033` 落盘 `electron/pkiX509.cjs` 主进程桥接与启动能力探针（严禁静默降级） | `MS-013`, `MS-033` |
| **`RISK-ADR007-03`** | `@peculiar/x509` 完整传递树解包精确为 `1,404,752 Bytes`（含 `jose` 共 `1,630,844 Bytes`），若未做好动态导入可能增大主首屏 Bundle 体积 | 将 X.509 签发/解析与 PKI 沙盒工作区纳入按需懒加载 chunk，并在 `MS-033` 实测正式仓库生产 gzip 增量（设定警戒线 `≤ 120 kB gzip`；参考独立仓外最小样例实测 `62.96 kB gzip`） | `MS-033` |
| **`RISK-ADR007-04`** | JWT 漏洞靶机（`alg:none`、密钥混淆）逻辑若被误用于生产身份验证将造成严重认证绕过 | 将靶机漏洞验证隔离于独立 `JwtLabService`，用 ESLint `no-restricted-imports` 锁死 `@netsketch/auth-kit` 与控制面严禁导入该模块，并在 `MS-031` 编写负向阻断单测 | `MS-031`, `MS-042` |

---

## 8. 验证状态（Strict Five-Tier Maturity Declaration）

- **整体架构决策与工程集成成熟度**：**`DESIGNED / UNVERIFIED`**（本次 `MS-004` 严格限定为调研与文档沉淀，**尚未在主仓库安装任何新依赖、尚未修改 `package.json` 或业务源码**）。
- **已实际执行的验证（严格区分范围）**：
  - **`TESTED · READ-ONLY`（主仓外/只读取证）**：19 包精确递归依赖解析与字节/许可证核查（2026-12-28）；本机 Node `v24.18.0` `globalThis.crypto.subtle` 五类算法能力探针；现行仓库白盒代码核查；
  - **`EXTERNAL SMOKE VERIFIED (OUT-OF-REPO · Codex)`**：仓外独立样例实测 `Node 24.22.3` / `Electron 34.5.8` 主进程 vs Chromium `132` 渲染进程 / Chromium `156` 的 `ECDSA P-256` & `Ed25519` 兼容矩阵、Vite `6.4.6` 构建（`224.75 kB` JS / `62.96 kB` gzip）与候选 19 包 `npm audit` `0` 项。
- **尚未执行的正式仓库工程验证（`NOT EXECUTED`）**：
  - 正式仓库 `npm install` 后生产打包体积增量与 `reflect-metadata` Tree-Shaking 实测（待 `MS-033`）；
  - 完整多跳 Root → Intermediate → Leaf PEM 证书链、RFC 9525 严格 SAN 校验、Electron IPC 主进程桥接与 Node `crypto.X509Certificate` / OpenSSL 互操作单测（待 `MS-033`）；
  - `JwtLabService` 标准通道（`requiredClaims`/`maxTokenAge`/`clockTolerance`）、显式靶机缺陷开关与 ESLint 隔离负向单测（待 `MS-031`）；
  - 升级后 Electron Renderer 原生 WebCrypto `Ed25519` 实机验证（待 `MS-013` + `MS-033`）。

---

## 9. 未来重新评估条件（Re-Evaluation Triggers）

1. **`MS-033` 实测触发回退**：若 `@peculiar/x509@3.x` 在 Vite 6 生产构建后 gzip 增量超过 `150 kB`、或 `reflect-metadata`/`tsyringe` 与 Web Worker / Electron 打包发生不可解决的冲突，立即启动向 `pkijs@4.0.1` + `asn1js@4.1.0` 的 `IX509Authority` 适配器切换并登记勘误。
2. **国密 SM2 X.509 证书扩展需求（v5–v6）**：若企业客户要求直接签发符合 `GM/T 0015` 标准的 SM2 X.509 证书（标准 WebCrypto 不包含国密 OID 签名算法），需在 `IX509Authority` 下新增独立 `Sm2X509Adapter`（结合 `@peculiar/asn1-x509` 自定义 ASN.1 构造 + `sm-crypto` 签名），不破坏现有国际标准通道。
3. **后量子密码学（PQC）演练扩展（v6+）**：当浏览器/Node WebCrypto 原生落地 ML-DSA（FIPS 204）时，可直接复用 `@peculiar/x509@3.x` 已内置的 `@peculiar/asn1-x509-post-quantum` 扩展演练套件。
4. **上游安全公告触发**：若 `@peculiar/x509`、`asn1js` 或 `jose` 出现 High/Critical CVE 或主维护停滞超过 18 个月，触发紧急安全审计与替代方案复审。
