import * as vscode from 'vscode';
import type { Schedule } from '../core/study/cards';
import { parseSchedule, pruneSchedule, review, stringifySchedule } from '../core/study/cards';
import type { Grade } from '../core/study/cards';
import type { DeckCard } from '../core/study/deck';
import { mergeSchedules, splitKey, toDeck } from '../core/study/deck';
import type { StudyIndex } from './studyIndex';
import { collectCards, readData, todayIso, writeData } from './workspace';

const FILE = 'srs.json';

/** The workspace folder a note belongs to, as a path (`''` for a note outside every folder). */
export function rootOf(path: string): string {
  return vscode.workspace.getWorkspaceFolder(vscode.Uri.file(path))?.uri.fsPath ?? '';
}

async function readSchedule(root: string): Promise<Schedule> {
  return root ? parseSchedule(await readData(FILE, vscode.Uri.file(root))) : { version: 1, cards: {} };
}

export interface Deck {
  cards: DeckCard[];
  /** Every project's schedule in one, keyed by `DeckCard.key`. */
  schedule: Schedule;
}

/** Every card in the workspace, each with the schedule from its own project's `.yamd/srs.json`. */
export async function loadDeck(index: StudyIndex): Promise<Deck> {
  await index.whenReady();
  const cards = toDeck(collectCards(index), rootOf);
  const roots = new Set([...cards.map((c) => c.root), ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)]);
  roots.delete('');
  const byRoot = new Map(await Promise.all([...roots].map(async (r) => [r, await readSchedule(r)] as const)));
  return { cards, schedule: mergeSchedules(cards, byRoot) };
}

let saving: Promise<unknown> = Promise.resolve();

/**
 * Grades a card and saves its new state in its project's file. The file is read again first, so
 * a schedule changed elsewhere (another window, a pull) is kept. Writes run one at a time.
 */
export function gradeCard(deck: Deck, key: string, grade: Grade): void {
  const state = review(deck.schedule.cards[key], grade, todayIso());
  deck.schedule.cards[key] = state;
  const { root, id } = splitKey(key);
  if (!root) return;
  saving = saving.then(async () => {
    const current = await readSchedule(root);
    current.cards[id] = state;
    await writeData(FILE, stringifySchedule(current), vscode.Uri.file(root));
  });
}

/** Forgets the schedules of deleted cards, in every project. Returns how many were removed. */
export async function pruneDeck(index: StudyIndex): Promise<number> {
  const { cards } = await loadDeck(index);
  let removed = 0;
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const root = folder.uri.fsPath;
    const schedule = await readSchedule(root);
    const live = new Set(cards.filter((c) => c.root === root).map((c) => c.id));
    const kept = pruneSchedule(schedule, live);
    const n = Object.keys(schedule.cards).length - Object.keys(kept.cards).length;
    if (n > 0) {
      removed += n;
      await writeData(FILE, stringifySchedule(kept), folder.uri);
    }
  }
  return removed;
}
