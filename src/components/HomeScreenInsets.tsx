import { useMemo, type ReactNode } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { homeScreen, roomAtTop } from '@/lib/homeScreen';

const phone = homeScreen();

/** Gives every screen below it, title bars included, the right room at the top on an iPhone's home screen. */
export function HomeScreenInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const value = useMemo(() => ({ ...insets, top: roomAtTop(insets.top, phone) }), [insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
