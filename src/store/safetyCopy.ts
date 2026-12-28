import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORE_KEY } from '@/lib/channel';

const COPY_KEY = `${STORE_KEY}:before-update`;
/** Data that couldn't be opened, put aside before something else was saved in its place. */
const UNREADABLE_KEY = `${STORE_KEY}:unreadable`;

/** How long the way back to the copy is offered. After that the copy only takes up room. */
export const SAFETY_COPY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What was about to happen to the data when the copy was made. */
export type CopyReason = 'update' | 'import' | 'delete' | 'restore';
const REASONS: readonly unknown[] = ['update', 'import', 'delete', 'restore'] satisfies CopyReason[];

/** The saved data exactly as it was before something replaced it or changed its shape. */
export interface SafetyCopy {
  /** Data version the copy was saved at. */
  version: number;
  /** ISO time the copy was made. */
  savedAt: string;
  /** Copies from before there were reasons were all made by an app update. */
  reason: CopyReason;
  state: unknown;
}

/**
 * Keeps the data as it is before an update, an import or a deletion. There is one copy; the next one
 * replaces it. False when there was no room for it: an update goes on without, an import asks first.
 */
export async function keepSafetyCopy(state: unknown, version: number, reason: CopyReason = 'update'): Promise<boolean> {
  try {
    const copy: SafetyCopy = { version, savedAt: new Date().toISOString(), reason, state };
    await AsyncStorage.setItem(COPY_KEY, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export async function readSafetyCopy(): Promise<SafetyCopy | null> {
  try {
    const raw = await AsyncStorage.getItem(COPY_KEY);
    if (!raw) return null;
    const copy = JSON.parse(raw) as Partial<SafetyCopy>;
    if (typeof copy.version !== 'number' || typeof copy.savedAt !== 'string' || copy.state == null) return null;
    const reason = REASONS.includes(copy.reason) ? copy.reason! : 'update';
    return { version: copy.version, savedAt: copy.savedAt, reason, state: copy.state };
  } catch {
    return null;
  }
}

/** Puts aside data that couldn't be opened, if there is room. It is as old as the copies may get. */
export async function keepUnreadable(text: string): Promise<void> {
  await AsyncStorage.setItem(UNREADABLE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), text })).catch(() => {});
}

export async function dropSafetyCopy(): Promise<void> {
  await AsyncStorage.multiRemove([COPY_KEY, UNREADABLE_KEY]).catch(() => {});
}

/**
 * Makes room by removing the copy from before an app update. True when there was one. A copy from
 * before an import or a deletion stays: it may be the only place left with the owner's workouts.
 */
export async function dropUpdateCopy(): Promise<boolean> {
  const copy = await readSafetyCopy();
  if (copy?.reason !== 'update') return false;
  await AsyncStorage.removeItem(COPY_KEY).catch(() => {});
  return true;
}

/** Removes the copies that are no longer offered. */
export async function dropOldSafetyCopy(now: number = Date.now()): Promise<void> {
  for (const key of [COPY_KEY, UNREADABLE_KEY]) {
    try {
      const text = await AsyncStorage.getItem(key);
      if (text && now - Date.parse((JSON.parse(text) as SafetyCopy).savedAt) >= SAFETY_COPY_DAYS * DAY_MS) await AsyncStorage.removeItem(key);
    } catch {
      // It can't be read, so its age isn't known. The next copy replaces it.
    }
  }
}

/** Characters of saved data on the phone: the store plus the safety copy. */
export async function savedDataLength(): Promise<number> {
  try {
    const [store, copy] = await Promise.all([AsyncStorage.getItem(STORE_KEY), AsyncStorage.getItem(COPY_KEY)]);
    return (store?.length ?? 0) + (copy?.length ?? 0);
  } catch {
    return 0;
  }
}
