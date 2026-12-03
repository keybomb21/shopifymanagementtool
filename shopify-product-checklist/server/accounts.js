import { ensureProfileStorage, memberName } from './profiles.js';
import { ProductError } from './products.js';
import { hashToken } from './qa-team.js';

const cookieName = '__Host-shelfrelay';
const tokenPattern = /^[a-f0-9]{64}$/;
const recoveryTokenPattern = /^[a-f0-9]{56}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = new Set(['admin', 'product-manager', 'marketing']);
async function ensureRoles(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_role_sets (email TEXT PRIMARY KEY, roles TEXT NOT NULL)').run();
}
function roleSet(input) {
  const values = Array.isArray(input.roles) ? [...new Set(input.roles)] : [input.role];
  if (!values.length || values.some(role => !roles.has(role))) throw new ProductError('Choose at least one valid role.');
  return values;
}
function primaryRole(values) { return values.includes('admin') ? 'admin' : 'product-manager'; }
function withRoles(row) {
  if (!row) return row;
  let values;
  try { values = JSON.parse(row.roleSet); } catch { values = null; }
  const { roleSet: ignored, ...account } = row;
  return { ...account, roles: Array.isArray(values) && values.length ? values : [row.role] };
}
export function canManageProducts(viewer) {
  return viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('product-manager');
}
export function canMarket(viewer) {
  return viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('marketing');
}
const day = 24 * 60 * 60 * 1000;
const sessionDuration = 7 * day;
const resetGrantDuration = 10 * 60 * 1000;
const resetLinkProblem = 'This password reset link is invalid, expired, or already used. Ask your admin for a new one.';
const temporaryPasswordProblem = 'Your temporary password is invalid or expired. Ask your admin for a new one.';

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const unhex = value => Uint8Array.from(value.match(/.{2}/g), pair => Number.parseInt(pair, 16));
const randomHex = size => hex(crypto.getRandomValues(new Uint8Array(size)));

function emailAddress(input) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 254 || !emailPattern.test(email)) throw new ProductError('Enter a valid email address.');
  return email;
}

function password(input, registration = false) {
  if (typeof input !== 'string' || !input || input.length > 128 || (registration && input.length < 15)) {
    throw new ProductError(registration ? 'Use a password between 15 and 128 characters.' : 'Email or password is incorrect.', registration ? 400 : 401);
  }
  return input;
}

function authSettings(env) {
  const url = env.SUPABASE_URL?.trim() ?? '';
  const key = env.SUPABASE_SECRET_KEY?.trim() ?? '';
  return {
    url: /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ? url : '',
    key: /^sb_secret_[a-zA-Z0-9_-]+$/.test(key) ? key : ''
  };
}

