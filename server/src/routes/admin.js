import { Router } from 'express';
import db from '../db/connection.js';
import { listUsers } from '../services/authService.js';
import { lastActivityByUser, listAudit } from '../services/auditService.js';

const router = Router();

// Everything here is for super admins only.
router.use((req, res, next) => {
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Super admin access only' });
  next();
});

router.get('/audit', (req, res) => {
  const { username, limit, offset } = req.query;
  res.json(listAudit({ username, limit, offset }));
});

// Passwords are stored only as one-way hashes, so they cannot be shown.
router.get('/users', (req, res) => {
  const activity = lastActivityByUser();
  const linked = new Map(
    db.prepare('SELECT login_username, name FROM employees WHERE login_username IS NOT NULL').all()
      .map((e) => [e.login_username.toLowerCase(), e.name])
  );
  res.json(listUsers().map((u) => {
    const key = u.username.toLowerCase();
    const a = activity.get(key);
    return {
      ...u,
      employee: linked.get(key) ?? null,
      last_login: a?.last_login ?? null,
      last_activity: a?.last_activity ?? null,
      actions: a?.actions ?? 0,
    };
  }));
});

export default router;
