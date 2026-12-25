// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
import { SCENARIO_PRESETS } from '../../src/engine/presets';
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
});
