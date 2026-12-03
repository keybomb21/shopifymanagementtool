import { ProductError, teamLabels } from './products.js';

const inviteDuration = 7 * 24 * 60 * 60 * 1000;

export async function hashToken(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function accessError(message, status, code) {
  const error = new ProductError(message, status);
  error.code = code;
  return error;
}

function getIdentity(request, env) {
  if (!env.QA_WORKSPACE_OWNER_EMAIL) {
    throw new ProductError('Team sign-in is temporarily unavailable.', 503);
  }
  const userId = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email');
  if (!userId || !email) throw accessError('Sign in with ChatGPT to open the team workspace.', 401, 'sign-in');
  return { userId, owner: email.trim().toLowerCase() === env.QA_WORKSPACE_OWNER_EMAIL.trim().toLowerCase() };
}

async function getMember(db, key, identity) {
  if (identity.owner) return { id: 'mikey', owner: true };
  const match = await db.prepare('SELECT member FROM qa_members WHERE workspace_key = ? AND user_id = ?')
    .bind(key, identity.userId).first();
  return match ? { id: match.member, owner: false } : null;
}

export async function requireTeamMember(request, env, key) {
  const member = await getMember(env.DB, key, getIdentity(request, env));
  if (!member) throw accessError('Enter the invitation code provided by the workspace owner.', 403, 'invite-required');
  return member;
}

export async function getTeamRoster(db, key) {
  const rows = await db.prepare('SELECT member, user_id, invite_until FROM qa_members WHERE workspace_key = ?')
    .bind(key).all();
  return Object.entries(teamLabels).map(([id, name]) => {
    const row = rows.results.find(item => item.member === id);
    return {
      id,
      name,
      status: id === 'mikey' || row?.user_id ? 'joined' : row?.invite_until > Date.now() ? 'invited' : 'available'
    };
  });
}

export async function updateTeam(request, env, key, action) {
  const db = env.DB;
  const identity = getIdentity(request, env);
  if (action.type === 'invite') {
    if (!identity.owner) throw new ProductError('The workspace owner manages invitations.', 403);
    if (!['romelie', 'stan'].includes(action.member)) throw new ProductError('Choose Romelie or Stan.');
    const code = crypto.randomUUID().replaceAll('-', '');
    const expiresAt = Date.now() + inviteDuration;
    const result = await db.prepare(`INSERT INTO qa_members (workspace_key, member, invite_hash, invite_until)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (workspace_key, member) DO UPDATE SET invite_hash = excluded.invite_hash, invite_until = excluded.invite_until
      WHERE qa_members.user_id IS NULL`).bind(key, action.member, await hashToken(code), expiresAt).run();
    if (result.meta.changes !== 1) throw new ProductError('This team member has already joined.', 409);
    return { code, member: action.member, roster: await getTeamRoster(db, key) };
  }

  if (action.type === 'claim') {
    const existing = await getMember(db, key, identity);
    if (existing) return { viewer: existing };
    const code = typeof action.code === 'string' ? action.code.trim().toLowerCase() : '';
    if (!/^[a-f0-9]{32}$/.test(code)) throw new ProductError('Enter a valid invitation code.');
    let result;
    try {
      result = await db.prepare(`UPDATE qa_members SET user_id = ?, invite_hash = NULL, invite_until = NULL
        WHERE workspace_key = ? AND invite_hash = ? AND user_id IS NULL AND invite_until > ?`)
        .bind(identity.userId, key, await hashToken(code), Date.now()).run();
    } catch (error) {
      const member = await getMember(db, key, identity);
      if (member) return { viewer: member };
      throw error;
    }
    const member = await getMember(db, key, identity);
    if (result.meta.changes === 1 || member) return { viewer: member };
    throw new ProductError('This invitation has expired or has already been used. Ask Mikey for a new code.', 403);
  }
  throw new ProductError('Choose an invitation action.');
}
