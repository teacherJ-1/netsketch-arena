# MS-013 正式签收封存与 P0 脱敏证据索引
# MS-013 Official Sign-Off, Scope Exception Ratification & Desensitized P0 Evidence Index

## 1. 签收元数据 / Sign-Off Metadata

| 项目 / Field | 核定记录 / Verified Record |
| --- | --- |
| **微阶段 / Microstage** | `MS-013` (`[v3.0.0]`, `P0-Critical`) |
| **最终状态 / Final Status** | **`ACCEPTED · TESTED · 1b6854d`**（2027-01-01，经 Codex 独立复核 `PASS · TESTED` 并获项目负责人正式签收封存） |
| **基线提交 / Base Commit** | `f5ba4373993143d35f9cfc66eb21481a6a4cdd8f`（`MS-004` 文档签收提交） |
| **封存代码提交 / Sealed Code Commit** | `1b6854d901a2fe9834364a45dd4a968f5a0b021c`（含 `495c441` + `1b6854d`，共 `6 files changed, +752 / -3222`；签收提交未改动该 6 个已复核文件） |
| **GitHub Actions 成功运行 / Green CI Run** | Run ID **`52315303324`** (`main` push, Attempt `1`, `success`) — [actions/runs/52315303324](https://github.com/teacherJ-1/netsketch-arena/actions/runs/52315303324) |
| **Linux Job (`lint-test-build-linux`)** | Job ID **`161795913261`** (`12/12` steps `success`, 2026-12-28 14:28:08–14:29:20 UTC 窗口内) |
| **Windows Job (`windows-e2e`)** | Job ID **`161795914167`** (`9/9` steps `success`) |
| **历史首次 CI 披露 / Prior Run Disclosure** | Run ID `52314779781`（提交 `495c441`）：Windows `success`；Linux V8 覆盖率步骤在 `tests/unit/pro.cyberrange.test.ts:287`（含 Scrypt KDF）超过默认 `5000ms` 超时。提交 `1b6854d` 仅在 `package.json` 的 `test:coverage` 脚本添加 `--testTimeout=15000`（普通 `npm test` 仍为 `5000ms`），未跳过用例、未降低覆盖率阈值 |
| **云端开销 / Cloud Spend** | **`HK$0`**（未创建或变更任何 GCP 资源） |

---

## 2. 一次性测试文件范围例外追认 / One-Time Test File Scope Exception Ratification

- **原路线图范围 / Planned Scope**：5 个文件（`.gitignore`, `package.json`, `package-lock.json`, `electron/appProtocol.cjs`, `SECURITY.md`）。
- **实际交付范围 / Actual Scope**：6 个文件，额外新增 `tests/unit/ms013.security.test.ts`（`207` 行，共 `8` 项单元测试）。
- **追认决定 / Ratification Decision**：项目负责人于 `2027-01-01` 书面批准将 `tests/unit/ms013.security.test.ts` 纳入 `MS-013` 实际交付范围并保留全部 8 项测试。**本次属单次范围例外（Single-Occurrence Exception），不构成后续微阶段自动扩大修改范围的授权。**
- **8 项测试真实作用分解 / Verified Test Breakdown**：
  1. **4 项 Electron 协议与安全回归测试**：校验 `APP_CSP` 禁止 `'unsafe-eval'`；特权 `app://` 协议注册省略 `bypassCSP`；`index.html` 返回 `200` + `APP_CSP` + `X-Content-Type-Options: nosniff`、`%2e%2e/secret.txt` 经 URL 规范化返回 `404` 未读取父目录外部文件（注：该路径未单独覆盖 `403` 分支）、缺失资源返回 `404`；`isDirActuallyWritable` 探测并清理临时文件。
  2. **4 项工具函数与仿真引擎回归测试**：`NodeCryptoToolkit`（3 项，新增覆盖 `6` 个函数）与 `DiscreteSimEngine`（1 项，新增覆盖 `5` 个函数），合计额外覆盖 **`11` 个函数**，使 `@vitest/coverage-v8@5.1.2`（`ast-v8-to-istanbul` 口径）下的函数覆盖率由 **`84.17%` (`835/992`，未达 `85%` 门槛)** 提升至 **`85.28%` (`846/992`，通过未修改的 `85%` 门槛)**（`Statements 79.32%` / `Branches 66.78%` / `Lines 82.73%`）。

---

## 3. 校准后的供应链、九维门禁与脱敏核验 / Calibrated Audit, QA & Desensitization

### 3.1 供应链与运行时版本核验（2027-01-01 独立复扫校准）
- **锁文件变更**：`electron` `34.5.8 → 45.8.2`（实测内嵌 Chromium `156.0.8078.159`、Node `24.24.0`）、`vitest` & `@vitest/coverage-v8` `2.1.9 → 5.1.2`、`jsdom` `25.0.1 → 31.3.0`、`typescript` `5.9.3` 未变；顶层 `vite` 实际锁定版本仍为 **`6.4.6`**（提高 `package.json` 声明下限至 `^6.4.6`，并移除两份旧嵌套 `vite@5.4.21`）。锁文件非根依赖路径由 `507` 降至 `322`，全部 `15` 个非开发依赖路径版本未变。
- **审计告警对照**（单位：受影响的包条目）：

| 审计快照 / Snapshot | Critical | High | Moderate | Total | Notes / 说明 |
| --- | ---: | ---: | ---: | ---: | --- |
| 路线图历史基线 / Historical Baseline | 4 | 4 | 6 | 14 | `GATE-01` 当时记录 |
| 旧锁 `f5ba437` 复扫 / Old Lock Re-scan | 4 | 4 | 7 | 15 | 反映上游漏洞库随时间演进 |
| 新锁 `1b6854d` 复扫 / New Lock Re-scan | **0** | **0** | **2** | **2** | 剩余 2 项中危来自 ESLint 工具链既有依赖 `minimatch@11.0.21` 与 `@isaacs/nonrecursive-glob-match@1.1.9` |
| 生产依赖 `--omit=dev` / Prod Only | **0** | **0** | **0** | **0** | 旧锁与新锁均退出 `0` |
| `npm run audit` (`--audit-level=high`) | **0** | **0** | 2 | 2 | 退出 `0`（达成 High/Critical 清零门槛） |

### 3.2 九维 `QA-DESKTOP-SEC` 摘要（独立实测）
- **Build**：`PASS`（Vite `6.4.6` 构建退出 `0`，最大 JS chunk 约 `477.27 kB`）
- **Unit**：`PASS`（`28` 个测试文件，`212/212` 通过；新增文件 `8/8`）
- **Integration**：`PASS`（真实 Electron `app://netsketch/index.html` 主文档、Preload 隔离与只读 IPC 往返通过）
- **E2E**：`PASS`（原版 Playwright `20/20` + 显式开启 Chromium 沙盒复测 `20/20`，`0` 未捕获页面异常，`0` CSP 报错）
- **TypeCheck**：`PASS`（`tsc --noEmit` 覆盖 `src` 与 `tests`，开启 `strict` + `noUncheckedIndexedAccess`）
- **Lint**：`PASS`（ESLint 退出 `0`，零报告问题）
- **DepAudit**：`PASS`（全量扫描 `0 Critical / 0 High`，留存 2 项既有 dev-lint Moderate 记录）
- **i18n**：`N/A`（无新增应用运行时 UI 或权限弹窗；`SECURITY.md` 已同步双语总述）
- **Security**：`PASS`（`sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`、无 `--no-sandbox`、主文档去 `'unsafe-eval'`、`nosniff` 生效、受控 `electron/` 与 `scripts/` 文件 `0` 命中 `shell: true`）

### 3.3 原工作目录缓存清理与脱敏确认
- 原 Windows 工作目录已物理清除未跟踪的 `Microsoft/Windows/PowerShell/ModuleAnalysisCache`：`Microsoft` 目录存在性为 `false`，该缓存文件存在性为 `false`，`git ls-files Microsoft` 为空，`git check-ignore -v` 命中 `.gitignore:7:Microsoft/`。
- `f5ba437..1b6854d` 新增行自动化脱敏扫描：`0` 处本机私人路径、用户名、密钥、Token 或内部会话 ID 泄漏；`SECURITY.md` 中文段落复用了仓库既有的公开漏洞披露联系地址（出现次数 `1 → 2`，新增不同地址 `0`；原始地址不重复写入本索引）。

---

## 4. 锁定交付文件与私有受控证据 SHA-256 索引 / Checksum Indexes

### 4.1 公开仓库 6 个已复核交付文件（提交 `1b6854d`，签收提交零字节改动）

| 仓库相对路径 / Repository Path | 字节数 / Bytes | SHA-256 |
| --- | ---: | --- |
| `.gitignore` | `196` | `0c9825d2a39df069082989747623ad611ac4a8c5b8aeef69e34be52a887347e4` |
| `package.json` | `2302` | `ccb97e94360053cd9e2cb79766b0ac2a2b205f378da75ddb4646fd80b5c80905` |
| `package-lock.json` | `160663` | `b14557563322e52d5eeeedf8be70937acada62b69674a482090c2b9fb7747fa1` |
| `electron/appProtocol.cjs` | `2934` | `55823041bc738669e089f8959c97bdc216ad07e64c88db6ca9a04d0fae56c048` |
| `SECURITY.md` | `4767` | `0ccaf712e8b961767f9c89c776359089c7dcfc8456266ac6e1a8036682f4fcf9` |
| `tests/unit/ms013.security.test.ts` | `7681` | `1334030e5b053452c47809d41e5ac5d89896edddd4416c340ad25261dc156342` |

### 4.2 私有受控 P0 原始证据归档清单（不提交公开仓库，可随时供独立复核）

> 逻辑归档位置 / Logical Vault Location：`<PRIVATE_EVIDENCE_VAULT>/ms-013-1b6854d/`

| 归档文件名 / Archive File | 字节数 / Bytes | SHA-256 | 内容说明 / Contents |
| --- | ---: | --- | --- |
| `ci-run-52315303324-linux-job-161795913261.raw.log` | `43212` | `574b518854ed46cb2c3b0c207c512d208f98688ba33d9f78e2985fdbe1e514ab` | Run `52315303324` Linux Job `161795913261` 官方 REST API 原始日志（`448` 行含末尾换行） |
| `ci-run-52315303324-windows-job-161795914167.raw.log` | `22310` | `994b5622a2fd2e85e4eb7e123c0fc4e74e681f11ecaa3163808241df927f7134` | Run `52315303324` Windows Job `161795914167` 官方 REST API 原始日志（`238` 行含末尾换行） |
| `ci-run-52315303324-jobs-metadata.json` | `7565` | `d9abedf2525c9b0d458e68dd816e30b7ac2261463608f1086bdabeb7b5c83cd9` | Run 与 Jobs 步骤元数据 JSON（已剔除任何临时签名 URL 参数） |
| `workspace-cache-and-desensitization-receipt.json` | `2293` | `bfb28809d518cfce006131525209bf92b5d820aa0162f9c06844d01b39697cc0` | 原 Windows 工作区 `Microsoft/` 清除实证、6 交付件 SHA-256 核对与脱敏扫描回执 |
| `codex-review-MS-013-1b6854d-REVIEW.md` | `11545` | `13216d165862e6c62a38bdec122031966ff5a27c614429dd80a0119afda6204e` | Codex 独立复核完整报告原件 |
| `codex-review-MS-013-1b6854d-evidence.zip` | `258115` | `87e399eb2898eab1db1cc6cd6fb6dc4e83989514ea902e47169a58bd5edbc298` | Codex 独立审查证据包（含审计、测试、覆盖率对照、探针与启动截图） |
| `SHA256SUMS.txt` | `664` | `8599cef23cc9492671549b3915b87efb68c1444953a669bc5d17a021dc7effba` | 上述 6 份原始证据的逐文件校验清单（已实测 `6/6` 二次校验通过） |

---

## 5. 未执行边界、遗留维护项与战略冻结 / Deferred Items, Residuals & Strategic Freeze

1. **严格保持 `NOT EXECUTED` 的后续安全边界**：`MS-019`（`electron/lanNodeBridge.cjs` 与 `electron/lanNodePage.cjs` CSP/HTTPS 与真实浏览器回归）、`MS-020`（双 CSP 联合回归）、`MS-038`（`safeStorage` 加密保险箱）、`MS-039`/`MS-040`（多平台安装器与端到端安装验收）。`GATE-01` 的 `OPEN-01` 仍保持 `OPEN` 分阶段跟踪。
2. **登记的非阻塞维护项（不改动已复核基线，留待后续获批维护任务）**：
   - `.github/workflows/ci.yml`：显式增加 `npm run audit` 高危阻断步骤、固定 TShark 校验所用 `tsx` 版本、关注 `actions/checkout@v4` 与 `actions/setup-node@v4` 的 Node 20 运行时弃用警告；
   - `SECURITY.md`：补齐关键安全条目的中文正文明细，并更精确区分可运行审计脚本与顶层 `vite@6.4.6` 声明下限/实际锁定版本；
   - Dev 工具链：ESLint 依赖树中 `minimatch@11.0.21` 与 `@isaacs/nonrecursive-glob-match@1.1.9` 两项 Moderate 告警；
   - 既有台账：`R-03` ～ `R-06` 维持 `OPEN` 于原定截止门禁前处理；TShark 现有 CI 断言仅核验非空与无 Malformed（标为 HTTP/QUIC 的样例帧目前仅解析到 TCP/UDP 层）。
3. **战略冻结声明（Hard Stop）**：
   - **`MS-014` 不予授权启动，旧路线图后续所有未启动微阶段继续冻结**；
   - 本次封存不修改架构蓝图、路线图 DAG 边或产品战略；
   - 下一阶段仅在项目负责人另行授权后开展**真实多 OS、独立桌面、分布式协同及开源组件解耦战略**的架构评审，未经明确授权不启动任何工程实施。
