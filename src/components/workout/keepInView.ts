import type { ScrollView, View } from 'react-native';

/** Space below the set that comes into view. */
const GAP = 12;

interface Place {
  top: number;
  bottom: number;
}

function place(view: View | null): Promise<Place | null> {
  if (!view) return Promise.resolve(null);
  return new Promise((done) => view.measureInWindow((_x, top, _width, height) => done({ top, bottom: top + height })));
}

/**
 * Moves the list of a workout along, so the set to do now is always in view. One per screen, made in a
 * state so it stays the same. It looks at where things are at that moment and remembers nothing.
 */
export class KeepInView {
  private list: ScrollView | null = null;
  /** What the list fills on the screen, and an empty view at its start. */
  private frame: View | null = null;
  private start: View | null = null;
  /** The line above the open exercise. It stays in view too, so you see where you are. */
  private above: View | null = null;
  private set: View | null = null;
  private opened: string | null | undefined;

  readonly attachList = (list: ScrollView | null): void => {
    this.list = list;
  };
  readonly attachFrame = (view: View | null): void => {
    this.frame = view;
  };
  readonly attachStart = (view: View | null): void => {
    this.start = view;
  };
  readonly attachAbove = (view: View | null): void => {
    this.above = view;
  };
  readonly attachSet = (view: View | null): void => {
    this.set = view;
  };

  /** Another exercise is open, or another set is next. `card` is what is open: an exercise or a superset. */
  async follow(card: string | null): Promise<void> {
    const first = this.opened === undefined;
    const other = card !== this.opened;
    this.opened = card;
    if (!card) return;
    const [frame, start, above, set] = await Promise.all([this.frame, this.start, this.above, this.set].map(place));
    if (!frame || !start) return;
    // While the set is in view, the list stays where you left it.
    if (!other && !(set && (set.top < frame.top || set.bottom > frame.bottom))) return;
    const line = above ? above.top - start.top : 0;
    // In a long superset the set comes first.
    const down = set ? set.bottom + GAP - start.top - (frame.bottom - frame.top) : 0;
    this.list?.scrollTo({ y: Math.max(0, line, down), animated: !first });
  }

  /** Everything is done: what is left stands at the end of the list. */
  showEnd(): void {
    setTimeout(() => this.list?.scrollToEnd({ animated: true }), 100);
  }
}
