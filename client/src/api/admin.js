import { get } from './client.js';

export function listAudit(params = {}) {
  const query = new URLSearchParams(params).toString();
  return get(`/admin/audit${query ? `?${query}` : ''}`);
}

export function listUsers() {
  return get('/admin/users');
}
