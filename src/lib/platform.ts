import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

import { ask } from '@/lib/dialog';

/**
 * A yes/no question with buttons that say what they do. For something that can't be undone
 * (`destructive`) the way back is the white button, so a hurried tap keeps things as they are.
 */
export function confirm(title: string, message: string, okText: string, destructive = false, keepText = 'Cancel'): Promise<boolean> {
  return ask<boolean>(
    title,
    message,
    [
      { label: okText, value: true, kind: destructive ? 'danger' : 'main' },
      { label: keepText, value: false, kind: destructive ? 'main' : 'plain' },
    ],
    false,
  );
}

/** Says something that needs no answer. */
export function notify(title: string, message?: string): void {
  void ask(title, message, [{ label: 'OK', value: true, kind: 'main' }], true);
}

export function tapFeedback(): void {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function successFeedback(): void {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** End of rest: a strong buzz the phone can feel in a pocket. */
export function restDoneFeedback(vibrate: boolean): void {
  if (!vibrate) return;
  // On the web this uses the Vibration API: works in Android browsers, ignored on iPhone.
  Vibration.vibrate([0, 400, 200, 400]);
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
