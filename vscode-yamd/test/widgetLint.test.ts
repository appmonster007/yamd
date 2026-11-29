import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scanWidgets } from '../src/core/widgets/fences';
import { lintWidgets, setIdChange, suggestId } from '../src/core/widgets/widgetLint';
import { readFileSync } from 'node:fs';
import { SNIPPET_TODAY, WIDGET_TEMPLATES, WIDGET_TYPES, widgetSnippet } from '../src/core/widgets/templates';

const lines = (s: string) => s.split('\n');
const codes = (s: string) => lintWidgets(lines(s)).map((p) => p.code);

describe('lintWidgets', () => {
  test('flags duplicate ids, missing ids and bad characters', () => {
    assert.deepEqual(codes('```kanban a\n```\n\n```kanban a\n```'), ['W001']);
    assert.deepEqual(codes('```kanban\n```'), ['W002']);
    assert.deepEqual(codes('```kanban id=Bad_Id\n```'), ['W003']);
  });

  test('flags an unclosed widget', () => {
    assert.ok(codes('```kanban a\n- [ ] x').includes('W004'));
  });

  test('flags a query block with no source, and bad views', () => {
    assert.deepEqual(codes('```sql\n-- id="q"\nSELECT 1;\n```'), ['W005']);
    assert.deepEqual(codes('```sql\n-- id="q" source="a.csv" view="pie"\nSELECT 1;\n```'), ['W006']);
    assert.deepEqual(codes('```sql\n-- id="q" source="a.csv" view="board"\nSELECT 1;\n```'), ['W007']);
    assert.deepEqual(codes('```sql\n-- id="q" source="a.csv" view="chart" x="a" y="b"\nSELECT 1;\n```'), []);
  });

  test('a clean note has no problems', () => {
    assert.deepEqual(codes('# Title\n\n```kanban sprint\n```\n\n```js\nx\n```'), []);
  });
});

describe('naming', () => {
  test('suggests the next free id', () => {
    assert.equal(suggestId('kanban', ['kanban-1', 'x']), 'kanban-2');
  });

  test('adds an id to an unnamed fence and replaces an existing one', () => {
    const src = lines('```kanban\n```\n\n```kanban old\n```\n\n```kanban id=a view=x\n```');
    const [w1, w2, w3] = scanWidgets(src);
    assert.equal(setIdChange(src, w1!, 'new').text, '```kanban id=new');
    assert.equal(setIdChange(src, w2!, 'new').text, '```kanban id=new');
    assert.equal(setIdChange(src, w3!, 'new').text, '```kanban id=new view=x');
  });

  test('names a query block through its header comment', () => {
    const src = lines('```sql\n-- id="a" source="x.csv"\nSELECT 1;\n```');
    assert.equal(setIdChange(src, scanWidgets(src)[0]!, 'b').text, '-- id="b" source="x.csv"');
  });

  test('templates carry the id and real dates', () => {
    assert.match(widgetSnippet('kanban', { id: suggestId('kanban', ['kanban-1']), today: '2026-11-29' }), /^```kanban \$\{1:kanban-2\}/);
    assert.match(widgetSnippet('sql', { id: 'sql-1', today: '2026-11-29' }), /id="\$\{1:sql-1\}"/);
    assert.match(widgetSnippet('calendar', { today: '2026-11-29' }), /\{due=\$\{3:2026-11-29\}\}/);
    assert.match(widgetSnippet('timeline', { today: '2026-11-29' }), /\{start=\$\{4:2026-11-29\} due=\$\{5:2026-12-13\}\}/);
  });

  test('every inserted calendar and timeline passes the date checks', () => {
    for (const type of ['calendar', 'timeline'] as const) {
      const text = widgetSnippet(type, { today: '2026-11-29' }).replace(/\$\{\d+:([^}]*)\}/g, '$1');
      assert.deepEqual(lintWidgets(text.split('\n')).filter((p) => p.code === 'W008'), [], type);
    }
  });

  test('the snippets file matches the template table', () => {
    const snippets = JSON.parse(readFileSync(new URL('../snippets/yamd.code-snippets', import.meta.url), 'utf8')) as Record<string, { prefix: string | string[]; description: string; body: string[] }>;
    for (const type of WIDGET_TYPES) {
      const entry = Object.values(snippets).find((s) => [s.prefix].flat().includes(type));
      assert.ok(entry, `no snippet for ${type}`);
      assert.equal(entry.description, WIDGET_TEMPLATES[type].description);
      assert.deepEqual(entry.body, [...widgetSnippet(type, { today: SNIPPET_TODAY }).split('\n'), '$0'], type);
    }
  });
});

describe('dates in calendars and timelines (W008)', () => {
  const w008 = (src: string) => lintWidgets(lines(src)).filter((p) => p.code === 'W008');

  test('a calendar event with no due date', () => {
    assert.equal(w008('```calendar c\n- [ ] Talk\n  notes {due=nope}\n```').length, 1);
  });

  test('a date that is not a date', () => {
    assert.match(w008('```calendar c\n- [ ] Talk {due=2026-13-01}\n```')[0]?.message ?? '', /not a date/);
    assert.match(w008('```kanban k\n## A\n- [ ] Card {due=tomorrow owner=ada} #x\n```')[0]?.message ?? '', /not a date/);
  });

  test('end= on a timeline, with a fix to due=', () => {
    const [p] = w008('```timeline t\n- [ ] Build {start=2026-01-01 end=2026-02-01}\n```');
    assert.deepEqual(p?.fix, { from: 'end=', to: 'due=', title: 'Change end= to due=' });
  });

  test('a timeline item with no start date', () => {
    assert.match(w008('```timeline t\n## Lane\n- [ ] Build {due=2026-02-01}\n```')[0]?.message ?? '', /no start=/);
  });

  test('well-dated items and kanban cards without dates are fine', () => {
    assert.deepEqual(w008('```timeline t\n- [ ] A {start=2026-01-01 due=2026-02-01}\n```\n\n```kanban k\n## A\n- [ ] Card\n```'), []);
  });
});
