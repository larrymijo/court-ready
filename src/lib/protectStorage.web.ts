import { useStore } from '@/store/useStore';

let asked = false;

/**
 * Asks the browser to keep the app's data when the phone runs out of room. Safari decides by itself
 * and says yes to apps on the home screen. Firefox asks the owner, so it waits for the first workout.
 */
export function protectStorage(): void {
  const ask = () => {
    if (asked || !useStore.persist.hasHydrated() || useStore.getState().workouts.length === 0) return;
    asked = true;
    void navigator.storage?.persist?.().catch(() => false);
  };
  useStore.persist.onFinishHydration(ask);
  useStore.subscribe(ask);
  ask();
}
