export const MAX_CAPTURED_PACKETS = 400;
export const MAX_BATTLE_EVENTS = 140;
export const MAX_TCP_SESSIONS = 12;
export const MAX_CAPTURED_ENVELOPES = 400;
export const MAX_LOCAL_CRYPTO_KEYS = 500;
export const MAX_LOCAL_NONCE_WINDOW = 1000;
export const MAX_LOCAL_TRACKED_HOSTS = 256;
export const MAX_LOCAL_PAIR_KEYS = 512;
export const DEFAULT_L3_TTL_HOPS = 16;

export const CALLOUT_TTL_MS = 2500;
export const CALLOUT_SWEEP_MS = 450;
export const ARP_COOLDOWN_TICK_MS = 2000;
export const AUTO_BATTLE_INTERVAL_MS = 2600;
export const AUTO_REPLY_BASE_DELAY_MS = 220;
export const WORKER_BASE_TICK_MS = 100;
export const AUTOSAVE_DEBOUNCE_MS = 650;
export const TOAST_TTL_MS = 3200;

export const DEFAULT_LINK_MTU = 1500;

export const LAYOUT_STORAGE_KEY = 'netsketch_layout_v6';

export const LAYOUT_BOUNDS = {
  left: { min: 170, max: 340, defaultWidth: 218 },
  right: { min: 290, max: 560, defaultWidth: 368 },
  drawer: { min: 140, max: 480, defaultHeight: 224 },
} as const;
