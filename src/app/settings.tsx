import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Divider, Row, Screen, SectionTitle, ToggleRow, Txt, fieldStyle } from '@/components/ui';
import { canPickBackupFile, pickBackupFile } from '@/lib/backup';
import { backupStatus, daysAgoText } from '@/lib/backupStatus';
import { BUILD_ID, IS_BETA } from '@/lib/channel';
import { dayLogSummaryLine, planSummaryLine, sportSummaryLine, summarizeData, summaryLines } from '@/lib/dataSummary';
import { todayISO } from '@/lib/dates';
import { exportBackup } from '@/lib/exportBackup';
import { formatDataSize, formatDateLong, plural } from '@/lib/format';
import { homeScreen, STRIP } from '@/lib/homeScreen';
import { confirm, notify } from '@/lib/platform';
import { useNow } from '@/lib/useNow';
import { dropSafetyCopy, readSafetyCopy, SAFETY_COPY_DAYS, savedDataLength, type CopyReason, type SafetyCopy } from '@/store/safetyCopy';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Browsers give a web app about this much room for saved data. Text is stored as 2 bytes a character. */
const WEB_STORAGE_BYTES = 5 * 1024 * 1024;
const COPY_FROM: Record<CopyReason, string> = {
  update: 'Before the app update of',
  import: 'Before the import of',
  delete: 'Before you deleted your data on',
  restore: 'Before you went back to a copy on',
};
const ICON_STEPS = [
  'Here: Export backup, and note the data summary at the top of Your data.',
  'In Safari, open the app’s address. If it offers a new version, tap Reload. Then Share → Add to Home Screen.',
  'Open the new icon. If your workouts aren’t there, go to Settings → Import backup file.',
  'Check that the summary matches. Then delete the old icon and use only the new one: two icons can keep two separate copies of your data.',
];

/** How many workouts a copy holds. It is read as it was saved, so nothing about it is certain. */
function copyWorkouts(copy: SafetyCopy): number {
  const { workouts } = copy.state as { workouts?: unknown };
  return Array.isArray(workouts) ? workouts.length : 0;
}

