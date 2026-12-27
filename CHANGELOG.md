# Changelog

All notable changes to **NetSketch Arena** are documented in this file.

## [2.0.0] - 2026-12-27

### Enterprise Multi-Workspace Refactoring & Security Hardening
- **1 Main Launcher Hub + 5 Physically Isolated Workspaces**: Refactored the single overloaded UI into a Main Hub (`src/workspaces/hub/`) routing via React lazy code-splitting into 5 dedicated workspaces — **Network Architecture Simulator** (`net-sim`), **Cryptography & PKI Lab** (`crypto-lab`), **GFW DPI & Protocol Forge Range** (`dpi-range`), **Red vs Blue LAN Cyber Arena** (`pvp-arena`), and **JS Distributed Compute Grid** (`compute-grid`) — enforced by ESLint cross-workspace import locks (`eslint.config.mjs`).
- **OOP Encapsulated Shared Core (`src/core/`) & Artifact Exchange (`src/platform/`)**: Built framework-free disposable runtime classes (`CryptoRuntime`, `DpiEngine`, `NetworkWorld`, `ArenaMatchSession` with Dual-World Fog-of-War projection, and `ComputeClusterRuntime`) plus an immutable deep-cloned `ArtifactExchangeBus` for decoupled cross-workspace asset sharing.
- **Privileged Electron `app://netsketch/` Origin & Enterprise Storage**: Replaced `file://` renderer loading with a custom privileged `app://netsketch/` scheme (fixing packaged Web Worker `SecurityError`), real Windows `Program Files` temp-file write probing, 16 MB save cap, and checksum-verified `.bak` autosave rotation.
- **M0 Critical Security, Protocol & Engine Fixes**: Split PREROUTING DNAT (`dnat_prerouting`) from POSTROUTING NAT/PAT (10-stage pipeline), deferred CDN caching until non-4xx/5xx origin responses, implemented fail-closed cascade key eviction on nonce-window LRU rollover, strict hex validation, RFC 2104 HMAC-SM3 for SM4-CBC EtM, RFC 6125 single-label wildcard PKI checks, PCAP L7 payload stripping for DPI replay, non-hanging DisplayFilter parser, sandboxed JS worker primordial hardening, and 20-step Electron E2E + deterministic Parser Fuzz Suite.

## [1.0.0] - 2026-12-22

### Initial Public Release
- **3-Stage Real Cryptography Engine**: Distinct Sender Seal → In-Transit Wire Mutation → Receiver Verify / Replay Check / Decrypt across 15 cipher suites (`AES-256-GCM`, `ChaCha20-Poly1305`, `AES-128-CBC + EtM HMAC`, `RSA-2048-OAEP`, `X25519 + HKDF`, `TLS 1.3`, `WireGuard Noise`, `WPA3-SAE`, NIST SP 800-38C `AES-128-CCM`, `5G NEA2`, and GB/T `SM2` / `SM3` / `SM4`), with fail-closed bounded LRU key/nonce stores.
- **Control-Plane-Driven L1–L7 Forwarding & 9-Stage Pipeline**: RF wall attenuation & jamming, 802.1D STP + L2 broadcast storm detection, 802.1Q VLAN isolation & DAI, LPM (`/0`–`/32`), Multi-Area OSPF (`Area 0`, `O IA`, `Stub`), 5-tuple ECMP, BGP Anycast failover, eBGP sub-prefix hijack / RPKI ROA / Valley-Free leak / RTBH `65535:666`, RFC 1918 NAT/PAT, stateful Conntrack, L7 WAF/IDS, cross-request HTTP Cookie hijacking, Web Worker discrete-event congestion (`TAIL_DROP`) + DVR timeline, Sub-Canvas Macro AS drill-down, zero-code JSON Extension Packs (`schemas/netsketch-pack.v1.schema.json`), and a zero-`eval` 128-step sandboxed micro-script VM.
- **Standard Libpcap 2.4 (`.pcap`) Exporter**: One-click export dissected cleanly in Wireshark (Ethernet II, 802.1Q, ARP, IPv4/TCP/UDP checksums, PAT ports, OSPFv2 headers, wire ciphertext).
- **Sketchbook Product UI & English-First Bilingual i18n**: Light Sketch Paper & Dark Chalkboard (`[data-theme="dark"]`) modes, **English-by-default** entry with one-click Chinese (`中文`) toggle persisted to `localStorage`, resizable splitters, Drag & Drop placement, and `Ctrl+K` Global Command Palette.
- **Live Web Demo & Cross-Platform Desktop Builds**: Automated GitHub Pages Web Demo plus Windows / macOS / Linux desktop releases with `SHA256SUMS.txt`.
- **Engineering Guardrails & Dual Licensing**: ESLint unidirectional architecture lock (`src/engine/**` and `src/worker/**` decoupled from React/UI), strict TypeScript (`noUncheckedIndexedAccess: true`), full Vitest + RTL + Playwright Electron E2E suite, **GNU AGPL-3.0-only + Commercial Dual-Licensing**, and `ASSETS_LICENSE.md` (`All Rights Reserved`).
