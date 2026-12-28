import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DialogHost } from '@/components/DialogHost';
import { Button, Txt } from '@/components/ui';
import { canPickBackupFile, pickBackupFile, saveBackup } from '@/lib/backup';
import { exportBackup } from '@/lib/exportBackup';
import { formatDateLong } from '@/lib/format';
import { confirm, notify } from '@/lib/platform';
import { rawData, reopenEmpty, reopenFromCopy, reopenFromFile, tryAgain } from '@/store/recovery';
import { readSafetyCopy, type SafetyCopy } from '@/store/safetyCopy';
import type { RestoreResult } from '@/store/useStore';
import { C, S } from '@/theme';

/** In place of a black screen: the saved data couldn't be opened. */
export function LoadFailedScreen() {
  const [copy, setCopy] = useState<SafetyCopy | null>(null);
  useEffect(() => {
    readSafetyCopy().then(setCopy);
  }, []);

  const report = (result: RestoreResult) => {
    if (!result.ok) notify('That didn’t work', result.error);
  };
  const saveRaw = async () => {
    try {
      const text = await rawData();
      if (text) await saveBackup(text);
    } catch {
      notify('Couldn’t save the file', 'Try again.');
    }
  };
  const fromFile = async () => {
    const text = await pickBackupFile();
    if (text) report(await reopenFromFile(text));
  };
  const startEmpty = async () => {
    const ok = await confirm('Start with an empty app?', 'Save a copy of your data first. You can import it later.', 'Start empty', true, 'Go back');
    if (ok) report(await reopenEmpty());
  };

  return (
    <>
      <Page title="Your data couldn’t be opened" text="Nothing was deleted. Save a copy first.">
        <Button title="Save a copy of my data" icon="share-outline" onPress={saveRaw} />
        {copy ? (
          <Button
            variant="secondary"
            title={`Go back to ${formatDateLong(Date.parse(copy.savedAt))}`}
            onPress={async () => report(await reopenFromCopy())}
          />
        ) : null}
        {canPickBackupFile ? <Button variant="secondary" title="Import a backup file" onPress={fromFile} /> : null}
        <Button
          variant="secondary"
          title="Try again"
          onPress={async () => {
            if (!(await tryAgain())) notify('Still not possible', 'Save a copy, then go back to an earlier one or import a backup.');
          }}
        />
        <Button variant="danger" title="Start with an empty app" onPress={startEmpty} />
      </Page>
      <DialogHost />
    </>
  );
}

/** In place of a screen that broke. The rest of the app goes on working. */
export function BrokenScreen({ error, retry }: ErrorBoundaryProps) {
  return (
    <Page title="This page broke" text="Your data is safe." detail={error.message}>
      <Button title="Back to Today" onPress={() => router.replace('/')} />
      <Button variant="secondary" title="Try again" onPress={() => void retry()} />
      <Button variant="secondary" title="Save a copy of my data" icon="share-outline" onPress={exportBackup} />
    </Page>
  );
}

function Page({ title, text, detail, children }: { title: string; text: string; detail?: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + S.xxl, paddingBottom: insets.bottom + S.xl }]}>
      <View style={styles.head}>
        <Ionicons name="warning-outline" size={32} color={C.textMuted} />
        <Txt v="hero" accessibilityRole="header" style={styles.centered}>
          {title}
        </Txt>
        <Txt color={C.textMuted} style={styles.centered}>
          {text}
        </Txt>
      </View>
      {children}
      {detail ? (
        <Txt v="tiny" style={styles.centered}>
          {detail}
        </Txt>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: S.gutter, gap: 10 },
  head: { alignItems: 'center', gap: S.sm, paddingBottom: S.lg },
  centered: { textAlign: 'center' },
});
