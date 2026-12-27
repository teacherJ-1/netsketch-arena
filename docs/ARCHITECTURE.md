# Architecture — NetSketch Arena

This document outlines the module boundaries, runtime data flow, and explicit fidelity boundaries of NetSketch Arena (`v2.0.0` Modular Multi-Workspace Architecture).

## 1. Runtime Topology (`1 Hub + 5 Isolated Workspaces + OOP Core`)

```mermaid
flowchart TB
  Shell["Thin App Shell & WorkspaceRouter (src/app/)"]
  Hub["Main Launcher Hub (src/workspaces/hub/)"]

  subgraph Workspaces["5 Physically Isolated Lazy-Loaded Workspaces (ESLint Cross-Import Locked)"]
    W1["net-sim: L1-L7 Network Simulator"]
    W2["crypto-lab: Crypto & PKI Lab"]
    W3["dpi-range: GFW DPI & Protocol Forge"]
    W4["pvp-arena: Red vs Blue LAN Arena"]
    W5["compute-grid: JS Distributed Compute"]
  end

  SharedUI["Workspace-Agnostic UI Primitives (src/shared-ui/)"]
  Platform["Host Abstraction & ArtifactExchangeBus (src/platform/)"]

  subgraph Core["OOP Domain Kernel (src/core/) — Framework-Free"]
    C1["NetworkWorld"]
    C2["CryptoRuntime"]
    C3["DpiEngine"]
    C4["ArenaMatchSession (Dual-World)"]
    C5["ComputeClusterRuntime"]
  end

  subgraph Main["Electron Main Process (sandbox: true · app://netsketch/)"]
    Proto["appProtocol.cjs (Privileged app:// Origin + CSP + Write Probe)"]
    Crypto["cryptoBackend.cjs (OpenSSL + @noble/* + Cascade LRU Eviction)"]
    Storage["ipcSaves.cjs (16MB Cap + Verified .bak Rotation)"]
    Diag["diagnostics.cjs (Rotating JSONL + Recursive Scrub)"]
    Updater["updater.cjs (HTTPS Allowlist + Case-Sensitive SHA-512/256)"]
  end

  Shell --> Hub
  Shell --> Workspaces
  Workspaces --> SharedUI
  Workspaces --> Platform
  Workspaces --> Core
  Platform -->|"contextBridge IPC"| Main
```

## 2. Directory Layout

```text
├── electron/
│   ├── appProtocol.cjs          # Privileged app://netsketch/ origin (enables Web Workers & strict CSP) + real write probe
│   ├── main.cjs                 # BrowserWindow (sandbox: true), app:// loader, IPC handlers, navigation guard
│   ├── preload.cjs              # Narrow contextBridge API (window.netSketchBridge)
│   ├── cryptoBackend.cjs        # Node OpenSSL + @noble/* + AES-128-CCM + cascade-evicting bounded LRU key/nonce stores
│   ├── ipcSaves.cjs             # Atomic saves with 16MB cap and checksum-verified .bak rotation
│   ├── diagnostics.cjs          # Rotating JSONL logger & recursive object sanitizer
│   └── updater.cjs              # Private HTTP(S) manifest checker & constant-time SHA-256/SHA-512 verifier
├── src/
│   ├── app/                     # Thin WorkspaceRouter (App.tsx) & globalPrefsStore.ts
│   ├── core/                    # Framework-free OOP Domain Kernel (CryptoRuntime, DpiEngine, NetworkWorld, ArenaMatchSession, ComputeClusterRuntime)
│   ├── platform/                # Host capability adapter (Electron/Web) & Cross-Workspace ArtifactExchangeBus
│   ├── shared-ui/               # Reusable workspace-agnostic primitives (WorkspaceHeader, SafeNumberInput, BaseModal, CanvasCapabilities)
│   ├── workspaces/              # Physically isolated lazy-loaded modules (ESLint forbids cross-workspace imports!)
│   │   ├── hub/                 # Main Launcher Hub (5 workspace entry cards + Artifact Bus + Recent Saves)
│   │   ├── net-sim/             # Focused L1-L7 Network Architecture Simulator
│   │   ├── crypto-lab/          # Independent 3-Stage Crypto Wire Lab, RFC 6125 PKI Sandbox & DES-56 Anatomy
│   │   ├── dpi-range/           # Independent GFW USENIX-23 DPI Wall, Protocol Forge & Offline PCAP Replay Auditor
│   │   ├── pvp-arena/           # Independent Red vs Blue LAN Cyber Arena, Fog of War & Sealed CTF
│   │   └── compute-grid/        # Independent Split-Screen JS Distributed Node Compute IDE & LAN Bridge
│   ├── config/constants.ts      # Layout bounds, retention caps, worker & animation constants
│   ├── store/
│   │   ├── topologyStore.ts     # Authoritative topology graph + undo/redo stack
│   │   ├── sessionStore.ts      # Captured packets, events, scores, MITM, callouts, toasts
│   │   ├── simRuntimeStore.ts   # Worker 10Hz telemetry & DVR playback cursor
│   │   └── uiStore.ts           # Tool mode, selection, splitters (localStorage), modal flags
│   ├── worker/
│   │   ├── simWorker.ts         # Web Worker entry + message protocol
│   │   ├── discreteClock.ts     # Discrete tick clock, dynamic flows, SLA calculation
│   │   └── replayRecorder.ts    # Incremental event-delta recorder
│   ├── engine/
│   │   ├── types/               # Split domain types (topology, packet, routing, security, scenario)
│   │   ├── presets/             # Independent built-in topology presets (blank, enterprise, ISP, BGP, ECMP)
│   │   ├── dispatch/            # Pure TS packet dispatch core & TCP/DHCP/DNS sequence runners
│   │   ├── pipeline/            # 9 pluggable forwarding stages (L2/VLAN, Conntrack/ACL, LPM, NAT, VPN/PKI, L7, IPS/WAF, Queue, Micro-Script)
│   │   ├── scenario/            # Declarative trigger engine & dry-run assertion probes
│   │   ├── routerEngine.ts      # Hop-by-hop LPM forwarding, ECMP hashing, Anycast resolution, VPN ranges
│   │   ├── bgpEngine.ts         # RFC 4271 eBGP path selection, Gao-Rexford Valley-Free, RPKI ROA, RTBH 65535:666
│   │   ├── routingProtocolEngine.ts # Multi-area OSPF (Area 0/Stub/O IA), weighted STP + broadcast storm, NAT/PAT
│   │   ├── cryptoEngine.ts      # 3-stage seal/tamper/open client bridge + sm-crypto & @noble/* web fallback
│   │   ├── pcapExporter.ts      # Standard Libpcap 2.4 binary writer (Ethernet/802.1Q/ARP/IPv4/TCP/UDP/OSPFv2)
│   │   ├── sandboxScriptEngine.ts # Zero-eval bounded micro-script interpreter (128-step cap)
│   │   ├── topologyValidation.ts # Strict enum/finite/CIDR/ID/link/pack validator
│   │   └── viewportCulling.ts   # Spatial viewport culling & zoom LOD compaction
│   ├── hooks/                   # Thin React adapters over Zustand stores and pure engines
│   ├── components/
│   │   ├── layout/              # TopBar, DevicePalette, PanelErrorBoundary, ReplayTimelineBar
│   │   ├── canvas/              # NetworkCanvas, useCanvasViewport, Grid/Link/Node/HUD/ContextMenu/PacketFlightLayer/MacroAsOverlay
│   │   ├── inspector/           # HostInspector, LinkInspector, Overview/Routing/Security/Services tabs
│   │   ├── panels/              # ComposePanel + PacketCrafterForm, PacketDrawer + WiresharkDecodeTree, Warfare, Subnet, CryptoLab, Missions
│   │   ├── studio/              # ScenarioStudioModal + Chaos/Assertions/Prefabs/Packs/Scripts tabs
│   │   └── modals/              # CommandPalette, SaveManager, Welcome, SystemDiagnostics
│   └── styles/                  # 4-layer CSS: tokens.css -> layout.css -> primitives.css -> utilities.css
└── tests/                       # 6 mirrored Vitest domain suites + Playwright Electron E2E
```

