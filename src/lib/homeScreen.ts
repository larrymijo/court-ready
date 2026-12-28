// The app as an icon on an iPhone's home screen. The page's part is in scripts/finish-web-build.mjs: the
// status bar, the strip at the top and the height of the app.
import { Platform } from 'react-native';

/** Height of the black strip at the top when the app starts below the status bar. */
export const STRIP = 12;

/**
 * iOS 26 and later blur the top of an app that is drawn behind the status bar, down to about 36 points
 * below it (measured on an iPhone with a 59 point status bar). With this much room the text of every
 * screen starts below that, because a title bar or a page has a few points of its own above it.
 */
export const BLUR = 28;

export interface HomeScreen {
  /** Opened from an iPhone's home screen, not in a browser. */
  open: boolean;
  /** This iOS blurs what is right below the status bar. */
  blurs: boolean;
}

export function homeScreen(): HomeScreen {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return { open: false, blurs: false };
  // Only Safari on iPhone and iPad has this property.
  const open = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // The version number a home-screen app is told is not the real one. Anchors came with iOS 26.
  const blurs = open && typeof CSS !== 'undefined' && CSS.supports('anchor-name: --a');
  return { open, blurs };
}

/**
 * The room every screen leaves at the top. iOS reads how the status bar should look when the icon is
 * added: an icon from before version 1.1.1 is drawn behind the status bar, whose height is reported
 * then. A newer one starts below it, and nothing is reported.
 */
export function roomAtTop(statusBar: number, { open, blurs }: HomeScreen): number {
  if (!open) return statusBar;
  if (statusBar === 0) return STRIP;
  return blurs ? statusBar + BLUR : statusBar;
}