function draftLossWarning(): string {
  return useStore.getState().planDraft ? ' Your unsaved plan draft goes too.' : '';
}

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const importData = useStore((s) => s.importData);
  const keepCopy = useStore((s) => s.keepCopy);
  const restoreSafetyCopy = useStore((s) => s.restoreSafetyCopy);
  const resetAll = useStore((s) => s.resetAll);
  const workouts = useStore((s) => s.workouts);
  const dayLogs = useStore((s) => s.dayLogs);
  const customExercises = useStore((s) => s.customExercises);
  const plans = useStore((s) => s.plans);
  const activePlanId = useStore((s) => s.activePlanId);
  const planState = useStore((s) => s.planState);
  const summary = useMemo(() => summarizeData(workouts, dayLogs), [workouts, dayLogs]);
  // An icon from before the app sat below the status bar: only then there is room for one at the top.
  const insets = useSafeAreaInsets();
  const oldIcon = homeScreen().open && insets.top > STRIP;
  const [iconOpen, setIconOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [savedBytes, setSavedBytes] = useState<number | null>(null);
  const [safetyCopy, setSafetyCopy] = useState<SafetyCopy | null>(null);
  const now = useNow(60_000);
  const today = todayISO();
  const customCount = customExercises.filter((ex) => !ex.archived).length;
  const dataLines = [
    ...summaryLines(summary),
    sportSummaryLine({ workouts }),
    dayLogSummaryLine(dayLogs),
    planSummaryLine({ plans, activePlanId, planState }, today),
    customCount > 0 ? plural(customCount, 'custom exercise') : '',
  ].filter(Boolean);
  const backup = backupStatus(workouts, settings.lastExportAt, now);
  const changedRests = Object.keys(settings.restByExercise).length;
  const showSafetyCopy = safetyCopy != null && now - Date.parse(safetyCopy.savedAt) < SAFETY_COPY_DAYS * DAY_MS;

  useEffect(() => {
    let cancelled = false;
    // Saving happens just after a change, so look a moment later.
    const timer = setTimeout(() => {
      savedDataLength().then((chars) => !cancelled && setSavedBytes(chars * 2));
      readSafetyCopy().then((copy) => !cancelled && setSafetyCopy(copy));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [workouts.length, dayLogs, settings, customExercises]);

  const onRestoreCopy = async () => {
    if (!safetyCopy) return;
    const ok = await confirm(
      'Go back to this copy?',
      `It has ${plural(copyWorkouts(safetyCopy), 'workout')}, you have ${workouts.length} now. What you have now becomes the copy.${draftLossWarning()}`,
      'Go back to it',
    );
    if (!ok) return;
    const res = await restoreSafetyCopy();
    if (res.ok) notify(`${plural(res.workouts, 'workout')} ${res.workouts === 1 ? 'is' : 'are'} back`);
    else notify('Couldn’t go back', res.error);
  };

  const onDropCopy = async () => {
    if (!(await confirm('Delete this copy?', 'Your data stays as it is now.', 'Delete copy', true, 'Keep it'))) return;
    await dropSafetyCopy();
    setSafetyCopy(null);
  };

  /** Keeps what is there now. Without room for it, asks whether to go on without a way back. */
  const keepOrAsk = async (reason: CopyReason, goOn: string): Promise<boolean> =>
    (await keepCopy(reason)) ||
    confirm('No room for a copy', 'There would be no way back to what you have now. Export a backup first.', goOn, true, 'Cancel');

  const runImport = async (json: string) => {
    const text = json.trim();
    const found = importData(text, { check: true });
    if (!found.ok) return notify('Import failed', found.error);
    // On an empty app there is nothing to lose, so nothing to ask.
    if (workouts.length > 0 || dayLogs.length > 0) {
      const ok = await confirm(
        'Replace your data?',
        `The file has ${plural(found.workouts, 'workout')}, this phone has ${workouts.length}.${draftLossWarning()}`,
        'Replace my data',
        true,
      );
      if (!ok || !(await keepOrAsk('import', 'Import anyway'))) return;
    }
    const res = importData(text);
    if (!res.ok) return notify('Import failed', res.error);
    setImportText('');
    notify(`${plural(res.workouts, 'workout')} imported`);
  };

  const onImport = async () => {
    if (importText.trim()) await runImport(importText);
  };

  const onImportFile = async () => {
    const text = await pickBackupFile();
    if (text) await runImport(text);
  };

  const onReset = async () => {
    const ok = await confirm(
      'Delete all data?',
      `${plural(workouts.length, 'workout')}, your check-ins, plans and settings. A copy stays here for ${SAFETY_COPY_DAYS} days, unless you delete that too.${draftLossWarning()}`,
      'Delete all data',
      true,
      'Keep my data',
    );
    if (!ok || !(await keepOrAsk('delete', 'Delete without a copy'))) return;
    resetAll();
    router.back();
  };

  return (
    <Screen edgesTop={false}>
      <SectionTitle title="Workout" />
      <Card>
        <ToggleRow
          title="Rest timer"
          subtitle="Starts by itself when you log a set"
          value={settings.restTimer}
          onChange={(v) => update({ restTimer: v })}
        />
        <Divider />
        <ToggleRow
          title="Rest timer on the whole screen"
          subtitle="Off: in the workout, tap it to enlarge"
          value={settings.restFullScreen}
          onChange={(v) => update({ restFullScreen: v })}
        />
        <Divider />
        {Platform.OS === 'web' ? (
          <>
            <ToggleRow
              title="Sound when rest ends"
              subtitle="Only while the app is open on screen"
              value={settings.restSound}
              onChange={(v) => update({ restSound: v })}
            />
            <Divider />
          </>
        ) : null}
        <ToggleRow title="Vibrate when rest ends" value={settings.vibrate} onChange={(v) => update({ vibrate: v })} />
        <Divider />
        <ToggleRow
          title="Keep screen on during workouts"
          subtitle="So the rest timer stays visible"
          value={settings.keepAwake}
          onChange={(v) => update({ keepAwake: v })}
        />
        {changedRests > 0 ? (
          <Button
            variant="outline"
            title={`Forget ${plural(changedRests, 'changed rest time')}`}
            onPress={() => update({ restByExercise: {} })}
          />
        ) : null}
      </Card>

      <SectionTitle title="Your data" />
      <Card>
        <View style={{ gap: 2 }}>
          {dataLines.map((line, i) => (
            <Txt key={line} v={i === 0 ? 'h2' : 'small'} color={i === 0 ? C.text : C.textMuted}>
              {line}
            </Txt>
          ))}
        </View>
        <View style={{ gap: S.xs }}>
          <Txt v="small">Everything is stored on this phone only. Export a backup now and then.</Txt>
          <Txt v="small" color={C.text}>
            {settings.lastExportAt
              ? `Last backup: ${formatDateLong(settings.lastExportAt)} (${daysAgoText(settings.lastExportAt, now)}).`
              : 'No backup made yet.'}
            {backup.unsaved > 0
              ? settings.lastExportAt
                ? ` ${plural(backup.unsaved, 'workout')} since then.`
                : ` ${plural(backup.unsaved, 'workout')} only on this phone.`
              : ''}
          </Txt>
          {savedBytes != null ? (
            <Txt v="small">
              Saved data: {formatDataSize(savedBytes)}
              {Platform.OS === 'web' ? `, ${shareOfStorage(savedBytes)} of the room the browser gives the app.` : '.'}
            </Txt>
          ) : null}
        </View>
        <Button variant="secondary" icon="share-outline" title="Export backup" onPress={exportBackup} />
        {canPickBackupFile ? (
          <Button variant="secondary" icon="folder-open-outline" title="Import backup file" onPress={onImportFile} />
        ) : null}
        <TextInput
          value={importText}
          onChangeText={setImportText}
          placeholder="Paste a backup here to import it"
          placeholderTextColor={C.textFaint}
          accessibilityLabel="Paste a backup here to import it"
          multiline
          style={[fieldStyle, { minHeight: 88, textAlignVertical: 'top' }]}
        />
        <Button
          variant="secondary"
          icon="download-outline"
          title="Import pasted backup"
          disabled={!importText.trim()}
          onPress={onImport}
        />
        {safetyCopy && showSafetyCopy ? (
          <>
            <Divider />
            <View style={{ gap: 2 }}>
              <Txt v="h2">Copy of your data</Txt>
              <Txt v="small">
                {COPY_FROM[safetyCopy.reason]} {formatDateLong(Date.parse(safetyCopy.savedAt))} · {plural(copyWorkouts(safetyCopy), 'workout')}
              </Txt>
            </View>
            <Button variant="secondary" icon="arrow-undo-outline" title="Go back to this copy" onPress={onRestoreCopy} />
            <Button variant="danger" title="Delete this copy" onPress={onDropCopy} />
          </>
        ) : null}
        <Divider />
        <Button variant="danger" icon="trash-outline" title="Delete all data" onPress={onReset} />
      </Card>

      {oldIcon ? (
        <>
          <SectionTitle title="Home-screen icon" />
          <Card>
            <Txt v="small">
              This icon is from an older version, and iPhone blurs the top of the app with it. Adding the icon again fixes
              that.
            </Txt>
            <Button
              variant="secondary"
              icon="phone-portrait-outline"
              iconRight={iconOpen ? 'chevron-up' : 'chevron-down'}
              title={iconOpen ? 'Hide the steps' : 'Add the icon again'}
              onPress={() => setIconOpen((v) => !v)}
            />
            {iconOpen ? (
              <>
                <Divider />
                <Txt v="small" color={C.text}>
                  A new icon can start with empty data, so the move goes through a backup.
                </Txt>
                {ICON_STEPS.map((step, i) => (
                  <Row key={step} gap={S.sm} style={{ alignItems: 'flex-start' }}>
                    <Txt v="small" color={C.text} style={{ width: 18 }}>
                      {i + 1}.
                    </Txt>
                    <Txt v="small" style={{ flex: 1 }}>
                      {step}
                    </Txt>
                  </Row>
                ))}
              </>
            ) : null}
          </Card>
        </>
      ) : null}

      <SectionTitle title="About" />
      <Card>
        <Txt v="h2">
          Hybrid {Constants.expoConfig?.version ?? ''}
          {IS_BETA ? ' · beta' : ''}
        </Txt>
        {BUILD_ID ? <Txt v="caption">Build {BUILD_ID}</Txt> : null}
        {IS_BETA ? (
          <Txt v="small" color={C.text}>
            This is the beta copy, for trying changes first. It keeps its own data, separate from the main app.
          </Txt>
        ) : null}
        <Txt v="small">
          A workout tracker for sport and gym training. Its example plan, Court-Ready, follows the Court-Ready Muscle
          guide: 3 gym sessions around volleyball and basketball, chest priority, shoulder- and elbow-friendly
          exercises.
        </Txt>
        <Txt v="caption">General training advice, not medical advice.</Txt>
      </Card>
    </Screen>
  );
}

/** "under 1%", "12%": how much of the browser's storage the saved data takes. */
function shareOfStorage(bytes: number): string {
  const percent = (bytes / WEB_STORAGE_BYTES) * 100;
  return percent < 1 ? 'under 1%' : `${Math.round(percent)}%`;
}