## 3. Fidelity Boundaries (Real Primitives vs. Simulation Abstractions)

To keep engineering claims accurate:

| Layer | Real Implementation | Simulation Abstraction |
| --- | --- | --- |
| **Cryptography** | Real OpenSSL / `@noble/ciphers` / `@noble/curves` / `@noble/hashes` / `sm-crypto` primitives (AES-256-GCM, ChaCha20-Poly1305, AES-128-CCM, RSA-2048-OAEP hybrid envelope, ephemeral X25519 + HKDF PFS, Ed25519, SM2/SM3/SM4-CBC+EtM), `timingSafeEqual`, real wire-byte mutation, bounded LRU key & nonce replay stores. | Key exchange handshakes (X25519/TLS 1.3/WireGuard) perform real ephemeral ECDH + HKDF in-process rather than running a full TLS record-layer state machine over live OS TCP sockets. |
| **Packet Capture** | Real Libpcap 2.4 (`0xa1b2c3d4`) binary export with valid RFC 1071 IPv4 + IPv6 headers, RFC 793 TCP/UDP pseudo-header checksums, 802.1Q tags, NAT/PAT ports, GRE(47)/ESP(50) encapsulation, typed DNS answers, 24-byte OSPFv2 headers, and wire ciphertext bytes readable by Wireshark. | Captured frames are synthesized from simulated packet metadata and sealed cryptographic wire payloads rather than sniffed from an OS kernel NIC. |
| **Routing & Switching** | Hop-by-hop LPM (`/0`–`/32`, IPv4 + IPv6), Multi-Area OSPF (100 Gbps ref bandwidth, `Area 0`, `O IA`, `Stub`), RFC 4271 eBGP/iBGP RR (`clusterList`) + Gao-Rexford Valley-Free + RPKI ROA + RTBH `65535:666`, 5-tuple ECMP, BGP-aware Anycast failover, deterministic 802.1D STP + L2 storm detection, Access/Trunk 802.1Q isolation. | Control-plane convergence runs synchronously on topology edits/triggers rather than exchanging real periodic Hello/Keepalive timers over live sockets. |
| **L4 / L7 & Congestion** | 9-stage per-hop packet pipeline, stateful Conntrack (`SYN_SENT -> ESTABLISHED`), stateful carrier/GFW DPI & custom L7 WAF/IDS rules, cross-request HTTP Cookie sessions, discrete-tick multi-flow bandwidth queue utilization & tail-drop, zero-`eval` bounded AST micro-script & DPI VMs. | Host OS networking stack and CLI (`ifconfig`, `ping`, `nslookup`, etc.) are simulated in-memory; no real host network interfaces or external packets are sent. |

## 4. Development & Verification Commands

```bash
npm ci
npm run lint         # ESLint 9 flat config (0 errors, 0 warnings)
npm run typecheck    # Strict TypeScript (noUnusedLocals, noUnusedParameters, no explicit any)
npm test             # Domain unit, security regression & component Vitest suites + 80/300-node benchmarks
npm run build        # Vite production bundle + Web Worker
npm run test:e2e     # 15 Playwright for Electron desktop E2E tests
npm run check        # lint && typecheck && test
```
