import * as path from 'node:path';
import initSqlJs from 'sql.js';
import type { SqlJsStatic } from 'sql.js';

let sql: Promise<SqlJsStatic> | undefined;

/** The one sql.js engine instance, shared by the read and write query paths. */
export function engine(): Promise<SqlJsStatic> {
  return (sql ??= initSqlJs({ locateFile: () => path.join(__dirname, 'sql-wasm.wasm') }));
}
