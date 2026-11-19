import { Router } from 'express';
import { issueToken, passwordProblem, setPassword, verifyLogin } from '../services/authService.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getEmployeeByLogin } from '../services/employeeService.js';
import { record } from '../services/auditService.js';

const router = Router();

// Throttle guessing: 5 failed attempts per IP locks login (and password changes) for a minute.
const failures = new Map();
const MAX_FAILS = 5;
const LOCK_MS = 60 * 1000;

function isLocked(ip) {
  const entry = failures.get(ip);
  return Boolean(entry && entry.count >= MAX_FAILS && Date.now() - entry.last < LOCK_MS);
}

function noteFailure(ip) {
  const entry = failures.get(ip);
  const count = entry && Date.now() - entry.last < LOCK_MS ? entry.count : 0;
  failures.set(ip, { count: count + 1, last: Date.now() });
}

// Employees also carry the id of the employee record their login is linked to (null if none yet).
function withEmployee(user) {
  if (user.role !== 'employee') return user;
  return { ...user, employee_id: getEmployeeByLogin(user.username)?.id ?? null };
}

router.post('/login', (req, res) => {
  const ip = req.ip;
  if (isLocked(ip)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
  }

  const user = verifyLogin(req.body?.username, req.body?.password);
  record({
    username: user?.username ?? String(req.body?.username ?? '').trim().slice(0, 60),
    role: user?.role,
    action: user ? 'Signed in' : 'Failed sign-in',
    outcome: user ? 'ok' : 'failed',
  });
  if (!user) {
    noteFailure(ip);
    return res.status(401).json({ error: 'Incorrect username or password' });
  }
  failures.delete(ip);
  res.json({ token: issueToken(user), user: withEmployee(user) });
});

// Forgot password: anyone who still knows their current password can set a new one from the login page.
router.post('/change-password', (req, res) => {
  const ip = req.ip;
  if (isLocked(ip)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
  }

  const { username, old_password, new_password } = req.body ?? {};
  const user = verifyLogin(username, old_password);
  if (!user) {
    noteFailure(ip);
    record({ username: String(username ?? '').trim().slice(0, 60), action: 'Failed password change', outcome: 'failed' });
    return res.status(401).json({ error: 'Incorrect username or current password' });
  }
  const problem = passwordProblem(new_password);
  if (problem) return res.status(400).json({ error: problem });
  if (new_password === old_password) {
    return res.status(400).json({ error: 'New password must be different from the current one' });
  }

  failures.delete(ip);
  setPassword(user.username, new_password);
  record({ username: user.username, role: user.role, action: 'Changed password' });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: withEmployee(req.user) }));

export default router;
