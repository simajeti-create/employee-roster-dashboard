import db from '../db/connection.js';
import { createShift, updateShift, getShiftByEmployeeAndDate } from './shiftService.js';
import { snapshot, record } from './undoService.js';

const PTO_REASON = 'PTO (roster import)';
const HALF_PTO_REASON = 'Half Day PTO (roster import)';
const pad = (n) => String(n).padStart(2, '0');

// "S1" stays "S1"; "Half Day PTO", "half-day pto" or "HalfDay" all become HALF_PTO.
function canonicalCode(raw) {
  const text = String(raw ?? '').trim().toUpperCase();
  const letters = text.replace(/[^A-Z0-9]/g, '');
  return letters === 'HALFDAYPTO' || letters === 'HALFDAY' ? 'HALF_PTO' : text;
}

// Imports a monthly roster sheet. Per cell: S1/S2 save a shift, PTO saves an approved
// day of leave (a holiday), Half Day PTO saves an S1 shift plus an approved half day of leave
// (shown as "S1 ½ PTO", never counted for NSA), X marks the employee as terminated. Blank cells change nothing.
// Rows are matched on Employee ID, then on email. Only S2 shifts feed the NSA report,
// which keys off shifts starting at 17:30 or later.
export function importRoster({ year, month, s1, s2, rows }) {
  const times = { S1: s1, S2: s2 };
  const result = { shifts: 0, pto: 0, halfDayPto: 0, terminated: [], unmatched: [], skipped: [] };

  const byCode = db.prepare('SELECT * FROM employees WHERE employee_code = ?');
  const byEmail = db.prepare('SELECT * FROM employees WHERE lower(email) = ?');
  const deleteShift = db.prepare('DELETE FROM shifts WHERE employee_id = ? AND work_date = ?');
  // Full-day approved leave only: a half day never stops a shift from being saved.
  const coveringLeave = db.prepare(
    `SELECT * FROM leaves WHERE employee_id = ? AND status = 'approved' AND half_day = 0 AND start_date <= ? AND end_date >= ?`
  );
  const coveringHalfDay = db.prepare(
    `SELECT * FROM leaves WHERE employee_id = ? AND status = 'approved' AND half_day = 1 AND start_date <= ? AND end_date >= ?`
  );
  const insertLeave = db.prepare(
    `INSERT INTO leaves (employee_id, leave_type, start_date, end_date, status, reason)
     VALUES (?, 'paid', ?, ?, 'approved', ?)`
  );
  const insertHalfDay = db.prepare(
    `INSERT INTO leaves (employee_id, leave_type, start_date, end_date, status, reason, half_day)
     VALUES (?, 'paid', ?, ?, 'approved', ?, 1)`
  );
  const deleteImportedPto = db.prepare(
    'DELETE FROM leaves WHERE employee_id = ? AND start_date = ? AND end_date = ? AND reason = ?'
  );
  const deactivate = db.prepare(`UPDATE employees SET employment_status = 'inactive' WHERE id = ?`);

  const before = [];
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      const code = String(row.employee_code ?? '').trim();
      const email = String(row.email ?? '').trim().toLowerCase();
      const label = code || email || '(blank)';
      const emp = (code && byCode.get(code)) || (email && byEmail.get(email)) || null;
      if (!emp) {
        result.unmatched.push(label);
        continue;
      }

      for (const [day, rawCode] of Object.entries(row.days ?? {})) {
        const cell = canonicalCode(rawCode);
        if (!cell) continue;
        const date = `${year}-${pad(month)}-${pad(Number(day))}`;

        if (cell === 'S1' || cell === 'S2') {
          if (coveringLeave.all(emp.id, date, date).some((l) => l.reason !== PTO_REASON)) {
            result.skipped.push({ name: emp.name, date, reason: `${cell} skipped, approved leave on that day` });
            continue;
          }
          before.push(...snapshot([{ employee_id: emp.id, work_date: date }]));
          deleteImportedPto.run(emp.id, date, date, PTO_REASON);
          deleteImportedPto.run(emp.id, date, date, HALF_PTO_REASON); // the sheet now says a full working day
          const { start, end } = times[cell];
          const existing = getShiftByEmployeeAndDate(emp.id, date);
          if (existing) updateShift(existing.id, { start_time: start, end_time: end });
          else createShift({ employee_id: emp.id, work_date: date, start_time: start, end_time: end });
          result.shifts++;
        } else if (cell === 'PTO') {
          before.push(...snapshot([{ employee_id: emp.id, work_date: date }]));
          deleteShift.run(emp.id, date);
          deleteImportedPto.run(emp.id, date, date, HALF_PTO_REASON); // replaced by a full day
          if (coveringLeave.all(emp.id, date, date).length === 0) insertLeave.run(emp.id, date, date, PTO_REASON);
          result.pto++;
        } else if (cell === 'HALF_PTO') {
          if (coveringLeave.all(emp.id, date, date).some((l) => l.reason !== PTO_REASON)) {
            result.skipped.push({ name: emp.name, date, reason: 'Half Day PTO skipped, approved leave on that day' });
            continue;
          }
          // Half Day PTO is an S1 shift (S1 times, so it never starts at 17:30 and is never in the NSA
          // report) plus a half-day leave record for the "½ PTO" tag. Re-importing is idempotent.
          before.push(...snapshot([{ employee_id: emp.id, work_date: date }]));
          deleteImportedPto.run(emp.id, date, date, PTO_REASON); // the sheet now says half, not full
          const { start, end } = times.S1;
          const existing = getShiftByEmployeeAndDate(emp.id, date);
          if (existing) updateShift(existing.id, { start_time: start, end_time: end });
          else createShift({ employee_id: emp.id, work_date: date, start_time: start, end_time: end });
          if (coveringHalfDay.all(emp.id, date, date).length === 0) insertHalfDay.run(emp.id, date, date, HALF_PTO_REASON);
          result.halfDayPto++;
        } else if (cell === 'X') {
          before.push(...snapshot([{ employee_id: emp.id, work_date: date }]));
          deleteShift.run(emp.id, date);
          if (emp.employment_status !== 'inactive') {
            deactivate.run(emp.id);
            emp.employment_status = 'inactive';
            result.terminated.push(emp.name);
          }
        } else {
          result.skipped.push({ name: emp.name, date, reason: `Unknown code "${rawCode}"` });
        }
      }
    }
    record(`Imported roster ${year}-${pad(month)}`, before);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return result;
}
