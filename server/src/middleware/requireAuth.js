import { resolveUser, verifyToken } from '../services/authService.js';

// Admins are view-only apart from the Excel imports; super admins can do everything.
const ADMIN_WRITABLE = new Set(['/employees/import', '/shifts/import-roster', '/leaves/import']);

// Managers and employees are view-only except for the leave workflow:
// employees file a request, managers approve or reject it.
const MANAGER_WRITABLE = /^\/leaves\/\d+\/decision$/;
const EMPLOYEE_WRITABLE = new Set(['/leaves/request']);

export function requireWriteAccess(req, res, next) {
  const { role } = req.user;
  // Any signed-in user may report that they exported a file (logged for the activity log).
  if (req.method === 'POST' && req.path === '/activity/export') return next();
  if (req.method !== 'GET' && role !== 'super_admin') {
    const allowed =
      (role === 'admin' && ADMIN_WRITABLE.has(req.path)) ||
      (role === 'manager' && req.method === 'POST' && MANAGER_WRITABLE.test(req.path)) ||
      (role === 'employee' && req.method === 'POST' && EMPLOYEE_WRITABLE.has(req.path));
    if (!allowed) {
      return res.status(403).json({ error: 'View-only access: you cannot make this change' });
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const signed = header.startsWith('Bearer ') ? verifyToken(header.slice(7)) : null;
  const user = signed && resolveUser(signed.username);
  if (!user) return res.status(401).json({ error: 'Please sign in' });
  req.user = user;
  next();
}
