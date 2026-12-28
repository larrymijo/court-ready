// The search in the Library and the exercise pickers. Every word of the question has to match something:
// the name first, then other names, muscles and equipment. The best match comes first.
import { MUSCLE_WORDS, OTHER_NAMES, SHORT_FORMS, USUAL } from '@/data/searchWords';
import { exerciseLabel, MUSCLE_GROUPS } from '@/lib/exerciseCatalog';
import type { ExerciseDef } from '@/lib/types';

/** What a match is worth, by where it is found. */
const WORTH = { name: 10, otherName: 9, primary: 6, detail: 5, equipment: 5, kind: 3, secondary: 2.5 } as const;
type Field = keyof typeof WORTH;

const IRREGULAR: Record<string, string> = { ups: 'up', calves: 'calf', flye: 'fly', flyes: 'fly', abs: 'abs' };

/** A word without its plural: "raises" → "raise", "presses" → "press", "flies" → "fly". */
function singular(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length <= 3 || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|ss|x)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

/** The words of a text as the search compares them: no capitals, accents, hyphens or plurals. */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular);
}

interface Entry {
  ex: ExerciseDef;
  /** The name before its brackets. */
  name: string[];
  fields: { field: Field; words: string[]; joined: string }[];
  otherNames: string[][];
  usual: number;
}

export interface SearchIndex {
  entries: Entry[];
  words: Set<string>;
  joined: string[];
}

const field = (name: Field, text: string) => {
  const words = searchWords(text);
  return { field: name, words, joined: words.join('') };
};

