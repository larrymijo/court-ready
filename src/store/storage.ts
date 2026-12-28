import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

import { STORE_KEY } from '@/lib/channel';
import { dropUpdateCopy, keepUnreadable } from '@/store/safetyCopy';
import { getStorageStatus, setStorageStatus } from '@/store/storageStatus';

/** The text this window last read or saved. Another text in the storage comes from another window. */
let known: string | null = null;

async function write(key: string, value: string): Promise<boolean> {
  try {
    await AsyncStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * The store's storage. A browser gives an app only so much room, and a save that doesn't fit used to
 * fail without a word. Now the copy from before the last app update makes way first, and when that
 * isn't enough the app says so (SaveProblemBar). It never throws: a save that fails while the app
 * opens must not keep it from opening.
 */
export const appStorage: StateStorage = {
  getItem: async (key) => {
    known = await AsyncStorage.getItem(key);
    return known;
  },
  setItem: async (key, value) => {
    // The data that is there couldn't be opened. It is the only copy, so nothing goes over it.
    if (getStorageStatus().loadFailed) return;
    known = value;
    const saved = (await write(key, value)) || ((await dropUpdateCopy()) && (await write(key, value)));
    setStorageStatus({ saveFailed: !saved });
  },
  removeItem: (key) => AsyncStorage.removeItem(key),
};

/** The saved data as text, whatever it holds. */
export function rawData(): Promise<string | null> {
  return AsyncStorage.getItem(STORE_KEY);
}

/**
 * Whether another window saved something since this one last read or saved. Never while a save failed:
 * then this window holds changes that are nowhere else, and reading would throw them away.
 */
export async function savedElsewhere(): Promise<boolean> {
  if (getStorageStatus().saveFailed) return false;
  const text = await rawData();
  return text !== null && text !== known;
}

/** Lets the app save again after its data couldn't be opened. That data is put aside, if there is room. */
export async function setUnreadableAside(): Promise<void> {
  const text = await rawData();
  if (text) await keepUnreadable(text);
  setStorageStatus({ loadFailed: false });
}
