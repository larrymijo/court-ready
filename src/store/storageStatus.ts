import { useSyncExternalStore } from 'react';

/**
 * Whether the app can save its data and could read it. Kept outside the store: when saving or
 * loading fails, the store is the last thing to rely on.
 */
export interface StorageStatus {
  /** The latest change is only in memory. Closing the app would lose it. */
  saveFailed: boolean;
  /** There is saved data, but it couldn't be opened. Nothing is saved over it until the owner decides. */
  loadFailed: boolean;
}

let status: StorageStatus = { saveFailed: false, loadFailed: false };
const listeners = new Set<() => void>();

export function getStorageStatus(): StorageStatus {
  return status;
}

export function setStorageStatus(patch: Partial<StorageStatus>): void {
  const next = { ...status, ...patch };
  if (next.saveFailed === status.saveFailed && next.loadFailed === status.loadFailed) return;
  status = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, getStorageStatus, getStorageStatus);
}
