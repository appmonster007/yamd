import * as vscode from 'vscode';
import { writeSnapshot } from '../../core/query/snapshot';
import { widgetSnippet } from '../../core/widgets/templates';
import { runBlockQuery } from './queryWidget';
import { linesOf, widgetsOf } from '../widgets/widgets';
import { exists, slugFor } from '../shared/files';

/** The project's `.yamd/queries/` folder: next to the active note's workspace folder, else the first one. */
export function queriesFolder(): vscode.Uri | undefined {
  const active = vscode.window.activeTextEditor?.document.uri;
  const folder = (active && vscode.workspace.getWorkspaceFolder(active)) ?? vscode.workspace.workspaceFolders?.[0];
  if (!folder) {
    void vscode.window.showInformationMessage('YAMD: Open a folder first.');
    return undefined;
  }
  return vscode.Uri.joinPath(folder.uri, '.yamd', 'queries');
}

/** `YAMD: Run Query`: writes a Markdown snapshot of a query block's result under the block. */
export function registerQueryCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('yamd.newQuery', async () => {
      const name = await vscode.window.showInputBox({ prompt: 'Query name', validateInput: (v) => (v.trim() ? undefined : 'Give the query a name.') });
      if (!name) return;
      const folder = queriesFolder();
      if (!folder) return;
      await vscode.workspace.fs.createDirectory(folder);
      const slug = slugFor(name);
      let uri = vscode.Uri.joinPath(folder, `${slug}.md`);
      for (let n = 2; await exists(uri); n++) uri = vscode.Uri.joinPath(folder, `${slug}-${n}.md`);
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(`# ${name}\n\n`));
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc);
      const end = new vscode.Position(doc.lineCount - 1, 0);
      await editor.insertSnippet(new vscode.SnippetString(widgetSnippet('sql', { id: slug, today: '' })), end);
      void vscode.window.setStatusBarMessage(`YAMD: Created "${slug}.md". Fill in source= and the SELECT, then run it with "YAMD: Run Query".`, 5000);
    }),

    vscode.commands.registerCommand('yamd.runQuery', async (uriArg?: unknown, lineArg?: unknown) => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'markdown') {
        void vscode.window.showInformationMessage('YAMD: Open a Markdown note with a query block first.');
        return;
      }
      if (!vscode.workspace.isTrusted) {
        void vscode.window.showWarningMessage('YAMD: Trust this workspace to write query results into the note.');
        return;
      }
      const doc = editor.document;
      const queries = widgetsOf(doc).filter((w) => w.type === 'sql' && w.closed);
      if (!queries.length) {
        void vscode.window.showInformationMessage('YAMD: This note has no query blocks.');
        return;
      }
      const at = editor.selection.active.line;
      let block = uriArg instanceof vscode.Uri && typeof lineArg === 'number' ? queries.find((w) => w.startLine === lineArg) : queries.find((w) => w.startLine <= at && at <= w.endLine);
      if (!block) {
        const pick = await vscode.window.showQuickPick(queries.map((w) => ({ label: w.label, description: w.attrs['source'], w })), { placeHolder: 'Run which query?' });
        block = pick?.w;
      }
      if (!block) return;
      if (block.id === undefined) {
        void vscode.window.showWarningMessage('YAMD: Name this query first ("YAMD: Name Block") so its snapshot has a stable marker.');
        return;
      }
      const outcome = await runBlockQuery(doc, block);
      if (!outcome.ok) {
        void vscode.window.showErrorMessage(`YAMD ${outcome.problem.code}: ${outcome.problem.message}`);
        return;
      }
      const before = linesOf(doc);
      const after = writeSnapshot(before, block.id, block.endLine, outcome.result, new Date());
      // Replace the whole region only: find the changed span.
      let a = 0;
      while (a < before.length && a < after.length && before[a] === after[a]) a++;
      let b = 0;
      while (b < before.length - a && b < after.length - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++;
      const edit = new vscode.WorkspaceEdit();
      const range = new vscode.Range(a, 0, before.length - b, 0);
      edit.replace(doc.uri, range, after.slice(a, after.length - b).map((l) => `${l}\n`).join(''));
      await vscode.workspace.applyEdit(edit);
      void vscode.window.setStatusBarMessage(`YAMD: ${outcome.result.total} row${outcome.result.total === 1 ? '' : 's'} written for "${block.id}".`, 4000);
    }),
  );
}
