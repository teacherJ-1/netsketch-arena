# Changelog

All notable changes to **NetSketch Arena** are documented in this file.

## [1.0.0] - 2026-12-22

### Initial Public Release
- **3-Stage Real Cryptography Engine**: Distinct Sender Seal → In-Transit Wire Mutation → Receiver Verify / Replay Check / Decrypt across 15 cipher suites (`AES-256-GCM`, `ChaCha20-Poly1305`, `AES-128-CBC + EtM HMAC`, `RSA-2048-OAEP`, `X25519 + HKDF`, `TLS 1.3`, `WireGuard Noise`, `WPA3-SAE`, NIST SP 800-38C `AES-128-CCM`, `5G NEA2`, and GB/T `SM2` / `SM3` / `SM4`), with fail-closed bounded LRU key/nonce stores.
- **Control-Plane-Driven L1–L7 Forwarding & 9-Stage Pipeline**: RF wall attenuation & jamming, 802.1D STP + L2 broadcast storm detection, 802.1Q VLAN isolation & DAI, LPM (`/0`–`/32`), Multi-Area OSPF (`Area 0`, `O IA`, `Stub`), 5-tuple ECMP, BGP Anycast failover, eBGP sub-prefix hijack / RPKI ROA / Valley-Free leak / RTBH `65535:666`, RFC 1918 NAT/PAT, stateful Conntrack, L7 WAF/IDS, cross-request HTTP Cookie hijacking, Web Worker discrete-event congestion (`TAIL_DROP`) + DVR timeline, Sub-Canvas Macro AS drill-down, zero-code JSON Extension Packs (`schemas/netsketch-pack.v1.schema.json`), and a zero-`eval` 128-step sandboxed micro-script VM.
- **Standard Libpcap 2.4 (`.pcap`) Exporter**: One-click export dissected cleanly in Wireshark (Ethernet II, 802.1Q, ARP, IPv4/TCP/UDP checksums, PAT ports, OSPFv2 headers, wire ciphertext).
- **Sketchbook Product UI & English-First Bilingual i18n**: Light Sketch Paper & Dark Chalkboard (`[data-theme="dark"]`) modes, **English-by-default** entry with one-click Chinese (`中文`) toggle persisted to `localStorage`, resizable splitters, Drag & Drop placement, and `Ctrl+K` Global Command Palette.
- **Live Web Demo & Cross-Platform Desktop Builds**: Automated GitHub Pages Web Demo plus Windows / macOS / Linux desktop releases with `SHA256SUMS.txt`.
- **Engineering Guardrails & Dual Licensing**: ESLint unidirectional architecture lock (`src/engine/**` and `src/worker/**` decoupled from React/UI), strict TypeScript (`noUncheckedIndexedAccess: true`), full Vitest + RTL + Playwright Electron E2E suite, **GNU AGPL-3.0-only + Commercial Dual-Licensing**, and `ASSETS_LICENSE.md` (`All Rights Reserved`).