async function authRequest(env, path, body, { method = 'POST', recovery = '' } = {}) {
  const settings = authSettings(env);
  if (!settings.url || !settings.key) throw new ProductError('The password provider has not been set up.', 503);
  const url = new URL('/auth/v1/' + path, settings.url);
  const response = await fetch(url, {
    method,
    headers: { apikey: settings.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'manual',
    signal: AbortSignal.timeout(10000)
  }).catch(() => {
    throw new ProductError(recovery === 'email' ? 'The email service could not be reached. Try again shortly.' : 'The sign-in provider is temporarily unavailable.', 503);
  });
  const result = await response.json().catch(() => ({}));
  if (response.ok) return result;
  const code = result.error_code ?? result.code;
  if (response.status === 429) throw new ProductError('Too many attempts. Try again in 15 minutes.', 429);
  if (code === 'weak_password') throw new ProductError('Choose a stronger password.', 400);
  if (recovery === 'email') {
    throw new ProductError('Supabase could not send the reset email. Check Auth email delivery and try again.', 503);
  }
  if (recovery === 'verify' && [400, 401, 403, 404, 422].includes(response.status)) {
    throw new ProductError(resetLinkProblem, 403);
  }
  if (code === 'same_password') throw new ProductError('Choose a password different from your current one.', 400);
  if (recovery) throw new ProductError('The password provider is temporarily unavailable.', 503);
  if (code === 'invalid_credentials' || code === 'email_not_confirmed') return null;
  if (code === 'email_exists' || code === 'user_already_exists') return null;
  throw new ProductError('The sign-in provider is temporarily unavailable.', 503);
}

async function createPasswordAccount(env, email, password, registrationId) {
  // The invitation was delivered to the email address by an admin and verified by ShelfRelay.
  const created = await authRequest(env, 'admin/users', {
    email,
    password,
    email_confirm: true,
    app_metadata: { shelfrelay_registration: registrationId }
  });
  // An earlier attempt may have created the password account before the local database finished.
  const account = created ?? (await authRequest(env, 'token?grant_type=password', { email, password }))?.user;
  if (!account?.id || account.email?.toLowerCase() !== email || account.app_metadata?.shelfrelay_registration !== registrationId) {
    throw new ProductError('Registration could not be completed. If retrying, use the same invitation and password.', 409);
  }
  return account.id;
}

function sessionCookie(token, seconds) {
  return `${cookieName}=${token}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

async function requestSessionKey(request) {
  const cookie = request.headers.get('Cookie')?.split(';').find(part => part.trim().startsWith(cookieName + '='));
  const token = cookie?.trim().slice(cookieName.length + 1);
  return tokenPattern.test(token ?? '') ? hashToken(token) : null;
}

export async function accountViewer(request, db) {
  const key = await requestSessionKey(request);
  if (!key) return null;
  await ensureProfileStorage(db);
  await ensureRoles(db);
  return withRoles((await db.prepare(`SELECT a.id, a.email, a.name, a.role, r.roles AS roleSet, p.original_name AS originalName,
    p.avatar_version AS avatarVersion FROM shelfrelay_sessions s
    JOIN shelfrelay_accounts a ON a.id = s.account_id
    LEFT JOIN shelfrelay_profiles p ON p.account_id = a.id
    LEFT JOIN shelfrelay_role_sets r ON r.email = a.email
    WHERE s.token_hash = ? AND s.expires_at > ? AND a.active = 1`).bind(key, Date.now()).first()) ?? null);
}

export function requireAccount(viewer, admin = false) {
  if (!viewer) throw new ProductError('Sign in to access the team workspace.', 401, 'account-sign-in');
  if (admin && viewer.role !== 'admin') throw new ProductError('An admin account is required.', 403);
  return viewer;
}

export async function accountLabels(db) {
  await ensureProfileStorage(db);
  await ensureRoles(db);
  const rows = await db.prepare(`SELECT a.id, a.name, a.active, a.role, r.roles AS roleSet, p.original_name AS originalName FROM shelfrelay_accounts a
    LEFT JOIN shelfrelay_profiles p ON p.account_id = a.id LEFT JOIN shelfrelay_role_sets r ON r.email = a.email ORDER BY a.name, a.id`).all();
  return rows.results.map(withRoles);
}

async function rateLimit(request, db, purpose, email) {
  const duration = 15 * 60 * 1000;
  const now = Date.now();
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const [ipHash, emailHash] = await Promise.all([hashToken(ip), hashToken(email)]);
  const statement = `INSERT INTO shelfrelay_attempts (key, attempts, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE WHEN expires_at <= ? THEN 1 ELSE MIN(attempts + 1, 101) END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    RETURNING attempts`;
  const [ipResult, emailResult] = await db.batch([ipHash, emailHash].map((id, index) =>
    db.prepare(statement).bind(`${purpose}:${index}:${id}`, now + duration, now, now)));
  if (ipResult.results[0].attempts > 40 || emailResult.results[0].attempts > 10) {
    throw new ProductError('Too many attempts. Try again in 15 minutes.', 429);
  }
}

function publicAccount(account) {
  return { id: account.id, name: account.name, email: account.email, role: account.role, roles: withRoles(account).roles };
}

async function ensureResetStorage(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_password_resets (
    account_id TEXT PRIMARY KEY REFERENCES shelfrelay_accounts(id),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    claimed_at INTEGER,
    password_changed_at INTEGER
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_temporary_passwords (
      account_id TEXT PRIMARY KEY REFERENCES shelfrelay_accounts(id),
      password_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      claimed_at INTEGER
    )`)
  ]);
}

