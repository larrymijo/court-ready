import { STORE_KEY } from '@/lib/channel';
import { savedElsewhere } from '@/store/storage';
import { useStore } from '@/store/useStore';

/**
 * Two windows of the web app share one storage, and each saves everything it knows. Without this the
 * older window saved its old state over what was just logged in the other. Now a window reads the
 * data again as soon as another one has saved, and when it comes back on screen.
 */
export function syncWindows(): void {
  if (typeof window === 'undefined') return;
  const read = () => {
    if (useStore.persist.hasHydrated()) void useStore.persist.rehydrate();
  };
  window.addEventListener('storage', (event) => {
    if (event.key === STORE_KEY && event.newValue) read();
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && (await savedElsewhere())) read();
  });
}
