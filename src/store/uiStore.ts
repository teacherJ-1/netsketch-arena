import { create } from 'zustand';
import { DeviceType, MediumType, WallMaterial } from '../engine/types';
import { SCENARIO_PRESETS } from '../engine/presets';
import { CanvasTool } from './uiTypes';
import { LAYOUT_BOUNDS, LAYOUT_STORAGE_KEY } from '../config/constants';
import { Locale } from '../i18n/types';
import { setActiveLocale } from '../i18n/localeState';
import { detectInitialLocale, parseThemeParam } from '../i18n/detectLocale';

const DEFAULT_PRESET = SCENARIO_PRESETS[0]!;

export type DockTab = 'compose' | 'warfare' | 'host' | 'subnets' | 'crypto' | 'missions';
export type HostSubTab = 'overview' | 'routing' | 'security' | 'services' | 'compute' | 'terminal';
export type UiMode = 'standard' | 'architect';
export type CanvasViewMode = 'flat' | 'as_macro';
export type ThemeMode = 'light' | 'dark';

const PREFS_STORAGE_KEY = 'netsketch_prefs_v7';

function loadSavedPrefs(): { theme: ThemeMode; locale: Locale } {
  const search = typeof window !== 'undefined' ? window.location?.search : undefined;
  const navLang = typeof navigator !== 'undefined' ? navigator.language : undefined;
  const urlTheme = parseThemeParam(search);

  let savedTheme: string | undefined;
  let savedLocale: string | undefined;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { theme?: string; locale?: string };
        savedTheme = parsed.theme;
        savedLocale = parsed.locale;
      }
    }
  } catch {
    // ignore storage read errors
  }

  return {
    theme: urlTheme ?? (savedTheme === 'dark' ? 'dark' : 'light'),
    locale: detectInitialLocale({ search, savedLocale, navigatorLanguage: navLang }),
  };
}

function syncDocumentPrefs(theme: ThemeMode, locale: Locale): void {
  setActiveLocale(locale);
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = locale;
  document.title =
    locale === 'en-US'
      ? 'NetSketch Arena — Interactive Network & Crypto Sandbox'
      : 'NetSketch Arena — 网绘沙盘';
}

function persistPrefs(next: { theme: ThemeMode; locale: Locale }): void {
  syncDocumentPrefs(next.theme, next.locale);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    }
    if (typeof window !== 'undefined' && window.history?.replaceState && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      let changed = false;
      if (params.has('lang') || params.has('locale')) {
        params.set('lang', next.locale === 'en-US' ? 'en' : 'zh');
        params.delete('locale');
        changed = true;
      }
      if (params.has('theme')) {
        params.set('theme', next.theme);
        changed = true;
      }
      if (changed) {
        const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    }
  } catch {
    // ignore storage or history errors
  }
}

const INITIAL_PREFS = loadSavedPrefs();
syncDocumentPrefs(INITIAL_PREFS.theme, INITIAL_PREFS.locale);

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function loadSavedLayout(): { leftRailWidth: number; rightDockWidth: number; drawerHeight: number } {
  const defaults = {
    leftRailWidth: LAYOUT_BOUNDS.left.defaultWidth,
    rightDockWidth: LAYOUT_BOUNDS.right.defaultWidth,
    drawerHeight: LAYOUT_BOUNDS.drawer.defaultHeight,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      leftRailWidth: Number.isFinite(parsed.leftRailWidth)
        ? clamp(parsed.leftRailWidth, LAYOUT_BOUNDS.left.min, LAYOUT_BOUNDS.left.max)
        : defaults.leftRailWidth,
      rightDockWidth: Number.isFinite(parsed.rightDockWidth)
        ? clamp(parsed.rightDockWidth, LAYOUT_BOUNDS.right.min, LAYOUT_BOUNDS.right.max)
        : defaults.rightDockWidth,
      drawerHeight: Number.isFinite(parsed.drawerHeight)
        ? clamp(parsed.drawerHeight, LAYOUT_BOUNDS.drawer.min, LAYOUT_BOUNDS.drawer.max)
        : defaults.drawerHeight,
    };
  } catch {
    return defaults;
  }
}

function persistLayout(next: { leftRailWidth: number; rightDockWidth: number; drawerHeight: number }): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
}

const INITIAL_LAYOUT = loadSavedLayout();

export interface UiStoreState {
  theme: ThemeMode;
  locale: Locale;
  uiMode: UiMode;
  canvasViewMode: CanvasViewMode;
  drillDownSubnetId: string | null;
  drawerExpandSignal: number;
  fitViewSignal: number;
  focusNodeRequest: { nodeId: string; seq: number } | null;
  leftRailWidth: number;
  rightDockWidth: number;
  drawerHeight: number;
  hostSubTab: HostSubTab;
  commandPaletteOpen: boolean;
  tool: CanvasTool;
  placeDeviceType: DeviceType;
  connectMedium: MediumType;
  wallMaterial: WallMaterial;
  activeSubnetId: string;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectedLinkId: string | null;
  selectedWallId: string | null;
  dockTab: DockTab;
  showSubnets: boolean;
  showRadios: boolean;
  showLinkLabels: boolean;
  showMinimap: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  autoBattle: boolean;
  welcomeOpen: boolean;
  saveModalOpen: boolean;
  diagnosticsOpen: boolean;
  studioOpen: boolean;
  dvrBarOpen: boolean;
  snapToGridEnabled: boolean;
  postMortemOpen: boolean;
  congestionLabOpen: boolean;
  onboardingOpen: boolean;

