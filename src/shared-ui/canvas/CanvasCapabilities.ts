export interface CanvasCapabilities {
  readonly editable: boolean;
  readonly allowAddDevices: boolean;
  readonly allowManualLinks: boolean;
  readonly showSubnets: boolean;
  readonly showRfWalls: boolean;
  readonly showMacroAs: boolean;
  readonly showSecurityOverlays: boolean;
  readonly showCongestionHeat: boolean;
  readonly showComputeBadges: boolean;
  readonly fogMode: 'none' | 'red' | 'blue';
}

export const NET_SIM_CAPABILITIES: CanvasCapabilities = {
  editable: true,
  allowAddDevices: true,
  allowManualLinks: true,
  showSubnets: true,
  showRfWalls: true,
  showMacroAs: true,
  showSecurityOverlays: true,
  showCongestionHeat: true,
  showComputeBadges: false,
  fogMode: 'none',
};

export const DPI_RANGE_CAPABILITIES: CanvasCapabilities = {
  editable: false,
  allowAddDevices: false,
  allowManualLinks: false,
  showSubnets: false,
  showRfWalls: false,
  showMacroAs: false,
  showSecurityOverlays: true,
  showCongestionHeat: false,
  showComputeBadges: false,
  fogMode: 'none',
};

export const PVP_ARENA_CAPABILITIES: CanvasCapabilities = {
  editable: true,
  allowAddDevices: true,
  allowManualLinks: true,
  showSubnets: true,
  showRfWalls: true,
  showMacroAs: false,
  showSecurityOverlays: true,
  showCongestionHeat: true,
  showComputeBadges: false,
  fogMode: 'none',
};

export const COMPUTE_GRID_CAPABILITIES: CanvasCapabilities = {
  editable: true,
  allowAddDevices: true,
  allowManualLinks: true,
  showSubnets: true,
  showRfWalls: false,
  showMacroAs: false,
  showSecurityOverlays: true,
  showCongestionHeat: false,
  showComputeBadges: true,
  fogMode: 'none',
};
