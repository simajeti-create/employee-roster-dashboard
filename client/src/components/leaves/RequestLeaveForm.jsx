import { useState } from 'react';

const emptyForm = { leave_type: 'casual', start_date: '', end_date: '', reason: '' };

// Employee-facing form: the request is filed under the signed-in employee and waits for manager approval.
export default function RequestLeaveForm({ onSave, onCancel }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.start_date || !form.end_date) {
      setError('Start date and end date are required.');
      return;
    }
    if (form.end_date < form.start_date) {
      setError('End date cannot be before start date.');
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
        <label>Leave type</label>
        <select value={form.leave_type} onChange={(e) => update('leave_type', e.target.value)}>
          <option value="sick">Sick</option>
          <option value="casual">Casual</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
        </select>
      </div>
      <div className="form-row">
        <div className="field">
          <label>Start date</label>
          <input type="date" value={form.start_date} onChange={(e) => update('start_date', e.target.value)} />
        </div>
        <div className="field">
          <label>End date</label>
          <input type="date" value={form.end_date} onChange={(e) => update('end_date', e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label>Reason (optional)</label>
        <textarea rows={2} value={form.reason} onChange={(e) => update('reason', e.target.value)} />
      </div>
      <p className="text-xs text-gray-400 m-0 mb-3">Your manager will review this request. It counts as leave once approved.</p>
      {error && <p className="error-text">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Sending…' : 'Send request'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