async function startSession(db, account, status = 200, authenticatedAt = null) {
  const now = Date.now();
  const token = randomHex(32);
  const digest = await hashToken(token);
  const insert = authenticatedAt === null
    ? db.prepare('INSERT INTO shelfrelay_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
      .bind(digest, account.id, now + sessionDuration)
    : db.prepare(`INSERT INTO shelfrelay_sessions (token_hash, account_id, expires_at)
      SELECT ?, a.id, ? FROM shelfrelay_accounts a
      LEFT JOIN shelfrelay_password_resets r ON r.account_id = a.id
      WHERE a.id = ? AND a.active = 1 AND COALESCE(r.password_changed_at, 0) < ?
      AND (r.claimed_at IS NULL OR r.claimed_at <= ?)
      AND NOT EXISTS (SELECT 1 FROM shelfrelay_temporary_passwords WHERE account_id = a.id)`)
      .bind(digest, now + sessionDuration, account.id, authenticatedAt, now - resetGrantDuration);
  await ensureWelcomeStorage(db);
  const [, , result] = await db.batch([
    db.prepare('DELETE FROM shelfrelay_sessions WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM shelfrelay_attempts WHERE expires_at <= ?').bind(now),
    insert,
    startWelcomePeriod(db, account.id, digest, now)
  ]);
  if (result.meta.changes !== 1) throw new ProductError('Sign-in could not be completed. Please try again.', 401);
  await ensureRoles(db);
  const stored = await db.prepare('SELECT roles AS roleSet FROM shelfrelay_role_sets WHERE email = ?').bind(account.email).first();
  return { body: { viewer: publicAccount({ ...account, ...stored }) }, status, cookie: sessionCookie(token, sessionDuration / 1000) };
}

async function login(request, env, input) {
  const { DB: db } = env;
  const email = emailAddress(input.email);
  const value = password(input.password);
  await rateLimit(request, db, 'login', email);
  await ensureResetStorage(db);
  const account = await db.prepare(`SELECT a.id, a.email, a.name, a.role, a.auth_id,
    t.password_hash, t.expires_at, t.claimed_at FROM shelfrelay_accounts a
    LEFT JOIN shelfrelay_temporary_passwords t ON t.account_id = a.id
    WHERE a.email = ? AND a.active = 1`).bind(email).first();
  if (account?.password_hash) {
    const digest = await hashToken(value);
    if (!crypto.subtle.timingSafeEqual(unhex(digest), unhex(account.password_hash))) {
      throw new ProductError('Email or password is incorrect.', 401);
    }
    if (account.expires_at <= Date.now() || account.claimed_at !== null) throw new ProductError(temporaryPasswordProblem, 403);
    return { body: { passwordChangeRequired: true } };
  }
  const authenticatedAt = Date.now();
  const passwordSession = await authRequest(env, 'token?grant_type=password', { email, password: value });
  if (!account || passwordSession?.user?.id !== account.auth_id) {
    throw new ProductError('Email or password is incorrect.', 401);
  }
  return startSession(db, account, 200, authenticatedAt);
}

async function issueTemporaryPassword(env, viewer, input) {
  const { DB: db } = env;
  if (typeof input.id !== 'string' || input.id.length > 64 || input.id === viewer.id) {
    throw new ProductError('Choose another active team member.');
  }
  const settings = authSettings(env);
  if (!settings.url || !settings.key) throw new ProductError('The password provider has not been set up.', 503);
  await ensureResetStorage(db);
  const temporaryPassword = randomHex(16).match(/.{8}/g).join('-');
  const digest = await hashToken(temporaryPassword);
  const now = Date.now();
  const expiresAt = now + day;
  const availableSince = now - resetGrantDuration;
  const issued = `EXISTS (SELECT 1 FROM shelfrelay_temporary_passwords WHERE account_id = ? AND password_hash = ?)`;
  const [result] = await db.batch([
    db.prepare(`INSERT INTO shelfrelay_temporary_passwords (account_id, password_hash, expires_at)
      SELECT a.id, ?, ? FROM shelfrelay_accounts a WHERE a.id = ? AND a.active = 1
      AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 1 AND role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM shelfrelay_password_resets WHERE account_id = a.id AND claimed_at > ?)
      ON CONFLICT(account_id) DO UPDATE SET password_hash = excluded.password_hash,
        expires_at = excluded.expires_at, claimed_at = NULL
      WHERE claimed_at IS NULL OR claimed_at <= ?`)
      .bind(digest, expiresAt, input.id, viewer.id, availableSince, availableSince),
    db.prepare(`DELETE FROM shelfrelay_sessions WHERE account_id = ? AND ${issued}`)
      .bind(input.id, input.id, digest)
  ]);
  if (result.meta.changes !== 1) throw new ProductError('Could not issue a temporary password. Check that the member is active and no reset is in progress.', 409);
  return { status: 201, body: { temporaryPassword, expiresAt } };
}

async function updateProviderPassword(env, account, value) {
  await authRequest(env, 'admin/users/' + encodeURIComponent(account.auth_id), { password: value }, { method: 'PUT', recovery: 'update' });
}

async function finishTemporaryPassword(request, env, input) {
  const { DB: db } = env;
  const email = emailAddress(input.email);
  const value = password(input.password, true);
  const temporary = password(input.temporaryPassword);
  if (temporary === value) throw new ProductError('Choose a password different from your temporary password.');
  await rateLimit(request, db, 'change-temporary-password', email);
  await ensureResetStorage(db);
  const digest = await hashToken(temporary);
  const now = Date.now();
  const claim = await db.prepare(`UPDATE shelfrelay_temporary_passwords SET claimed_at = ?
    WHERE account_id = (SELECT id FROM shelfrelay_accounts WHERE email = ? AND active = 1)
    AND password_hash = ? AND expires_at > ? AND claimed_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM shelfrelay_password_resets r
      WHERE r.account_id = shelfrelay_temporary_passwords.account_id AND r.claimed_at > ?)
    RETURNING account_id`).bind(now, email, digest, now, now - resetGrantDuration).first();
  if (!claim) throw new ProductError(temporaryPasswordProblem, 403);
  const account = await db.prepare('SELECT auth_id FROM shelfrelay_accounts WHERE id = ? AND active = 1').bind(claim.account_id).first();
  if (!account) throw new ProductError(temporaryPasswordProblem, 403);
  try {
    await updateProviderPassword(env, account, value);
  } catch (error) {
    if (error instanceof ProductError && [400, 429].includes(error.status)) {
      await db.prepare('UPDATE shelfrelay_temporary_passwords SET claimed_at = NULL WHERE account_id = ? AND password_hash = ?')
        .bind(claim.account_id, digest).run();
    }
    throw error;
  }
  await db.batch([
    db.prepare(`INSERT INTO shelfrelay_password_resets (account_id, token_hash, expires_at, password_changed_at)
      VALUES (?, ?, 0, ?) ON CONFLICT(account_id) DO UPDATE SET
      expires_at = 0, claimed_at = NULL, password_changed_at = excluded.password_changed_at`)
      .bind(claim.account_id, digest, Date.now()),
    db.prepare('DELETE FROM shelfrelay_temporary_passwords WHERE account_id = ? AND password_hash = ?').bind(claim.account_id, digest),
    db.prepare('DELETE FROM shelfrelay_sessions WHERE account_id = ?').bind(claim.account_id)
  ]);
  return { body: { ok: true } };
}

async function emailPasswordReset(request, env, input) {
  const { DB: db } = env;
  if (typeof input.id !== 'string' || input.id.length > 64) throw new ProductError('Choose a team member.');
  const member = await db.prepare('SELECT email FROM shelfrelay_accounts WHERE id = ? AND active = 1').bind(input.id).first();
  if (!member) throw new ProductError('Choose an active team member.', 404);
  await rateLimit(request, db, 'send-password-reset', member.email);

  const callback = new URL('/', request.url);
  const query = new URLSearchParams({ redirect_to: callback.href });
  await authRequest(env, 'recover?' + query, { email: member.email }, { recovery: 'email' });
  return { body: { ok: true } };
}

async function finishPasswordReset(request, env, input) {
  const { DB: db } = env;
  const value = password(input.password, true);
  if (typeof input.token !== 'string' || !recoveryTokenPattern.test(input.token)) throw new ProductError(resetLinkProblem, 403);
  await rateLimit(request, db, 'finish-password-reset', input.token);
  await ensureResetStorage(db);
  const digest = await hashToken(input.token);
  const saved = await db.prepare('SELECT account_id FROM shelfrelay_password_resets WHERE token_hash = ? AND expires_at > ?')
    .bind(digest, Date.now()).first();
  if (!saved) {
    const { user } = await authRequest(env, 'verify', { type: 'recovery', token_hash: input.token }, { recovery: 'verify' });
    if (!user?.id) throw new ProductError(resetLinkProblem, 403);
    const now = Date.now();
    // Keep a short-lived, hashed grant so a rejected password can be corrected after Supabase consumes the email token.
    await db.prepare(`INSERT INTO shelfrelay_password_resets (account_id, token_hash, expires_at)
      SELECT id, ?, ? FROM shelfrelay_accounts WHERE auth_id = ? AND active = 1
      ON CONFLICT(account_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at, claimed_at = NULL
      WHERE claimed_at IS NULL OR claimed_at <= ?`).bind(digest, now + resetGrantDuration, user.id, now - resetGrantDuration).run();
  }

  const now = Date.now();
  const claim = await db.prepare(`UPDATE shelfrelay_password_resets SET claimed_at = ?
    WHERE token_hash = ? AND expires_at > ? AND claimed_at IS NULL
    AND account_id IN (SELECT id FROM shelfrelay_accounts WHERE active = 1)
    AND NOT EXISTS (SELECT 1 FROM shelfrelay_temporary_passwords t
      WHERE t.account_id = shelfrelay_password_resets.account_id AND t.claimed_at > ?)
    RETURNING account_id`).bind(now, digest, now, now - resetGrantDuration).first();
  if (!claim) throw new ProductError(resetLinkProblem, 403);
  const account = await db.prepare('SELECT auth_id FROM shelfrelay_accounts WHERE id = ? AND active = 1').bind(claim.account_id).first();
  if (!account) throw new ProductError(resetLinkProblem, 403);
  try {
    await updateProviderPassword(env, account, value);
  } catch (error) {
    // An explicit password rejection is safe to retry. Leave uncertain results claimed.
    if (error instanceof ProductError && error.status === 400) {
      await db.prepare('UPDATE shelfrelay_password_resets SET claimed_at = NULL WHERE token_hash = ? AND claimed_at = ?')
        .bind(digest, now).run();
    }
    throw error;
  }

  await db.batch([
    db.prepare(`UPDATE shelfrelay_password_resets SET expires_at = 0, claimed_at = NULL, password_changed_at = ?
      WHERE token_hash = ? AND claimed_at = ?`).bind(Date.now(), digest, now),
    db.prepare('DELETE FROM shelfrelay_temporary_passwords WHERE account_id = ?').bind(claim.account_id),
    db.prepare('DELETE FROM shelfrelay_sessions WHERE account_id = ?').bind(claim.account_id)
  ]);
  return { body: { ok: true } };
}

function setupIssues(env) {
  const settings = authSettings(env);
  const issues = [];
  if (!settings.url) issues.push('SUPABASE_URL');
  if (!settings.key) issues.push('SUPABASE_SECRET_KEY');
  if (!emailPattern.test(env.SHELFRELAY_SETUP_EMAIL?.trim() ?? '')) issues.push('SHELFRELAY_SETUP_EMAIL');
  if (!tokenPattern.test(env.SHELFRELAY_SETUP_CODE?.trim() ?? '')) issues.push('SHELFRELAY_SETUP_CODE');
  return issues;
}

// Preserve the original eligibility marker, including any pending legacy
// welcomes. Keep an immutable first-login timestamp and dismiss per session.
const welcomeDuration = 30 * day;
async function ensureWelcomeStorage(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_member_welcome (account_id TEXT PRIMARY KEY REFERENCES shelfrelay_accounts(id))'),
    db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_welcome_periods (account_id TEXT PRIMARY KEY REFERENCES shelfrelay_accounts(id), first_login_at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_welcome_dismissals (token_hash TEXT PRIMARY KEY REFERENCES shelfrelay_sessions(token_hash) ON DELETE CASCADE)')
  ]);
}
function startWelcomePeriod(db, accountId, sessionKey, now) {
  return db.prepare(`INSERT OR IGNORE INTO shelfrelay_welcome_periods (account_id, first_login_at)
    SELECT w.account_id, MIN(s.expires_at) - ? FROM shelfrelay_member_welcome w
    JOIN shelfrelay_sessions s ON s.account_id = w.account_id
    WHERE w.account_id = ? AND EXISTS (SELECT 1 FROM shelfrelay_sessions current
      WHERE current.token_hash = ? AND current.account_id = w.account_id AND current.expires_at > ?)
    GROUP BY w.account_id`).bind(sessionDuration, accountId, sessionKey, now);
}
async function welcomePending(db, viewer, sessionKey, now = Date.now()) {
  if (!viewer || !sessionKey) return false;
  await ensureWelcomeStorage(db);
  // Legacy pending records have no creation date. Recover the earliest
  // available session start without extending an already established period.
  await startWelcomePeriod(db, viewer.id, sessionKey, now).run();
  return Boolean(await db.prepare(`SELECT p.account_id FROM shelfrelay_welcome_periods p
    JOIN shelfrelay_sessions s ON s.account_id = p.account_id
    WHERE p.account_id = ? AND s.token_hash = ? AND s.expires_at > ?
      AND p.first_login_at <= ? AND p.first_login_at + ? > ?
      AND NOT EXISTS (SELECT 1 FROM shelfrelay_welcome_dismissals d WHERE d.token_hash = s.token_hash)`)
    .bind(viewer.id, sessionKey, now, now, welcomeDuration, now).first());
}
async function dismissWelcome(db, viewer, sessionKey, now = Date.now()) {
  await ensureWelcomeStorage(db);
  if (!sessionKey) return;
  await db.prepare(`INSERT OR IGNORE INTO shelfrelay_welcome_dismissals (token_hash)
    SELECT s.token_hash FROM shelfrelay_sessions s JOIN shelfrelay_welcome_periods p ON p.account_id = s.account_id
    WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ?
      AND p.first_login_at <= ? AND p.first_login_at + ? > ?`)
    .bind(sessionKey, viewer.id, now, now, welcomeDuration, now).run();
}

