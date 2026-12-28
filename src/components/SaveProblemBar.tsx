import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { exportBackup } from '@/lib/exportBackup';
import { useStorageStatus } from '@/store/storageStatus';
import { C, S } from '@/theme';

/**
 * The screens, with a bar above them while the app can't save: what is logged now would be gone after
 * closing it. The bar takes the room for the status bar, so the screens below it leave none.
 */
export function SaveProblemBar({ children }: { children: ReactNode }) {
  const { saveFailed } = useStorageStatus();
  const insets = useSafeAreaInsets();
  const below = useMemo(() => (saveFailed ? { ...insets, top: 0 } : insets), [insets, saveFailed]);
  return (
    <>
      {saveFailed ? (
        <View role="alert" style={[styles.bar, { paddingTop: insets.top + S.sm }]}>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt v="h2" color={C.onAccent}>
              Not saved: storage is full
            </Txt>
            <Txt v="small" color={C.onAccent}>
              Keep the app open and export a backup.
            </Txt>
          </View>
          <Button size="pill" variant="secondary" title="Export" accessibilityLabel="Export a backup" onPress={exportBackup} />
        </View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={below}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </>
  );
}

const styles = StyleSheet.create({
  // White like everything that asks for attention; red is for pain and delete.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.text,
    paddingBottom: S.sm,
    paddingHorizontal: S.gutter,
  },
});