export function buildSearchIndex(exercises: readonly ExerciseDef[]): SearchIndex {
  const entries = exercises.map((ex): Entry => {
    const [, main, detail] = /^([^(]*)(.*)$/.exec(ex.name)!;
    const others = OTHER_NAMES[ex.id] ?? [];
    const at = USUAL.indexOf(ex.id);
    return {
      ex,
      name: searchWords(main),
      otherNames: others.map(searchWords),
      usual: at < 0 ? 0 : 8 - (at / USUAL.length) * 5,
      fields: [
        field('name', main),
        field('detail', detail),
        ...others.map((name) => field('otherName', name)),
        field('primary', ex.primary),
        field('equipment', exerciseLabel(ex.equipment)),
        field('secondary', [...(ex.secondary ?? []), ex.muscles].join(' ')),
        field('kind', ex.kind === 'drill' ? 'warm up drill' : ex.kind === 'stretch' ? 'stretch cool down' : ex.kind === 'care' ? 'shoulder care' : ''),
      ].filter((f) => f.words.length > 0),
    };
  });
  const fields = entries.flatMap((e) => e.fields);
  return { entries, words: new Set(fields.flatMap((f) => f.words)), joined: fields.map((f) => f.joined) };
}

/** How many letters to change, add, remove or swap to get from one word to the other, up to `max`. */
function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

/** One word of the question, with everything it may stand for. */
interface Asked {
  words: string[];
  /** No exercise has this word, so it may be a typing error. */
  unknown: boolean;
}

function readQuestion(query: string, index: SearchIndex): Asked[] {
  const written = searchWords(query).flatMap((word) => searchWords(SHORT_FORMS[word] ?? word));
  return written.map((word) => ({
    words: [word, ...(MUSCLE_WORDS[word] ?? [])],
    unknown: !MUSCLE_WORDS[word] && ![...index.words].some((w) => w.startsWith(word)) && !(word.length >= 4 && index.joined.some((j) => j.includes(word))),
  }));
}

/** How well one word matches a field, from 0 to 1. */
function matchWord(word: string, unknown: boolean, { words, joined }: Entry['fields'][number]): number {
  let best = 0;
  for (const w of words) {
    if (w === word) return 1;
    // While someone is still typing: "dumb" for "dumbbell".
    if (word.length >= 2 && w.startsWith(word)) best = Math.max(best, 0.7 + 0.2 * (word.length / w.length));
    if (unknown && word.length >= 4 && w[0] === word[0] && typos(word, w, word.length >= 8 ? 2 : 1) <= (word.length >= 8 ? 2 : 1)) best = Math.max(best, 0.6);
  }
  // Written as one word: "pullup", "benchpress".
  return Math.max(best, word.length >= 4 && joined.includes(word) ? 0.85 : 0);
}

function worth(asked: Asked, entry: Entry): number {
  let best = 0;
  for (const f of entry.fields) for (const word of asked.words) best = Math.max(best, WORTH[f.field] * matchWord(word, asked.unknown, f));
  return best;
}

/** Whether a row of words starts with, or holds, the question as it was asked. */
function phrase(words: readonly string[], question: string): 'same' | 'start' | 'inside' | null {
  const text = words.join(' ');
  if (text === question) return 'same';
  if (text.startsWith(question)) return 'start';
  return text.includes(` ${question}`) ? 'inside' : null;
}

const PHRASE = { same: 24, start: 10, inside: 8 } as const;

const MUSCLES: ReadonlySet<string> = new Set(MUSCLE_GROUPS.map(singular));

function score(asked: readonly Asked[], entry: Entry, boost: number): { points: number; matched: number } {
  const question = asked.map((a) => a.words[0]).join(' ');
  // Only a muscle: what trains it most counts, not whether its name holds the word ("back squat").
  if (MUSCLES.has(question)) {
    const where = entry.fields.filter((f) => f.words.includes(question)).map((f) => (f.field === 'primary' ? 12 : 1));
    return { points: Math.max(0, ...where) + entry.usual + boost, matched: where.length ? 1 : 0 };
  }
  let points = 0;
  let matched = 0;
  for (let i = 0; i < asked.length; i++) {
    let best = worth(asked[i], entry);
    // Written as two words: "dead lift", "pull down".
    const next = asked[i + 1];
    if (next) {
      const glued = asked[i].words[0] + next.words[0];
      const together = Math.max(...entry.fields.map((f) => (f.words.includes(glued) ? WORTH[f.field] : 0)));
      if (together > best || (together > 0 && worth(next, entry) === 0)) {
        points += 2 * together;
        matched += 2;
        i++;
        continue;
      }
    }
    if (best > 0) matched++;
    points += best;
  }
  const inName = phrase(entry.name, question);
  const inOther = entry.otherNames.map((words) => phrase(words, question)).filter((p) => p !== null);
  points += Math.max(inName ? PHRASE[inName] : 0, ...inOther.map((p) => PHRASE[p] - 2));
  // "curl" means a plain curl before a concentration curl.
  const extra = entry.name.filter((w) => !asked.some((a) => a.words.some((word) => w.startsWith(word) || word.includes(w)))).length;
  points -= 0.8 * extra;
  // Drills and stretches are in the list, but a lift is what is usually looked for.
  if (entry.ex.kind === 'drill' || entry.ex.kind === 'stretch') points -= 6;
  return { points: points + entry.usual + boost, matched };
}

export interface SearchResult {
  exercises: ExerciseDef[];
  /** Nothing matched every word: these match most of them. */
  closest: boolean;
}

/**
 * `boost` lifts what the owner does or plans, by exercise id: a tie breaker, not more. Without a question
 * the most usual exercises come first.
 */
export function searchExercises(index: SearchIndex, query: string, boost?: ReadonlyMap<string, number>): SearchResult {
  const asked = readQuestion(query, index);
  const extra = (entry: Entry) => boost?.get(entry.ex.id) ?? 0;
  const scored = index.entries
    .map((entry) => ({ ex: entry.ex, ...(asked.length ? score(asked, entry, extra(entry)) : { points: entry.usual + extra(entry), matched: 0 }) }))
    .sort((a, b) => b.points - a.points || a.ex.name.localeCompare(b.ex.name));
  const all = scored.filter((s) => s.matched === asked.length);
  if (all.length > 0) return { exercises: all.map((s) => s.ex), closest: false };
  const most = Math.max(...scored.map((s) => s.matched));
  return { exercises: most === 0 ? [] : scored.filter((s) => s.matched === most).slice(0, 10).map((s) => s.ex), closest: true };
}