async function register(request, env, input, bootstrap) {
  const { DB: db } = env;
  const email = emailAddress(input.email);
  const value = password(input.password, true);
  const token = input.code;
  await rateLimit(request, db, 'register', email);
  if (!tokenPattern.test(token ?? '')) throw new ProductError('Enter a valid invitation code.');
  const key = await hashToken(token);
  let invite;
  if (bootstrap) {
    const ready = setupIssues(env).length === 0 && email === env.SHELFRELAY_SETUP_EMAIL.trim().toLowerCase() &&
      crypto.subtle.timingSafeEqual(unhex(key), unhex(await hashToken(env.SHELFRELAY_SETUP_CODE.trim())));
    if (!ready || await db.prepare('SELECT id FROM shelfrelay_accounts LIMIT 1').first()) {
      throw new ProductError('The setup link is invalid or has already been used.', 403);
    }
    invite = { name: memberName(input.name), role: 'admin' };
  } else {
    invite = await db.prepare('SELECT name, role FROM shelfrelay_invites WHERE email = ? AND token_hash = ? AND expires_at > ?')
      .bind(email, key, Date.now()).first();
    if (!invite) throw new ProductError('The invitation is invalid or has expired.', 403);
  }
  await ensureWelcomeStorage(db);
  const account = { id: crypto.randomUUID(), email, name: invite.name, role: invite.role };
  const registrationId = await hashToken(`shelfrelay:registration:${email}`);
  const authId = await createPasswordAccount(env, email, value, registrationId);
  const now = Date.now();
  const insert = `INSERT OR IGNORE INTO shelfrelay_accounts (id, email, name, role, auth_id)`;
  const statement = bootstrap
    ? db.prepare(`${insert} SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM shelfrelay_accounts)`)
      .bind(account.id, email, account.name, account.role, authId)
    : db.prepare(`${insert} SELECT ?, email, name, role, ? FROM shelfrelay_invites
      WHERE email = ? AND token_hash = ? AND expires_at > ?`).bind(account.id, authId, email, key, now);
  const statements = [statement, db.prepare('INSERT OR IGNORE INTO shelfrelay_member_welcome (account_id) SELECT id FROM shelfrelay_accounts WHERE id = ?').bind(account.id)];
  if (!bootstrap) {
    statements.push(db.prepare(`DELETE FROM shelfrelay_invites WHERE token_hash = ?
      AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ?)`).bind(key, account.id));
  }
  const [result] = await db.batch(statements);
  if (result.meta.changes !== 1) throw new ProductError('The registration link has already been used or has expired.', 409);
  return startSession(db, account, 201);
}

