import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

/**
 * An icon from the app's icon font. Hidden from screen readers: it is a character without a meaning,
 * and the words or the label next to it say what it stands for.
 */
export default function Icon(props: ComponentProps<typeof Ionicons>) {
  return <Ionicons aria-hidden {...props} />;
}
