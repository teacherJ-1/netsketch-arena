// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HostInspector } from '../../src/components/inspector/HostInspector';
import { createEnterprisePreset } from '../../src/engine/presets';
import { useUiStore } from '../../src/store/uiStore';

describe('HostInspector 4 Sub-Tabs & i18n (jsdom + RTL)', () => {
  const preset = createEnterprisePreset();
  const fw = preset.nodes.find((n) => n.id === 'fw-blue')!;
  const terminalActions = {
    onSendPacket: vi.fn(async () => 'ok'),
    onPortScan: vi.fn(async () => 'open'),
    onStartArpSpoof: vi.fn(() => 'ok'),
    onToggleSniff: vi.fn(),
    onAddFirewallDeny: vi.fn(),
    onDnsLookup: vi.fn(async () => '10.0.20.10'),
  };

  beforeEach(() => {
    useUiStore.setState({ hostSubTab: 'overview', locale: 'zh-CN', uiMode: 'architect' });
  });

  afterEach(() => {
    cleanup();
  });

  it('switches cleanly across all 4 compact sub-tabs and updates labels on EN locale switch', () => {
    const { rerender } = render(
      <HostInspector
        node={fw}
        selectedLink={null}
        allNodes={preset.nodes}
        subnets={preset.subnets}
        onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()}
        onDeleteNode={vi.fn()}
        onDeleteLink={vi.fn()}
        terminalActions={terminalActions}
      />
    );

    expect(screen.getByTestId('host-subtab-overview').textContent).toBe('概览与接口');

    fireEvent.click(screen.getByTestId('host-subtab-routing'));
    expect(useUiStore.getState().hostSubTab).toBe('routing');
    expect(document.body.textContent).toContain('Anycast');

    fireEvent.click(screen.getByTestId('host-subtab-security'));
    expect(useUiStore.getState().hostSubTab).toBe('security');
    expect(document.body.textContent).toContain('WAF');

    fireEvent.click(screen.getByTestId('host-subtab-services'));
    expect(useUiStore.getState().hostSubTab).toBe('services');
    expect(document.body.textContent).toContain('9 阶段');

    // Switch locale to English and confirm sub-tab labels react immediately
    useUiStore.getState().setLocale('en-US');
    rerender(
      <HostInspector
        node={fw}
        selectedLink={null}
        allNodes={preset.nodes}
        subnets={preset.subnets}
        onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()}
        onDeleteNode={vi.fn()}
        onDeleteLink={vi.fn()}
        terminalActions={terminalActions}
      />
    );
    expect(screen.getByTestId('host-subtab-overview').textContent).toBe('Overview');
    expect(screen.getByTestId('host-subtab-routing').textContent).toBe('Routing');
    expect(screen.getByTestId('host-subtab-security').textContent).toBe('Security');
    expect(screen.getByTestId('host-subtab-services').textContent).toBe('Services');
    expect(screen.getByTestId('host-subtab-compute').textContent).toBe('App');
  });
});
