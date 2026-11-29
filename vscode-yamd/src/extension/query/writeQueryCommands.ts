import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import * as vscode from 'vscode';
import { loadForWrite, parseWriteHeader, serializeCsv, serializeJson, staleProblem, writeQueryProblem, applyWrite } from '../../core/query/writeEngine';
import { sourceKind } from '../../core/query/engine';
import { sqlHeader } from '../../core/widgets/fences';
import { exists, slugFor } from '../shared/files';
import { engine } from './sqlEngine';
import { queriesFolder } from './queryCommands';

const output = vscode.window.createOutputChannel('YAMD Databases');

/** Resolved source paths confirmed for writing this session (cleared on reload). */
const confirmedFiles = new Set<string>();
/** The modification time (ms) a source had the last time it was read, for the staleness check. */
const lastReadMtime = new Map<string, number>();

const WRITE_SNIPPET = '-- source="${1:data.csv}"\n${2:UPDATE ${3:table} SET ${4:column} = ${5:value} WHERE ${6:condition};}\n';

/**
 * Whether `file`'s real path (after following symlinks) is inside a workspace folder's real path. A
 * trusted workspace still refuses a write outside it, and a symlink can't be used to escape it either.
 */
async function inWorkspace(file: string): Promise<boolean> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) return false;
  let real: string;
  try {
    real = await realpath(file);
  } catch {
    return false;
  }
  for (const f of folders) {
    try {
      const folderReal = await realpath(f.uri.fsPath);
      if (!path.relative(folderReal, real).startsWith('..')) return true;
    } catch {
      /* try the next folder */
    }
  }
  return false;
}

async function confirmWrite(file: string): Promise<boolean> {
  if (confirmedFiles.has(file)) return true;
  const choice = await vscode.window.showWarningMessage(`Allow YAMD to modify "${path.basename(file)}"?`, { modal: true }, 'Allow');
  if (choice !== 'Allow') return false;
  confirmedFiles.add(file);
  return true;
}

