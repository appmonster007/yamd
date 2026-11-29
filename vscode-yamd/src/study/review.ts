import * as path from 'node:path';
import * as vscode from 'vscode';
import type { Grade } from '../core/study/cards';
import { previewIntervals } from '../core/study/cards';
import { cardSideHtml } from '../core/study/cardHtml';
import type { DeckCard, Scope } from '../core/study/deck';
import { browseRows, deckQueue, dueCount, inScope, scopeLabel } from '../core/study/deck';
import { nonce } from '../extension/shared/webviewShell';
import { highlight, renderMath } from '../extension/shared/richLoader';
import type { Deck } from './deckStore';
import { gradeCard, loadDeck } from './deckStore';
import type { StudyIndex } from './studyIndex';
import { openAt, requireFolder, todayIso } from './workspace';

export type Mode = 'review' | 'browse';

const noteName = (p: string) => path.basename(p).replace(/\.md$/i, '');
const relName = (p: string) => vscode.workspace.asRelativePath(p, false).replace(/\.md$/i, '');
const newLimit = () => vscode.workspace.getConfiguration('yamd.study').get<number>('newCardsPerDay', 20);

/** Reads a command argument: a course name (from older links and the sidebar) or a scope. */
export function scopeFromArg(arg: unknown): Scope | undefined {
  if (typeof arg === 'string' && arg) return { kind: 'course', course: arg };
  if (arg instanceof vscode.Uri) return { kind: 'note', path: arg.fsPath };
  if (arg && typeof arg === 'object' && 'kind' in arg) return arg as Scope;
  return undefined;
}

/** Asks which cards to work on. The open note and its folder come first when they have cards. */
export async function pickScope(deck: Deck, placeHolder = 'Which cards?'): Promise<Scope | undefined> {
  const today = todayIso();
  const limit = newLimit();
  const describe = (scope: Scope) => {
    const total = deck.cards.filter((c) => inScope(c, scope)).length;
    return { total, description: `${dueCount(deck.cards, deck.schedule, today, limit, scope)} to study · ${total} cards` };
  };
  type Item = vscode.QuickPickItem & { scope?: Scope };
  const items: Item[] = [];
  const add = (label: string, scope: Scope) => {
    const d = describe(scope);
    if (d.total) items.push({ label, description: d.description, scope });
  };
  const active = vscode.window.activeTextEditor?.document;
  if (active?.languageId === 'markdown' && active.uri.scheme === 'file') {
    add(`$(file) This note: ${noteName(active.uri.fsPath)}`, { kind: 'note', path: active.uri.fsPath });
    add(`$(folder) This folder: ${relName(path.dirname(active.uri.fsPath)) || '.'}/`, { kind: 'folder', path: path.dirname(active.uri.fsPath) });
  }
  add('$(library) All notes', { kind: 'all' });
  const courses = [...new Set(deck.cards.map((c) => c.course).filter((c): c is string => !!c))].sort();
  const tags = [...new Set(deck.cards.flatMap((c) => c.tags ?? []))].sort();
  if (courses.length) items.push({ label: 'Courses', kind: vscode.QuickPickItemKind.Separator });
  for (const course of courses) add(`$(mortar-board) ${course}`, { kind: 'course', course });
  if (tags.length) items.push({ label: 'Tags', kind: vscode.QuickPickItemKind.Separator });
  for (const tag of tags) add(`$(tag) #${tag}`, { kind: 'tag', tag });
  if (!items.some((i) => i.scope)) {
    void vscode.window.showInformationMessage('YAMD: No cards found. Add a card callout, "> [!card] Question" with the answer on the next lines, to a note.');
    return undefined;
  }
  return (await vscode.window.showQuickPick(items, { placeHolder }))?.scope;
}

