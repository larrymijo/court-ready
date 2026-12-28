import { Platform, type ScrollViewProps } from 'react-native';

/**
 * How a page puts the keyboard away. The web version of "on-drag" does it on every scroll. Tapping a
 * field low on the page scrolls it into view, so the keyboard closed as soon as it opened. The web app
 * looks for a real drag instead (webPolish.web.ts).
 */
export const DISMISS_KEYBOARD: ScrollViewProps['keyboardDismissMode'] = Platform.OS === 'web' ? 'none' : 'on-drag';
