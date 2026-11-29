import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, test } from 'node:test';
import { agentsSection, capabilitiesSummary, mergeAgentsFile } from '../src/core/onboarding/agentCapabilities';

const pkg = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')) as { contributes: { commands: { command: string }[] } };
const commands = new Set(pkg.contributes.commands.map((c) => c.command));

describe('agent capabilities summary', () => {
  test('names real commands', () => {
    for (const id of ['yamd.newQuery', 'yamd.runQuery', 'yamd.newWriteQuery', 'yamd.runWriteQuery', 'yamd.insertWidget', 'yamd.build', 'yamd.reviewCards']) {
      assert.ok(commands.has(id), `${id} is not a real command`);
      assert.ok(capabilitiesSummary().includes(id), `summary doesn't mention ${id}`);
    }
  });
});

describe('mergeAgentsFile', () => {
  test('creates a new file with the section when none exists', () => {
    const text = mergeAgentsFile(undefined);
    assert.ok(text.includes('## YAMD'));
    assert.ok(text.includes(agentsSection()));
  });

  test('appends the section, keeping existing content, when the file has no section yet', () => {
    const text = mergeAgentsFile('# My project\n\nSome existing notes.\n');
    assert.ok(text.startsWith('# My project\n\nSome existing notes.\n'));
    assert.ok(text.includes(agentsSection()));
  });

  test('replaces only the section in place, keeping surrounding content, on update', () => {
    const before = `# My project\n\nIntro.\n\n${agentsSection()}\n\nOutro.\n`;
    const after = mergeAgentsFile(before);
    assert.ok(after.includes('Intro.'));
    assert.ok(after.includes('Outro.'));
    assert.equal(after.match(/yamd:agents-start/g)?.length, 1);
  });
});
