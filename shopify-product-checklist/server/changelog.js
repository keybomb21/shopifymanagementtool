import { ProductError } from './products.js';

const pageSize = 20;
let storageReady = false;

export async function ensureChangelogStorage(db) {
  if (storageReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_changelog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_key TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES shelfrelay_accounts(id),
      title TEXT NOT NULL,
      notes TEXT NOT NULL,
      published_at INTEGER NOT NULL,
      UNIQUE (author_id, request_key)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_changelog_inbox (
      recipient_id TEXT NOT NULL REFERENCES shelfrelay_accounts(id),
      entry_id INTEGER NOT NULL REFERENCES shelfrelay_changelog(id) ON DELETE CASCADE,
      read_at INTEGER,
      PRIMARY KEY (recipient_id, entry_id)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS shelfrelay_changelog_inbox_unread
      ON shelfrelay_changelog_inbox (recipient_id, entry_id) WHERE read_at IS NULL`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS shelfrelay_changelog_publish
      AFTER INSERT ON shelfrelay_changelog BEGIN
        INSERT INTO shelfrelay_changelog_inbox (recipient_id, entry_id)
        SELECT id, NEW.id FROM shelfrelay_accounts WHERE active = 1 AND id <> NEW.author_id;
      END`)
  ]);
  storageReady = true;
}

const entryQuery = `SELECT c.id, c.title, c.notes, c.published_at AS publishedAt, a.name AS authorName
  FROM shelfrelay_changelog c JOIN shelfrelay_accounts a ON a.id = c.author_id`;
const validEntryId = id => Number.isSafeInteger(id) && id > 0;

export async function changelogRoute(request, db, viewer, readBody) {
  if (request.method === 'GET') {
    await ensureChangelogStorage(db);
    const query = new URL(request.url).searchParams;
    if (query.has('entry')) {
      const id = Number(query.get('entry'));
      if (!validEntryId(id)) throw new ProductError('Choose a changelog update.');
      const entry = await db.prepare(entryQuery + ' WHERE c.id = ?').bind(id).first();
      if (!entry) throw new ProductError('This changelog update is unavailable.', 404);
      return { entry };
    }
    const before = query.has('before') ? Number(query.get('before')) : Number.MAX_SAFE_INTEGER;
    if (!validEntryId(before)) throw new ProductError('That changelog page is unavailable.');
    const { results } = await db.prepare(entryQuery + ' WHERE c.id < ? ORDER BY c.id DESC LIMIT ?')
      .bind(before, pageSize + 1).all();
    const entries = results.slice(0, pageSize);
    return { entries, nextBefore: results.length > pageSize ? entries.at(-1).id : null };
  }

  if (request.method === 'POST') {
    if (viewer.role !== 'admin') throw new ProductError('An admin account is required to publish changelog updates.', 403);
    const input = await readBody(request, 32768);
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
    const requestKey = input.requestKey;
    if (!title || title.length > 120 || !notes || notes.length > 5000) {
      throw new ProductError('Enter a title of up to 120 characters and release notes of up to 5,000 characters.');
    }
    if (typeof requestKey !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestKey)) {
      throw new ProductError('This publish request is invalid.');
    }
    await ensureChangelogStorage(db);
    await db.prepare(`INSERT INTO shelfrelay_changelog (author_id, request_key, title, notes, published_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT (author_id, request_key) DO NOTHING`)
      .bind(viewer.id, requestKey, title, notes, Date.now()).run();
    const entry = await db.prepare(entryQuery + ' WHERE c.author_id = ? AND c.request_key = ?')
      .bind(viewer.id, requestKey).first();
    if (entry.title !== title || entry.notes !== notes) {
      throw new ProductError('This update was already published with different text.', 409);
    }
    return { entry };
  }
  throw new ProductError('Method not allowed.', 405);
}
