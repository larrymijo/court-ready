import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { useDialog } from '@/lib/dialog';
import { C, R, S } from '@/theme';

/** Shows the app's questions and messages (lib/dialog.ts) over whatever is on screen. Mounted once. */
export function DialogHost() {
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  if (!dialog) return null;
  const close = () => dialog.answer(dialog.dismiss);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} tabIndex={-1} />
        <View
          role="alertdialog"
          aria-label={dialog.title}
          accessibilityViewIsModal
          style={[styles.box, { marginBottom: Math.max(insets.bottom, S.lg) }]}>
          <View style={styles.text}>
            <Txt v="h1" accessibilityRole="header" style={styles.centered}>
              {dialog.title}
            </Txt>
            {dialog.message ? (
              <Txt color={C.textMuted} style={styles.centered}>
                {dialog.message}
              </Txt>
            ) : null}
          </View>
          {dialog.options.map((o) => (
            <Button
              key={o.label}
              size="large"
              title={o.label}
              variant={o.kind === 'main' ? 'primary' : 'secondary'}
              danger={o.kind === 'danger'}
              onPress={() => dialog.answer(o.value)}
            />
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end' },
  box: {
    marginHorizontal: S.md,
    maxWidth: 480,
    width: 'auto',
    backgroundColor: C.surface,
    borderRadius: R.hero,
    padding: S.lg,
    gap: 10,
  },
  text: { gap: S.sm, paddingTop: S.sm, paddingHorizontal: S.sm, paddingBottom: S.md },
  centered: { textAlign: 'center' },
});
