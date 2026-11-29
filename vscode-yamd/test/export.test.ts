import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parse, render } from '../src/core/markdown';
import { finalizeHtml, prepareExport, renderCards, renderWidgets } from '../src/core/export/prepare';
import { buildNote } from '../src/core/build/build';
import { documentHtml, slidesHtml } from '../src/core/export/page';

const L = (s: string) => s.split('\n');
const note = `---\ntitle: Paper\n---\n# Paper\n\n> [!theorem] Pythagoras ^thm-pyth\n> a^2 + b^2 = c^2.\n\n> [!note] Heads up\n> Careful.\n\n> [!card] Q?\n> A.\n\n![Diagram](a.png)\n\n^fig-arch\n\nSee [@fig-arch] and [@thm-pyth].\n\n<!-- yamd:pagebreak -->\n\n<!-- yamd:attrs class=wide width=50% -->\n## Second\n\n\`\`\`kanban b\n## Todo\n- [ ] one\n\`\`\`\n\n\`\`\`sql\n-- id="q" source="x.csv"\nSELECT 1;\n\`\`\`\n\n<ins>added</ins> <mark>flag</mark>\n`;

function html(text: string, queries = new Map<number, string>()) {
  const built = buildNote(L(text)).lines;
  const p = prepareExport(built);
  const blocks = new Map([...renderWidgets(p.widgets), ...renderCards(p.cards), ...queries]);
  return { p, html: finalizeHtml(render(parse(p.source, 'gfm'), { softBreaks: 'newline' }), blocks) };
}

