// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CommandPaletteModal } from '../../src/components/modals/CommandPaletteModal';
import { createGlobalAnycastEcmpLabPreset } from '../../src/engine/presets';
import { useUiStore } from '../../src/store/uiStore';

describe('CommandPaletteModal (jsdom + RTL)', () => {
  const preset = createGlobalAnycastEcmpLabPreset();

  beforeEach(() => {
    useUiStore.setState({ theme: 'light', locale: 'zh-CN' });
  });

  afterEach(() => {
    cleanup();
  });

  it('filters nodes by Anycast IP, jumps on Enter, and toggles Dark Sketch theme via action', () => {
    const onClose = vi.fn();
    const onFocusNode = vi.fn();
    const baseProps = {
      open: true,
      onClose,
      nodes: preset.nodes,
      subnets: preset.subnets,
      uiMode: 'architect' as const,
      canvasViewMode: 'flat' as const,
      onFocusNode,
      onDrillDownSubnet: vi.fn(),
      onToggleUiMode: vi.fn(),
      onToggleMacroView: vi.fn(),
      onFitView: vi.fn(),
      onEnableRpkiAll: vi.fn(),
      onTriggerOspf: vi.fn(),
      onTriggerBgp: vi.fn(),
      onOpenStudio: vi.fn(),
      onExportPcap: vi.fn(),
      onExportDiagnostics: vi.fn(),
      onResetLayout: vi.fn(),
      onClearPackets: vi.fn(),
      onLoadBlankPreset: vi.fn(),
    };

    render(<CommandPaletteModal {...baseProps} />);
    const input = screen.getByTestId('command-palette-input');

    // Search by Anycast IP 1.1.1.1 and press Enter to jump to PoP node
    fireEvent.change(input, { target: { value: '1.1.1.1' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onFocusNode).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Search theme action and toggle light -> dark
    fireEvent.change(input, { target: { value: 'dark' } });
    const themeBtn = screen.getByTestId('cmd-item-act-theme');
    fireEvent.click(themeBtn);
    expect(useUiStore.getState().theme).toBe('dark');

    // Escape closes modal cleanly
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