async function issueInvite(db, input) {
  const email = emailAddress(input.email);
  const name = memberName(input.name);
  const selected = roleSet(input);
  const role = primaryRole(selected);
  const code = randomHex(32);
  const expiresAt = Date.now() + sessionDuration;
  const [result] = await db.batch([db.prepare(`INSERT INTO shelfrelay_invites (email, name, role, token_hash, expires_at)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE email = ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, role = excluded.role,
      token_hash = excluded.token_hash, expires_at = excluded.expires_at`)
    .bind(email, name, role, await hashToken(code), expiresAt, email),
    db.prepare(`INSERT INTO shelfrelay_role_sets (email, roles) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM shelfrelay_invites WHERE email = ?) AND NOT EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE email = ?) ON CONFLICT(email) DO UPDATE SET roles = excluded.roles`).bind(email, JSON.stringify(selected), email, email)]);
  if (result.meta.changes !== 1) throw new ProductError('An account already exists for this email address.', 409);
  return { body: { code, email, expiresAt }, status: 201 };
}

// Keep account IDs for historical product/QA attribution; removed accounts
// are not active members and cannot be restored via the regular access action.
async function ensureRemovedMembers(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_removed_members (
    account_id TEXT PRIMARY KEY REFERENCES shelfrelay_accounts(id),
    removed_at INTEGER NOT NULL,
    removed_by TEXT NOT NULL REFERENCES shelfrelay_accounts(id)
  )`).run();
}

async function removeMember(db, viewer, input) {
  if (!viewer || viewer.role !== 'admin') throw new ProductError('An admin account is required.', 403);
  if (typeof input.id !== 'string' || !input.id || input.id.length > 64) throw new ProductError('Choose a valid team member.');
  if (input.id === viewer.id) throw new ProductError('You cannot remove your own account.', 403);
  await ensureRemovedMembers(db);
  await ensureResetStorage(db);
  const now = Date.now();
  const authorized = `EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 1 AND role = 'admin')`;
  const removed = `EXISTS (SELECT 1 FROM shelfrelay_removed_members WHERE account_id = ?)`;
  const [result] = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO shelfrelay_removed_members (account_id, removed_at, removed_by)
      SELECT id, ?, ? FROM shelfrelay_accounts WHERE id = ? AND id <> ? AND ${authorized}`)
      .bind(now, viewer.id, input.id, viewer.id, viewer.id),
    db.prepare(`UPDATE shelfrelay_accounts SET active = 0 WHERE id = ? AND ${removed} AND ${authorized}`)
      .bind(input.id, input.id, viewer.id),
    ...['shelfrelay_sessions','shelfrelay_password_resets','shelfrelay_temporary_passwords'].map(table =>
      db.prepare(`DELETE FROM ${table} WHERE account_id = ? AND ${removed} AND ${authorized}`)
        .bind(input.id, input.id, viewer.id))
  ]);
  if (result.meta.changes !== 1) throw new ProductError('Member was not found, has already been removed, or your administrator access changed.', 409);
  return { body: { ok: true } };
}

