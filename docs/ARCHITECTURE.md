# Architecture — NetSketch Arena

This document outlines the module boundaries, runtime data flow, and explicit fidelity boundaries of NetSketch Arena (`v1.0.0`).

## 1. Runtime Topology

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (React 18 + Zustand)"]
    Stores["Stores: topologyStore / sessionStore / simRuntimeStore / uiStore"]
    Canvas["SVG Canvas + DOM-Ref PacketFlightLayer (60 FPS)"]
    Hooks["Hooks: usePacketDispatcher / useTopologyEditing / useAttackDefenseOps / useScenarioPersistence"]
    UI["Domain UI: layout / canvas / inspector / panels / studio / modals"]
  end

  subgraph Worker["Simulation Web Worker"]
    Clock["DiscreteSimEngine (100ms tick)"]
    Congestion["Link Load & ECMP Buckets"]
    Triggers["Chaos Triggers & Dry-Run Assertions"]
    DVR["Incremental ReplayRecorder"]
  end

  subgraph Main["Electron Main Process (sandbox: true)"]
    Crypto["cryptoBackend.cjs (OpenSSL + @noble/* + NIST CCM)"]
    Storage["Atomic Saves & Extension Packs (JSON only)"]
    Diag["diagnostics.cjs (Rotating JSONL + Recursive Scrub)"]
    Updater["updater.cjs (HTTPS Allowlist + SHA-256)"]
  end

  Hooks -->|"Pure Dispatch Core (9-Stage Pipeline)"| Stores
  Stores -->|"10Hz Telemetry Digest"| Worker
  Worker -->|"linkLoads / assertions / triggers"| Stores
  Hooks -->|"contextBridge IPC"| Main
  Stores --> Canvas
  Stores --> UI
```

## 2. Directory Layout

```text
├── electron/
│   ├── main.cjs                 # BrowserWindow (sandbox: true), IPC handlers, navigation guard
│   ├── preload.cjs              # Narrow contextBridge API (window.netSketchBridge)
│   ├── cryptoBackend.cjs        # Node OpenSSL + @noble/* + AES-128-CCM + bounded LRU key/nonce stores
│   ├── diagnostics.cjs          # Rotating JSONL logger & recursive object sanitizer
│   └── updater.cjs              # Private HTTP(S) manifest checker & SHA-256 verifier
├── src/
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
| **Cryptography** | Real OpenSSL / `@noble/ciphers` / `@noble/curves` / `@noble/hashes` / `sm-crypto` primitives (AES-256-GCM, ChaCha20-Poly1305, AES-128-CCM, RSA-2048-OAEP hybrid envelope, Ed25519, SM2/SM3/SM4), `timingSafeEqual`, real wire-byte mutation, bounded LRU key & nonce replay stores. | Key exchange handshakes (X25519/TLS 1.3/WireGuard) derive session keys in-process rather than running a full TLS record-layer state machine over TCP sockets. |
| **Packet Capture** | Real Libpcap 2.4 (`0xa1b2c3d4`) binary export with valid RFC 1071 IPv4 checksums, RFC 793 TCP/UDP pseudo-header checksums, 802.1Q tags, NAT/PAT ports, 24-byte OSPFv2 headers, and wire ciphertext bytes readable by Wireshark. | Captured frames are synthesized from simulated packet metadata and sealed cryptographic wire payloads rather than sniffed from an OS kernel NIC. |
| **Routing & Switching** | Hop-by-hop LPM (`/0`–`/32`), Multi-Area OSPF (`Area 0`, `O IA`, `Stub`), RFC 4271 eBGP path selection + Gao-Rexford Valley-Free + RPKI ROA + RTBH `65535:666`, 5-tuple ECMP, Anycast failover, weighted 802.1D STP + L2 storm detection, Access/Trunk 802.1Q isolation. | Control-plane convergence runs synchronously on topology edits/triggers rather than exchanging real periodic Hello/Keepalive timers over live sockets. |
| **L4 / L7 & Congestion** | 9-stage per-hop packet pipeline, stateful Conntrack (`SYN_SENT -> ESTABLISHED`), custom L7 WAF/IDS rules, cross-request HTTP Cookie sessions, discrete-tick multi-flow bandwidth queue utilization & tail-drop, bounded zero-eval micro-script VM. | Host OS networking stack and CLI (`ifconfig`, `ping`, `nslookup`, etc.) are simulated in-memory; no real host network interfaces or external packets are sent. |

## 4. Development & Verification Commands

```bash
npm ci
npm run lint         # ESLint 9 flat config (0 errors, 0 warnings)
npm run typecheck    # Strict TypeScript (noUnusedLocals, noUnusedParameters, no explicit any)
npm test             # 6 domain Vitest suites + 80-node / 300-node benchmarks
npm run build        # Vite production bundle + Web Worker
npm run test:e2e     # 15 Playwright for Electron desktop E2E tests
npm run check        # lint && typecheck && test
```