describe('export', () => {
  test('callouts become numbered study blocks and plain callouts', () => {
    const { html: h } = html(note);
    assert.match(h, /Theorem 1/);
    assert.match(h, /Pythagoras/);
    assert.match(h, /Heads up/);
  });

  test('targets become anchors and references link to them', () => {
    const { html: h } = html(note);
    assert.match(h, /<a id="fig-arch"><\/a>/);
    assert.match(h, /<a href="#fig-arch"[^>]*>Figure 1<\/a>/);
  });

  test('widgets render as static boards and query blocks as their result', () => {
    const { p } = html(note);
    const queries = new Map<number, string>([[p.queryBlocks[0] as number, '<table id="result"></table>']]);
    const h = html(note, queries).html;
    assert.match(h, /class="kanban/);
    assert.match(h, /<table id="result"><\/table>/);
    assert.doesNotMatch(h, /YAMDQUERY/);
  });

  test('page breaks, attribute comments, critic HTML', () => {
    const { html: h } = html(note);
    assert.match(h, /pagebreak/);
    assert.match(h, /<h2[^>]*class="wide"[^>]*width="50%"[^>]*>Second<\/h2>/);
    assert.match(h, /<ins>added<\/ins>/);
    assert.match(h, /<mark>flag<\/mark>/);
  });

  test('a card exports with its question in front and the answer behind "Show answer"', () => {
    const { html: h } = html(note);
    assert.match(h, /<div class="card-front">\s*<p[^>]*>Q\?<\/p>\s*<\/div><details class="card-answer"><summary>Show answer<\/summary>\s*<p[^>]*>A\.<\/p>/);
    assert.doesNotMatch(h, /<h2[^>]*>Q\?/);
  });

  test('a card keeps its ^id, Markdown in both sides, and a card with no answer has no button', () => {
    const { html: h } = html('> [!card] What is **2 + 2**? ^sum\n> - Four\n> - 4\n\n> [!card] Only a question?\n');
    assert.match(h, /<div class="card" id="sum"/);
    assert.match(h, /<strong>2 \+ 2<\/strong>/);
    assert.match(h, /<li[^>]*>Four<\/li>/);
    assert.equal(h.match(/card-answer/g)?.length, 1);
  });

  test('document and slides wrappers accept the prepared source', () => {
    const p = prepareExport(buildNote(L(note)).lines);
    const doc = parse(p.source, 'gfm');
    const page = documentHtml(doc, { css: '', render: {}, titlePage: true, toc: true });
    assert.match(page, /<title>Paper<\/title>/);
    const deck = slidesHtml(doc, { css: '', render: {} });
    assert.match(deck, /class="slide/);
  });

  test('code fences are untouched', () => {
    const p = prepareExport(L('```md\n> [!note] x\n^fig-a\n```\n'));
    assert.match(p.source, /> \[!note\] x\n\^fig-a/);
  });
});

describe('export dialect', () => {
  const prose = 'First line\nsecond line.\n\nA #tag, ==marked==, ++under++, x^2 and H_{2}O, {{ name }} and ^[note].\n\n:::note\ntyped by hand\n:::\n\n[[guide]] and [[guide#Install|setup]].\n';

  test('prose is plain Markdown: a newline is a space and YAMD-only syntax stays text', () => {
    const { html: h } = html(prose);
    assert.match(h, /First line\nsecond line\./);
    assert.doesNotMatch(h, /<br/);
    assert.match(h, /A #tag, ==marked==, \+\+under\+\+, x\^2 and H_\{2\}O, \{\{ name \}\} and \^\[note\]\./);
    assert.doesNotMatch(h, /class="tag"|<sup>|<sub>|<mark>|<u>/);
  });

  test('a directive typed by hand is text, not a container', () => {
    const { html: h } = html(prose);
    assert.match(h, /:::note/);
    assert.doesNotMatch(h, /callout-note/);
  });

  test('wikilinks link to the note file next to the export', () => {
    const { html: h } = html(prose);
    assert.match(h, /<a href="guide\.md" class="wikilink">guide<\/a>/);
    assert.match(h, /<a href="guide\.md#install" class="wikilink">setup<\/a>/);
  });

  test('widgets keep the full syntax: tags and attributes work inside them', () => {
    const { html: h } = html('```kanban b\n## Todo\n- [ ] Fix it #bug {due=2026-12-01 owner=ada}\n```\n');
    assert.match(h, /class="kanban/);
    assert.match(h, /bug/);
    assert.match(h, /2026-12-01/);
  });

  test('the full dialect is still available for widget bodies', () => {
    assert.match(render(parse('A #tag and ==mark==')), /tag/);
    assert.doesNotMatch(render(parse('A #tag and ==mark==', 'gfm')), /class="tag"|<mark/);
  });
});

describe('math in prose', () => {
  const rm = (v: string, display: boolean) => `<i>${display ? 'D' : 'I'}:${v}</i>`;
  const out = (src: string) => render(parse(src, 'gfm'), { renderMath: rm });

  test('inline $…$ is math, as on GitHub; prices are not', () => {
    assert.match(out('Euler: $e^{i\\pi} + 1 = 0$.'), /<span class="math-inline"><i>I:e\^\{i\\pi\} \+ 1 = 0<\/i><\/span>/);
    assert.doesNotMatch(out('It costs $5 and $10.'), /math/);
    assert.doesNotMatch(out('A lone $$ sign'), /math/);
  });

  test('display math in each of its three forms is a math block', () => {
    for (const src of ['$$ E = mc^2 $$', '$$\nE = mc^2\n$$', '```math\nE = mc^2\n```']) {
      assert.match(out(src), /<div class="math-block"[^>]*><div class="math-display"><i>D:E = mc\^2\s*<\/i><\/div><\/div>/, src);
    }
  });

  test('$$…$$ inside a sentence stays in the sentence', () => {
    assert.match(out('So $$a$$ here'), /<p[^>]*>So <span class="math-display"><i>D:a<\/i><\/span> here<\/p>/);
  });

  test('an exported equation keeps its anchor and reference', () => {
    const { html: h } = html('$$ E = mc^2 $$\n\n^eq-energy\n\nSee [@eq-energy].\n');
    assert.match(h, /math-block/);
    assert.match(h, /<a id="eq-energy"><\/a>/);
    assert.match(h, /<a href="#eq-energy"[^>]*>Equation 1<\/a>/);
  });

  test('a flashcard answer renders its math', () => {
    const { p } = html('> [!card] Euler?\n> $e^{i\\pi} + 1 = 0$\n');
    assert.match(renderCards(p.cards, { renderMath: rm }).get(0) ?? '', /<i>I:e\^\{i\\pi\} \+ 1 = 0<\/i>/);
  });
});
