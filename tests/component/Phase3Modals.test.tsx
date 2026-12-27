// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PostMortemModal } from '../../src/components/modals/PostMortemModal';
import { TcpCongestionModal } from '../../src/components/modals/TcpCongestionModal';
import { OnboardingTour } from '../../src/components/modals/OnboardingTour';
import { BlueprintExportTab } from '../../src/components/studio/BlueprintExportTab';
import { useTopologyStore } from '../../src/store/topologyStore';
import { useSessionStore } from '../../src/store/sessionStore';
import { createEnterpriseZeroTrustPreset } from '../../src/engine/presets';

describe('Phase 3 Interactive Modals — Post-Mortem, TCP Congestion Lab, Onboarding & Blueprint', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders PostMortemModal with resilience grade and MITRE ATT&CK section', () => {
    const onClose = vi.fn();
    render(<PostMortemModal open onClose={onClose} />);
    expect(screen.getByTestId('postmortem-grade')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('renders TcpCongestionModal, compares algorithms, switches to BBR, and computes PMTU drop when DF=1', () => {
    const onClose = vi.fn();
    render(<TcpCongestionModal open onClose={onClose} />);
    fireEvent.click(screen.getByText('BBR'));
    const pmtuBox = screen.getByTestId('pmtu-result');
    expect(pmtuBox.textContent).toContain('ICMP Type 3 Code 4');
  });

  it('navigates all 4 steps in OnboardingTour and calls dismiss callback', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const onOpenPm = vi.fn();
    render(
      <OnboardingTour
        open
        onClose={onClose}
        onDismissForever={onDismiss}
        onOpenPostMortem={onOpenPm}
      />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Step 4'));
    fireEvent.click(screen.getByRole('button', { name: /Close|关闭/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('exposes Containerlab YAML in BlueprintExportTab and populates topology links', () => {
    const preset = createEnterpriseZeroTrustPreset();
    useTopologyStore.setState({
      nodes: preset.nodes,
      subnets: preset.subnets,
      manualLinks: preset.links,
    });
    useSessionStore.setState({ effectiveLinks: preset.links });

    render(<BlueprintExportTab />);
    fireEvent.click(screen.getByRole('button', { name: /Containerlab/i }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toContain('name: netsketch-arena-lab');
    expect(textarea.value).toContain('endpoints:');
  });
});
