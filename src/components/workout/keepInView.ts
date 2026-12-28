import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

/** How much of the line above an opened exercise stays in view. */
const PEEK = 56;
/** Room below the last set of a superset partner. */
const ROOM = 12;

/**
 * Moves the list of a workout along with the exercise that is open. One per screen, made in a state so it
 * stays the same.
 */
export class KeepInView {
  private list: ScrollView | null = null;
  private offset = 0;
  private height = 0;
  private card = 0;
  private readonly partners = new Map<string, { y: number; height: number }>();
  /** The next card that is laid out comes into view: at once when the workout opens, smoothly later. */
  private follow: 'jump' | 'glide' | null = 'jump';

  readonly attach = (list: ScrollView | null): void => {
    this.list = list;
  };
  readonly onListLayout = (e: LayoutChangeEvent): void => {
    this.height = e.nativeEvent.layout.height;
  };
  readonly onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    this.offset = e.nativeEvent.contentOffset.y;
  };
  readonly onCardLayout = (e: LayoutChangeEvent): void => {
    this.card = e.nativeEvent.layout.y;
    if (this.follow) this.list?.scrollTo({ y: Math.max(0, this.card - PEEK), animated: this.follow === 'glide' });
    this.follow = null;
  };
  /** Where the partner of a superset stands in the open card. */
  readonly onPartnerLayout = (id: string, e: LayoutChangeEvent): void => {
    this.partners.set(id, e.nativeEvent.layout);
  };

  /** Another exercise opens. */
  followNext(): void {
    this.follow = 'glide';
  }
  /** The other partner of the same superset is next: the list only moves when its sets are out of view. */
  showPartner(id: string): void {
    const at = this.partners.get(id);
    if (!at) return;
    const top = this.card + at.y;
    const bottom = top + at.height;
    if (top < this.offset) this.list?.scrollTo({ y: Math.max(0, top - PEEK), animated: true });
    else if (bottom > this.offset + this.height) this.list?.scrollTo({ y: bottom - this.height + ROOM, animated: true });
  }
  /** Everything is done: what is left stands at the end of the list. */
  showEnd(): void {
    setTimeout(() => this.list?.scrollToEnd({ animated: true }), 100);
  }
}
