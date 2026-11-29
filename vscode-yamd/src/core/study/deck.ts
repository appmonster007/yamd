/**
 * What the flashcard view works on: which cards (a scope), each card's schedule in its own
 * project, and the rows the Browse tab lists. Pure; the extension supplies the files.
 *
 * Each workspace folder keeps its own `.yamd/srs.json`, so a project's schedule can be committed
 * with it. Inside the view a card is keyed `root + "#" + id`, which keeps two projects' cards apart
 * even when they ask the same question.
 */
import type { Card, Schedule } from './cards';
import { buildQueue } from './cards';

export type Scope =
  | { kind: 'all' }
  | { kind: 'note'; path: string }
  | { kind: 'folder'; path: string }
  | { kind: 'course'; course: string }
  | { kind: 'tag'; tag: string };

/** A card as the view sees it: `key` is unique across projects, `id` is the one in its `srs.json`. */
export interface DeckCard extends Card {
  key: string;
  /** The workspace folder whose `.yamd/srs.json` holds this card's schedule. */
  root: string;
}

const SEP = '#';

export const cardKey = (root: string, id: string) => `${root}${SEP}${id}`;

/** Splits a key back into its project and the id stored in that project's `srs.json`. */
export function splitKey(key: string): { root: string; id: string } {
  const at = key.lastIndexOf(SEP);
  return { root: key.slice(0, at), id: key.slice(at + 1) };
}

/** Gives each card its project, from `rootOf(path)` (empty when the note is outside every folder). */
export function toDeck(cards: Card[], rootOf: (path: string) => string): DeckCard[] {
  return cards.map((c) => {
    const root = rootOf(c.path);
    return { ...c, root, key: cardKey(root, c.id) };
  });
}

/**
 * One schedule over every project, keyed like `DeckCard.key`. A card with no state in its own
 * project but with one in another (written there by an older YAMD, which kept one file for the
 * whole workspace) keeps that state until it is next graded, which saves it in the right place.
 */
export function mergeSchedules(cards: DeckCard[], byRoot: Map<string, Schedule>): Schedule {
  const merged: Schedule = { version: 1, cards: {} };
  for (const c of cards) {
    const own = byRoot.get(c.root)?.cards[c.id];
    const found = own ?? [...byRoot.values()].map((s) => s.cards[c.id]).find((s) => s !== undefined);
    if (found) merged.cards[c.key] = found;
  }
  return merged;
}

const within = (file: string, folder: string) => {
  const dir = folder.replace(/[/\\]+$/, '');
  return file.startsWith(`${dir}/`) || file.startsWith(`${dir}\\`);
};

export function inScope(card: Card, scope: Scope): boolean {
  switch (scope.kind) {
    case 'all':
      return true;
    case 'note':
      return card.path === scope.path;
    case 'folder':
      return within(card.path, scope.path);
    case 'course':
      return card.course === scope.course;
    case 'tag':
      return (card.tags ?? []).includes(scope.tag);
  }
}

export function scopeLabel(scope: Scope, name: (path: string) => string = (p) => p): string {
  switch (scope.kind) {
    case 'all':
      return 'All notes';
    case 'note':
      return name(scope.path);
    case 'folder':
      return `${name(scope.path)}/`;
    case 'course':
      return `Course: ${scope.course}`;
    case 'tag':
      return `#${scope.tag}`;
  }
}

/** Cards to study today in `scope`, keyed by `DeckCard.key`. */
export function deckQueue(cards: DeckCard[], schedule: Schedule, today: string, newLimit: number, scope: Scope) {
  const pool = cards.filter((c) => inScope(c, scope)).map((c) => ({ ...c, id: c.key }));
  const q = buildQueue(pool, schedule, today, newLimit);
  return { due: q.due as DeckCard[], fresh: q.fresh as DeckCard[], later: q.later };
}

export interface BrowseRow {
  key: string;
  front: string;
  path: string;
  line: number;
  status: 'new' | 'due' | 'later';
  /** Next review date, for cards that have been reviewed. */
  due?: string;
  interval?: number;
  ease?: number;
  lapses?: number;
  /** Other cards in the same project ask the same question, so they share this schedule. */
  shared: boolean;
}

/** Every card in `scope`, due ones first, then new, then by next date. */
export function browseRows(cards: DeckCard[], schedule: Schedule, today: string, scope: Scope): BrowseRow[] {
  const count = new Map<string, number>();
  for (const c of cards) count.set(c.key, (count.get(c.key) ?? 0) + 1);
  const order = { due: 0, new: 1, later: 2 };
  return cards
    .filter((c) => inScope(c, scope))
    .map((c): BrowseRow => {
      const s = schedule.cards[c.key];
      const status = !s ? 'new' : s.due <= today ? 'due' : 'later';
      return {
        key: c.key,
        front: c.front,
        path: c.path,
        line: c.line,
        status,
        ...(s ? { due: s.due, interval: s.interval, ease: s.ease, lapses: s.lapses } : {}),
        shared: (count.get(c.key) ?? 0) > 1,
      };
    })
    .sort((a, b) => order[a.status] - order[b.status] || (a.due ?? '').localeCompare(b.due ?? '') || a.path.localeCompare(b.path) || a.line - b.line);
}

/** How many cards in `scope` are due now or new (up to the daily limit). */
export function dueCount(cards: DeckCard[], schedule: Schedule, today: string, newLimit: number, scope: Scope): number {
  const q = deckQueue(cards, schedule, today, newLimit, scope);
  return q.due.length + q.fresh.length;
}
