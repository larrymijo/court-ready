// What can be done when the saved data couldn't be opened. Each way first puts that data aside.
import { rawData, setUnreadableAside } from '@/store/storage';
import { getStorageStatus, setStorageStatus } from '@/store/storageStatus';
import { useStore, type RestoreResult } from '@/store/useStore';

export { rawData };

/** Runs something that saves good data again, and then opens it like at any other start. */
async function reopenWith(save: () => RestoreResult | Promise<RestoreResult>): Promise<RestoreResult> {
  await setUnreadableAside();
  const result = await save();
  if (result.ok) await useStore.persist.rehydrate();
  // Still nothing to show: the page with the ways out has to stay.
  if (!result.ok || !useStore.persist.hasHydrated()) setStorageStatus({ loadFailed: true });
  return result;
}

export const reopenFromCopy = (): Promise<RestoreResult> => reopenWith(() => useStore.getState().restoreSafetyCopy());

export const reopenFromFile = (json: string): Promise<RestoreResult> => reopenWith(() => useStore.getState().importData(json));

export const reopenEmpty = (): Promise<RestoreResult> =>
  reopenWith(() => {
    useStore.getState().resetAll();
    return { ok: true, workouts: 0 };
  });

/** Reads the data once more. Whatever kept it from opening may have been fixed by an update. */
export async function tryAgain(): Promise<boolean> {
  await useStore.persist.rehydrate();
  return !getStorageStatus().loadFailed;
}