/** Runs one write-query file end to end: confirm, check staleness, apply, write back, log. */
async function runWriteQueryFile(uri: vscode.Uri): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage('YAMD: Writes are disabled until this workspace is trusted.');
    return;
  }
  let text: string;
  try {
    text = await readFile(uri.fsPath, 'utf8');
  } catch (err) {
    void vscode.window.showErrorMessage(`YAMD: Cannot read ${path.basename(uri.fsPath)}: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }
  const parsed = parseWriteHeader(text);
  if ('problem' in parsed) {
    void vscode.window.showErrorMessage(`YAMD: ${parsed.problem.message}`);
    return;
  }
  const sourceFile = path.resolve(path.dirname(uri.fsPath), parsed.header.source);
  if (!(await inWorkspace(sourceFile))) {
    void vscode.window.showErrorMessage('YAMD: That source is outside the workspace; the write was refused.');
    return;
  }
  const kind = sourceKind(sourceFile);
  if (!kind) {
    void vscode.window.showErrorMessage(`YAMD: Unsupported source "${path.basename(sourceFile)}". Use .csv, .json or a SQLite file.`);
    return;
  }
  if (!(await confirmWrite(sourceFile))) return;

  let sourceStat: { mtimeMs: number };
  let bytes: Buffer;
  try {
    sourceStat = await stat(sourceFile);
    bytes = await readFile(sourceFile);
  } catch (err) {
    void vscode.window.showErrorMessage(`YAMD: Cannot read ${path.basename(sourceFile)}: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }
  const stale = staleProblem(sourceFile, lastReadMtime.get(sourceFile), sourceStat.mtimeMs);
  if (stale) {
    void vscode.window.showErrorMessage(`YAMD: ${stale.message}`);
    return;
  }

  const SQL = await engine();
  const db = loadForWrite(SQL, kind, sourceFile, new Uint8Array(bytes));
  try {
    const problem = writeQueryProblem(db, parsed.body);
    if (problem) {
      void vscode.window.showErrorMessage(`YAMD: ${problem.message}`);
      return;
    }
    const applied = applyWrite(db, parsed.body);
    if ('problem' in applied) {
      void vscode.window.showErrorMessage(`YAMD: ${applied.problem.message}`);
      return;
    }
    if (kind === 'sqlite') {
      const tmp = `${sourceFile}.yamd-${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(tmp, db.export());
      await rename(tmp, sourceFile);
    } else {
      const out = kind === 'csv' ? serializeCsv(db, sourceFile) : serializeJson(db, sourceFile, bytes.toString('utf8'));
      await writeFile(sourceFile, out, 'utf8');
    }
    const newStat = await stat(sourceFile);
    lastReadMtime.set(sourceFile, newStat.mtimeMs);
    output.appendLine(`${new Date().toISOString()} ${sourceFile}: ${applied.changes} row(s) changed`);
    void vscode.window.setStatusBarMessage(`YAMD: ${applied.changes} row(s) changed in "${path.basename(sourceFile)}".`, 4000);
  } finally {
    db.close();
  }
}

/** A single "Run Write Query" lens above a `.sql` file's `-- source="..."` header line. Nothing here reads or runs anything; it only shows the lens when that header is present. */
class WriteQueryLensProvider implements vscode.CodeLensProvider {
  provideCodeLenses(doc: vscode.TextDocument): vscode.CodeLens[] {
    const header = sqlHeader(doc.lineAt(0).text);
    if (header === undefined || !/\bsource=/.test(header)) return [];
    const range = new vscode.Range(0, 0, 0, 0);
    return [new vscode.CodeLens(range, { title: '$(play) Run Write Query', command: 'yamd.runWriteQuery', arguments: [doc.uri] })];
  }
}

/** `YAMD: New Write Query` and `YAMD: Run Write Query`. Neither ever runs a write-query file's SQL except through the run command, invoked explicitly. */
export function registerWriteQueryCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    output,
    vscode.languages.registerCodeLensProvider({ language: 'sql' }, new WriteQueryLensProvider()),

    vscode.commands.registerCommand('yamd.newWriteQuery', async () => {
      const name = await vscode.window.showInputBox({ prompt: 'Write query name', validateInput: (v) => (v.trim() ? undefined : 'Give the write query a name.') });
      if (!name) return;
      const folder = queriesFolder();
      if (!folder) return;
      await vscode.workspace.fs.createDirectory(folder);
      const slug = slugFor(name);
      let uri = vscode.Uri.joinPath(folder, `${slug}.sql`);
      for (let n = 2; await exists(uri); n++) uri = vscode.Uri.joinPath(folder, `${slug}-${n}.sql`);
      await vscode.workspace.fs.writeFile(uri, new Uint8Array());
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc);
      await editor.insertSnippet(new vscode.SnippetString(WRITE_SNIPPET), new vscode.Position(0, 0));
      void vscode.window.setStatusBarMessage(`YAMD: Created "${path.basename(uri.fsPath)}". It never runs on its own — use "YAMD: Run Write Query" when you're ready.`, 6000);
    }),

    vscode.commands.registerCommand('yamd.runWriteQuery', async (clicked?: unknown) => {
      if (clicked instanceof vscode.Uri) return runWriteQueryFile(clicked);
      const active = vscode.window.activeTextEditor?.document;
      if (active?.uri.scheme === 'file' && active.uri.fsPath.endsWith('.sql')) return runWriteQueryFile(active.uri);
      if (!vscode.workspace.workspaceFolders?.length) {
        void vscode.window.showInformationMessage('YAMD: Open a folder first.');
        return;
      }
      const found = await vscode.workspace.findFiles('**/*.sql', '**/node_modules/**');
      if (!found.length) {
        void vscode.window.showInformationMessage('YAMD: No write-query (.sql) files found. Create one with "YAMD: New Write Query".');
        return;
      }
      const inQueries = (u: vscode.Uri) => u.fsPath.split(path.sep).includes('queries') && u.fsPath.includes(`${path.sep}.yamd${path.sep}`);
      const sorted = [...found].sort((a, b) => Number(inQueries(b)) - Number(inQueries(a)));
      const pick = await vscode.window.showQuickPick(
        sorted.map((u) => ({ label: path.basename(u.fsPath), description: vscode.workspace.asRelativePath(u), u })),
        { placeHolder: 'Run which write query?' },
      );
      if (pick) await runWriteQueryFile(pick.u);
    }),
  );
}