async function manageAccount(db, viewer, input) {
  if (input.action === 'remove-member') return removeMember(db, viewer, input);
  await ensureRemovedMembers(db);
  if (input.action === 'cancel-invite') {
    const email = emailAddress(input.email);
    await db.batch([db.prepare('DELETE FROM shelfrelay_invites WHERE email = ?').bind(email), db.prepare('DELETE FROM shelfrelay_role_sets WHERE email = ? AND NOT EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE email = ?)').bind(email, email)]);
    return { body: { ok: true } };
  }
  if (input.id === viewer.id) throw new ProductError('Another admin must change your own access.', 403);
  const selected = roleSet(input);
  const role = primaryRole(selected);
  if (typeof input.id !== 'string' || typeof input.active !== 'boolean') {
    throw new ProductError('Choose a valid team member and role.');
  }
  const [result] = await db.batch([
    db.prepare(`UPDATE shelfrelay_accounts SET role = ?, active = ? WHERE id = ?
      AND NOT EXISTS (SELECT 1 FROM shelfrelay_removed_members WHERE account_id = shelfrelay_accounts.id)
      AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 1 AND role = 'admin')`)
      .bind(role, Number(input.active), input.id, viewer.id),
    db.prepare(`INSERT INTO shelfrelay_role_sets (email, roles) SELECT email, ? FROM shelfrelay_accounts WHERE id = ? AND NOT EXISTS (SELECT 1 FROM shelfrelay_removed_members WHERE account_id = shelfrelay_accounts.id) AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 1 AND role = 'admin') ON CONFLICT(email) DO UPDATE SET roles = excluded.roles`).bind(JSON.stringify(selected), input.id, viewer.id),
    db.prepare(`DELETE FROM shelfrelay_sessions WHERE account_id = ? AND ? = 0
      AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 0)`).bind(input.id, Number(input.active), input.id)
  ]);
  if (result.meta.changes !== 1) throw new ProductError('Team member could not be found.', 404);
  return { body: { ok: true } };
}

