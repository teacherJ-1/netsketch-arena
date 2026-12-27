// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { TopBar } from '../../src/components/layout/TopBar';
import { ReplayTimelineBar } from '../../src/components/layout/ReplayTimelineBar';
import { PacketDrawer } from '../../src/components/panels/PacketDrawer';
import { WelcomeModal } from '../../src/components/modals/WelcomeModal';
import { SaveManagerModal } from '../../src/components/modals/SaveManagerModal';
import { SystemDiagnosticsModal } from '../../src/components/modals/SystemDiagnosticsModal';
import { CommandPaletteModal } from '../../src/components/modals/CommandPaletteModal';
import { ScenarioStudioModal } from '../../src/components/studio/ScenarioStudioModal';
import { DevicePalette } from '../../src/components/layout/DevicePalette';
import { CanvasContextMenu } from '../../src/components/canvas/CanvasContextMenu';
import { MacroAsOverlay } from '../../src/components/canvas/MacroAsOverlay';
import { CryptoLabPanel } from '../../src/components/panels/CryptoLabPanel';
import { HostInspector } from '../../src/components/inspector/HostInspector';
import { WallInspector } from '../../src/components/inspector/WallInspector';
import { LanArenaModal } from '../../src/components/arena/LanArenaModal';
import { ArenaMatchHud } from '../../src/components/arena/ArenaMatchHud';
import { SealedChallengePanel } from '../../src/components/arena/SealedChallengePanel';
import { ProtocolForgeTab } from '../../src/components/studio/ProtocolForgeTab';
import { BlueprintExportTab } from '../../src/components/studio/BlueprintExportTab';
import { HostDpiSection } from '../../src/components/inspector/HostDpiSection';
import { DpiRuleWorkbenchModal } from '../../src/components/inspector/DpiRuleWorkbenchModal';
import { GFW_CLASS_DPI_PROFILE } from '../../src/engine/dpiEngine';
import { ProPentestSection } from '../../src/components/panels/ProPentestSection';
import { createArenaRoom } from '../../src/engine/arena';
import { useArenaStore } from '../../src/store/arenaStore';
import { formatFrameShortId } from '../../src/components/panels/WiresharkDecodeTree';
import { SCENARIO_PRESETS } from '../../src/engine/presets';
import { buildPacketWireFrame } from '../../src/engine/pcapExporter';
import { useSimRuntimeStore } from '../../src/store/simRuntimeStore';
import { generateAuditReportMarkdown } from '../../src/engine/auditReport';
import { enUS } from '../../src/i18n/en-US';
import {
  getLocalizedPresetDescription,
  getLocalizedPresetName,
  getLocalizedPresetSubtitle,
  getLocalizedSubnetName,
  getLocalizedWallName,
} from '../../src/i18n/detectLocale';
import {
  getLocalizedAclComment,
  getLocalizedAssertionLabel,
  getLocalizedCalloutText,
  getLocalizedFlowName,
  getLocalizedSubnetDescription,
  getLocalizedTriggerName,
} from '../../src/i18n/scenarioLabels';
import { useUiStore } from '../../src/store/uiStore';
import { useTopologyStore } from '../../src/store/topologyStore';
import { useSessionStore } from '../../src/store/sessionStore';

const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;

function assertNoCjk(container: HTMLElement, label: string) {
  const text = container.textContent ?? '';
  const match = text.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+/g);
  expect(match, `${label} leaked CJK text in en-US mode: ${match?.join(', ')}`).toBeNull();

  for (const el of Array.from(container.querySelectorAll('*'))) {
    for (const attr of ['title', 'placeholder', 'aria-label', 'alt']) {
      const val = el.getAttribute(attr);
      if (val && CJK_RE.test(val)) {
        throw new Error(`${label} leaked CJK in [${attr}="${val}"]`);
      }
    }
  }
}

