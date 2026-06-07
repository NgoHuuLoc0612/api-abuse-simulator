import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import path from 'path';
import fs from 'fs';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'simulator.db');

let db: Database;
let SQL: SqlJsStatic;

// sql.js wrapper that mimics better-sqlite3 synchronous API
export class SyncDb {
  private db: Database;

  constructor(database: Database) {
    this.db = database;
  }

  prepare(sql: string) {
    const db = this.db;
    return {
      run: (...params: any[]) => {
        db.run(sql, flattenParams(params));
        return { changes: db.getRowsModified() };
      },
      get: (...params: any[]) => {
        const stmt = db.prepare(sql);
        stmt.bind(flattenParams(params));
        if (stmt.step()) {
          const row = stmt.getAsObject();
          stmt.free();
          return row;
        }
        stmt.free();
        return undefined;
      },
      all: (...params: any[]) => {
        const stmt = db.prepare(sql);
        stmt.bind(flattenParams(params));
        const rows: any[] = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
      },
    };
  }

  exec(sql: string): void {
    this.db.run(sql);
  }

  pragma(_str: string): void {
    // sql.js handles pragmas via run
  }

  transaction<T>(fn: (...args: any[]) => T) {
    const db = this.db;
    return (...args: any[]) => {
      db.run('BEGIN');
      try {
        const result = fn(...args);
        db.run('COMMIT');
        return result;
      } catch (e) {
        db.run('ROLLBACK');
        throw e;
      }
    };
  }

  save(): void {
    const data = this.db.export();
    const buffer = Buffer.from(data);
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DB_PATH, buffer);
  }
}

function flattenParams(params: any[]): any[] {
  if (params.length === 1 && Array.isArray(params[0])) return params[0];
  if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0])) return params;
  return params;
}

let dbWrapper: SyncDb;

export async function initDb(): Promise<void> {
  SQL = await initSqlJs();
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  dbWrapper = new SyncDb(db);
  runMigrations(dbWrapper);

  // Auto-save every 30s
  setInterval(() => dbWrapper.save(), 30000);
  process.on('exit', () => dbWrapper.save());
  process.on('SIGINT', () => { dbWrapper.save(); process.exit(0); });
  process.on('SIGTERM', () => { dbWrapper.save(); process.exit(0); });
}

export function getDb(): SyncDb {
  if (!dbWrapper) throw new Error('Database not initialized. Call initDb() first.');
  return dbWrapper;
}

/** Persist in-memory sql.js DB to disk immediately. Call after any write. */
export function saveDb(): void {
  if (dbWrapper) dbWrapper.save();
}

