import { describe, record } from '../services/auditService.js';

// Records every non-GET API call once it finishes, including ones refused for lack of access.
export function auditLog(req, res, next) {
  if (req.method === 'GET') return next();
  res.on('finish', () => {
    try {
      const { action, detail } = describe(req);
      record({
        username: req.user.username,
        role: req.user.role,
        action,
        detail,
        outcome: res.statusCode < 400 ? 'ok' : res.statusCode === 403 ? 'denied' : 'failed',
      });
    } catch (err) {
      console.error('audit log failed', err);
    }
  });
  next();
}
