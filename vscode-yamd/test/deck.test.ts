import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Card, Schedule } from '../src/core/study/cards';
import { browseRows, cardKey, deckQueue, inScope, mergeSchedules, scopeLabel, splitKey, toDeck } from '../src/core/study/deck';

const card = (id: string, path: string, extra: Partial<Card> = {}): Card => ({ id, kind: 'qa', front: `Q ${id}`, back: 'A', line: 0, path, ...extra });
const state = (due: string) => ({ due, interval: 3, ease: 2.5, reps: 2, lapses: 0, last: '2026-11-01' });
const rootOf = (p: string) => (p.startsWith('/a/') ? '/a' : p.startsWith('/b/') ? '/b' : '');

describe('flashcard deck', () => {
  test('keys keep two projects apart and split back', () => {
    const deck = toDeck([card('x', '/a/n.md'), card('x', '/b/n.md')], rootOf);
    assert.deepEqual(deck.map((c) => c.key), [cardKey('/a', 'x'), cardKey('/b', 'x')]);
    assert.deepEqual(splitKey(deck[0]!.key), { root: '/a', id: 'x' });
    assert.deepEqual(splitKey('/a/with#hash#x'), { root: '/a/with#hash', id: 'x' });
  });

  test('each card reads its own project schedule, falling back to another project', () => {
    const deck = toDeck([card('x', '/a/n.md'), card('x', '/b/n.md'), card('y', '/b/m.md')], rootOf);
    const merged = mergeSchedules(deck, new Map<string, Schedule>([
      ['/a', { version: 1 as const, cards: { x: state('2026-11-10'), y: state('2026-11-20') } }],
      ['/b', { version: 1 as const, cards: { x: state('2026-12-01') } }],
    ]));
    assert.equal(merged.cards[cardKey('/a', 'x')]?.due, '2026-11-10');
    assert.equal(merged.cards[cardKey('/b', 'x')]?.due, '2026-12-01');
    // y was saved in /a by an older YAMD; it is kept until graded again.
    assert.equal(merged.cards[cardKey('/b', 'y')]?.due, '2026-11-20');
  });

  test('scopes', () => {
    const c = card('x', '/a/sub/n.md', { course: 'CS101', tags: ['exam'] });
    assert.ok(inScope(c, { kind: 'all' }));
    assert.ok(inScope(c, { kind: 'note', path: '/a/sub/n.md' }));
    assert.ok(inScope(c, { kind: 'folder', path: '/a' }));
    assert.ok(!inScope(c, { kind: 'folder', path: '/a/su' }));
    assert.ok(inScope(c, { kind: 'course', course: 'CS101' }));
    assert.ok(inScope(c, { kind: 'tag', tag: 'exam' }));
    assert.ok(!inScope(c, { kind: 'tag', tag: 'other' }));
    assert.equal(scopeLabel({ kind: 'tag', tag: 'exam' }), '#exam');
  });

  test('the queue and browse rows use the scope and the keys', () => {
    const deck = toDeck([card('x', '/a/n.md'), card('y', '/a/n.md'), card('z', '/a/m.md')], rootOf);
    const schedule = { version: 1 as const, cards: { [cardKey('/a', 'x')]: state('2026-11-01'), [cardKey('/a', 'y')]: state('2026-12-01') } };
    const q = deckQueue(deck, schedule, '2026-11-05', 20, { kind: 'note', path: '/a/n.md' });
    assert.deepEqual([q.due.map((c) => c.key), q.fresh.length, q.later], [[cardKey('/a', 'x')], 0, 1]);
    const rows = browseRows(deck, schedule, '2026-11-05', { kind: 'all' });
    assert.deepEqual(rows.map((r) => [r.status, r.key.slice(-1)]), [['due', 'x'], ['new', 'z'], ['later', 'y']]);
  });

  test('two cards with the same question in one project are marked as sharing a schedule', () => {
    const deck = toDeck([card('x', '/a/n.md'), card('x', '/a/m.md'), card('x', '/b/n.md')], rootOf);
    assert.deepEqual(browseRows(deck, { version: 1, cards: {} }, '2026-11-05', { kind: 'all' }).map((r) => r.shared), [true, true, false]);
  });
});