/** The flashcard view: review today's cards in a scope, or browse every card and its schedule. */
export class ReviewPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private deck: Deck = { cards: [], schedule: { version: 1, cards: {} } };
  private scope: Scope = { kind: 'all' };
  private mode: Mode = 'review';
  private readonly sub: vscode.Disposable;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly index: StudyIndex,
  ) {
    // Browse follows edits to the notes; a review session keeps its queue until it is restarted.
    this.sub = index.onDidChange(() => {
      if (!this.panel || this.mode !== 'browse') return;
      clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => void this.reload(), 600);
    });
  }

  /** Opens the view. With no scope, asks for one. */
  async show(scope?: Scope, mode: Mode = 'review'): Promise<void> {
    if (!requireFolder()) return;
    this.deck = await loadDeck(this.index);
    const chosen = scope ?? (await pickScope(this.deck, mode === 'browse' ? 'Browse which cards?' : 'Review which cards?'));
    if (!chosen) return;
    this.scope = chosen;
    this.mode = mode;
    if (this.panel) {
      this.panel.reveal();
      this.post();
      return;
    }
    this.panel = vscode.window.createWebviewPanel('yamd.review', 'Flashcards', vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist'), vscode.Uri.joinPath(this.extensionUri, 'media')],
    });
    this.panel.onDidDispose(() => (this.panel = undefined));
    this.panel.webview.onDidReceiveMessage((m: { type: string; key?: string; grade?: Grade; path?: string; line?: number; mode?: Mode }) => {
      if (m.type === 'ready') this.post();
      else if (m.type === 'grade' && m.key && m.grade) gradeCard(this.deck, m.key, m.grade);
      else if (m.type === 'open' && m.path) void openAt(m.path, m.line);
      else if (m.type === 'mode' && m.mode) void this.switchMode(m.mode);
      else if (m.type === 'scope') void this.changeScope();
    });
    this.panel.webview.html = this.html(this.panel.webview);
  }

  private async switchMode(mode: Mode) {
    this.mode = mode;
    await this.reload();
  }

  private async changeScope() {
    const scope = await pickScope(this.deck);
    if (!scope) return;
    this.scope = scope;
    await this.reload();
  }

  private async reload() {
    this.deck = await loadDeck(this.index);
    this.post();
  }

  private post() {
    if (!this.panel) return;
    const today = todayIso();
    const html = (src: string) => cardSideHtml(src, { highlight, renderMath });
    const q = deckQueue(this.deck.cards, this.deck.schedule, today, newLimit(), this.scope);
    const base = {
      scope: scopeLabel(this.scope, relName),
      mode: this.mode,
      counts: { due: q.due.length, fresh: q.fresh.length, later: q.later },
    };
    if (this.mode === 'review') {
      const items = [...q.due, ...q.fresh].map((c: DeckCard) => ({
        key: c.key,
        front: html(c.front),
        back: html(c.back),
        intervals: previewIntervals(this.deck.schedule.cards[c.key], today),
        path: c.path,
        line: c.line,
        title: noteName(c.path),
      }));
      void this.panel.webview.postMessage({ type: 'review', ...base, items });
    } else {
      const rows = browseRows(this.deck.cards, this.deck.schedule, today, this.scope).map((r) => ({ ...r, front: html(r.front), title: noteName(r.path) }));
      void this.panel.webview.postMessage({ type: 'browse', ...base, rows });
    }
  }

  private html(webview: vscode.Webview): string {
    const n = nonce();
    const uri = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, ...p));
    const csp = `default-src 'none'; img-src ${webview.cspSource} https: data:; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'nonce-${n}'`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${uri('dist', 'katex', 'katex.min.css')}"><link rel="stylesheet" href="${uri('media', 'preview.css')}"><link rel="stylesheet" href="${uri('media', 'review.css')}"></head>
<body><main id="root"></main><script nonce="${n}" src="${uri('dist', 'review.js')}"></script></body></html>`;
  }

  dispose() {
    clearTimeout(this.refreshTimer);
    this.sub.dispose();
    this.panel?.dispose();
  }
}
