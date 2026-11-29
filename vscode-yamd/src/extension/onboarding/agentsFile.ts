import * as vscode from 'vscode';
import { mergeAgentsFile, capabilitiesSummary } from '../../core/onboarding/agentCapabilities';
import { exists } from '../shared/files';

function agentsUri(folder: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(folder, 'AGENTS.md');
}

async function writeAgentsFile(folder: vscode.Uri): Promise<void> {
  const uri = agentsUri(folder);
  let current: string | undefined;
  if (await exists(uri)) current = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(mergeAgentsFile(current)));
}

/** `YAMD: Update AGENTS.md for AI Assistants`, and a one-time offer to create it in a fresh workspace. */
export function registerAgentsFile(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('yamd.updateAgentsFile', async () => {
      const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
      if (!folder) {
        void vscode.window.showInformationMessage('YAMD: Open a folder first.');
        return;
      }
      await writeAgentsFile(folder);
      const doc = await vscode.workspace.openTextDocument(agentsUri(folder));
      await vscode.window.showTextDocument(doc);
    }),

    vscode.lm.registerTool('yamd_list_features', {
      invoke: () => new vscode.LanguageModelToolResult([new vscode.LanguageModelTextPart(capabilitiesSummary())]),
    }),
  );

  const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
  if (!folder || !vscode.workspace.isTrusted || !vscode.workspace.getConfiguration('yamd.agentsFile').get<boolean>('enabled', true)) return;
  if (context.workspaceState.get<boolean>('yamd.agentsFile.offered')) return;
  void context.workspaceState.update('yamd.agentsFile.offered', true);
  void exists(agentsUri(folder)).then((has) => {
    if (has) return;
    void vscode.window.showInformationMessage('YAMD can add an AGENTS.md describing its features for AI coding assistants.', 'Create AGENTS.md').then((choice) => {
      if (choice) void writeAgentsFile(folder);
    });
  });
}
