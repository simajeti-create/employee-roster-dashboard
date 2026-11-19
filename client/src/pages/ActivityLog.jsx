import { useEffect, useMemo, useState } from 'react';
import * as adminApi from '../api/admin.js';

const ROLE_LABELS = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', employee: 'Employee' };

const TYPES = [
  { key: '',         label: 'All actions',      test: () => true },
  { key: 'leave',    label: 'Leave requests & approvals', test: (a) => /leave$/.test(a) },
  { key: 'import',   label: 'Excel imports',    test: (a) => a.startsWith('Imported') },
  { key: 'export',   label: 'Excel exports',    test: (a) => a.startsWith('Exported') },
  { key: 'password', label: 'Password changes', test: (a) => /password$/.test(a) },
];

// Timestamps are stored in UTC without a zone marker.
function when(ts) {
  return new Date(`${ts.replace(' ', 'T')}Z`).toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function ActivityLog() {
  const [rows, setRows] = useState(null);
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState('');
  const [type, setType] = useState('');

  useEffect(() => { adminApi.listUsers().then(setUsers); }, []);
  useEffect(() => {
    adminApi.listAudit(username ? { username } : {}).then(setRows);
  }, [username]);

  const shown = useMemo(() => {
    const test = TYPES.find((t) => t.key === type).test;
    return (rows ?? []).filter((r) => test(r.action));
  }, [rows, type]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4 flex-wrap">
        <h2 className="font-grotesk text-xl font-bold m-0" style={{ color: '#1a1a2e' }}>Activity log</h2>
        <div className="flex items-center gap-3 ml-auto flex-wrap">
          <select className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 text-gray-600 w-auto" value={username} onChange={(e) => setUsername(e.target.value)}>
            <option value="">All users</option>
            {users.map((u) => <option key={u.username} value={u.username}>{u.username}</option>)}
          </select>
          <select className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 text-gray-600 w-auto" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E6E4EF' }}>
        {rows === null ? <p className="text-gray-400 text-sm">Loading…</p> : shown.length === 0 ? (
          <p className="empty-state">No matching activity yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="soft-table">
              <thead><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="text-sm font-mono-data text-gray-500">{when(r.created_at)}</td>
                    <td className="text-sm font-medium" style={{ color: '#1a1a2e' }}>{r.username}</td>
                    <td className="text-sm text-gray-500">{ROLE_LABELS[r.role] ?? r.role}</td>
                    <td className="text-sm" style={{ color: '#1a1a2e' }}>{r.action}</td>
                    <td className="text-xs text-gray-500" style={{ maxWidth: 420, wordBreak: 'break-word' }}>{r.detail ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
