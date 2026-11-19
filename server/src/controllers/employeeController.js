import * as employeeService from '../services/employeeService.js';
import { canonicalUsername, isReservedLogin, passwordProblem, setPassword } from '../services/authService.js';

export function list(req, res) {
  const { department, employment_status } = req.query;
  res.json(employeeService.listEmployees({ department, employment_status }));
}

export function get(req, res) {
  const employee = employeeService.getEmployee(req.params.id);
  if (!employee) return res.status(404).json({ error: 'Employee not found' });
  res.json(employee);
}

export function create(req, res) {
  const { name, department, role, email, project_name } = req.body;
  if (!name || !department || !role || !email || !project_name) {
    return res.status(400).json({ error: 'name, department, role, email, and project_name are required' });
  }
  const conflict = loginConflict(req.body.login_username);
  if (conflict) return res.status(409).json({ error: conflict });
  res.status(201).json(employeeService.createEmployee(req.body));
}

// A login username must be unique and can't borrow a fixed account name such as "admin" or "manager".
function loginConflict(loginUsername, ownId) {
  const login = String(loginUsername ?? '').trim();
  if (!login) return null;
  if (isReservedLogin(login)) return `"${login}" is reserved for a built-in account`;
  const owner = employeeService.getEmployeeByLogin(login);
  if (owner && String(owner.id) !== String(ownId)) return `Login "${login}" is already linked to ${owner.name}`;
  return null;
}

export function update(req, res) {
  const conflict = loginConflict(req.body.login_username, req.params.id);
  if (conflict) return res.status(409).json({ error: conflict });
  const employee = employeeService.updateEmployee(req.params.id, req.body);
  if (!employee) return res.status(404).json({ error: 'Employee not found' });
  res.json(employee);
}

// Super admin sets a new password for the login linked to this employee (forgotten password).
export function resetPassword(req, res) {
  const employee = employeeService.getEmployee(req.params.id);
  if (!employee) return res.status(404).json({ error: 'Employee not found' });
  if (!employee.login_username) {
    return res.status(409).json({ error: 'This employee has no login username linked yet' });
  }
  const problem = passwordProblem(req.body?.password);
  if (problem) return res.status(400).json({ error: problem });
  if (!setPassword(employee.login_username, req.body.password)) {
    return res.status(404).json({ error: `No login named "${employee.login_username}" exists` });
  }
  res.json({ ok: true, username: canonicalUsername(employee.login_username) });
}

export function remove(req, res) {
  const deleted = employeeService.deleteEmployee(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Employee not found' });
  res.status(204).end();
}

export function importBulk(req, res) {
  const { rows } = req.body;
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: 'rows must be a non-empty array' });
  }
  res.json(employeeService.importEmployees(rows));
}
