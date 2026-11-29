/**
 * Parsing and transactional execution for write-query files (`-- source="file"` followed by one or
 * more write statements). Unlike `engine.ts`'s `readOnlyProblem`, this allows writes, but still keeps
 * a write query from reaching outside its declared source: no ATTACH, no PRAGMA, no file functions.
 * Pure functions, free of `vscode`, so they can be tested without a real file.
 */
import type { Database, SqlJsStatic } from 'sql.js';
import { parseAttributes, sqlHeader } from '../widgets/fences';
import type { Cell, SourceKind } from './engine';
import { COUNT_LIMIT, loadCsv, loadJson, quote, runQuery, stripSql, tableNameFor } from './engine';

export interface WriteProblem {
  message: string;
}

export interface WriteHeader {
  source: string;
}

/**
 * Loads `bytes` for writing. Not `strategyFor(file).load(...)`: that strategy's SQLite loader sets
 * `PRAGMA query_only = ON` as the read path's defense-in-depth, which would also block this write.
 * CSV and JSON have no such lock, so their normal loaders are reused unchanged.
 */
export function loadForWrite(SQL: SqlJsStatic, kind: SourceKind, file: string, bytes: Uint8Array): Database {
  if (kind === 'csv') return loadCsv(SQL, file, Buffer.from(bytes).toString('utf8'));
  if (kind === 'json') return loadJson(SQL, file, Buffer.from(bytes).toString('utf8'));
  return new SQL.Database(bytes);
}

const BLOCKED_IN_WRITE = /\b(ATTACH|DETACH|PRAGMA|VACUUM|LOAD_EXTENSION)\b/i;

/**
 * Splits a write-query file into its `-- source="file"` header and the statements that follow.
 * The header must be the file's first line; a missing or sourceless header is a problem.
 */
export function parseWriteHeader(text: string): { header: WriteHeader; body: string } | { problem: WriteProblem } {
  const [first, ...rest] = text.split('\n');
  const headerText = sqlHeader(first);
  if (headerText === undefined) return { problem: { message: 'A write query\'s first line must be a comment naming its source, e.g. -- source="file.csv".' } };
  const source = parseAttributes(headerText).attrs['source'];
  if (!source) return { problem: { message: 'A write query needs source="file" naming a CSV, JSON or SQLite file on its first line.' } };
  return { header: { source }, body: rest.join('\n') };
}

/** Why `body` can't run as a write query, or null when it's one or more statements with no blocked keyword. */
export function writeQueryProblem(db: Database, body: string): WriteProblem | null {
  const stripped = stripSql(body);
  const blocked = BLOCKED_IN_WRITE.exec(stripped);
  if (blocked) return { message: `${blocked[1]?.toUpperCase()} isn't allowed in a write query. It can only change the rows of its own source.` };
  let count = 0;
  try {
    for (const stmt of db.iterateStatements(body)) {
      count++;
      stmt.free();
    }
  } catch (err) {
    return { message: `SQL error: ${(err as Error).message}` };
  }
  if (count === 0) return { message: 'The write query is empty.' };
  return null;
}

/**
 * Runs every statement of `body` against `db` inside one transaction: all of them commit, or
 * (on the first error) none of them do. Callers are expected to have passed `writeQueryProblem` first.
 */
export function applyWrite(db: Database, body: string): { changes: number } | { problem: WriteProblem } {
  db.run('BEGIN');
  let changes = 0;
  try {
    for (const stmt of db.iterateStatements(body)) {
      try {
        stmt.run();
        changes += db.getRowsModified();
      } finally {
        stmt.free();
      }
    }
    db.run('COMMIT');
    return { changes };
  } catch (err) {
    try {
      db.run('ROLLBACK');
    } catch {
      /* nothing to roll back */
    }
    return { problem: { message: `SQL error: ${(err as Error).message}` } };
  }
}

/** Every row of `file`'s table, uncapped, for writing the whole table back out. */
function dumpTable(db: Database, file: string): { columns: string[]; rows: Cell[][] } {
  return runQuery(db, `SELECT * FROM ${quote(tableNameFor(file))}`, COUNT_LIMIT);
}

const csvCell = (v: Cell): string => {
  const s = v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The full CSV text for `file`'s current table, after a write has committed. */
export function serializeCsv(db: Database, file: string): string {
  const { columns, rows } = dumpTable(db, file);
  return [columns, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * The full JSON text for `file`'s current table, after a write has committed. Matches the shape of
 * `originalText`: a plain array stays a plain array; an object with one array-valued property (the
 * shape `loadJson` also unwraps) keeps every other property and gets that one array replaced.
 */
export function serializeJson(db: Database, file: string, originalText: string): string {
  const { columns, rows } = dumpTable(db, file);
  const records = rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? null])));
  let original: unknown;
  try {
    original = JSON.parse(originalText);
  } catch {
    original = undefined;
  }
  if (original && typeof original === 'object' && !Array.isArray(original)) {
    const obj = { ...(original as Record<string, unknown>) };
    const arrays = Object.keys(obj).filter((k) => Array.isArray(obj[k]));
    if (arrays.length === 1) {
      obj[arrays[0] as string] = records;
      return `${JSON.stringify(obj, null, 2)}\n`;
    }
  }
  return `${JSON.stringify(records, null, 2)}\n`;
}

/**
 * Whether a source last read at `lastMtimeMs` can still be written, now that its file's modification
 * time is `currentMtimeMs`. `lastMtimeMs` is undefined the first time a source is read in a session.
 */
export function staleProblem(file: string, lastMtimeMs: number | undefined, currentMtimeMs: number): WriteProblem | null {
  if (lastMtimeMs !== undefined && lastMtimeMs !== currentMtimeMs) return { message: `"${file}" changed on disk since it was last read. Reload it and run the write query again.` };
  return null;
}
