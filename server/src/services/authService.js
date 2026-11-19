import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import db from '../db/connection.js';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

// Passwords are stored as scrypt hashes, never in plain text.
const USERS = [
  {
    username: 'super admin',
    role: 'super_admin',
    salt: '5d7dd94b55bd64507c53b7079830689d',
    hash: '16488304a179069a7f38337445a800cb546ddadc5650ed4a64a939029cfbb6274a30fa630747cb59774122164c7f05f7ffb6363e3c65e3eae43159f070cb98f6',
  },
  {
    username: 'admin',
    role: 'admin',
    salt: '949cd6f6f2a5c44b51db2b3ff85bec08',
    hash: 'c313090c4eb4f303396c00a989a60443b6787ebd0b17d0a6ab046c3a4069506bd75e34b6dce596e50fb4f1043743f3936785d7470292f7e841294be1941d08d6',
  },
  {
    username: 'manager',
    role: 'manager',
    salt: '90b2c6b242e6b467a8a44ef97c8ca276',
    hash: '771f32cea279697931854d7278f482217a1408bc587c641a0b2aaab106f36ca0566c762cf3ee79508e2b9f381e08055b93c612f3acb59620e3b5253e44ad8dbe',
  },
  {
    username: 'Emp01',
    role: 'employee',
    salt: '61bfc2470530d77cde760f321ad049e8',
    hash: '62611094d221c8b084fec7dc6a582d557320b762d7aa5b7fb62d8aa32a6e566eccd82bd079572de53fc605e7722272b5aaca840995e751aa2c149ac4e69558ff',
  },
  {
    username: 'Emp02',
    role: 'employee',
    salt: 'f82bba1c42984386dbd64f7b071d8431',
    hash: '494ee5c099f90f39001d9ef7c701f1b8cf4fb9810b0b37a83277ac7149658a7db3f79e5b31222031ae4bf76097eb5924ccc5a86623c73c1beb80c6bfbb65165e',
  },
];

// The signing secret lives next to the database so sessions survive server restarts.
function loadSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
  const file = join(dir, 'auth_secret');
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, randomBytes(32).toString('hex'));
  }
  return readFileSync(file, 'utf8').trim();
}

const SECRET = loadSecret();

const sign = (payload) => createHmac('sha256', SECRET).update(payload).digest('base64url');

// Built-in logins first, then any active employee whose record carries a login username.
// Those start with the login name as their password until they reset it.
// An employee login whose employee record has the role "Manager" acts as a manager (approves leave).
const findUser = (username) => {
  const name = String(username ?? '').trim().toLowerCase();
  if (!name) return undefined;
  let user = USERS.find((u) => u.username.toLowerCase() === name);
  if (!user) {
    const emp = db.prepare(
      "SELECT login_username FROM employees WHERE lower(login_username) = ? AND employment_status = 'active'"
    ).get(name);
    if (!emp) return undefined;
    user = { username: emp.login_username, role: 'employee', defaultPassword: emp.login_username };
  }
  if (user.role !== 'employee') return user;
  const linked = db.prepare('SELECT role FROM employees WHERE lower(login_username) = ?').get(name);
  const isManager = String(linked?.role ?? '').trim().toLowerCase() === 'manager';
  return isManager ? { ...user, role: 'manager' } : user;
};

// The signed-in user as they are right now, so role changes, unlinking and deactivation apply
// to sessions that are already open. Null if the login no longer exists.
export function resolveUser(username) {
  const user = findUser(username);
  return user ? { username: user.username, role: user.role } : null;
}

// A password changed after setup (stored in the database) replaces the default one.
function credentialsFor(user) {
  const saved = db.prepare('SELECT salt, hash FROM user_passwords WHERE username = ?').get(user.username);
  if (saved) return saved;
  if (user.defaultPassword) {
    return { salt: 'default', hash: scryptSync(user.defaultPassword, 'default', 64).toString('hex') };
  }
  return user;
}

// True for the fixed accounts that are not employee logins (admins, manager).
export function isReservedLogin(username) {
  const name = String(username ?? '').trim().toLowerCase();
  return USERS.some((u) => u.role !== 'employee' && u.username.toLowerCase() === name);
}

export function verifyLogin(username, password) {
  const user = findUser(username);
  // Hash even for unknown users so response time doesn't reveal which usernames exist.
  const creds = user ? credentialsFor(user) : null;
  const actual = scryptSync(String(password ?? ''), creds?.salt ?? '00', 64);
  if (!user) return null;
  const expected = Buffer.from(creds.hash, 'hex');
  if (!timingSafeEqual(actual, expected)) return null;
  return { username: user.username, role: user.role };
}

export const MIN_PASSWORD_LENGTH = 8;

// Returns an error message if the password is unacceptable, else null.
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `New password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (password !== password.trim()) return 'New password cannot start or end with a space';
  return null;
}

// Saves a new password for a built-in login. Returns false if there is no such login.
export function setPassword(username, newPassword) {
  const user = findUser(username);
  if (!user) return false;
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(newPassword, salt, 64).toString('hex');
  db.prepare(`
    INSERT INTO user_passwords (username, salt, hash, updated_at) VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(username) DO UPDATE SET salt = excluded.salt, hash = excluded.hash, updated_at = excluded.updated_at
  `).run(user.username, salt, hash);
  return true;
}

export function canonicalUsername(username) {
  return findUser(username)?.username ?? null;
}

// Accounts without their password hashes, for the super admin users list.
export function listUsers() {
  const roleOf = (username, fallback) => findUser(username)?.role ?? fallback;
  const builtIn = USERS.map(({ username, role }) => ({ username, role: roleOf(username, role) }));
  const known = new Set(builtIn.map((u) => u.username.toLowerCase()));
  const linked = db.prepare('SELECT login_username FROM employees WHERE login_username IS NOT NULL ORDER BY login_username').all()
    .filter((e) => !known.has(e.login_username.toLowerCase()))
    .map((e) => ({ username: e.login_username, role: roleOf(e.login_username, 'employee') }));
  return [...builtIn, ...linked];
}

export function issueToken(user) {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token) {
  const [payload, sig] = String(token ?? '').split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!(data.exp > Date.now())) return null;
    return { username: data.username, role: data.role };
  } catch {
    return null;
  }
}
