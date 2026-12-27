// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ComposePanel } from '../../src/components/panels/ComposePanel';
import { HostComputeTab } from '../../src/components/inspector/HostComputeTab';
import { LinkInspector } from '../../src/components/inspector/LinkInspector';
import { HostTerminal } from '../../src/components/inspector/HostTerminal';
import { createEnterprisePreset } from '../../src/engine/presets';
import { useUiStore } from '../../src/store/uiStore';
import { useNodeRuntimeStore } from '../../src/store/nodeRuntimeStore';
import { NetworkLink } from '../../src/engine/types';

describe('UI Interaction & State Sync Regressions (jsdom + RTL)', () => {
  beforeEach(() => {
    useUiStore.setState({ uiMode: 'architect', locale: 'en-US' });
    useNodeRuntimeStore.setState({ programs: {}, states: {}, lanDevices: {} });
  });

  afterEach(() => {
    cleanup();
  });

  it('ComposePanel keeps user-selected Source Host across nodes telemetry reference updates', () => {
    const preset = createEnterprisePreset();
    const secondNode = preset.nodes[1]!;
    const { rerender } = render(
      <ComposePanel
        nodes={preset.nodes}
        selectedNodeId={preset.nodes[0]!.id}
        onSendPacket={vi.fn(async () => {})}
        onRunHandshakeSequence={vi.fn(async () => {})}
        onRunDhcpDora={vi.fn(async () => {})}
        onRunDnsQuery={vi.fn(async () => {})}
      />
    );

    const selects = screen.getAllByRole('combobox');
    const sourceSelect = selects[0] as HTMLSelectElement;
    fireEvent.change(sourceSelect, { target: { value: secondNode.id } });
    expect(sourceSelect.value).toBe(secondNode.id);

    // Simulate 2s CPU cooldown tick cloning nodes array while selectedNodeId stays on node 0
    const clonedNodes = preset.nodes.map((n) => ({ ...n, cpuLoad: (n.cpuLoad ?? 10) + 1 }));
    rerender(
      <ComposePanel
        nodes={clonedNodes}
        selectedNodeId={preset.nodes[0]!.id}
        onSendPacket={vi.fn(async () => {})}
        onRunHandshakeSequence={vi.fn(async () => {})}
        onRunDhcpDora={vi.fn(async () => {})}
        onRunDnsQuery={vi.fn(async () => {})}
      />
    );
    expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe(secondNode.id);
  });

  it('HostComputeTab wires the enable/pause checkbox into useNodeRuntimeStore', () => {
    const preset = createEnterprisePreset();
    const node = preset.nodes[0]!;
    useNodeRuntimeStore.getState().setProgram(node.id, {
      name: 'worker-app',
      code: 'export function onPacket() {}',
      tickMs: 400,
      enabled: true,
    });
    render(<HostComputeTab node={node} allNodes={preset.nodes} />);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(useNodeRuntimeStore.getState().programs[node.id]?.enabled).toBe(false);
  });

  it('LinkInspector preserves comma typing in Trunk allowedVlans draft', () => {
    const preset = createEnterprisePreset();
    const trunkLink: NetworkLink = {
      id: 'lnk-trunk-1',
      sourceId: preset.nodes[0]!.id,
      targetId: preset.nodes[1]!.id,
      medium: 'ethernet',
      bandwidthMbps: 1000,
      capacityMbps: 1000,
      latencyMs: 1,
      lossRate: 0,
      linkSecurity: 'none',
      active: true,
      jammed: false,
      portMode: 'trunk',
      allowedVlans: [10],
    };
    const onUpdateLink = vi.fn();
    render(
      <LinkInspector
        link={trunkLink}
        allNodes={preset.nodes}
        onUpdateLink={onUpdateLink}
        onDeleteLink={vi.fn()}
      />
    );

    const vlanInput = screen.getByPlaceholderText('10,20,30') as HTMLInputElement;
    fireEvent.change(vlanInput, { target: { value: '10,' } });
    expect(vlanInput.value).toBe('10,');
    fireEvent.change(vlanInput, { target: { value: '10,20,30' } });
    expect(onUpdateLink).toHaveBeenLastCalledWith('lnk-trunk-1', { allowedVlans: [10, 20, 30] });
  });

  it('HostTerminal refreshes untouched welcome banner when locale switches from zh-CN to en-US', () => {
    useUiStore.setState({ locale: 'zh-CN' });
    const preset = createEnterprisePreset();
    const node = preset.nodes[0]!;
    const terminalActions = {
      onSendPacket: vi.fn(async () => 'ok'),
      onPortScan: vi.fn(async () => 'ok'),
      onStartArpSpoof: vi.fn(() => 'ok'),
      onToggleSniff: vi.fn(),
      onAddFirewallDeny: vi.fn(),
    };
    const { rerender } = render(
      <HostTerminal node={node} allNodes={preset.nodes} terminalActions={terminalActions} />
    );
    expect(document.body.textContent).toContain('已连接到');

    useUiStore.setState({ locale: 'en-US' });
    rerender(<HostTerminal node={node} allNodes={preset.nodes} terminalActions={terminalActions} />);
    expect(document.body.textContent).toContain('Connected to');
    expect(document.body.textContent).not.toContain('已连接到');
  });
});
