<div align="center">

# NetSketch Arena · 网绘沙盘

**手绘风格网络协议、真实密码学与红蓝攻防可视化桌面/Web 沙盘**

### 👉 [**一键打开在线 Web Demo（免下载，3 秒拖节点发包 + 导出 .pcap）**](https://teacherj-1.github.io/netsketch-arena/?lang=zh)

[![在线 Web Demo](https://img.shields.io/badge/▶%20在线体验%20WEB%20DEMO-GitHub%20Pages-2563EB?style=for-the-badge)](https://teacherj-1.github.io/netsketch-arena/?lang=zh)
[![下载桌面版](https://img.shields.io/badge/下载桌面版-Win%20%7C%20macOS%20%7C%20Linux-168A76?style=for-the-badge)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)

[![CI](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml/badge.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![核心引擎覆盖率](https://img.shields.io/badge/核心引擎覆盖率-80%25%2B%20V8-168A76.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/teacherJ-1/netsketch-arena?color=2563EB&label=Release)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)
[English README](README.md) · [AGPL-3.0 协议](LICENSE) · [美术资产版权](ASSETS_LICENSE.md) · [架构与仿真边界](docs/ARCHITECTURE.md) · [更新日志 (v2.0.0)](CHANGELOG.md) · [扩展包 JSON Schema](schemas/netsketch-pack.v1.schema.json) · [商业授权合作](#开源协议与商业双许可)

<br />

<img src="docs/assets/demo_preview.gif" alt="NetSketch Arena 25 秒实战演示：拖放设备连线 -> 链路拥塞标红与双向回包 -> 导出 .pcap 用 Wireshark 真实解包" width="96%" />

<sub><b>25 秒无废话实录：</b>左侧拖出设备并连线 → 触发 DDoS 骨干链路拥塞标红并发送加密 HTTPS / 观察自动 <code>HTTP 200 OK</code> 双向回包 → 一键导出 <code>.pcap</code> 在本机 <b>Wireshark</b> 中真实解包（802.1Q / IPv4 / TCP / 十六进制密文字节）。</sub>

</div>

---

## 核心特性（v2.0 模块化多工作台架构）

- **「1 个主大厅 + 5 个物理隔离独立工作台 + 1 套 OOP 共享内核」**：
  - **L1–L7 网络架构仿真器（`net-sim`）**：拓扑建模、OSPF/BGP/RPKI、VLAN/STP、NAT/PAT、抓包与 PCAP 导入导出、规则工坊与 DVR 复盘；支持一键发布拓扑至跨工作台共享资产总线。
  - **真实密码学与 PKI 实验室（`crypto-lab`）**：独立 `CryptoRuntime` 实例，支持 15 套真实加密/国密套件三阶段封包 → 字节级篡改/密钥淘汰/重放 → 独立验签、单帧 `.pcap` 导出、RFC 6125 PKI 证书链校验与 DES-56 破译剖析。
  - **GFW DPI 靶场与协议工坊（`dpi-range`）**：独立 `DpiEngine` 实例，支持自定义隐蔽协议锻造压测、USENIX-23 规则、主动探测黑洞、沙盒 JS 检测脚本，以及真实 `.pcap / .pcapng` 离线 DPI 回放审计。
  - **局域网实时红蓝对抗竞技场（`pvp-arena`）**：支持双世界战争迷雾投影、渗透杀伤链、Scrypt + XChaCha20-Poly1305 零知识加密蓝防挑战包、以及 MITRE ATT&CK 赛后复盘卡（与仿真器存档彻底隔离）。
  - **JS 分布式节点算力平台（`compute-grid`）**：左集群画布 + 右多节点沙盒代码 IDE 分屏布局，支持批量部署、DES-128B 中立裁判挑战与 Electron 局域网真机扫码桥接。
- **三阶段真实密码学管线**：支持 15 种主流与国密套件（`AES-256-GCM`、`ChaCha20-Poly1305`、`RSA-2048-OAEP` 混合信封、临时前向安全 `X25519 + HKDF`、NIST SP 800-38C `AES-128-CCM`、国密 `SM2 / SM3 / SM4-CBC+HMAC-SM3`、`Ed25519`、`SHA3-256`、`BLAKE2b-512`），滑动窗口淘汰时级联淘汰密钥并严格 Fail-Closed 返回 `KEY_EXPIRED_OR_UNKNOWN`。
- **控制面驱动的 L1–L7 转发与 10 阶段管线**：拆分 `dnat_prerouting` 与 POSTROUTING `nat_pat` 彻底堵住 DNAT 绕过 ACL/IPS，RF 墙体衰减与干扰、带宽加权 802.1D STP + L2 广播风暴、Access/Trunk 802.1Q VLAN 隔离与 DAI、IPv4/IPv6 逐跳 LPM、Multi-Area OSPF、5-Tuple ECMP、BGP Anycast / RPKI ROA / Valley-Free / RTBH `65535:666`、有状态 Conntrack、国家级状态 DPI / L7 WAF/IDS、延迟提交 CDN 缓存、Web Worker 拥塞队列与 DVR 回放、零 `eval` 有界 AST 微脚本/DPI 虚拟机。
- **双语国际化 + 暗夜黑板手绘主题**：顶栏与 `Ctrl+K` 命令面板支持一键切换 **简体中文 / English** 与 **手绘米纸 / 暗夜黑板 (`[data-theme="dark"]`)**。
- **企业级桌面加固与工程治理**：
  - Electron 采用特权 `app://netsketch/` 协议替代 `file://`（根治打包版 Web Worker 限制 + 严格 CSP），补齐 16 MB 存档上限、写探针与校验后 `.bak` 轮转；
  - ESLint 强制锁死 `src/core/**`、`src/engine/**`、`src/worker/**`、`src/platform/**`、`src/shared-ui/**` 单向架构依赖，以及 **6 个工作台之间零交叉导入**；
  - `tsconfig.json` 开启 `noUncheckedIndexedAccess: true` 并覆盖 `tests/`；
  - 27 组 / 204 项单元、OOP 隔离、安全回归、1,000+ 样本解析器 Fuzz 与组件测试 + V8 覆盖率 + 20 项 Playwright Electron 桌面实机 E2E。

---

## 本地开发与验收

```bash
git clone https://github.com/teacherJ-1/netsketch-arena.git
cd netsketch-arena
npm ci

npm run check          # ESLint 架构锁 + 严格 TypeScript + 全部单元与组件测试
npm run test:coverage  # 核心引擎与 Worker V8 覆盖率报告
npm run build          # 分包生产构建
npm run test:e2e       # 20 项 Playwright Electron 桌面端 E2E 测试（主大厅 + 5 大工作台）

npm run dev:web        # 启动浏览器 Web Demo
npm start              # 启动 Electron 桌面端
```

---

## 开源协议与商业双许可

- **源代码协议**：采用 **[GNU AGPL-3.0-only](LICENSE)** 开源协议 © 2026 teacherJ-1（网络服务部署与衍生修改须遵循 AGPL-3.0 同等开源）。
- **美术与品牌资产**：`public/assets/` 下的原创手绘设备图、红狐狸 / 蓝猫头鹰角色与 NetSketch Arena 品牌标识均受 [ASSETS_LICENSE.md](ASSETS_LICENSE.md) 保护，实行 **All Rights Reserved（保留所有权利）**。
- **商业合作与授权**：支持 **教育机构部署 / 闭源商业授权 / 定制场景开发**，请联系邮箱：**`cj698221@gmail.com`**。
- **贡献与安全披露**：贡献指南与双许可授权条款见 [CONTRIBUTING.md](CONTRIBUTING.md)，安全漏洞披露政策见 [SECURITY.md](SECURITY.md)。
