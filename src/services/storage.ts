import { HandoffRecord } from '../types';
import { buildSeedHandoffs } from '../data/seedData';

const STORAGE_KEY = 'medlink_handoffs_v1';
const USER_STORAGE_KEY = 'medlink_active_user_v1';

export function loadHandoffs(): HandoffRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildSeedHandoffs();
      saveHandoffs(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = buildSeedHandoffs();
      saveHandoffs(seeded);
      return seeded;
    }
    return parsed as HandoffRecord[];
  } catch {
    return buildSeedHandoffs();
  }
}

export function saveHandoffs(handoffs: HandoffRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(handoffs));
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

export function resetDemoData(): HandoffRecord[] {
  const seeded = buildSeedHandoffs();
  saveHandoffs(seeded);
  return seeded;
}

export function loadActiveUserId(): string | null {
  try {
    return localStorage.getItem(USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(USER_STORAGE_KEY, userId);
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
