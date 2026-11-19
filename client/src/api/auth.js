import { get, post } from './client.js';

export function login(username, password) {
  return post('/auth/login', { username, password });
}

export function changePassword(username, oldPassword, newPassword) {
  return post('/auth/change-password', { username, old_password: oldPassword, new_password: newPassword });
}

export function getMe() {
  return get('/auth/me');
}
