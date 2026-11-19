import { useState } from 'react';
import * as employeesApi from '../../api/employees.js';

const emptyForm = {
  name: '',
  department: '',
  role: '',
  default_shift_start: '',
  default_shift_end: '',
  employment_status: 'active',
  email: '',
  project_name: '',
  employee_code: '',
  business: '',
  offering_portfolio: '',
  service_offering: '',
  project_wbs: '',
  entity: '',
  usi_leader_name: '',
  usi_leader_email: '',
  login_username: '',
};

// Super admin sets a new password for this employee's login (for when they forget it).
function ResetPassword({ employee }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  async function apply() {
    setBusy(true);
    setMessage(null);
    try {
      const { username } = await employeesApi.resetPassword(employee.id, password);
      setMessage({ ok: true, text: `Password for ${username} was reset. Share the new password with them.` });
      setPassword('');
      setOpen(false);
    } catch (err) {
      setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      <label>Password for {employee.login_username}</label>
      {open ? (
        <div className="flex gap-2">
          <input
            type="text"
            autoComplete="off"
            placeholder="New password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (password && !busy) apply(); } }}
          />
          <button type="button" className="primary" disabled={busy || !password} onClick={apply} style={{ whiteSpace: 'nowrap' }}>
            {busy ? 'Saving…' : 'Set password'}
          </button>
          <button type="button" onClick={() => { setOpen(false); setPassword(''); setMessage(null); }}>Cancel</button>
        </div>
      ) : (
        <div>
          <button type="button" onClick={() => setOpen(true)}>Reset password</button>
        </div>
      )}
      {message && (
        <p className={message.ok ? 'text-sm' : 'error-text'} style={message.ok ? { color: '#1C9A6C' } : undefined}>{message.text}</p>
      )}
    </div>
  );
}

export default function EmployeeForm({ initial, onSave, onCancel }) {
  const isEdit = Boolean(initial?.id);
  const [form, setForm] = useState(
    initial
      ? { ...emptyForm, ...initial, email: initial.email ?? '', project_name: initial.project_name ?? '', employee_code: initial.employee_code ?? '',
        business: initial.business ?? '', offering_portfolio: initial.offering_portfolio ?? '',
        service_offering: initial.service_offering ?? '', project_wbs: initial.project_wbs ?? '',
        entity: initial.entity ?? '', usi_leader_name: initial.usi_leader_name ?? '', usi_leader_email: initial.usi_leader_email ?? '',
        login_username: initial.login_username ?? '' }
      : emptyForm
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name || !form.department || !form.role) {
      setError('Name, department, and role are required.');
      return;
    }
    if (!isEdit && (!form.email || !form.project_name)) {
      setError('Email ID and Project Name are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="field">
        <label>Name</label>
        <input value={form.name} onChange={(e) => update('name', e.target.value)} />
      </div>
      <div className="field">
        <label>Emp No.</label>
        <input value={form.employee_code} onChange={(e) => update('employee_code', e.target.value)} />
      </div>
      <div className="field">
        <label>Department</label>
        <input value={form.department} onChange={(e) => update('department', e.target.value)} />
      </div>
      <div className="field">
        <label>Role</label>
        <input value={form.role} onChange={(e) => update('role', e.target.value)} />
        <p className="text-xs text-gray-400 mt-1 mb-0">
          Set the role to &quot;Manager&quot; and this employee&apos;s login can approve or reject leave requests.
        </p>
      </div>
      <div className="form-row">
        <div className="field">
          <label>Default shift start</label>
          <input
            type="time"
            value={form.default_shift_start || ''}
            onChange={(e) => update('default_shift_start', e.target.value)}
          />
        </div>
        <div className="field">
          <label>Default shift end</label>
          <input
            type="time"
            value={form.default_shift_end || ''}
            onChange={(e) => update('default_shift_end', e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label>Email ID{!isEdit && ' *'}</label>
        <input
          type="email"
          value={form.email}
          onChange={(e) => update('email', e.target.value)}
          required={!isEdit}
        />
      </div>
      <div className="field">
        <label>Project Name{!isEdit && ' *'}</label>
        <input
          value={form.project_name}
          onChange={(e) => update('project_name', e.target.value)}
        />
      </div>
      <div className="field">
        <label>Business</label>
        <input value={form.business} onChange={(e) => update('business', e.target.value)} />
      </div>
      <div className="field">
        <label>Offering Portfolio</label>
        <input value={form.offering_portfolio} onChange={(e) => update('offering_portfolio', e.target.value)} />
      </div>
      <div className="field">
        <label>Service Offering</label>
        <input value={form.service_offering} onChange={(e) => update('service_offering', e.target.value)} />
      </div>
      <div className="field">
        <label>Project/ Client WBS</label>
        <input value={form.project_wbs} onChange={(e) => update('project_wbs', e.target.value)} />
      </div>
      <div className="field">
        <label>Entity</label>
        <input value={form.entity} onChange={(e) => update('entity', e.target.value)} />
      </div>
      <div className="field">
        <label>USI Engagement leader Name</label>
        <input value={form.usi_leader_name} onChange={(e) => update('usi_leader_name', e.target.value)} />
      </div>
      <div className="field">
        <label>USI Engagement leader Email ID</label>
        <input type="email" value={form.usi_leader_email} onChange={(e) => update('usi_leader_email', e.target.value)} />
      </div>
      <div className="field">
        <label>Login username (optional)</label>
        <input
          value={form.login_username}
          placeholder={isEdit ? 'No login yet' : form.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'Created from the name'}
          onChange={(e) => update('login_username', e.target.value)}
        />
        <p className="text-xs text-gray-400 mt-1 mb-0">
          {isEdit
            ? 'Their first password is the same as this username. They can change it from the login page with Reset password.'
            : 'Left blank, it is created from the name, and the first password is the same as the username. They can change it with Reset password on the login page.'}
        </p>
      </div>
      {isEdit && initial.login_username && <ResetPassword employee={initial} />}
      <div className="field">
        <label>Employment status</label>
        <select
          value={form.employment_status}
          onChange={(e) => update('employment_status', e.target.value)}
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      {error && <p className="error-text">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
