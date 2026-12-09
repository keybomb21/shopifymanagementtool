import { ensureChangelogStorage } from './changelog.js';
import { isProductUploader, ProductError } from './products.js';

const pageSize = 30;
let storageReady = false;

export async function ensureNotificationStorage(db) {
  if (storageReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shelfrelay_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id TEXT NOT NULL REFERENCES shelfrelay_accounts(id),
      actor_id TEXT NOT NULL REFERENCES shelfrelay_accounts(id),
      workspace_key TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('assigned', 'resubmitted', 'approved', 'rework', 'cancelled')),
      created_at INTEGER NOT NULL,
      read_at INTEGER,
      FOREIGN KEY (workspace_key, product_id) REFERENCES qa_products(workspace_key, id) ON DELETE CASCADE
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS shelfrelay_notifications_recipient
      ON shelfrelay_notifications (recipient_id, id DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS shelfrelay_notifications_unread
      ON shelfrelay_notifications (recipient_id, id) WHERE read_at IS NULL`),
    db.prepare(`CREATE INDEX IF NOT EXISTS shelfrelay_notifications_product
      ON shelfrelay_notifications (workspace_key, product_id)`)
  ]);
  storageReady = true;
}

function activeRecipient(reference, members, labels) {
  if (!reference) return null;
  const active = members.filter(member => member.active);
  const account = active.find(member => member.id === reference);
  if (account) return account;
  const matches = active.filter(member => isProductUploader({ uploader: reference }, member, labels));
  return matches.length === 1 ? matches[0] : null;
}

export function notificationForChange(action, previous, product, viewer, members, labels) {
  let recipient;
  let kind;
  if (action.type === 'assign-qa' && previous.qaAssignee !== product.qaAssignee) {
    recipient = activeRecipient(product.qaAssignee, members, labels);
    kind = 'assigned';
  } else if (action.type === 'resubmit') {
    recipient = activeRecipient(product.qaAssignee, members, labels) ??
      activeRecipient(previous.qaReviewer, members, labels) ??
      activeRecipient(previous.qaCheckedBy, members, labels);
    kind = 'resubmitted';
  } else if (action.type === 'review' && ['approved','rework','cancelled'].includes(product.qaStatus) &&
    (previous.qaStatus !== product.qaStatus || (product.qaStatus === 'rework' && (product.qaComment !== previous.qaComment ||
      product.qaReasons.join() !== previous.qaReasons.join())))) {
    recipient = activeRecipient(product.uploader, members, labels);
    kind = product.qaStatus;
  }
  if (!recipient || recipient.id === viewer.id) return null;
  return { recipientId: recipient.id, actorId: viewer.id, kind, productName: product.name.trim() || 'Untitled product' };
}

export function insertNotification(db, workspace, productId, revision, event) {
  // This statement precedes the product update in one transaction with the same revision guard.
  return db.prepare(`INSERT INTO shelfrelay_notifications
    (recipient_id, actor_id, workspace_key, product_id, product_name, kind, created_at)
    SELECT ?, ?, workspace_key, id, ?, ?, ? FROM qa_products WHERE workspace_key = ? AND id = ? AND revision = ?
      AND EXISTS (SELECT 1 FROM shelfrelay_accounts WHERE id = ? AND active = 1)`)
    .bind(event.recipientId, event.actorId, event.productName, event.kind, Date.now(),
      workspace, productId, revision, event.recipientId);
}

const validId = id => Number.isSafeInteger(id) && id > 0;

// QA IDs stay positive for existing clients. Negative IDs identify changelog entries in the combined inbox.
const validCombinedId = id => Number.isSafeInteger(id) && id !== 0;
const cursorFor = item => item.createdAt + '.' + item.id;

function parseCursor(cursor) {
  const match = typeof cursor === 'string' && /^(\d+)\.(-?\d+)$/.exec(cursor);
  if (!match) throw new ProductError('That notification page is unavailable.');
  const time = Number(match[1]);
  const id = Number(match[2]);
  if (!validId(time) || !validCombinedId(id)) throw new ProductError('That notification page is unavailable.');
  return { time, id };
}

async function combinedNotifications(request, db, viewer, readBody, query) {
  if (request.method === 'GET') {
    const { time, id } = query.has('before') ? parseCursor(query.get('before')) :
      { time: Number.MAX_SAFE_INTEGER, id: Number.MAX_SAFE_INTEGER };
    await ensureNotificationStorage(db);
    await ensureChangelogStorage(db);
    const [page, count] = await db.batch([
      db.prepare(`WITH inbox AS (
        SELECT n.id, n.kind, n.product_id AS productId, n.product_name AS title,
          NULL AS entryId, n.created_at AS createdAt, n.read_at AS readAt, a.name AS actorName
        FROM shelfrelay_notifications n JOIN shelfrelay_accounts a ON a.id = n.actor_id
        WHERE n.recipient_id = ?
        UNION ALL
        SELECT -c.id, 'changelog', NULL, c.title, c.id, c.published_at, i.read_at, a.name
        FROM shelfrelay_changelog_inbox i JOIN shelfrelay_changelog c ON c.id = i.entry_id
        JOIN shelfrelay_accounts a ON a.id = c.author_id
        WHERE i.recipient_id = ?
      )
      SELECT * FROM inbox WHERE (createdAt, id) < (?, ?)
      ORDER BY createdAt DESC, id DESC LIMIT ?`)
        .bind(viewer.id, viewer.id, time, id, pageSize + 1),
      db.prepare(`SELECT
        (SELECT COUNT(*) FROM shelfrelay_notifications WHERE recipient_id = ? AND read_at IS NULL) +
        (SELECT COUNT(*) FROM shelfrelay_changelog_inbox WHERE recipient_id = ? AND read_at IS NULL) AS unreadCount`)
        .bind(viewer.id, viewer.id)
    ]);
    const items = page.results.slice(0, pageSize);
    return { items, unreadCount: count.results[0].unreadCount,
      nextBefore: page.results.length > pageSize ? cursorFor(items.at(-1)) : null };
  }

  if (request.method === 'PATCH') {
    const { id, through } = await readBody(request, 4096);
    if (!(validCombinedId(id) && through === undefined) && !(typeof through === 'string' && id === undefined)) {
      throw new ProductError('Choose which notifications to mark read.');
    }
    const boundary = through === undefined ? null : parseCursor(through);
    await ensureNotificationStorage(db);
    await ensureChangelogStorage(db);
    const readAt = Date.now();
    if (boundary) {
      await db.batch([
        db.prepare(`UPDATE shelfrelay_notifications SET read_at = ?
          WHERE recipient_id = ? AND read_at IS NULL AND (created_at, id) <= (?, ?)`)
          .bind(readAt, viewer.id, boundary.time, boundary.id),
        db.prepare(`UPDATE shelfrelay_changelog_inbox SET read_at = ?
          WHERE recipient_id = ? AND read_at IS NULL AND entry_id IN (
            SELECT id FROM shelfrelay_changelog WHERE (published_at, -id) <= (?, ?)
          )`).bind(readAt, viewer.id, boundary.time, boundary.id)
      ]);
    } else if (id < 0) {
      await db.prepare(`UPDATE shelfrelay_changelog_inbox SET read_at = ?
        WHERE recipient_id = ? AND entry_id = ? AND read_at IS NULL`).bind(readAt, viewer.id, -id).run();
    } else {
      await db.prepare(`UPDATE shelfrelay_notifications SET read_at = ?
        WHERE recipient_id = ? AND id = ? AND read_at IS NULL`).bind(readAt, viewer.id, id).run();
    }
    return { readAt };
  }
  throw new ProductError('Method not allowed.', 405);
}

export async function notificationRoute(request, db, viewer, readBody) {
  const query = new URL(request.url).searchParams;
  if (query.get('include') === 'changelog') return combinedNotifications(request, db, viewer, readBody, query);
  if (request.method === 'GET') {
    const cursor = query.get('before');
    const before = cursor === null ? Number.MAX_SAFE_INTEGER : Number(cursor);
    if (!validId(before)) throw new ProductError('That notification page is unavailable.');
    await ensureNotificationStorage(db);
    const [page, count] = await db.batch([
      db.prepare(`SELECT n.id, n.kind, n.product_id AS productId, n.product_name AS productName,
          n.created_at AS createdAt, n.read_at AS readAt, a.name AS actorName
        FROM shelfrelay_notifications n JOIN shelfrelay_accounts a ON a.id = n.actor_id
        WHERE n.recipient_id = ? AND n.id < ? ORDER BY n.id DESC LIMIT ?`)
        .bind(viewer.id, before, pageSize + 1),
      db.prepare(`SELECT COUNT(*) AS unreadCount FROM shelfrelay_notifications
        WHERE recipient_id = ? AND read_at IS NULL`).bind(viewer.id)
    ]);
    const items = page.results.slice(0, pageSize);
    return { items, unreadCount: count.results[0].unreadCount, nextBefore: page.results.length > pageSize ? items.at(-1).id : null };
  }
  if (request.method === 'PATCH') {
    const { id, through } = await readBody(request, 4096);
    if (!(validId(id) && through === undefined) && !(validId(through) && id === undefined)) {
      throw new ProductError('Choose which notifications to mark read.');
    }
    await ensureNotificationStorage(db);
    const readAt = Date.now();
    if (id !== undefined) {
      await db.prepare(`UPDATE shelfrelay_notifications SET read_at = ?
        WHERE recipient_id = ? AND id = ? AND read_at IS NULL`).bind(readAt, viewer.id, id).run();
    } else {
      await db.prepare(`UPDATE shelfrelay_notifications SET read_at = ?
        WHERE recipient_id = ? AND id <= ? AND read_at IS NULL`).bind(readAt, viewer.id, through).run();
    }
    return { readAt };
  }
  throw new ProductError('Method not allowed.', 405);
}
