import { create } from 'zustand';
import { CustomProtocolSpec } from '../engine/types';
import { DEFAULT_CUSTOM_PROTOCOL_TEMPLATES } from '../engine/protocols/customProtocolEngine';

interface ProtocolStoreState {
  customProtocols: CustomProtocolSpec[];
  activeCustomProtocolId: string;
  upsertCustomProtocol: (spec: CustomProtocolSpec) => void;
  deleteCustomProtocol: (id: string) => void;
  setActiveCustomProtocolId: (id: string) => void;
  setCustomProtocols: (list: CustomProtocolSpec[]) => void;
}

export const useProtocolStore = create<ProtocolStoreState>((set) => ({
  customProtocols: DEFAULT_CUSTOM_PROTOCOL_TEMPLATES.map((p) => ({ ...p })),
  activeCustomProtocolId: DEFAULT_CUSTOM_PROTOCOL_TEMPLATES[0]?.id ?? '',
  upsertCustomProtocol: (spec) =>
    set((s) => {
      const exists = s.customProtocols.some((p) => p.id === spec.id);
      return {
        customProtocols: exists
          ? s.customProtocols.map((p) => (p.id === spec.id ? spec : p))
          : [spec, ...s.customProtocols],
        activeCustomProtocolId: spec.id,
      };
    }),
  deleteCustomProtocol: (id) =>
    set((s) => {
      const next = s.customProtocols.filter((p) => p.id !== id);
      return {
        customProtocols: next,
        activeCustomProtocolId: s.activeCustomProtocolId === id ? next[0]?.id ?? '' : s.activeCustomProtocolId,
      };
    }),
  setActiveCustomProtocolId: (id) => set({ activeCustomProtocolId: id }),
  setCustomProtocols: (list) =>
    set({ customProtocols: list, activeCustomProtocolId: list[0]?.id ?? '' }),
}));