  setTool: (tool: CanvasTool) => void;
  setPlaceDeviceType: (t: DeviceType) => void;
  setConnectMedium: (m: MediumType) => void;
  setWallMaterial: (w: WallMaterial) => void;
  setActiveSubnetId: (id: string) => void;
  setSelectedNodeId: (id: string | null) => void;
  setSelectedNodeIds: (ids: string[]) => void;
  setSelectedLinkId: (id: string | null) => void;
  setSelectedWallId: (id: string | null) => void;
  setDockTab: (tab: DockTab) => void;
  toggleSubnets: () => void;
  toggleRadios: () => void;
  toggleLinkLabels: () => void;
  toggleMinimap: () => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  toggleZen: () => void;
  setAutoBattle: (v: boolean) => void;
  setWelcomeOpen: (v: boolean) => void;
  setSaveModalOpen: (v: boolean) => void;
  setDiagnosticsOpen: (v: boolean) => void;
  setStudioOpen: (v: boolean) => void;
  setDvrBarOpen: (v: boolean) => void;
  toggleSnapToGrid: () => void;
  setPostMortemOpen: (v: boolean) => void;
  setCongestionLabOpen: (v: boolean) => void;
  setOnboardingOpen: (v: boolean) => void;
  dismissOnboarding: () => void;
  setUiMode: (m: UiMode) => void;
  toggleUiMode: () => void;
  setCanvasViewMode: (m: CanvasViewMode) => void;
  setDrillDownSubnetId: (id: string | null) => void;
  requestExpandDrawer: () => void;
  requestFitView: () => void;
  requestFocusNode: (nodeId: string) => void;
  setLeftRailWidth: (w: number) => void;
  setRightDockWidth: (w: number) => void;
  setDrawerHeight: (h: number) => void;
  resetLayoutSizes: () => void;
  setHostSubTab: (tab: HostSubTab) => void;
  setCommandPaletteOpen: (v: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useUiStore = create<UiStoreState>((set, get) => ({
  theme: INITIAL_PREFS.theme,
  locale: INITIAL_PREFS.locale,
  uiMode: 'standard',
  canvasViewMode: 'flat',
  drillDownSubnetId: null,
  drawerExpandSignal: 0,
  fitViewSignal: 0,
  focusNodeRequest: null,
  leftRailWidth: INITIAL_LAYOUT.leftRailWidth,
  rightDockWidth: INITIAL_LAYOUT.rightDockWidth,
  drawerHeight: INITIAL_LAYOUT.drawerHeight,
  hostSubTab: 'overview',
  commandPaletteOpen: false,
  tool: 'select',
  placeDeviceType: 'pc',
  connectMedium: 'fiber_wan',
  wallMaterial: 'concrete',
  activeSubnetId: DEFAULT_PRESET.subnets[0]?.id || '',
  selectedNodeId: DEFAULT_PRESET.nodes[0]?.id || null,
  selectedNodeIds: [],
  selectedLinkId: null,
  selectedWallId: null,
  dockTab: 'compose',
  showSubnets: true,
  showRadios: true,
  showLinkLabels: true,
  showMinimap: true,
  leftCollapsed: false,
  rightCollapsed: false,
  autoBattle: false,
  welcomeOpen: false,
  saveModalOpen: false,
  diagnosticsOpen: false,
  studioOpen: false,
  dvrBarOpen: false,
  snapToGridEnabled: false,
  postMortemOpen: false,
  congestionLabOpen: false,
  onboardingOpen: false,

  setTool: (tool) => set({ tool }),
  setPlaceDeviceType: (placeDeviceType) => set({ placeDeviceType }),
  setConnectMedium: (connectMedium) => set({ connectMedium }),
  setWallMaterial: (wallMaterial) => set({ wallMaterial }),
  setActiveSubnetId: (activeSubnetId) => set({ activeSubnetId }),
  setSelectedNodeId: (selectedNodeId) =>
    set({ selectedNodeId, selectedNodeIds: selectedNodeId ? [selectedNodeId] : [] }),
  setSelectedNodeIds: (selectedNodeIds) => set({ selectedNodeIds }),
  setSelectedLinkId: (selectedLinkId) => set({ selectedLinkId }),
  setSelectedWallId: (selectedWallId) => set({ selectedWallId }),
  setDockTab: (dockTab) => set({ dockTab }),
  toggleSubnets: () => set((s) => ({ showSubnets: !s.showSubnets })),
  toggleRadios: () => set((s) => ({ showRadios: !s.showRadios })),
  toggleLinkLabels: () => set((s) => ({ showLinkLabels: !s.showLinkLabels })),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  toggleLeft: () => set((s) => ({ leftCollapsed: !s.leftCollapsed })),
  toggleRight: () => set((s) => ({ rightCollapsed: !s.rightCollapsed })),
  toggleZen: () =>
    set((s) => {
      const enter = !(s.leftCollapsed && s.rightCollapsed);
      return { leftCollapsed: enter, rightCollapsed: enter };
    }),
  setAutoBattle: (autoBattle) => set({ autoBattle }),
  setWelcomeOpen: (welcomeOpen) => set({ welcomeOpen }),
  setSaveModalOpen: (saveModalOpen) => set({ saveModalOpen }),
  setDiagnosticsOpen: (diagnosticsOpen) => set({ diagnosticsOpen }),
  setStudioOpen: (studioOpen) => set({ studioOpen }),
  setDvrBarOpen: (dvrBarOpen) => set({ dvrBarOpen }),
  toggleSnapToGrid: () => set((s) => ({ snapToGridEnabled: !s.snapToGridEnabled })),
  setPostMortemOpen: (postMortemOpen) => set({ postMortemOpen }),
  setCongestionLabOpen: (congestionLabOpen) => set({ congestionLabOpen }),
  setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),
  dismissOnboarding: () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('netsketch_onboarding_done_v1', '1');
      }
    } catch {
      // ignore storage errors
    }
    set({ onboardingOpen: false });
  },
  setUiMode: (uiMode) => set({ uiMode }),
  toggleUiMode: () => set((s) => ({ uiMode: s.uiMode === 'standard' ? 'architect' : 'standard' })),
  setCanvasViewMode: (canvasViewMode) => set({ canvasViewMode, drillDownSubnetId: null }),
  setDrillDownSubnetId: (drillDownSubnetId) => set({ drillDownSubnetId }),
  requestExpandDrawer: () => set((s) => ({ drawerExpandSignal: s.drawerExpandSignal + 1 })),
  requestFitView: () => set((s) => ({ fitViewSignal: s.fitViewSignal + 1 })),
  requestFocusNode: (nodeId) =>
    set((s) => ({
      focusNodeRequest: { nodeId, seq: (s.focusNodeRequest?.seq ?? 0) + 1 },
      selectedNodeId: nodeId,
      selectedNodeIds: [nodeId],
      selectedLinkId: null,
      selectedWallId: null,
      canvasViewMode: 'flat',
      drillDownSubnetId: null,
    })),
  setLeftRailWidth: (w) => {
    const leftRailWidth = clamp(w, LAYOUT_BOUNDS.left.min, LAYOUT_BOUNDS.left.max);
    set({ leftRailWidth });
    const s = get();
    persistLayout({ leftRailWidth, rightDockWidth: s.rightDockWidth, drawerHeight: s.drawerHeight });
  },
  setRightDockWidth: (w) => {
    const rightDockWidth = clamp(w, LAYOUT_BOUNDS.right.min, LAYOUT_BOUNDS.right.max);
    set({ rightDockWidth });
    const s = get();
    persistLayout({ leftRailWidth: s.leftRailWidth, rightDockWidth, drawerHeight: s.drawerHeight });
  },
  setDrawerHeight: (h) => {
    const drawerHeight = clamp(h, LAYOUT_BOUNDS.drawer.min, LAYOUT_BOUNDS.drawer.max);
    set({ drawerHeight });
    const s = get();
    persistLayout({ leftRailWidth: s.leftRailWidth, rightDockWidth: s.rightDockWidth, drawerHeight });
  },
  resetLayoutSizes: () => {
    const defaults = {
      leftRailWidth: LAYOUT_BOUNDS.left.defaultWidth,
      rightDockWidth: LAYOUT_BOUNDS.right.defaultWidth,
      drawerHeight: LAYOUT_BOUNDS.drawer.defaultHeight,
    };
    set(defaults);
    persistLayout(defaults);
  },
  setHostSubTab: (hostSubTab) => set({ hostSubTab }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setTheme: (theme) => {
    set({ theme });
    persistPrefs({ theme, locale: get().locale });
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light';
    set({ theme: next });
    persistPrefs({ theme: next, locale: get().locale });
  },
  setLocale: (locale) => {
    set({ locale });
    persistPrefs({ theme: get().theme, locale });
  },
  toggleLocale: () => {
    const next: Locale = get().locale === 'zh-CN' ? 'en-US' : 'zh-CN';
    set({ locale: next });
    persistPrefs({ theme: get().theme, locale: next });
  },
}));

// Keep zero-dependency localeState synced even when tests mutate store via setState().
useUiStore.subscribe((state, prev) => {
  if (state.locale !== prev.locale) {
    setActiveLocale(state.locale);
  }
});
