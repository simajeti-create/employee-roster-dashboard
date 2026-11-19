import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', '..', 'data');
mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(join(dataDir, 'roster.db'));
db.exec('PRAGMA foreign_keys = ON');

const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Column migrations — safe to re-run; SQLite throws if column already exists
try { db.exec('ALTER TABLE employees ADD COLUMN email TEXT'); } catch {}
try { db.exec('ALTER TABLE employees ADD COLUMN project_name TEXT'); } catch {}
try { db.exec('ALTER TABLE employees ADD COLUMN employee_code TEXT'); } catch {}
for (const col of ['business', 'offering_portfolio', 'service_offering', 'project_wbs', 'entity', 'usi_leader_name', 'usi_leader_email']) {
  try { db.exec(`ALTER TABLE employees ADD COLUMN ${col} TEXT`); } catch {}
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_code ON employees(employee_code)');
// Links an employee record to a login (e.g. "Emp01") so their leave requests are filed under their own name.
try { db.exec('ALTER TABLE employees ADD COLUMN login_username TEXT'); } catch {}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_login ON employees(login_username)');
// 1 = half-day leave (roster import "Half Day PTO"): the person still works, so it never blocks a shift or NSA.
try { db.exec('ALTER TABLE leaves ADD COLUMN half_day INTEGER NOT NULL DEFAULT 0'); } catch {}

// Who requested and who decided a leave, for the super admin activity log.
for (const col of ['requested_by', 'decided_by', 'decided_at']) {
  try { db.exec(`ALTER TABLE leaves ADD COLUMN ${col} TEXT`); } catch {}
}

// Every sign-in and every change made through the API, by login.
db.exec(`
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    username TEXT NOT NULL,
    role TEXT,
    action TEXT NOT NULL,
    detail TEXT,
    outcome TEXT NOT NULL DEFAULT 'ok'
  )
`);
db.exec('CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at)');

// Passwords changed after setup. These take priority over the built-in defaults in authService.
db.exec(`
  CREATE TABLE IF NOT EXISTS user_passwords (
    username TEXT PRIMARY KEY COLLATE NOCASE,
    salt TEXT NOT NULL,
    hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

export default db;
