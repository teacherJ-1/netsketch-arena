<div align="center">

# NetSketch Arena

**Interactive sketchbook-styled network protocol, real cryptography (OpenSSL/BoringSSL + GB/T SM2/SM3/SM4), Red vs Blue & Wireshark `.pcap` sandbox.**

### 👉 [**Launch Live Web Demo (Zero Download — Drag Nodes & Send Packets in 3s)**](https://teacherj-1.github.io/netsketch-arena/)

[![Live Web Demo](https://img.shields.io/badge/▶%20TRY%20LIVE%20WEB%20DEMO-GitHub%20Pages-2563EB?style=for-the-badge)](https://teacherj-1.github.io/netsketch-arena/)
[![Download Desktop](https://img.shields.io/badge/Download-Win%20%7C%20macOS%20%7C%20Linux-168A76?style=for-the-badge)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)

[![CI](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml/badge.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![Engine Coverage](https://img.shields.io/badge/Core%20Engine%20Coverage-80%25%2B%20V8-168A76.svg)](https://github.com/teacherJ-1/netsketch-arena/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/teacherJ-1/netsketch-arena?color=2563EB&label=Release)](https://github.com/teacherJ-1/netsketch-arena/releases/latest)

[中文文档](README_zh.md) · [AGPL-3.0 License](LICENSE) · [Assets License](ASSETS_LICENSE.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog (v2.0.0)](CHANGELOG.md) · [Extension Pack Schema](schemas/netsketch-pack.v1.schema.json) · [Commercial Licensing](#license--commercial-licensing)

<br />

<img src="docs/assets/demo_preview.gif" alt="NetSketch Arena 25s highlight: drag & wire device -> bidirectional HTTPS & red link congestion -> one-click .pcap export dissected in real Wireshark" width="96%" />

<sub><b>25s Real Capture (Zero Fluff):</b> Drag & wire a new host → watch DDoS congestion turn backbone links red while encrypted TLS 1.3 + automatic <code>HTTP 200 OK</code> replies fly both ways → one-click export <code>.pcap</code> and dissect 802.1Q / IPv4 / TCP / wire bytes in <b>Wireshark</b>.</sub>

</div>

---

## Why NetSketch Arena?

Traditional CLI network simulators focus on vendor configuration syntax, leaving two practical gaps in security demonstrations and protocol teaching:
1. **Crypto is usually mocked**: Flipping a single wire byte during an ARP MITM attack should genuinely break receiver-side AEAD / Ed25519 verification rather than toggling a UI badge.
2. **No bridge to real Wireshark**: Teaching tools rarely emit valid Libpcap captures that Wireshark dissects cleanly down to 802.1Q tags, IPv4/TCP checksums, PAT ports, and wire ciphertext bytes.

**NetSketch Arena v2.0** pairs a clean modular architecture (**1 Main Launcher Hub + 5 Physically Isolated Workspaces** backed by an OOP shared core) with real cryptographic primitives, hop-by-hop control-plane routing, a 10-stage pluggable packet pipeline, stateful GFW/USENIX-23 DPI, LAN Red-vs-Blue Fog-of-War arena, sandboxed JS distributed node computing, and one-click standard Libpcap 2.4 `.pcap` export. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module boundaries and simulation fidelity.

### 5 Physically Isolated Workspaces (`v2.0.0`)
- **Network Architecture Simulator (`net-sim`)**: Full-stack L1–L7 topology design, OSPF/BGP/RPKI, VLAN/STP, NAT/PAT, PCAP I/O, Scenario Studio, and DVR replay.
- **Cryptography & PKI Lab (`crypto-lab`)**: Isolated `CryptoRuntime` with 3-stage Seal → Byte-Level Tamper → Receiver Verify & Anti-Replay, RFC 6125 X.509 PKI pinning, and FIPS 46-3 DES-56 anatomy.
- **GFW DPI & Protocol Forge Range (`dpi-range`)**: Isolated `DpiEngine`, custom circumvention protocol forge & benchmark, USENIX-23 / Active-Probing / sandboxed JS DPI scripts, and offline `.pcap` DPI replay auditor.
- **Red vs Blue LAN Cyber Arena (`pvp-arena`)**: Real-time LAN multiplayer with server-projected Dual-World Fog of War, pentest kill-chain, Scrypt + XChaCha20-Poly1305 Sealed Challenges, and MITRE ATT&CK Post-Mortem.
- **JS Distributed Compute Grid (`compute-grid`)**: Split-screen multi-node sandboxed JS IDE, live cluster topology canvas, DES-128B neutral judge challenge, and Electron QR LAN real-device bridge.

---

## Screenshots

| Dark Chalkboard Sketch Mode + Live Mini-Wireshark (`?lang=en&theme=dark`) | Architect Compact TopBar + `Ctrl+K` Global Command Palette |
| :---: | :---: |
| <img src="docs/assets/en_dark_sketch_canvas.png" alt="Dark Chalkboard Sketch Mode with Live Mini-Wireshark TLS 1.3 Decode in English" width="100%" /> | <img src="docs/assets/en_cmd_palette.png" alt="Architect Mode with Ctrl+K Global Node Jump and Command Palette in English" width="100%" /> |

| Global Macro AS Overview (Sub-Canvas Drill-Down) | Exported `.pcap` Dissected in Real Wireshark |
| :---: | :---: |
| <img src="docs/assets/v6_macro_as_drilldown.png" alt="Global Macro AS Overview and Sub-Canvas Drill-Down" width="100%" /> | <img src="docs/assets/03_real_wireshark_pcap.png" alt="Wireshark opening exported .pcap" width="100%" /> |

---

## Engineering Highlights

- **3-Stage Real Cryptography (`electron/cryptoBackend.cjs` + `src/engine/cryptoEngine.ts`)**:
  - Distinct **Sender Seal → In-Transit Wire Byte Mutation → Receiver Independent Verify / Replay Check / Decrypt** pipeline across 15 real executable cipher suites (`AES-256-GCM`, `ChaCha20-Poly1305`, `AES-128-CBC + EtM HMAC`, `RSA-2048-OAEP Hybrid Envelope`, ephemeral `X25519 + HKDF`, `TLS 1.3`, `WireGuard Noise`, `WPA3-SAE`, NIST SP 800-38C `AES-128-CCM`, `5G NEA2`, and GB/T `SM4-CBC + EtM SM3` / `SM2`).
  - Backed by `@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `sm-crypto`, and a verified NIST SP 800-38C implementation wherever BoringSSL or WebCrypto omits primitives; bounded LRU key & nonce stores fail closed with `KEY_EXPIRED_OR_UNKNOWN`.
- **Control-Plane-Driven L1–L7 Forwarding & 10-Stage Pipeline**:
  - Physical RF wall attenuation & wireless jamming; bandwidth-weighted 802.1D STP + L2 broadcast storm detection; strict Access/Trunk 802.1Q VLAN isolation & DAI.
  - Hop-by-hop LPM (`/0`–`/32`, IPv4 + IPv6), Multi-Area OSPF (`Area 0`, `O IA`, `Stub`, 100 Gbps ref bandwidth), 5-tuple ECMP hashing + flow load splitting, BGP Anycast failover, RFC 4271 eBGP/iBGP RR (`clusterList`) + sub-prefix hijack + RPKI ROA + Gao-Rexford Valley-Free leak + RTBH `65535:666`, RFC 1918 SNAT/PAT/DNAT, and multi-segment VPN boundaries.
  - Stateful Conntrack (`SYN_SENT -> ESTABLISHED`), Stateful Carrier/GFW DPI & custom L7 WAF/IDS rules, cross-request HTTP Cookie sessions, Web Worker discrete-event congestion (`TAIL_DROP`) + DVR timeline, zero-code JSON Extension Packs (with formal [JSON Schema](schemas/netsketch-pack.v1.schema.json)), and zero-`eval` bounded AST micro-script / DPI VMs.
- **Standard Libpcap 2.4 (`.pcap`) Exporter (`src/engine/pcapExporter.ts`)**:
  - Valid `0xa1b2c3d4` global header, Ethernet II + 802.1Q tags, ARP, RFC 1071 IPv4 + IPv6 headers, RFC 793 TCP/UDP pseudo-header checksums with NAT/PAT port translation, GRE(47)/ESP(50) encapsulation, typed DNS answers, and 24-byte RFC 2328 OSPFv2 headers.
- **Strict Engineering Guardrails**:
  - Unidirectional & cross-workspace ESLint architecture locks (`src/core/**`, `src/engine/**`, `src/worker/**`, `src/platform/**`, `src/shared-ui/**`, and zero cross-imports across `src/workspaces/*`).
  - Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `tests/` included, zero `as any`).
  - Testing pyramid: 27 suites / 204 tests (domain unit, OOP isolation, security regressions, 1,000+ randomized parser fuzz probes, `jsdom` RTL component tests, V8 coverage) + 20 Playwright for Electron desktop E2E tests.
  - Electron `sandbox: true` over privileged `app://netsketch/` origin (enabling packaged Web Workers & strict CSP), atomic `.tmp -> rename` disk writes with verified `.bak` rotation, per-panel `PanelErrorBoundary`, rotating JSONL diagnostics with recursive secret/path scrubbing, and `husky` + `lint-staged` pre-commit checks.

---

## Quick Start

### Option 1: Browser Web Demo (Zero Install)
Launch directly at **https://teacherj-1.github.io/netsketch-arena/** (opens in English by default with a one-click Chinese `中文` toggle; supports `?lang=en|zh` and `?theme=dark|light`).

### Option 2: Desktop Binaries (Windows / macOS / Linux)
Download from [GitHub Releases](https://github.com/teacherJ-1/netsketch-arena/releases/latest) and verify against `SHA256SUMS.txt`.

### Option 3: Build & Verify from Source
```bash
git clone https://github.com/teacherJ-1/netsketch-arena.git
cd netsketch-arena
npm ci

npm run check          # ESLint (architecture lock) + strict TS + unit & component tests
npm run test:coverage  # V8 coverage report for src/engine & src/worker
npm run build          # Chunked Vite production bundle + Web Worker
npm run test:e2e       # 20 Playwright for Electron desktop E2E tests (Hub + all 5 workspaces)

npm run dev:web        # Start browser Web Demo dev server
npm start              # Launch Electron desktop app
```

---

## Community Extension Packs

Author zero-code custom appliances and scenarios using [schemas/netsketch-pack.v1.schema.json](schemas/netsketch-pack.v1.schema.json) (see [schemas/example-waf.netsketch-pack.json](schemas/example-waf.netsketch-pack.json)) for full VS Code autocompletion and validation.

---

## License & Commercial Licensing

- **Source Code**: Licensed under the **[GNU Affero General Public License v3.0 (AGPL-3.0-only)](LICENSE)** © 2026 teacherJ-1. Network deployments and derivative works must remain open source under AGPL-3.0.
- **Visual & Brand Assets**: All original hand-drawn device illustrations, Red Fox / Blue Owl characters under `public/assets/`, and NetSketch Arena branding are **All Rights Reserved** — see [ASSETS_LICENSE.md](ASSETS_LICENSE.md).
- **Commercial Licensing & Collaboration**: Available for **Educational Institution Deployment / Closed-Source Commercial Licensing / Custom Scenario Development**. Contact: **`cj698221@gmail.com`**.
- **Community & Governance**: See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CHANGELOG.md](CHANGELOG.md).
