import { useSyncExternalStore } from 'react';

/**
 * The app's own questions and messages, in place of the browser's: those only have OK and Cancel, so
 * "Discard it and start a new one?" was answered with an OK that deleted a workout. Here every button
 * says what it does. DialogHost shows them.
 */
export interface DialogOption<T> {
  label: string;
  value: T;
  /** main: the white button. danger: deletes something. plain: the rest. */
  kind?: 'main' | 'danger' | 'plain';
}

export interface Dialog {
  id: number;
  title: string;
  message?: string;
  options: DialogOption<unknown>[];
  /** What closing it without a choice answers. */
  dismiss: unknown;
  answer: (value: unknown) => void;
}

let open: readonly Dialog[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

function set(next: readonly Dialog[]): void {
  open = next;
  for (const listener of listeners) listener();
}

/**
 * Asks, and resolves with the value of the button that was pressed. Questions wait for each other.
 * `signal` takes back a question that no longer matters: it goes away, answered with `dismiss`.
 */
export function ask<T>(title: string, message: string | undefined, options: DialogOption<T>[], dismiss: T, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve) => {
    const id = ++lastId;
    const answer = (value: unknown) => {
      if (!open.some((d) => d.id === id)) return;
      set(open.filter((d) => d.id !== id));
      resolve(value as T);
    };
    set([...open, { id, title, message, options, dismiss, answer }]);
    signal?.addEventListener('abort', () => answer(dismiss));
  });
}

/** The question on screen now, if there is one. */
export const currentDialog = (): Dialog | undefined => open[0];

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDialog(): Dialog | undefined {
  return useSyncExternalStore(subscribe, currentDialog, currentDialog);
}
