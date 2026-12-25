// A small asynchronous SQL interface shared by local SQLite and Turso HTTP.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

function encode(value) {
  if (value == null) return { type: 'null' };
  if (typeof value === 'string') return { type: 'text', value };
  if (typeof value === 'number' && Number.isSafeInteger(value))
    return { type: 'integer', value: String(value) };
  if (typeof value === 'number' && Number.isFinite(value)) return { type: 'float', value };
  throw new TypeError('Unsupported SQL parameter');
}
function decode(value) {
  if (value.type === 'null') return null;
  if (value.type === 'integer') {
    const n = Number(value.value);
    if (!Number.isSafeInteger(n)) throw new RangeError('SQL integer exceeds safe range');
    return n;
  }
  if (value.type === 'float' || value.type === 'text') return value.value;
  throw new TypeError('Unsupported SQL result');
}
function resultRows(result) {
  return result.rows.map((row) =>
    Object.fromEntries(result.cols.map((col, i) => [col.name, decode(row[i])])),
  );
}
export function localStore(filename) {
  let connection;
  try {
    const Database = require('better-sqlite3');
    connection = new Database(filename);
  } catch (error) {
    // Recent Node versions include SQLite, including when a native addon is unavailable.
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require('node:sqlite'));
    } catch {
      throw error;
    }
    const sqlite = new DatabaseSync(filename);
    connection = {
      pragma: (sql) => sqlite.exec('PRAGMA ' + sql),
      prepare: (sql) => sqlite.prepare(sql),
      transaction: (fn) => () => {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
          const result = fn();
          sqlite.exec('COMMIT');
          return result;
        } catch (error) {
          sqlite.exec('ROLLBACK');
          throw error;
        }
      },
      close: () => sqlite.close(),
    };
  }
  connection.pragma('journal_mode = WAL');
  connection.pragma('foreign_keys = ON');
  return {
    prepare(sql) {
      const statement = connection.prepare(sql);
      return {
        get: async (...args) => statement.get(...args),
        all: async (...args) => statement.all(...args),
        run: async (...args) => statement.run(...args),
      };
    },
    async batch(statements) {
      return connection.transaction(() =>
        statements.map(({ sql, args = [] }) => connection.prepare(sql).run(...args)),
      )();
    },
    close: () => connection.close(),
  };
}
export function tursoStore(url, token) {
  const base = new URL(url.replace(/^libsql:/, 'https:'));
  if (base.protocol !== 'https:' || !token)
    throw new Error('Turso requires HTTPS and an auth token');
  const endpoint = new URL('/v2/pipeline', base).href;
  const stmt = (sql, args) => ({ sql, args: args.map(encode), want_rows: true });
  async function request(operation) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ baton: null, requests: [operation, { type: 'close' }] }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Database HTTP request failed (' + response.status + ')');
    const body = await response.json();
    const first = body.results?.[0];
    if (!first || first.type !== 'ok')
      throw new Error(first?.error?.message || 'Database request failed');
    return first.response;
  }
  return {
    prepare(sql) {
      const execute = async (args) =>
        (await request({ type: 'execute', stmt: stmt(sql, args) })).result;
      return {
        get: async (...args) => resultRows(await execute(args))[0],
        all: async (...args) => resultRows(await execute(args)),
        run: async (...args) => {
          const r = await execute(args);
          return {
            changes: r.affected_row_count,
            lastInsertRowid: Number(r.last_insert_rowid || 0),
          };
        },
      };
    },
    async batch(statements) {
      // Execute the batch atomically on one server stream, rolling back on failure.
      const steps = [{ stmt: stmt('BEGIN IMMEDIATE', []) }];
      for (const { sql, args = [] } of statements) {
        steps.push({
          condition: { type: 'ok', step: steps.length - 1 },
          stmt: stmt(sql, args),
        });
      }
      steps.push({ condition: { type: 'ok', step: steps.length - 1 }, stmt: stmt('COMMIT', []) });
      steps.push({
        condition: { type: 'not', cond: { type: 'ok', step: steps.length - 1 } },
        stmt: stmt('ROLLBACK', []),
      });
      const { result } = await request({ type: 'batch', batch: { steps } });
      const error = result.step_errors.find(Boolean);
      if (error) throw new Error(error.message);
    },
    close() {},
  };
}
