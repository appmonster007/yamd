export {};
/** The flashcard view: a Review tab that shows a card, reveals the answer and reports the grade, and a Browse tab. */
type GradeName = 'again' | 'hard' | 'good' | 'easy';
interface Item {
  key: string;
  front: string;
  back: string;
  intervals: Record<GradeName, number>;
  path: string;
  line: number;
  title: string;
}
interface Row {
  key: string;
  front: string;
  path: string;
  line: number;
  title: string;
  status: 'new' | 'due' | 'later';
  due?: string;
  interval?: number;
  ease?: number;
  lapses?: number;
  shared: boolean;
}
interface Base {
  scope: string;
  mode: 'review' | 'browse';
  counts: { due: number; fresh: number; later: number };
}
type Message = (Base & { type: 'review'; items: Item[] }) | (Base & { type: 'browse'; rows: Row[] });

declare function acquireVsCodeApi(): { postMessage(m: unknown): void };
const vscode = acquireVsCodeApi();
const root = document.getElementById('root') as HTMLElement;
const GRADES: GradeName[] = ['again', 'hard', 'good', 'easy'];

let base: Base = { scope: '', mode: 'review', counts: { due: 0, fresh: 0, later: 0 } };
let queue: Item[] = [];
let rows: Row[] = [];
let total = 0;
let done = 0;
let revealed = false;
let filter = '';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const label = (days: number) => (days <= 0 ? 'now' : days === 1 ? '1 day' : days < 30 ? `${days} days` : `${Math.round(days / 30)} mo`);
const plainText = (html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d.textContent ?? '';
};

function toolbar(): string {
  const tab = (mode: Base['mode'], text: string) => `<button class="tab${base.mode === mode ? ' active' : ''}" data-mode="${mode}" aria-pressed="${base.mode === mode}">${text}</button>`;
  return `<nav class="toolbar">${tab('review', 'Review')}${tab('browse', 'Browse')}<span class="spacer"></span>
<button class="link" data-scope title="Change which cards">${esc(base.scope)} ▾</button></nav>`;
}

function drawReview(): string {
  const card = queue[0];
  if (!card) {
    const later = base.counts.later ? ` ${base.counts.later} more are scheduled for later.` : '';
    return `<div class="finished"><h1>${done ? 'All done' : 'Nothing to study'}</h1><p>${done ? `You reviewed ${done} card${done === 1 ? '' : 's'}.` : 'No cards here are due or new today.'}${later}</p>
<p><button data-mode="browse">Browse these cards</button></p></div>`;
  }
  const grades = GRADES.map((g, i) => `<button data-grade="${g}" class="grade ${g}"><span>${g[0]?.toUpperCase()}${g.slice(1)}</span><small>${label(card.intervals[g])}</small><kbd>${i + 1}</kbd></button>`).join('');
  return `<header><span>${done} / ${total}</span><button class="link" data-open="${esc(card.key)}">${esc(card.title)}</button></header>
<div class="progress"><span style="width:${total ? (done / total) * 100 : 0}%"></span></div>
<article class="card-face yamd-body">${card.front}</article>
${revealed ? `<hr><article class="card-face yamd-body">${card.back}</article><div class="grades">${grades}</div>` : '<div class="grades"><button class="primary" data-show>Show answer <kbd>Space</kbd></button></div>'}`;
}

function drawBrowse(): string {
  const f = filter.toLowerCase();
  const shown = rows.filter((r) => !f || plainText(r.front).toLowerCase().includes(f) || r.title.toLowerCase().includes(f));
  const { due, fresh, later } = base.counts;
  const status = (r: Row) => (r.status === 'new' ? 'New' : r.status === 'due' ? 'Due' : 'Later');
  const body = shown
    .map(
      (r) => `<tr class="${r.status}">
<td class="q yamd-body">${r.front}${r.shared ? '<span class="shared" title="Another card in this project asks the same question, so they share one schedule. Add a ^id to the question to separate them.">shared schedule</span>' : ''}</td>
<td><button class="link" data-open="${esc(r.key)}">${esc(r.title)}</button></td>
<td><span class="status ${r.status}">${status(r)}</span></td>
<td>${r.due ?? '—'}</td><td>${r.interval !== undefined ? label(r.interval) : '—'}</td><td>${r.ease ?? '—'}</td><td>${r.lapses ?? '—'}</td></tr>`,
    )
    .join('');
  return `<div class="summary"><span>${rows.length} cards</span><span>${due} due</span><span>${fresh} new today</span><span>${later} later</span>
<span class="spacer"></span><button class="primary" data-mode="review"${due + fresh ? '' : ' disabled'}>Review ${due + fresh}</button></div>
<input class="filter" type="search" placeholder="Filter by question or note" value="${esc(filter)}" aria-label="Filter cards">
${shown.length ? `<table class="browse"><thead><tr><th>Question</th><th>Note</th><th>Status</th><th>Next</th><th>Interval</th><th>Ease</th><th>Lapses</th></tr></thead><tbody>${body}</tbody></table>` : '<p class="empty">No cards match.</p>'}`;
}

function draw() {
  root.innerHTML = toolbar() + (base.mode === 'review' ? drawReview() : drawBrowse());
  if (base.mode === 'browse') {
    const input = root.querySelector<HTMLInputElement>('.filter');
    input?.addEventListener('input', () => {
      filter = input.value;
      const at = input.selectionStart;
      draw();
      const again = root.querySelector<HTMLInputElement>('.filter');
      again?.focus();
      if (at !== null) again?.setSelectionRange(at, at);
    });
  }
}

function grade(g: GradeName) {
  const card = queue.shift();
  if (!card) return;
  vscode.postMessage({ type: 'grade', key: card.key, grade: g });
  if (g === 'again') queue.push(card);
  else done++;
  revealed = false;
  draw();
}

function open(key: string) {
  const target = queue.find((i) => i.key === key) ?? rows.find((r) => r.key === key);
  if (target) vscode.postMessage({ type: 'open', path: target.path, line: target.line });
}

root.addEventListener('click', (e) => {
  const t = e.target as Element;
  const mode = t.closest<HTMLElement>('[data-mode]')?.dataset['mode'];
  const openKey = t.closest<HTMLElement>('[data-open]')?.dataset['open'];
  const g = t.closest<HTMLElement>('[data-grade]')?.dataset['grade'];
  if (mode) vscode.postMessage({ type: 'mode', mode });
  else if (t.closest('[data-scope]')) vscode.postMessage({ type: 'scope' });
  else if (t.closest('[data-show]')) {
    revealed = true;
    draw();
  } else if (openKey) open(openKey);
  else if (g) grade(g as GradeName);
});

document.addEventListener('keydown', (e) => {
  if (base.mode !== 'review' || !queue[0] || (e.target instanceof Element && e.target.closest('input, textarea'))) return;
  if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    revealed = true;
    draw();
  } else if (revealed && e.key.length === 1 && '1234'.includes(e.key)) grade(GRADES[Number(e.key) - 1] as GradeName);
});

window.addEventListener('message', (e: MessageEvent<Message>) => {
  const m = e.data;
  base = { scope: m.scope, mode: m.mode, counts: m.counts };
  if (m.type === 'review') {
    queue = m.items;
    total = queue.length;
    done = 0;
    revealed = false;
  } else if (m.type === 'browse') rows = m.rows;
  draw();
});
vscode.postMessage({ type: 'ready' });
