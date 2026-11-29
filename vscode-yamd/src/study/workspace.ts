import * as vscode from 'vscode';
import type { Card } from '../core/study/cards';
import { extractCardsMd } from '../core/study/calloutCards';
import type { StudyIndex } from './studyIndex';

const enc = new TextEncoder();
const dec = new TextDecoder();

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function workspaceRoot(): vscode.Uri | undefined {
  const active = vscode.window.activeTextEditor?.document.uri;
  return (active && vscode.workspace.getWorkspaceFolder(active)?.uri) ?? vscode.workspace.workspaceFolders?.[0]?.uri;
}

/**
 * Study data lives in `.yamd/` at the root of a workspace folder, so it can be committed and
 * shared. `root` picks the folder; by default it is the active note's folder.
 */
export async function readData(name: string, root = workspaceRoot()): Promise<string | undefined> {
  if (!root) return undefined;
  try {
    return dec.decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, '.yamd', name)));
  } catch {
    return undefined;
  }
}

export async function writeData(name: string, text: string, root = workspaceRoot()): Promise<void> {
  if (!root) return;
  const dir = vscode.Uri.joinPath(root, '.yamd');
  await vscode.workspace.fs.createDirectory(dir);
  await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(dir, name), enc.encode(text));
}

export async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

export function requireFolder(): vscode.Uri | undefined {
  const root = workspaceRoot();
  if (!root) void vscode.window.showInformationMessage('YAMD: Open a folder first.');
  return root;
}

const CARD_HINT = /\[!card\]/i;

/** Every card in the workspace's notes, with its note's tags. Only notes that mention cards are scanned. */
export function collectCards(index: StudyIndex): Card[] {
  const cards: Card[] = [];
  const tags = new Map(index.store.summaries().map((s) => [s.path, s.tags]));
  for (const path of index.store.paths().sort()) {
    const text = index.store.read(path);
    if (!text || !CARD_HINT.test(text)) continue;
    const noteTags = tags.get(path) ?? [];
    cards.push(...extractCardsMd(text, path).map((c) => (noteTags.length ? { ...c, tags: noteTags } : c)));
  }
  return cards;
}

export async function openAt(path: string, line = 0): Promise<void> {
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(path));
  const editor = await vscode.window.showTextDocument(doc);
  const pos = new vscode.Position(Math.min(line, doc.lineCount - 1), 0);
  editor.selection = new vscode.Selection(pos, pos);
  editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
}
