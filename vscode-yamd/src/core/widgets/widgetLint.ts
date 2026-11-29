/**
 * Problems in widget fences: duplicate or malformed ids, unclosed fences, incomplete query headers.
 * Pure functions over a note's lines; the extension turns them into diagnostics and quick fixes.
 */
import { ID_PATTERN, scanFences, scanWidgets, sqlHeader, parseAttributes } from './fences';
import type { Fence, WidgetBlock } from './fences';

type WidgetSeverity = 'error' | 'warning' | 'hint';

interface WidgetProblem {
  code: 'W001' | 'W002' | 'W003' | 'W004' | 'W005' | 'W006' | 'W007' | 'W008';
  severity: WidgetSeverity;
  message: string;
  /** Line the problem is reported on. */
  line: number;
  /** The widget the problem concerns, when it is about one block. */
  startLine: number;
  /** A text replacement on `line` that fixes the problem. */
  fix?: { from: string; to: string; title: string };
}

const QUERY_VIEWS = ['table', 'board', 'chart'] as const;

/** Every problem in a note, in line order. */
export function lintWidgets(lines: string[]): WidgetProblem[] {
  const out: WidgetProblem[] = [];
  const seen = new Map<string, number>();
  for (const w of scanWidgets(lines)) {
    const at = w.startLine;
    if (!w.closed) out.push({ code: 'W004', severity: 'error', message: `This ${w.type} block is never closed.`, line: at, startLine: at });
    if (w.id === undefined) {
      out.push({ code: 'W002', severity: 'hint', message: `This ${w.type} block has no id, so it is labelled "${w.label}". Name it to open it reliably.`, line: at, startLine: at });
    } else if (!ID_PATTERN.test(w.id)) {
      out.push({ code: 'W003', severity: 'error', message: `"${w.id}" is not a valid id. Use lowercase letters, digits and "-".`, line: at, startLine: at });
    } else if (seen.has(`${w.id}`)) {
      out.push({ code: 'W001', severity: 'error', message: `The id "${w.id}" is already used on line ${(seen.get(w.id) ?? 0) + 1}. Ids must be unique in a note.`, line: at, startLine: at });
    } else seen.set(w.id, at);
    if (w.type === 'sql') queryProblems(w, lines, out);
    else dateProblems(w, lines, out);
  }
  // A sql block that names an id or view but no source was probably meant to be a widget.
  for (const f of scanFences(lines)) {
    if (f.type !== 'sql' || f.attrs['source'] !== undefined) continue;
    const header = sqlHeader(lines[f.bodyStartLine]);
    if (header !== undefined && (f.attrs['id'] !== undefined || f.attrs['view'] !== undefined)) {
      out.push({ code: 'W005', severity: 'error', message: 'This query block has no source. Add source="file.csv" to its first line.', line: f.bodyStartLine, startLine: f.startLine });
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

const ITEM = /^ ?[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/;
const ATTR_BLOCK = /\{([^{}]*=[^{}]*)\}/g;
const DATE_KEYS = ['due', 'start'];

function isDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}

/**
 * Items a calendar or timeline would silently leave out: no date, a date that isn't one, or an
 * end date written as `end=` (only `due=` is read).
 */
function dateProblems(w: WidgetBlock, lines: string[], out: WidgetProblem[]): void {
  for (let line = w.bodyStartLine; line <= w.bodyEndLine; line++) {
    const text = lines[line] ?? '';
    if (!ITEM.test(text)) continue;
    const attrs: Record<string, string> = {};
    for (const m of text.matchAll(ATTR_BLOCK)) Object.assign(attrs, parseAttributes(m[1] as string).attrs);
    const at = { line, startLine: w.startLine };
    for (const key of DATE_KEYS) {
      const v = attrs[key];
      if (v !== undefined && !isDate(v)) out.push({ code: 'W008', severity: 'warning', message: `"${v}" is not a date. Write ${key}=YYYY-MM-DD.`, ...at });
    }
    if (w.type === 'timeline' && attrs['end'] !== undefined && attrs['due'] === undefined) {
      out.push({ code: 'W008', severity: 'warning', message: 'A timeline reads its end date from due=, not end=.', ...at, fix: { from: 'end=', to: 'due=', title: 'Change end= to due=' } });
    }
    if (w.type === 'calendar' && attrs['due'] === undefined) {
      out.push({ code: 'W008', severity: 'warning', message: 'This event has no due= date, so the calendar does not show it.', ...at });
    } else if (w.type === 'timeline' && attrs['start'] === undefined) {
      out.push({ code: 'W008', severity: 'warning', message: 'This item has no start= date, so the timeline does not show it.', ...at });
    }
  }
}

function queryProblems(w: WidgetBlock, lines: string[], out: WidgetProblem[]): void {
  const view = w.attrs['view'] ?? 'table';
  const line = w.bodyStartLine;
  if (!(QUERY_VIEWS as readonly string[]).includes(view)) {
    out.push({ code: 'W006', severity: 'error', message: `Unknown view "${view}". Use ${QUERY_VIEWS.join(', ')}.`, line, startLine: w.startLine });
  } else if (view === 'board' && !w.attrs['group']) {
    out.push({ code: 'W007', severity: 'error', message: 'A board view needs group="column".', line, startLine: w.startLine });
  } else if (view === 'chart' && (!w.attrs['x'] || !w.attrs['y'])) {
    out.push({ code: 'W007', severity: 'error', message: 'A chart view needs x="column" and y="column".', line, startLine: w.startLine });
  }
}

/** A free id for a block: `kanban-1`, `kanban-2`, … or the next unused one. */
export function suggestId(type: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let n = 1; ; n++) {
    const id = `${type}-${n}`;
    if (!used.has(id)) return id;
  }
}

/** The ids already used in a note. */
export function usedIds(lines: string[]): string[] {
  return scanWidgets(lines).flatMap((w) => (w.id === undefined ? [] : [w.id]));
}

export interface LineChange {
  line: number;
  /** The new full text of the line. */
  text: string;
}

/** The change that gives a widget the id `id` (replacing an existing one, if any). */
export function setIdChange(lines: string[], w: Fence, id: string): LineChange {
  if (w.type === 'sql') {
    const line = w.bodyStartLine;
    const text = lines[line] ?? '';
    const header = sqlHeader(text) ?? '';
    const attrs = parseAttributes(header).attrs;
    const rest = header.replace(/\bid=(?:"[^"]*"|'[^']*'|\S+)\s*/, '').trim();
    void attrs;
    return { line, text: `-- id="${id}"${rest ? ` ${rest}` : ''}` };
  }
  const text = lines[w.startLine] ?? '';
  const m = /^(.*?)(`{3,}|~{3,})\s*(.*)$/.exec(text);
  const prefix = m?.[1] ?? '';
  const ticks = m?.[2] ?? '```';
  const info = (m?.[3] ?? '').trim();
  const [type = '', ...rest] = info.split(/\s+/);
  const cleaned = rest.join(' ').replace(/\bid=(?:"[^"]*"|'[^']*'|\S+)\s*/, '').trim();
  const bareId = rest.length === 1 && !rest[0]?.includes('=') ? '' : cleaned;
  return { line: w.startLine, text: `${prefix}${ticks}${type} id=${id}${bareId ? ` ${bareId}` : ''}` };
}

