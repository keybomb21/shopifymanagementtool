import { ProductError, validProductId } from './products.js';

const avatarBytes = 96 * 1024;
const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let storageReady = false;

export function memberName(input) {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 80) throw new ProductError('Enter a name between 1 and 80 characters.');
  return name;
}

export async function ensureProfileStorage(db) {
  if (storageReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_profiles (
      account_id TEXT PRIMARY KEY NOT NULL REFERENCES shelfrelay_accounts(id),
      original_name TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT '',
      shift_days TEXT NOT NULL DEFAULT '[]',
      shift_start TEXT NOT NULL DEFAULT '',
      shift_end TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      avatar_version TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_profile_contacts (
      account_id TEXT PRIMARY KEY NOT NULL REFERENCES shelfrelay_profiles(account_id),
      contact_email TEXT,
      teams_email TEXT
    )`)
  ]);
  storageReady = true;
}

function optionalText(input, field, maxLength) {
  if (typeof input !== 'string' || input.trim().length > maxLength) {
    throw new ProductError(field + ' must be ' + maxLength + ' characters or fewer.');
  }
  return input.trim();
}

function optionalEmail(input, field) {
  const value = optionalText(input, field, 254);
  if (value && !emailPattern.test(value)) throw new ProductError('Enter a valid ' + field + '.');
  return value;
}

function validTimezone(value) {
  if (!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)+)$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function shiftDetails(input) {
  if (!Array.isArray(input.shiftDays) || input.shiftDays.some(day => !weekdays.includes(day))) {
    throw new ProductError('Choose valid working days.');
  }
  const shiftDays = weekdays.filter(day => input.shiftDays.includes(day));
  const timezone = optionalText(input.timezone, 'Work timezone', 64);
  if (timezone && !validTimezone(timezone)) throw new ProductError('Choose a valid work timezone.');
  const { shiftStart, shiftEnd } = input;
  if (shiftDays.length || shiftStart || shiftEnd) {
    if (!shiftDays.length || !timezone || !timePattern.test(shiftStart ?? '') || !timePattern.test(shiftEnd ?? '') ||
      shiftStart === shiftEnd) {
      throw new ProductError('Choose a timezone, at least one working day, and different start and end times.');
    }
    return { shiftDays, timezone, shiftStart, shiftEnd };
  }
  return { shiftDays, timezone, shiftStart: '', shiftEnd: '' };
}

function isSquareJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return false;
  let validFrame = false;
  let offset = 2;
  while (offset < bytes.length - 4 && bytes[offset] === 0xff) {
    do { offset += 1; } while (bytes[offset] === 0xff);
    const marker = bytes[offset++];
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length - 2) return false;
    if (marker === 0xda) return validFrame && offset + length < bytes.length - 2;
    if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      validFrame = width === 256 && height === 256;
    }
    offset += length;
  }
  return false;
}

function decodeAvatar(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function validateAvatar(value) {
  if (value === null) return null;
  if (typeof value === 'string' && value.length <= avatarBytes * 4 / 3 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    try {
      const bytes = decodeAvatar(value);
      if (bytes.length <= avatarBytes && isSquareJpeg(bytes)) return value;
    } catch {}
  }
  throw new ProductError('Choose a valid profile photo.');
}

const profileFields = `a.id, a.name, p.position, p.bio, p.timezone, p.shift_days AS shiftDays,
  p.shift_start AS shiftStart, p.shift_end AS shiftEnd, p.avatar_version AS avatarVersion,
  c.contact_email AS contactEmail, c.teams_email AS teamsEmail`;
const profileTables = `FROM shelfrelay_accounts a LEFT JOIN shelfrelay_profiles p ON p.account_id = a.id
  LEFT JOIN shelfrelay_profile_contacts c ON c.account_id = p.account_id`;

function profileDetails(row) {
  return {
    id: row.id, name: row.name, position: row.position ?? '', bio: row.bio ?? '',
    contactEmail: row.contactEmail ?? '', teamsEmail: row.teamsEmail ?? '',
    timezone: row.timezone ?? '', shiftDays: JSON.parse(row.shiftDays ?? '[]'),
    shiftStart: row.shiftStart ?? '', shiftEnd: row.shiftEnd ?? '', avatarVersion: row.avatarVersion ?? ''
  };
}

async function ownProfile(db, id) {
  const row = await db.prepare(`SELECT ${profileFields}, a.email, a.role, p.original_name AS originalName
    ${profileTables}
    WHERE a.id = ? AND a.active = 1`).bind(id).first();
  if (!row) throw new ProductError('Sign in to access your profile.', 401, 'account-sign-in');
  return { profile: { ...profileDetails(row), email: row.email, role: row.role, originalName: row.originalName } };
}

export async function profileRoute(request, db, viewer, readBody) {
  const url = new URL(request.url);
  const path = url.pathname;
  await ensureProfileStorage(db);

  if (path === '/api/account/profiles' && request.method === 'GET') {
    const { results } = await db.prepare(`SELECT ${profileFields}
      ${profileTables}
      WHERE a.active = 1 ORDER BY a.name COLLATE NOCASE, a.id`).all();
    return { profiles: results.map(profileDetails) };
  }

  if (path === '/api/account/profile/avatar' && request.method === 'GET') {
    const id = url.searchParams.get('member');
    const version = url.searchParams.get('version');
    if (!validProductId(id)) throw new ProductError('Profile photo not found.', 404);
    const row = await db.prepare(`SELECT p.avatar FROM shelfrelay_profiles p
      JOIN shelfrelay_accounts a ON a.id = p.account_id
      WHERE p.account_id = ? AND a.active = 1 AND p.avatar_version = ?`).bind(id, version).first();
    if (!row?.avatar) throw new ProductError('Profile photo not found.', 404);
    return new Response(decodeAvatar(row.avatar), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin'
      }
    });
  }

  if (path === '/api/account/profile' && request.method === 'GET') return ownProfile(db, viewer.id);
  if (path === '/api/account/profile' && request.method === 'PATCH') {
    const input = await readBody(request, 150000);
    const name = memberName(input.name);
    const position = optionalText(input.position, 'Position', 80);
    const bio = optionalText(input.bio, 'About me', 500);
    const contactEmail = Object.hasOwn(input, 'contactEmail') ? optionalEmail(input.contactEmail, 'contact email address') : null;
    const teamsEmail = Object.hasOwn(input, 'teamsEmail') ? optionalEmail(input.teamsEmail, 'Microsoft Teams email address') : null;
    const { timezone, shiftDays, shiftStart, shiftEnd } = shiftDetails(input);
    const replacingAvatar = Object.hasOwn(input, 'avatar');
    const avatar = replacingAvatar ? validateAvatar(input.avatar) : null;
    const version = avatar ? crypto.randomUUID() : null;
    const changes = [
      db.prepare(`INSERT INTO shelfrelay_profiles
        (account_id, original_name, position, bio, timezone, shift_days, shift_start, shift_end, avatar, avatar_version)
        SELECT id, name, ?, ?, ?, ?, ?, ?, ?, ? FROM shelfrelay_accounts WHERE id = ? AND active = 1
        ON CONFLICT(account_id) DO UPDATE SET position = excluded.position, bio = excluded.bio,
          timezone = excluded.timezone, shift_days = excluded.shift_days, shift_start = excluded.shift_start,
          shift_end = excluded.shift_end, avatar = CASE WHEN ? THEN excluded.avatar ELSE shelfrelay_profiles.avatar END,
          avatar_version = CASE WHEN ? THEN excluded.avatar_version ELSE shelfrelay_profiles.avatar_version END`)
        .bind(position, bio, timezone, JSON.stringify(shiftDays), shiftStart, shiftEnd, avatar, version, viewer.id,
          Number(replacingAvatar), Number(replacingAvatar)),
      db.prepare('UPDATE shelfrelay_accounts SET name = ? WHERE id = ? AND active = 1').bind(name, viewer.id)
    ];
    if (contactEmail !== null || teamsEmail !== null) {
      changes.push(db.prepare(`INSERT INTO shelfrelay_profile_contacts (account_id, contact_email, teams_email)
        SELECT id, ?, ? FROM shelfrelay_accounts WHERE id = ? AND active = 1
        ON CONFLICT(account_id) DO UPDATE SET
          contact_email = COALESCE(excluded.contact_email, shelfrelay_profile_contacts.contact_email),
          teams_email = COALESCE(excluded.teams_email, shelfrelay_profile_contacts.teams_email)`)
        .bind(contactEmail, teamsEmail, viewer.id));
    }
    await db.batch(changes);
    return ownProfile(db, viewer.id);
  }
  throw new ProductError('Method not allowed.', 405);
}
