import * as leaveService from '../services/leaveService.js';
import { getEmployeeByLogin } from '../services/employeeService.js';

export function list(req, res) {
  const { employee_id, status, start, end } = req.query;
  res.json(leaveService.listLeaves({ employee_id, status, start, end }));
}

export function get(req, res) {
  const leave = leaveService.getLeave(req.params.id);
  if (!leave) return res.status(404).json({ error: 'Leave not found' });
  res.json(leave);
}

export function create(req, res) {
  const { employee_id, leave_type, start_date, end_date } = req.body;
  if (!employee_id || !leave_type || !start_date || !end_date) {
    return res.status(400).json({ error: 'employee_id, leave_type, start_date, and end_date are required' });
  }
  res.status(201).json(leaveService.createLeave(req.body));
}

// An employee files a request for themselves; it stays pending until a manager decides.
export function request(req, res) {
  const employee = getEmployeeByLogin(req.user.username);
  if (!employee) {
    return res.status(409).json({ error: 'Your login is not linked to an employee record yet. Ask a super admin to link it.' });
  }
  const { leave_type, start_date, end_date, reason } = req.body;
  if (!leave_type || !start_date || !end_date) {
    return res.status(400).json({ error: 'leave_type, start_date, and end_date are required' });
  }
  if (end_date < start_date) {
    return res.status(400).json({ error: 'End date cannot be before start date' });
  }
  const leave = leaveService.createLeave({
    employee_id: employee.id, leave_type, start_date, end_date, reason, status: 'pending',
  });
  leaveService.markRequested(leave.id, req.user.username);
  res.status(201).json(leaveService.getLeave(leave.id));
}

export function decide(req, res) {
  const { status } = req.body;
  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'status must be approved or rejected' });
  }
  const leave = leaveService.getLeave(req.params.id);
  if (!leave) return res.status(404).json({ error: 'Leave not found' });
  if (leave.status !== 'pending') {
    return res.status(409).json({ error: `This request was already ${leave.status}` });
  }
  leaveService.updateLeave(req.params.id, { status });
  leaveService.markDecided(req.params.id, req.user.username);
  res.json(leaveService.getLeave(req.params.id));
}

export function update(req, res) {
  const leave = leaveService.updateLeave(req.params.id, req.body);
  if (!leave) return res.status(404).json({ error: 'Leave not found' });
  res.json(leave);
}

export function remove(req, res) {
  const deleted = leaveService.deleteLeave(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Leave not found' });
  res.status(204).end();
}

export function importLeaves(req, res) {
  const { rows } = req.body;
  if (!Array.isArray(rows)) {
    return res.status(400).json({ error: 'rows must be an array' });
  }
  res.json(leaveService.importLeaves(rows));
}
