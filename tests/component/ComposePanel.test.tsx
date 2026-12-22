// @vitest-environment jsdom
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ComposePanel } from '../../src/components/panels/ComposePanel';
import { createEnterprisePreset } from '../../src/engine/presets';
import { useUiStore } from '../../src/store/uiStore';

describe('ComposePanel & Expert Packet Crafter (jsdom + RTL)', () => {
  const preset = createEnterprisePreset();

  beforeEach(() => {
    useUiStore.setState({ uiMode: 'architect', locale: 'zh-CN' });
  });

  afterEach(() => {
    cleanup();
  });

  it('toggles Expert Packet Crafter and dispatches structured custom wirePacket on send', async () => {
    type SendOpts = Parameters<React.ComponentProps<typeof ComposePanel>['onSendPacket']>[0];
    const onSendPacket = vi.fn<(opts: SendOpts) => Promise<void>>(async () => {});
    render(
      <ComposePanel
        nodes={preset.nodes}
        selectedNodeId="pc-alice"
        onSendPacket={onSendPacket}
        onRunHandshakeSequence={vi.fn(async () => {})}
        onRunDhcpDora={vi.fn(async () => {})}
        onRunDnsQuery={vi.fn(async () => {})}
      />
    );

    // Open Expert Packet Crafter
    fireEvent.click(screen.getByTestId('toggle-packet-crafter-btn'));
    expect(document.body.textContent).toContain('L3 伪造源 IP');

    // Fill custom spoofed source IP and trigger single-packet dispatch
    const spoofInput = screen.getByPlaceholderText('如 10.99.99.99');
    fireEvent.change(spoofInput, { target: { value: '203.0.113.99' } });

    const sendBtn = screen.getByRole('button', { name: /快速单包发送/ });
    fireEvent.click(sendBtn);

    await waitFor(() => expect(onSendPacket).toHaveBeenCalledTimes(1));
    const callArg = onSendPacket.mock.calls[0]?.[0];
    expect(callArg?.sourceId).toBe('pc-alice');
    expect(callArg?.wirePacket?.l3?.spoofedSrcIp).toBe('203.0.113.99');
  });

  it('renders English primary button labels when locale is en-US', () => {
    useUiStore.setState({ locale: 'en-US' });
    render(
      <ComposePanel
        nodes={preset.nodes}
        selectedNodeId="pc-alice"
        onSendPacket={vi.fn(async () => {})}
        onRunHandshakeSequence={vi.fn(async () => {})}
        onRunDhcpDora={vi.fn(async () => {})}
        onRunDnsQuery={vi.fn(async () => {})}
      />
    );
    expect(screen.getByRole('button', { name: /Send Single Packet/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Burst 4 Packets/ })).toBeTruthy();
  });
});
