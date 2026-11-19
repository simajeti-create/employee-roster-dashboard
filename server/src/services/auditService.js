import db from '../db/connection.js';

export function record({ username, role, action, detail, outcome = 'ok' }) {
  db.prepare('INSERT INTO audit_log (username, role, action, detail, outcome) VALUES (?, ?, ?, ?, ?)')
    .run(username, role ?? null, action, detail ?? null, outcome);
}

// The actions the activity log shows: leave requests and decisions, Excel imports and exports.
const LOGGED_ACTIONS = "(action IN ('Requested leave', 'Approved leave', 'Rejected leave', 'Reset password', 'Changed password') OR action LIKE 'Imported %' OR action LIKE 'Exported %')";

export function listAudit({ username, limit = 500, offset = 0 } = {}) {
  let sql = `SELECT * FROM audit_log WHERE outcome = 'ok' AND ${LOGGED_ACTIONS}`;
  const params = [];
  if (username) { sql += ' AND username = ? COLLATE NOCASE'; params.push(username); }
  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(Math.min(Number(limit) || 500, 1000), Number(offset) || 0);
  return db.prepare(sql).all(...params);
}

export function lastActivityByUser() {
  const rows = db.prepare(`
    SELECT username COLLATE NOCASE AS username,
           MAX(CASE WHEN action = 'Signed in' THEN created_at END) AS last_login,
           MAX(created_at) AS last_activity,
           COUNT(*) AS actions
    FROM audit_log GROUP BY username COLLATE NOCASE
  `).all();
  return new Map(rows.map((r) => [r.username.toLowerCase(), r]));
}

// Plain-English action and detail for a successful or refused API change.
export function describe(req) {
  const path = req.originalUrl.split('?')[0].replace(/^\/api/, '');
  const body = req.body ?? {};
  const verb = { POST: 'Created', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' }[req.method] ?? req.method;

  let m;
  if (path === '/leaves/request') {
    return { action: 'Requested leave', detail: `${body.leave_type} ${body.start_date} to ${body.end_date}${body.reason ? ` (${body.reason})` : ''}` };
  }
  if ((m = path.match(/^\/leaves\/(\d+)\/decision$/))) {
    const row = db.prepare('SELECT e.name FROM leaves l LEFT JOIN employees e ON e.id = l.employee_id WHERE l.id = ?').get(m[1]);
    return { action: body.status === 'approved' ? 'Approved leave' : 'Rejected leave', detail: `Leave #${m[1]} for ${row?.name ?? 'unknown'}` };
  }
  if (path.endsWith('/import') || path === '/shifts/import-roster') {
    const n = Array.isArray(body.rows) ? body.rows.length : null;
    return { action: `Imported ${path.split('/')[1]}`, detail: n === null ? null : `${n} rows` };
  }
  if ((m = path.match(/^\/employees\/(\d+)\/reset-password$/))) {
    // Never log the password itself.
    const row = db.prepare('SELECT name, login_username FROM employees WHERE id = ?').get(m[1]);
    return { action: 'Reset password', detail: row ? `Login ${row.login_username ?? '—'} (${row.name})` : null };
  }
  if (path === '/activity/export') {
    return { action: `Exported ${String(body.report ?? 'report').slice(0, 60)}`, detail: body.filename ? String(body.filename).slice(0, 120) : null };
  }
  if (path === '/undo') return { action: 'Reverted last change' };
  if (path === '/undo/redo') return { action: 'Redid last change' };

  const { rows, password, old_password, new_password, ...rest } = body;
  const detail = JSON.stringify(rest);
  return {
    action: `${verb} ${path.split('/').filter(Boolean).slice(0, 2).join(' ')}`.trim(),
    detail: detail.length > 400 ? `${detail.slice(0, 400)}…` : detail === '{}' ? null : detail,
  };
}