export async function accountRoute(request, env, path, readBody) {
  const { DB: db } = env;
  await ensureRoles(db);
  const method = request.method;
  if (path === '/api/account' && method === 'GET') {
    const viewer = await accountViewer(request, db);
    const needsSetup = !viewer && !await db.prepare('SELECT id FROM shelfrelay_accounts LIMIT 1').first();
    // Only return the names of missing or malformed settings before the first admin exists.
    const issues = needsSetup ? setupIssues(env) : [];
    return { body: { viewer, welcomePending: await welcomePending(db, viewer, viewer ? await requestSessionKey(request) : null), needsSetup, setupReady: needsSetup && issues.length === 0, setupIssues: issues } };
  }
  if (path === '/api/account/welcome' && method === 'POST') {
    const viewer = requireAccount(await accountViewer(request, db));
    await dismissWelcome(db, viewer, await requestSessionKey(request));
    return { body: { ok: true } };
  }
  if (path === '/api/account/login' && method === 'POST') return login(request, env, await readBody(request, 16384));
  if (path === '/api/account/register' && method === 'POST') return register(request, env, await readBody(request, 16384), false);
  if (path === '/api/account/setup' && method === 'POST') return register(request, env, await readBody(request, 16384), true);
  if (path === '/api/account/reset-password' && method === 'POST') {
    return finishPasswordReset(request, env, await readBody(request, 16384));
  }
  if (path === '/api/account/change-temporary-password' && method === 'POST') {
    return finishTemporaryPassword(request, env, await readBody(request, 16384));
  }
  if (path === '/api/account/logout' && method === 'POST') {
    const key = await requestSessionKey(request);
    if (key) await db.prepare('DELETE FROM shelfrelay_sessions WHERE token_hash = ?').bind(key).run();
    return { body: { ok: true }, cookie: sessionCookie('', 0) };
  }
  if (path === '/api/admin/members/reset-password' && method === 'POST') {
    requireAccount(await accountViewer(request, db), true);
    return emailPasswordReset(request, env, await readBody(request, 16384));
  }
  if (path === '/api/admin/members/temporary-password' && method === 'POST') {
    const viewer = requireAccount(await accountViewer(request, db), true);
    return issueTemporaryPassword(env, viewer, await readBody(request, 16384));
  }
  if (path === '/api/admin/members') {
    const viewer = requireAccount(await accountViewer(request, db), true);
    if (method === 'GET') {
      await ensureRemovedMembers(db);
      const [accounts, invites] = await db.batch([
        db.prepare('SELECT a.id, a.email, a.name, a.role, a.active, r.roles AS roleSet FROM shelfrelay_accounts a LEFT JOIN shelfrelay_role_sets r ON r.email = a.email WHERE NOT EXISTS (SELECT 1 FROM shelfrelay_removed_members m WHERE m.account_id = a.id) ORDER BY a.name, a.id'),
        db.prepare('SELECT i.email, i.name, i.role, i.expires_at, r.roles AS roleSet FROM shelfrelay_invites i LEFT JOIN shelfrelay_role_sets r ON r.email = i.email WHERE i.expires_at > ? ORDER BY i.name').bind(Date.now())
      ]);
      return { body: { viewer, accounts: accounts.results.map(withRoles), invites: invites.results.map(withRoles) } };
    }
    if (method === 'POST') return issueInvite(db, await readBody(request, 16384));
    if (method === 'PATCH') return manageAccount(db, viewer, await readBody(request, 16384));
  }
  throw new ProductError('Page not found.', 404);
}
