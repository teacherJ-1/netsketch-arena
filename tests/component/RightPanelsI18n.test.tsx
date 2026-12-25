// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CryptoLabPanel } from '../../src/components/panels/CryptoLabPanel';
import { SubnetPanel } from '../../src/components/panels/SubnetPanel';
import { WarfarePanel } from '../../src/components/panels/WarfarePanel';
import { MissionsPanel } from '../../src/components/panels/MissionsPanel';
import { HostInspector } from '../../src/components/inspector/HostInspector';
import { createEnterprisePreset } from '../../src/engine/presets';
import { useUiStore } from '../../src/store/uiStore';

const CJK_RE = /[\u4e00-\u9fff]/;

describe('Right-Dock Panels EN/ZH i18n Regression', () => {
  const preset = createEnterprisePreset();
  const cleanSubnets = preset.subnets.map((s, idx) => ({
    ...s,
    name: `Zone-${idx + 1}`,
    description: `Subnet ${s.cidr}`,
  }));
  const cleanNodes = preset.nodes.map((n) => ({
    ...n,
    name: n.name.replace(/[\u4e00-\u9fff]+/g, 'Node'),
  }));
  const fw = cleanNodes.find((n) => n.id === 'fw-blue') ?? cleanNodes[0]!;
  const firstLink = preset.links[0]!;

  const terminalActions = {
    onSendPacket: vi.fn(async () => 'ok'),
    onPortScan: vi.fn(async () => 'open'),
    onStartArpSpoof: vi.fn(() => 'ok'),
    onToggleSniff: vi.fn(),
    onAddFirewallDeny: vi.fn(),
    onDnsLookup: vi.fn(async () => '10.0.20.10'),
  };

  const missionCtx = {
    nodes: cleanNodes,
    links: preset.links,
    walls: preset.walls ?? [],
    mitmSessions: [],
    packets: [],
    tcpSessions: [],
    scores: {
      redScore: 0,
      blueScore: 0,
      packetsSent: 0,
      packetsEncrypted: 0,
      packetsIntercepted: 0,
      plaintextLeaked: 0,
      attacksBlocked: 0,
      tamperCaught: 0,
      tcpRetransmits: 0,
      ospfConvergences: 0,
      bgpUpdates: 0,
      cdnHits: 0,
      rpkiBlocks: 0,
      wallBlocks: 0,
    },
    stp: { rootBridgeId: 'sw-1', rootBridgeName: 'Core-SW1', blockedLinkIds: [], loopDetected: false },
  };

  beforeEach(() => {
    useUiStore.setState({ locale: 'en-US', hostSubTab: 'overview', uiMode: 'architect' });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders CryptoLabPanel with zero Chinese text in en-US and switches to zh-CN', () => {
    const { container, rerender } = render(<CryptoLabPanel />);
    expect(container.textContent).toContain('Real Cryptography Lab');
    expect(container.textContent).not.toMatch(CJK_RE);

    useUiStore.getState().setLocale('zh-CN');
    rerender(<CryptoLabPanel />);
    expect(container.textContent).toContain('真实密码学实验台');
  });

  it('renders WarfarePanel with zero Chinese text in en-US and switches to zh-CN', () => {
    const { container, rerender } = render(
      <WarfarePanel
        nodes={cleanNodes}
        mitmSessions={[]}
        hasCapturedPacket={false}
        onToggleSniff={vi.fn()}
        onStartMitm={vi.fn()}
        onStopAllMitm={vi.fn()}
        onStartBotnetFlow={vi.fn()}
        onPortScan={vi.fn()}
        onSynFlood={vi.fn()}
        onRfJam={vi.fn()}
        onReplayLatest={vi.fn()}
        onBlueHardenAll={vi.fn()}
        onBlueEnableDaiAll={vi.fn()}
        onBlueToggleIpsAll={vi.fn()}
        onBlueQuarantineRed={vi.fn()}
        onBlueAddAclBlock={vi.fn()}
      />
    );
    expect(container.textContent).toContain('RED FOX OPS');
    expect(container.textContent).toContain('BLUE OWL SOC');
    expect(container.textContent).not.toMatch(CJK_RE);

    useUiStore.getState().setLocale('zh-CN');
    rerender(
      <WarfarePanel
        nodes={cleanNodes}
        mitmSessions={[]}
        hasCapturedPacket={false}
        onToggleSniff={vi.fn()}
        onStartMitm={vi.fn()}
        onStopAllMitm={vi.fn()}
        onStartBotnetFlow={vi.fn()}
        onPortScan={vi.fn()}
        onSynFlood={vi.fn()}
        onRfJam={vi.fn()}
        onReplayLatest={vi.fn()}
        onBlueHardenAll={vi.fn()}
        onBlueEnableDaiAll={vi.fn()}
        onBlueToggleIpsAll={vi.fn()}
        onBlueQuarantineRed={vi.fn()}
        onBlueAddAclBlock={vi.fn()}
      />
    );
    expect(container.textContent).toContain('红队渗透控制台');
  });

  it('renders SubnetPanel and MissionsPanel with zero Chinese text in en-US', () => {
    const { container: subnetEl } = render(
      <SubnetPanel
        subnets={cleanSubnets}
        nodes={cleanNodes}
        onAddSubnet={vi.fn()}
        onDeleteSubnet={vi.fn()}
        onAssignHostToSubnet={vi.fn()}
      />
    );
    expect(subnetEl.textContent).toContain('Create Custom CIDR Subnet');
    expect(subnetEl.textContent).not.toMatch(CJK_RE);

    const { container: missionsEl } = render(
      <MissionsPanel
        ctx={missionCtx}
        activePresetId="enterprise-arena"
        bgpHijack={null}
        dnsPoisonActive={false}
        customMissions={[]}
        onSelectPreset={vi.fn()}
        onTriggerOspfConverge={vi.fn()}
        onTriggerBgpConverge={vi.fn()}
        onToggleBgpHijack={vi.fn()}
        onEnableRpkiAll={vi.fn()}
        onToggleDnsPoison={vi.fn()}
        onExportAuditReport={vi.fn()}
        onAddCustomMission={vi.fn()}
        onDeleteCustomMission={vi.fn()}
      />
    );
    expect(missionsEl.textContent).toContain('Built-in Red-Blue Cyber Labs');
    expect(missionsEl.textContent).not.toMatch(CJK_RE);
  });

  it('renders HostInspector (all 4 tabs + LinkInspector) with zero Chinese text in en-US', () => {
    const { container } = render(
      <HostInspector
        node={fw}
        selectedLink={null}
        allNodes={cleanNodes}
        subnets={cleanSubnets}
        onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()}
        onDeleteNode={vi.fn()}
        onDeleteLink={vi.fn()}
        terminalActions={terminalActions}
      />
    );
    expect(container.textContent).not.toMatch(CJK_RE);

    fireEvent.click(screen.getByTestId('host-subtab-routing'));
    expect(container.textContent).not.toMatch(CJK_RE);

    fireEvent.click(screen.getByTestId('host-subtab-security'));
    expect(container.textContent).not.toMatch(CJK_RE);

    fireEvent.click(screen.getByTestId('host-subtab-services'));
    expect(container.textContent).toContain('9 stages');
    expect(container.textContent).not.toMatch(CJK_RE);

    cleanup();

    const { container: linkEl } = render(
      <HostInspector
        node={null}
        selectedLink={firstLink}
        allNodes={cleanNodes}
        subnets={cleanSubnets}
        onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()}
        onDeleteNode={vi.fn()}
        onDeleteLink={vi.fn()}
        terminalActions={terminalActions}
      />
    );
    expect(linkEl.textContent).toContain('Link Properties Inspector');
    expect(linkEl.textContent).not.toMatch(CJK_RE);
  });
});
