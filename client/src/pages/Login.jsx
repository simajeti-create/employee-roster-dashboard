import { useState } from 'react';
import * as authApi from '../api/auth.js';
import { setToken } from '../api/client.js';

export default function Login({ onLoggedIn }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'reset'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function switchMode(next) {
    setMode(next);
    setError('');
    setPassword('');
    setNewPassword('');
    setConfirm('');
  }

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError(mode === 'reset' ? 'Enter your username and current password.' : 'Enter your username and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { token, user } = await authApi.login(username.trim(), password.trim());
      setToken(token);
      onLoggedIn(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e) {
    e.preventDefault();
    if (!username.trim() || !password || !newPassword) {
      setError('Fill in every field.');
      return;
    }
    if (newPassword !== confirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authApi.changePassword(username.trim(), password, newPassword);
      setNotice('Password updated. Sign in with your new password.');
      switchMode('signin');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const resetting = mode === 'reset';

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(160deg, #14141F 0%, #2A1F5C 100%)' }}
    >
      <form
        onSubmit={resetting ? submitReset : submit}
        className="bg-white w-full rounded-2xl shadow-2xl"
        style={{ maxWidth: 400, padding: 32 }}
      >
        <div className="flex items-center gap-3 mb-6">
          <div
            className="flex items-center justify-center font-grotesk font-bold text-white text-sm"
            style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg, #6C4CF1 0%, #9B7CFB 100%)' }}
          >
            IR
          </div>
          <div>
            <h1 className="font-grotesk font-bold m-0" style={{ fontSize: 20, color: '#1a1a2e' }}>IAM Ops</h1>
            <p className="m-0 text-sm text-gray-400">
              {resetting ? 'Reset your password' : 'Sign in to Roster & Allowances'}
            </p>
          </div>
        </div>

        <div className="field">
          <label htmlFor="login-user">Username</label>
          <input
            id="login-user"
            autoFocus
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="login-pass">{resetting ? 'Current password' : 'Password'}</label>
          <input
            id="login-pass"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {resetting && (
          <>
            <div className="field">
              <label htmlFor="login-new">New password</label>
              <input
                id="login-new"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="login-confirm">Confirm new password</label>
              <input
                id="login-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            <p className="text-xs text-gray-400 mt-0">At least 8 characters. New logins start with their username as the password. If you don&apos;t know your current password, ask a super admin to reset it.</p>
          </>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}
        {notice && !resetting && !error && <p className="text-sm" style={{ color: '#1C9A6C' }} role="status">{notice}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full mt-2 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: 'linear-gradient(135deg, #6C4CF1, #9B7CFB)', border: 'none' }}
        >
          {resetting ? (busy ? 'Updating…' : 'Reset password') : busy ? 'Signing in…' : 'Sign in'}
        </button>

        <button
          type="button"
          onClick={() => { setNotice(''); switchMode(resetting ? 'signin' : 'reset'); }}
          className="w-full mt-3 text-sm font-medium"
          style={{ background: 'none', border: 'none', color: '#6C4CF1' }}
        >
          {resetting ? 'Back to sign in' : 'Reset password'}
        </button>
      </form>
    </div>
  );
}
