<div align="center">

# NetSketch Arena · 网绘沙盘

**手绘风格网络协议、真实密码学与红蓝攻防可视化桌面/Web 沙盘**

### 👉 [**一键打开在线 Web Demo（免下载，3 秒拖节点发包 + 导出 .pcap）**](https://teacherj-1.github.io/netsketch-arena/?lang=zh)

[![在线 Web Demo](https://img.shields.io/badge/▶%20在线体验%20WEB%20DEMO-GitHub%20Pages-2563EB?style=for-the-badge)](https://teacherj-1.github.io/netsketch-arena/?lang=zh)
[![下载桌面版](https://img.shields.io/badge/下载桌面版-Win%20%7C%20macOS%20%7C%20Linux-168A76?style=for-the-badge)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)

[![CI](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml/badge.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![核心引擎覆盖率](https://img.shields.io/badge/核心引擎覆盖率-80%25%2B%20V8-168A76.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/teacherJ-1/netsketch-arena?color=2563EB&label=Release)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)
[English README](README.md) · [AGPL-3.0 协议](LICENSE) · [美术资产版权](ASSETS_LICENSE.md) · [架构与仿真边界](docs/ARCHITECTURE.md) · [更新日志 (v1.0.0)](CHANGELOG.md) · [扩展包 JSON Schema](schemas/netsketch-pack.v1.schema.json) · [商业授权合作](#开源协议与商业双许可)

<br />

<img src="docs/assets/demo_preview.gif" alt="NetSketch Arena 25 秒实战演示：拖放设备连线 -> 链路拥塞标红与双向回包 -> 导出 .pcap 用 Wireshark 真实解包" width="96%" />

<sub><b>25 秒无废话实录：</b>左侧拖出设备并连线 → 触发 DDoS 骨干链路拥塞标红并发送加密 HTTPS / 观察自动 <code>HTTP 200 OK</code> 双向回包 → 一键导出 <code>.pcap</code> 在本机 <b>Wireshark</b> 中真实解包（802.1Q / IPv4 / TCP / 十六进制密文字节）。</sub>

</div>

---

## 核心特性（v1.0）

- **三阶段真实密码学管线**：支持 15 种主流与国密套件（`AES-256-GCM`、`ChaCha20-Poly1305`、`RSA-2048-OAEP` 混合信封、NIST SP 800-38C `AES-128-CCM`、国密 `SM2/SM3/SM4`、`Ed25519`、`SHA3-256`、`BLAKE2b-512`），严格拆分发送端封包 → 在途字节篡改 → 接收端独立验签与防重放；有界 LRU 密钥库淘汰后严格返回 `KEY_EXPIRED_OR_UNKNOWN`。
- **控制面驱动的 L1–L7 转发与 9 阶段管线**：RF 墙体衰减与干扰、带宽加权 802.1D STP + L2 广播风暴、Access/Trunk 802.1Q VLAN 隔离与 DAI；逐跳 LPM（`/0`–`/32`）、Multi-Area OSPF（`Area 0` / `O IA` / `Stub`）、5-Tuple ECMP、BGP Anycast、RFC 4271 eBGP 子前缀劫持 / RPKI ROA / Gao-Rexford 路由泄漏 / RTBH `65535:666`、RFC 1918 NAT/PAT、有状态 Conntrack、L7 WAF/IDS、跨请求 Cookie 会话劫持、Web Worker 拥塞队列与 DVR 回放、受限微脚本 VM（零 `eval`）。
- **双语国际化 + 暗夜黑板手绘主题**：顶栏与 `Ctrl+K` 命令面板支持一键切换 **简体中文 / English** 与 **手绘米纸 / 暗夜黑板 (`[data-theme="dark"]`)**。
- **标准工程治理与扩展生态**：
  - ESLint 强制锁死 `src/engine/**` 与 `src/worker/**` 单向架构依赖（禁止反向引入 React / Store / 组件）；
  - `tsconfig.json` 开启 `noUncheckedIndexedAccess: true` 并覆盖 `tests/`；
  - 6 组引擎单测（含 80 节点 / 300 节点性能基准）+ 3 组 `jsdom` + React Testing Library 组件测试 + V8 覆盖率 + 15 项 Playwright Electron 桌面 E2E；
  - Vite 独立 vendor 分包、Husky + lint-staged 本地提交门禁、正式扩展包 JSON Schema（[schemas/netsketch-pack.v1.schema.json](schemas/netsketch-pack.v1.schema.json)）与 Windows / macOS / Linux 跨平台 Tag 自动发版。

---

## 本地开发与验收

```bash
git clone https://github.com/teacherJ-1/netsketch-arena.git
cd netsketch-arena
npm ci

npm run check          # ESLint 架构锁 + 严格 TypeScript + 全部单元与组件测试
npm run test:coverage  # 核心引擎与 Worker V8 覆盖率报告
npm run build          # 分包生产构建
npm run test:e2e       # 15 项 Playwright Electron 桌面端 E2E 测试

npm run dev:web        # 启动浏览器 Web Demo
npm start              # 启动 Electron 桌面端
```

---

## 开源协议与商业双许可

- **源代码协议**：采用 **[GNU AGPL-3.0-only](LICENSE)** 开源协议 © 2026 teacherJ-1（网络服务部署与衍生修改须遵循 AGPL-3.0 同等开源）。
- **美术与品牌资产**：`public/assets/` 下的原创手绘设备图、红狐狸 / 蓝猫头鹰角色与 NetSketch Arena 品牌标识均受 [ASSETS_LICENSE.md](ASSETS_LICENSE.md) 保护，实行 **All Rights Reserved（保留所有权利）**。
- **商业合作与授权**：支持 **教育机构部署 / 闭源商业授权 / 定制场景开发**，请联系邮箱：**`cj698221@gmail.com`**。
- **贡献与安全披露**：贡献指南与双许可授权条款见 [CONTRIBUTING.md](CONTRIBUTING.md)，安全漏洞披露政策见 [SECURITY.md](SECURITY.md)。