describe('Global English (en-US) Zero-CJK Audit', () => {
  beforeEach(() => {
    const preset = SCENARIO_PRESETS[0]!;
    useUiStore.setState({ locale: 'en-US', theme: 'light', uiMode: 'standard', canvasViewMode: 'flat' });
    useTopologyStore.setState({
      activePresetId: preset.id,
      nodes: preset.nodes,
      manualLinks: preset.links,
      subnets: preset.subnets,
      walls: preset.walls || [],
      triggers: [],
      assertions: [],
      flows: [],
    });
    useSessionStore.getState().resetSession();
  });

  afterEach(() => {
    cleanup();
  });

  it('localizes all 9 presets (names, subtitles, descriptions, subnets, walls, flows, triggers, callouts, assertions, ACLs) with zero CJK', () => {
    for (const [key, value] of Object.entries(enUS)) {
      if (key === 'langToggle') continue;
      expect(CJK_RE.test(value), `en-US dict key ${key} leaked CJK: ${value}`).toBe(false);
    }

    for (const p of SCENARIO_PRESETS) {
      expect(CJK_RE.test(getLocalizedPresetName(p.id, p.name, 'en-US')), `preset name ${p.id}`).toBe(false);
      expect(CJK_RE.test(getLocalizedPresetSubtitle(p.id, p.subtitle, 'en-US')), `preset sub ${p.id}`).toBe(false);
      expect(CJK_RE.test(getLocalizedPresetDescription(p.id, p.description, 'en-US')), `preset desc ${p.id}`).toBe(false);
      for (const s of p.subnets) {
        expect(CJK_RE.test(getLocalizedSubnetName(s.name, 'en-US')), `subnet ${s.name}`).toBe(false);
        expect(CJK_RE.test(getLocalizedSubnetDescription(s.description, 'en-US')), `subnet desc ${s.description}`).toBe(false);
      }
      for (const w of p.walls || []) {
        expect(CJK_RE.test(getLocalizedWallName(w.name, w.material, 'en-US')), `wall ${w.name}`).toBe(false);
      }
      for (const n of p.nodes) {
        expect(CJK_RE.test(n.name), `node name ${n.name} in ${p.id}`).toBe(false);
        for (const r of n.firewallRules || []) {
          if (r.comment) {
            expect(CJK_RE.test(getLocalizedAclComment(r.comment, 'en-US')), `acl comment ${r.comment}`).toBe(false);
          }
        }
      }
      for (const f of p.flows || []) {
        expect(CJK_RE.test(getLocalizedFlowName(f.id, f.name, 'en-US')), `flow ${f.id}`).toBe(false);
      }
      for (const trg of p.triggers || []) {
        expect(CJK_RE.test(getLocalizedTriggerName(trg.id, trg.name, 'en-US')), `trigger ${trg.id}`).toBe(false);
        for (const act of trg.actions || []) {
          if (act.type === 'callout') {
            expect(CJK_RE.test(getLocalizedCalloutText(act.text, 'en-US')), `callout ${act.text}`).toBe(false);
          }
        }
      }
      for (const asrt of p.assertions || []) {
        expect(CJK_RE.test(getLocalizedAssertionLabel(asrt.id, asrt.label, 'en-US')), `assertion ${asrt.id}`).toBe(false);
      }
    }

    const p0 = SCENARIO_PRESETS[0]!;
    const report = generateAuditReportMarkdown({
      presetName: getLocalizedPresetName(p0.id, p0.name, 'en-US'),
      subnets: p0.subnets,
      locale: 'en-US',
      ctx: {
        nodes: p0.nodes,
        links: p0.links,
        walls: p0.walls || [],
        mitmSessions: [],
        packets: [],
        tcpSessions: [],
        scores: useSessionStore.getState().scores,
        stp: useSessionStore.getState().stp,
      },
    });
    expect(CJK_RE.test(report), 'English audit report leaked CJK').toBe(false);
  });

  it('renders TopBar and More Menu with zero CJK (except explicit language toggle label)', () => {
    const noop = () => {};
    const { container } = render(
      <TopBar
        activePresetId={SCENARIO_PRESETS[0]!.id}
        activeSaveId={null}
        savedScenarios={[]}
        autosaveLabel="Autosave ready"
        onSelectPreset={noop}
        onSelectSavedScenario={noop}
        onOpenSaveManager={noop}
        scores={useSessionStore.getState().scores}
        running
        onToggleRunning={noop}
        speed={1}
        onChangeSpeed={noop}
        autoBattle={false}
        onToggleAutoBattle={noop}
        onExportJson={noop}
        onImportJson={noop}
        onOpenWelcome={noop}
        canUndo={false}
        canRedo={false}
        onUndo={noop}
        onRedo={noop}
        leftCollapsed={false}
        rightCollapsed={false}
        onToggleLeft={noop}
        onToggleRight={noop}
        onToggleZen={noop}
        onOpenDiagnostics={noop}
        onOpenStudio={noop}
        dvrBarOpen={false}
        onToggleDvr={noop}
        uiMode="standard"
        onToggleUiMode={noop}
        canvasViewMode="flat"
        onToggleCanvasViewMode={noop}
        onOpenCommandPalette={noop}
      />
    );
    // All scenario dropdown options must have zero CJK
    const select = container.querySelector('select') as HTMLSelectElement;
    expect(select).toBeTruthy();
    expect(select.options.length).toBeGreaterThanOrEqual(9);
    for (const opt of Array.from(select.options)) {
      expect(CJK_RE.test(opt.textContent ?? ''), `TopBar option leaked CJK: ${opt.textContent}`).toBe(false);
    }
    // Open More Menu and verify zero CJK inside dropdown
    const moreBtn = screen.getByTestId('top-more-menu-btn');
    fireEvent.click(moreBtn);
    const menu = screen.getByTestId('topbar-more-menu');
    assertNoCjk(menu, 'TopBarMoreMenu');
  });

  it('renders ReplayTimelineBar with zero CJK', () => {
    const noop = () => {};
    const { container } = render(
      <ReplayTimelineBar
        running
        onToggleRunning={noop}
        onStepOnce={noop}
        onResetDvr={noop}
        onClose={noop}
      />
    );
    assertNoCjk(container, 'ReplayTimelineBar');
  });

  it('renders PacketDrawer across all 3 tabs with zero CJK', () => {
    const { container } = render(
      <PacketDrawer
        packets={[]}
        events={[]}
        tcpSessions={[]}
        nodes={useTopologyStore.getState().nodes}
        onReplayPacket={() => {}}
        onClearPackets={() => {}}
      />
    );
    fireEvent.click(screen.getByTestId('toggle-drawer-btn'));
    assertNoCjk(container, 'PacketDrawer (Wireshark tab)');

    fireEvent.click(screen.getByText(/TCP Window/i));
    assertNoCjk(container, 'PacketDrawer (TCP tab)');

    fireEvent.click(screen.getByText(/Event Log/i));
    assertNoCjk(container, 'PacketDrawer (Timeline tab)');
  });

  it('renders WelcomeModal, SaveManagerModal, SystemDiagnosticsModal, and CommandPaletteModal with zero CJK', () => {
    const noop = () => {};
    const noopAsync = async () => {};
    const topo = useTopologyStore.getState();

    const w = render(<WelcomeModal open onClose={noop} onPickPreset={noop} />);
    assertNoCjk(w.container, 'WelcomeModal');
    w.unmount();

    const s = render(
      <SaveManagerModal
        open
        onClose={noop}
        saves={[]}
        activeSaveId={null}
        currentNodeCount={topo.nodes.length}
        currentSubnetCount={topo.subnets.length}
        currentLinkCount={topo.manualLinks.length}
        currentWallCount={0}
        onSaveAsNew={noopAsync}
        onOverwriteSave={noopAsync}
        onLoadSave={noop}
        onDeleteSave={noopAsync}
      />
    );
    assertNoCjk(s.container, 'SaveManagerModal');
    s.unmount();

    const d = render(<SystemDiagnosticsModal open onClose={noop} onExportDiagnostics={noopAsync} />);
    assertNoCjk(d.container, 'SystemDiagnosticsModal');
    d.unmount();

    const c = render(
      <CommandPaletteModal
        open
        onClose={noop}
        nodes={topo.nodes}
        subnets={topo.subnets}
        uiMode="standard"
        canvasViewMode="flat"
        onFocusNode={noop}
        onDrillDownSubnet={noop}
        onToggleUiMode={noop}
        onToggleMacroView={noop}
        onFitView={noop}
        onEnableRpkiAll={noop}
        onTriggerOspf={noop}
        onTriggerBgp={noop}
        onOpenStudio={noop}
        onExportPcap={noop}
        onExportDiagnostics={noop}
        onResetLayout={noop}
        onClearPackets={noop}
        onLoadBlankPreset={noop}
      />
    );
    assertNoCjk(c.container, 'CommandPaletteModal');
    c.unmount();
  });

  it('renders ScenarioStudioModal with real BGP-leak flows/triggers/assertions across all 5 tabs with zero CJK', () => {
    const noop = () => {};
    const bgpPreset = SCENARIO_PRESETS.find((p) => p.id === 'bgp-route-leak-rtbh')!;
    useTopologyStore.setState({
      activePresetId: bgpPreset.id,
      nodes: bgpPreset.nodes,
      manualLinks: bgpPreset.links,
      subnets: bgpPreset.subnets,
      walls: bgpPreset.walls || [],
      triggers: bgpPreset.triggers || [],
      assertions: bgpPreset.assertions || [],
      flows: bgpPreset.flows || [],
    });

    const { container } = render(
      <ScenarioStudioModal
        open
        onClose={noop}
        onCreatePrefabFromSelection={() => null}
        onInstantiatePrefab={noop}
        onImportExtensionPack={() => ({ ok: true, message: 'OK' })}
        onUpsertFlow={noop}
        onRemoveFlow={noop}
      />
    );
    assertNoCjk(container, 'Studio (Chaos tab with real preset flows & triggers)');

    fireEvent.click(screen.getByRole('button', { name: /Assertions/i }));
    assertNoCjk(container, 'Studio (Assertions tab with real preset assertions)');

    fireEvent.click(screen.getByTestId('studio-tab-prefabs'));
    assertNoCjk(container, 'Studio (Prefabs tab)');

    fireEvent.click(screen.getByRole('button', { name: /Packs/i }));
    assertNoCjk(container, 'Studio (Packs tab)');

    fireEvent.click(screen.getByTestId('studio-tab-script'));
    assertNoCjk(container, 'Studio (Micro-Scripts tab)');
  });

  it('renders DevicePalette and all 3 CanvasContextMenu popups with zero CJK', () => {
    const noop = () => {};
    const topo = useTopologyStore.getState();
    const nodeMap = new Map(topo.nodes.map((n) => [n.id, n]));

    const palette = render(
      <DevicePalette
        tool="wall"
        onChangeTool={noop}
        wallMaterial="concrete"
        onChangeWallMaterial={noop}
        connectMedium="fiber_wan"
        onChangeConnectMedium={noop}
        subnets={topo.subnets}
        activeSubnetId={topo.subnets[0]?.id || ''}
        onChangeActiveSubnet={noop}
        placeDeviceType="pc"
        onSelectPlaceType={noop}
        onQuickAddDevice={noop}
        onInstantiatePrefab={noop}
        showSubnets
        onToggleSubnets={noop}
        showRadios
        onToggleRadios={noop}
        showLinkLabels
        onToggleLinkLabels={noop}
        showMinimap
        onToggleMinimap={noop}
      />
    );
    assertNoCjk(palette.container, 'DevicePalette (wall mode)');
    palette.unmount();

    const firstNode = topo.nodes[0]!;
    const firstLink = topo.manualLinks[0]!;
    for (const menu of [
      { kind: 'node' as const, nodeId: firstNode.id, x: 100, y: 100 },
      { kind: 'link' as const, linkId: firstLink.id, x: 100, y: 100 },
      { kind: 'canvas' as const, worldX: 200, worldY: 200, x: 100, y: 100 },
    ]) {
      const m = render(
        <CanvasContextMenu
          menu={menu}
          nodeMap={nodeMap}
          links={topo.manualLinks}
          canvasViewMode="flat"
          onClose={noop}
          onStartConnectFrom={noop}
          onChangeTool={noop}
          onNodeQuickAction={noop}
          onDuplicateNode={noop}
          onToggleQuarantineNode={noop}
          onDeleteNodeById={noop}
          onToggleLinkJammed={noop}
          onDeleteLinkById={noop}
          onDropDeviceAt={noop}
          onFitView={noop}
          onToggleMacroView={noop}
        />
      );
      assertNoCjk(m.container, `CanvasContextMenu (${menu.kind})`);
      m.unmount();
    }
  });

  it('renders MacroAsOverlay on Anycast+ECMP with distinct AS cards, real inter-AS trunks, and zero CJK', () => {
    const anycastPreset = SCENARIO_PRESETS.find((p) => p.id === 'global-anycast-ecmp-lab')!;
    const { container } = render(
      <MacroAsOverlay
        subnets={anycastPreset.subnets}
        nodes={anycastPreset.nodes}
        links={anycastPreset.links}
        linkLoads={{}}
        onDrillDown={() => {}}
        onExitMacro={() => {}}
      />
    );
    assertNoCjk(container, 'MacroAsOverlay (Anycast+ECMP)');
    expect(container.textContent).toContain('US-West Anycast PoP (Area 0)');
    expect(container.textContent).toContain('Europe Anycast PoP (Area 1 Stub)');
    expect(container.textContent).toContain('4 AS / VPCs');
    expect(container.textContent).not.toContain('0 Inter-AS Trunks');
  });

  it('localizes DVR ReplayTimelineBar events, PacketDrawer frames/hex, CryptoLab Compute+DSL, HostComputeTab, and WallInspector with zero CJK', () => {
    useSimRuntimeStore.setState({
      tick: 55,
      dvrTotalEvents: 2,
      dvrEvents: [
        {
          id: 'ev-1',
          tick: 51,
          timestamp: 1700000000000,
          kind: 'trigger_fired',
          summary: '⚡ Chaos trigger fired: 链路负载 >85% 触发拥塞告警',
        },
        {
          id: 'ev-2',
          tick: 52,
          timestamp: 1700000001000,
          kind: 'assertion_flipped',
          summary: 'Assertion "全网 SLA 交付率 ≥ 85%" changed: ❌ FAIL',
        },
      ],
    });
    const dvr = render(
      <ReplayTimelineBar
        running
        onToggleRunning={() => {}}
        onStepOnce={() => {}}
        onResetDvr={() => {}}
        onClose={() => {}}
      />
    );
    assertNoCjk(dvr.container, 'ReplayTimelineBar with real preset trigger/assertion events');
    expect(dvr.container.textContent).toContain('Link Load >85% Congestion Alert');
    dvr.unmount();

    // PacketDrawer with real captured packet: verify clean frame short ID & exact wire byte parity & zero CJK
    const topo = useTopologyStore.getState();
    const n0 = topo.nodes[0]!;
    const n1 = topo.nodes[1]!;
    const pkt = {
      id: 'pkt-1700000000000-k8ce',
      timestamp: 1700000000000,
      sourceId: n0.id,
      targetId: n1.id,
      srcIp: n0.ip,
      dstIp: n1.ip,
      srcMac: n0.mac,
      dstMac: n1.mac,
      srcPort: 51234,
      dstPort: 443,
      medium: 'fiber_wan' as const,
      protocol: 'HTTPS' as const,
      tcpFlags: 'PSH,ACK',
      vlanTag: 100,
      plaintext: 'GET /api/health',
      deliveredText: 'GET /api/health',
      crypto: {
        backend: 'webcrypto-ts' as const,
        actualPrimitive: 'WebCrypto AES-256-GCM AEAD',
        envelopeId: 'env-1',
        algorithm: 'aes-256-gcm' as const,
        keyBits: 256,
        ivHex: '00112233445566778899aabb',
        nonceHex: '00112233445566778899aabb',
        authTagHex: 'ffeeddccbbaa99887766554433221100',
        wrappedKeyHex: '',
        ciphertextHex: 'deadbeefcafe0102',
        ciphertextBase64: '3q2+78r+AQI=',
        decryptedPreview: 'GET /api/health',
        hashAlgo: 'sha256' as const,
        digestHex: 'aa'.repeat(32),
        signatureMode: 'ed25519' as const,
        signatureHex: 'bb'.repeat(64),
        signatureValid: true,
        keyExchangeInfo: '',
      },
      pathNodeIds: [n0.id, n1.id],
      hopIndex: 0,
      progress: 1,
      status: 'delivered' as const,
      interceptedBy: [],
      attackerReadable: false,
      attackKind: 'none' as const,
      ttl: 63,
      sizeBytes: 999, // intentionally stale to verify UI derives exact wire length
    };
    expect(formatFrameShortId(pkt.id)).toBe('k8ce');
    const exactBytes = buildPacketWireFrame(pkt, 0).length;
    const drawer = render(
      <PacketDrawer
        packets={[pkt]}
        events={[]}
        tcpSessions={[]}
        nodes={topo.nodes}
        onReplayPacket={() => {}}
        onClearPackets={() => {}}
      />
    );
    fireEvent.click(screen.getByTestId('toggle-drawer-btn'));
    assertNoCjk(drawer.container, 'PacketDrawer with real captured packet (Decode)');
    expect(drawer.container.textContent).toContain(`Frame #k8ce`);
    expect(drawer.container.textContent).toContain(`${exactBytes} bytes on wire`);
    fireEvent.click(screen.getByRole('button', { name: /Hex \+ ASCII/i }));
    assertNoCjk(drawer.container, 'PacketDrawer with real captured packet (Hex + ASCII)');
    expect(drawer.container.textContent).toContain(`${exactBytes} bytes`);
    drawer.unmount();

    // CryptoLabPanel: dynamic 15 count + Compute & LAN + DSL Export Canvas zero CJK
    const cryptoLab = render(<CryptoLabPanel onLoadPreset={() => {}} />);
    assertNoCjk(cryptoLab.container, 'CryptoLabPanel (Suites)');
    expect(cryptoLab.container.textContent).toContain('15 Open Standards');
    fireEvent.click(screen.getByRole('button', { name: /Compute & LAN/i }));
    assertNoCjk(cryptoLab.container, 'CryptoLabPanel (Compute & LAN)');
    fireEvent.click(screen.getByRole('button', { name: /Export Canvas/i }));
    const dslArea = cryptoLab.container.querySelector('textarea') as HTMLTextAreaElement;
    expect(CJK_RE.test(dslArea.value), `Exported DSL leaked CJK: ${dslArea.value}`).toBe(false);
    cryptoLab.unmount();

    // HostInspector App/Compute tab + WallInspector on built-in Chinese wall name
    useUiStore.setState({ hostSubTab: 'compute' });
    const hostComp = render(
      <HostInspector
        node={n0}
        selectedLink={null}
        allNodes={topo.nodes}
        subnets={topo.subnets}
        onUpdateNode={() => {}}
        onUpdateLink={() => {}}
        onDeleteNode={() => {}}
        onDeleteLink={() => {}}
        terminalActions={{
          onSendPacket: async () => 'ok',
          onPortScan: async () => 'ok',
          onStartArpSpoof: () => 'ok',
          onToggleSniff: () => {},
          onAddFirewallDeny: () => {},
        }}
      />
    );
    assertNoCjk(hostComp.container, 'HostInspector (Compute/App tab)');
    hostComp.unmount();

    const wall = render(
      <WallInspector
        wall={{
          id: 'w1',
          name: '办公玻璃隔断',
          material: 'glass',
          attenuationDb: 4,
          x1: 0,
          y1: 0,
          x2: 100,
          y2: 0,
        }}
        onUpdateWall={() => {}}
        onDeleteWall={() => {}}
      />
    );
    assertNoCjk(wall.container, 'WallInspector on built-in wall');
    const wallInput = wall.container.querySelector('input') as HTMLInputElement;
    expect(CJK_RE.test(wallInput.value), `WallInspector input leaked CJK: ${wallInput.value}`).toBe(false);
    wall.unmount();
  });

  it('renders LanArenaModal (Create, Join, Lobby) and ArenaMatchHud (Prep, Live, Ended Reveal) with zero CJK', () => {
    const noop = () => {};
    const noopAsync = async () => {};
    const noopIntent = async () => ({ ok: true });

    // 1. Create Room View
    useArenaStore.getState().resetArena();
    const createView = render(
      <LanArenaModal
        open
        onClose={noop}
        onCreateRoom={noopAsync}
        onJoinRoom={async () => true}
        onSendIntent={noopIntent}
        onStopOrLeave={noopAsync}
      />
    );
    assertNoCjk(createView.container, 'LanArenaModal (Create Room)');
    createView.unmount();

    // 2. Join Room View
    useArenaStore.getState().setClientPendingJoin({ transport: 'electron-lan', clientToken: 'tok', clientChannelId: '' });
    const joinView = render(
      <LanArenaModal
        open
        onClose={noop}
        onCreateRoom={noopAsync}
        onJoinRoom={async () => true}
        onSendIntent={noopIntent}
        onStopOrLeave={noopAsync}
      />
    );
    assertNoCjk(joinView.container, 'LanArenaModal (Join Room)');
    joinView.unmount();

    // 3. Active Host Lobby + ArenaMatchHud (Prep + Ended Victory Reveal)
    const baseRoom = createArenaRoom({
      roomName: 'EN Audit Arena',
      presetId: 'blank-redblue-arena',
      mode: 'team',
      hostPlayerId: 'h1',
      hostName: 'BlueArchitect',
      hostRole: 'blue',
    });
    useArenaStore.getState().setHostSession({
      room: {
        ...baseRoom,
        announcement: { id: 'a1', ts: Date.now(), text: 'Match begins in 30 seconds!' },
      },
      localPlayerId: 'h1',
      localRole: 'blue',
      transport: 'electron-lan',
      serverStatus: {
        running: true,
        port: 47892,
        token: 'abc',
        addresses: ['192.168.1.10'],
        joinUrl: 'http://192.168.1.10:47892/?arena=1&t=abc',
        connectedClients: 0,
      },
    });
    const lobbyView = render(
      <LanArenaModal
        open
        onClose={noop}
        onCreateRoom={noopAsync}
        onJoinRoom={async () => true}
        onSendIntent={noopIntent}
        onStopOrLeave={noopAsync}
      />
    );
    assertNoCjk(lobbyView.container, 'LanArenaModal (Active Lobby)');
    lobbyView.unmount();

    const hudPrep = render(
      <ArenaMatchHud
        onSendIntent={noopIntent}
        onOpenRoomModal={noop}
        onExportAuditReport={noopAsync}
        onExportPcap={noopAsync}
        onOpenDvr={noop}
      />
    );
    assertNoCjk(hudPrep.container, 'ArenaMatchHud (Prep)');
    hudPrep.unmount();

    useArenaStore.getState().setRoom({
      ...baseRoom,
      phase: 'ended',
      victory: {
        winner: 'red',
        reason: 'red_breach_flag',
        endedAt: Date.now(),
        summaryEn: 'Red Team exfiltrated the Crown Jewel Flag!',
        summaryZh: '红方窃取核心靶标 Flag！',
      },
    });
    const hudEnded = render(
      <ArenaMatchHud
        onSendIntent={noopIntent}
        onOpenRoomModal={noop}
        onExportAuditReport={noopAsync}
        onExportPcap={noopAsync}
        onOpenDvr={noop}
      />
    );
    assertNoCjk(hudEnded.container, 'ArenaMatchHud (Ended Victory Reveal)');
    hudEnded.unmount();
    useArenaStore.getState().resetArena();

    // 4. Pro Cyber Range Components (Protocol Forge, Blueprint Export, Sealed Challenge, Host DPI, Pro Pentest, Sealed Node Lock)
    const forge = render(<ProtocolForgeTab />);
    assertNoCjk(forge.container, 'ProtocolForgeTab');
    forge.unmount();

    const bp = render(<BlueprintExportTab />);
    assertNoCjk(bp.container, 'BlueprintExportTab');
    bp.unmount();

    const sealed = render(<SealedChallengePanel />);
    assertNoCjk(sealed.container, 'SealedChallengePanel');
    sealed.unmount();

    const topo = useTopologyStore.getState();
    const dpiView = render(<HostDpiSection node={topo.nodes[0]!} onUpdateNode={noop} />);
    assertNoCjk(dpiView.container, 'HostDpiSection');
    dpiView.unmount();

    const dpiWb = render(
      <DpiRuleWorkbenchModal
        open
        nodeName="Border-GFW-DPI"
        dpi={GFW_CLASS_DPI_PROFILE}
        onChangeDpi={noop}
        onClose={noop}
      />
    );
    assertNoCjk(dpiWb.container, 'DpiRuleWorkbenchModal (USENIX tab)');
    fireEvent.click(screen.getByTestId('dpi-tab-rules'));
    assertNoCjk(dpiWb.container, 'DpiRuleWorkbenchModal (Custom Byte Rules tab)');
    fireEvent.click(screen.getByTestId('dpi-tab-script'));
    assertNoCjk(dpiWb.container, 'DpiRuleWorkbenchModal (Custom JS Inspector tab)');
    dpiWb.unmount();

    const pentestView = render(
      <ProPentestSection nodes={topo.nodes} attackerId={topo.nodes[0]!.id} targetId={topo.nodes[1]!.id} />
    );
    assertNoCjk(pentestView.container, 'ProPentestSection');
    pentestView.unmount();

    const sealedLock = render(
      <HostInspector
        node={{ ...topo.nodes[0]!, sealedBlue: true }}
        selectedLink={null}
        allNodes={topo.nodes}
        subnets={topo.subnets}
        onUpdateNode={noop}
        onUpdateLink={noop}
        onDeleteNode={noop}
        onDeleteLink={noop}
        terminalActions={{
          onSendPacket: async () => 'ok',
          onPortScan: async () => 'ok',
          onStartArpSpoof: () => 'ok',
          onToggleSniff: noop,
          onAddFirewallDeny: noop,
        }}
      />
    );
    assertNoCjk(sealedLock.container, 'HostInspector (Sealed Blue Lock Card)');
    sealedLock.unmount();
  });
});
