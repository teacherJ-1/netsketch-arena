import { AutosaveSnapshot, SavedScenarioSlot } from './types';

const LS_SAVES_KEY = 'netsketch_v2_saved_slots';
const LS_AUTOSAVE_KEY = 'netsketch_v2_autosave';

function readLocalSlots(): SavedScenarioSlot[] {
  try {
    const raw = globalThis.localStorage?.getItem(LS_SAVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSlots(slots: SavedScenarioSlot[]): void {
  try {
    globalThis.localStorage?.setItem(LS_SAVES_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getSavesFolderPath(): Promise<string> {
  if (typeof window !== 'undefined' && window.netSketchBridge?.getSavesDir) {
    return window.netSketchBridge.getSavesDir();
  }
  return 'Browser LocalStorage';
}

export async function listSavedScenarios(): Promise<SavedScenarioSlot[]> {
  if (typeof window !== 'undefined' && window.netSketchBridge?.listSaves) {
    try {
      return await window.netSketchBridge.listSaves();
    } catch {
      return [];
    }
  }
  return readLocalSlots().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveScenarioSlot(slot: SavedScenarioSlot): Promise<SavedScenarioSlot> {
  const normalized: SavedScenarioSlot = {
    ...slot,
    id: slot.id || `save-${Date.now()}`,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.netSketchBridge?.writeSave) {
    const res = (await window.netSketchBridge.writeSave(normalized)) as { ok?: boolean; error?: string } | undefined;
    if (res && res.ok === false) throw new Error(res.error || 'SAVE_WRITE_FAILED');
    return normalized;
  }
  const list = readLocalSlots().filter((s) => s.id !== normalized.id);
  list.unshift(normalized);
  writeLocalSlots(list);
  return normalized;
}

export async function deleteScenarioSlot(id: string): Promise<void> {
  if (typeof window !== 'undefined' && window.netSketchBridge?.deleteSave) {
    const res = (await window.netSketchBridge.deleteSave(id)) as { ok?: boolean; error?: string } | undefined;
    if (res && res.ok === false) throw new Error(res.error || 'SAVE_DELETE_FAILED');
    return;
  }
  const list = readLocalSlots().filter((s) => s.id !== id);
  writeLocalSlots(list);
}

export async function persistAutosave(snapshot: AutosaveSnapshot): Promise<void> {
  if (typeof window !== 'undefined' && window.netSketchBridge?.saveAutosave) {
    const res = (await window.netSketchBridge.saveAutosave(snapshot)) as { ok?: boolean; error?: string } | undefined;
    if (res && res.ok === false) throw new Error(res.error || 'AUTOSAVE_FAILED');
    return;
  }
  try {
    globalThis.localStorage?.setItem(LS_AUTOSAVE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore
  }
}

export async function loadAutosaveSnapshot(): Promise<AutosaveSnapshot | null> {
  if (typeof window !== 'undefined' && window.netSketchBridge?.loadAutosave) {
    try {
      return await window.netSketchBridge.loadAutosave();
    } catch {
      return null;
    }
  }
  try {
    const raw = globalThis.localStorage?.getItem(LS_AUTOSAVE_KEY);
    return raw ? (JSON.parse(raw) as AutosaveSnapshot) : null;
  } catch {
    return null;
  }
}