export function runMigrations(db: SyncDb): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
  const appliedVersions = new Set(applied.map((r) => r.version));

  const migrations: { version: number; sql: string }[] = [
    {
      version: 1,
      sql: `
        CREATE TABLE IF NOT EXISTS wordlists (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          category TEXT NOT NULL DEFAULT 'custom',
          item_count INTEGER DEFAULT 0,
          file_path TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS scenarios (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          attack_type TEXT NOT NULL,
          severity TEXT NOT NULL DEFAULT 'medium',
          target_config TEXT NOT NULL,
          attack_config TEXT NOT NULL,
          schedule_config TEXT,
          tags TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS campaigns (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          scenario_ids TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'idle',
          start_time TEXT,
          end_time TEXT,
          total_requests INTEGER DEFAULT 0,
          successful_requests INTEGER DEFAULT 0,
          failed_requests INTEGER DEFAULT 0,
          blocked_requests INTEGER DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS request_records (
          id TEXT PRIMARY KEY,
          campaign_id TEXT,
          scenario_id TEXT,
          worker_index INTEGER NOT NULL DEFAULT 0,
          sequence_number INTEGER NOT NULL DEFAULT 0,
          timestamp TEXT NOT NULL DEFAULT (datetime('now')),
          method TEXT NOT NULL,
          url TEXT NOT NULL,
          request_headers TEXT NOT NULL DEFAULT '{}',
          request_body TEXT,
          response_status INTEGER,
          response_headers TEXT,
          response_body TEXT,
          response_time_ms INTEGER NOT NULL DEFAULT 0,
          bytes_sent INTEGER NOT NULL DEFAULT 0,
          bytes_received INTEGER NOT NULL DEFAULT 0,
          error TEXT,
          blocked INTEGER NOT NULL DEFAULT 0,
          rate_limited INTEGER NOT NULL DEFAULT 0,
          tags TEXT NOT NULL DEFAULT '[]'
        );

        CREATE TABLE IF NOT EXISTS aggregated_metrics (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          scenario_id TEXT NOT NULL,
          campaign_id TEXT,
          window_start TEXT NOT NULL,
          window_end TEXT NOT NULL,
          total_requests INTEGER DEFAULT 0,
          success_count INTEGER DEFAULT 0,
          error_count INTEGER DEFAULT 0,
          blocked_count INTEGER DEFAULT 0,
          rate_limited_count INTEGER DEFAULT 0,
          avg_response_time_ms REAL DEFAULT 0,
          p50_response_time_ms REAL DEFAULT 0,
          p95_response_time_ms REAL DEFAULT 0,
          p99_response_time_ms REAL DEFAULT 0,
          min_response_time_ms REAL DEFAULT 0,
          max_response_time_ms REAL DEFAULT 0,
          requests_per_second REAL DEFAULT 0,
          bytes_transferred INTEGER DEFAULT 0,
          status_code_distribution TEXT NOT NULL DEFAULT '{}',
          error_distribution TEXT NOT NULL DEFAULT '{}'
        );

        CREATE TABLE IF NOT EXISTS alert_rules (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          metric TEXT NOT NULL,
          operator TEXT NOT NULL DEFAULT 'gt',
          threshold REAL NOT NULL,
          window_seconds INTEGER NOT NULL DEFAULT 60,
          severity TEXT NOT NULL DEFAULT 'medium',
          enabled INTEGER NOT NULL DEFAULT 1,
          actions TEXT NOT NULL DEFAULT '[]',
          cooldown_seconds INTEGER NOT NULL DEFAULT 300,
          last_triggered TEXT,
          trigger_count INTEGER DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS alerts (
          id TEXT PRIMARY KEY,
          rule_id TEXT NOT NULL,
          rule_name TEXT NOT NULL,
          scenario_id TEXT,
          campaign_id TEXT,
          severity TEXT NOT NULL,
          message TEXT NOT NULL,
          metric TEXT NOT NULL,
          current_value REAL NOT NULL,
          threshold REAL NOT NULL,
          triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
          resolved_at TEXT,
          acknowledged INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS payload_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          attack_type TEXT,
          type TEXT NOT NULL DEFAULT 'body',
          template TEXT NOT NULL,
          variables TEXT NOT NULL DEFAULT '{}',
          tags TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS http_profiles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          base_url TEXT NOT NULL,
          default_headers TEXT NOT NULL DEFAULT '{}',
          auth_config TEXT NOT NULL DEFAULT '{}',
          tags TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `,
    },
    {
      version: 2,
      sql: `
        INSERT OR IGNORE INTO wordlists (id, name, description, category, item_count, file_path) VALUES
          ('wl-sqli-basic', 'SQL Injection - Basic', 'Common SQL injection payloads', 'sqli', 50, 'builtin:sqli-basic'),
          ('wl-sqli-advanced', 'SQL Injection - Advanced', 'Advanced SQLi techniques', 'sqli', 200, 'builtin:sqli-advanced'),
          ('wl-xss-basic', 'XSS - Basic', 'Common XSS payloads', 'xss', 80, 'builtin:xss-basic'),
          ('wl-paths-common', 'Path Traversal', 'Common path traversal patterns', 'paths', 100, 'builtin:paths-common'),
          ('wl-passwords-top1k', 'Passwords - Top 1000', 'Most common passwords', 'passwords', 1000, 'builtin:passwords-top1k'),
          ('wl-usernames-common', 'Usernames - Common', 'Common username patterns', 'usernames', 500, 'builtin:usernames-common');

        INSERT OR IGNORE INTO alert_rules (id, name, description, metric, operator, threshold, window_seconds, severity, enabled, actions) VALUES
          ('ar-high-error-rate', 'High Error Rate', 'Triggers when error rate exceeds 50%', 'error_rate', 'gt', 0.5, 60, 'high', 1, '[{"type":"log","config":{}}]'),
          ('ar-rate-limited', 'Rate Limiting Detected', '>20% requests rate limited', 'rate_limit_rate', 'gt', 0.2, 30, 'medium', 1, '[{"type":"log","config":{}}]'),
          ('ar-blocked', 'High Block Rate', '>30% requests blocked', 'blocked_rate', 'gt', 0.3, 60, 'critical', 1, '[{"type":"log","config":{}},{"type":"pause_scenario","config":{}}]'),
          ('ar-slow-response', 'Slow Response', 'P95 latency > 5s', 'response_time_p95', 'gt', 5000, 60, 'medium', 1, '[{"type":"log","config":{}}]');
      `,
    },
  ];

  for (const migration of migrations) {
    if (!appliedVersions.has(migration.version)) {
      const statements = migration.sql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const stmt of statements) {
        try {
          db.exec(stmt + ';');
        } catch (e: any) {
          if (!e.message?.includes('already exists')) throw e;
        }
      }
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(migration.version);
    }
  }

  dbWrapper.save();
}
