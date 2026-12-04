import { ProductError, changeProduct, isProductUploader, newProduct, normaliseProduct, normaliseShopifyUrl, skuLimit, storeLabels, teamLabels, validProductId } from './products.js';
import { ensureNotificationStorage, insertNotification, notificationForChange } from './notifications.js';
import { getTeamRoster, hashToken, requireTeamMember, updateTeam } from './qa-team.js';

const routeTypes = {
  '/': 'text/html; charset=utf-8',
  '/styles.css': 'text/css; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/accounts.js': 'text/javascript; charset=utf-8',
  '/products.js': 'text/javascript; charset=utf-8',
  '/csv.js': 'text/javascript; charset=utf-8',
  '/notifications.js': 'text/javascript; charset=utf-8',
  '/changelog.js': 'text/javascript; charset=utf-8',
  '/profiles.js': 'text/javascript; charset=utf-8',
  '/marketing.js': 'text/javascript; charset=utf-8',
  '/dashboard.js': 'text/javascript; charset=utf-8',
  '/motion.js': 'text/javascript; charset=utf-8',
  '/shelfrelay.svg': 'image/svg+xml',
  '/fonts/inter-latin.woff2': 'font/woff2',
  '/fonts/OFL-Inter.txt': 'text/plain; charset=utf-8'
};
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'"
};
const maxBodySize = 1024 * 1024;

export function json(data, status = 200, cookie) {
  return Response.json(data, { status, headers: cookie ? { ...headers, 'Set-Cookie': cookie } : headers });
}

export async function readBody(request, limit = maxBodySize) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    throw new ProductError('Send a JSON request.', 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ProductError('The request is empty.');

  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new ProductError('This upload is too large.', 413);
    }
    chunks.push(value);
  }
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new ProductError('The request contains invalid JSON.');
  }
}

async function workspaceKey(request) {
  const match = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/);
  if (!match) throw new ProductError('Open a shared workspace link first.', 401);
  return hashToken(match[1]);
}

function findWorkspace(db, key) {
  return db.prepare('SELECT key FROM qa_workspaces WHERE key = ?').bind(key).first();
}

async function listProducts(db, key, labels = teamLabels) {
  const rows = await db.prepare('SELECT product FROM qa_products WHERE workspace_key = ? ORDER BY added_at DESC, id').bind(key).all();
  return rows.results.map(row => normaliseProduct(JSON.parse(row.product), labels)).filter(Boolean);
}

async function createWorkspace(db, key, body) {
  if (await findWorkspace(db, key)) return listProducts(db, key);
  if (!Array.isArray(body.products)) throw new ProductError('The workspace has no product list.');
  const products = body.products.map(product => normaliseProduct(product));
  if (products.some(product => product === null) || new Set(products.map(product => product.id)).size !== products.length) {
    throw new ProductError('The product list contains invalid or duplicate products.');
  }
  try {
    await db.batch([
      db.prepare('INSERT INTO qa_workspaces (key) VALUES (?)').bind(key),
      db.prepare(`INSERT INTO qa_products (workspace_key, id, product, added_at)
        SELECT ?, json_extract(value, '$.id'), value, ? - CAST(json_each.key AS INTEGER) FROM json_each(?)`)
        .bind(key, Date.now(), JSON.stringify(products))
    ]);
  } catch (error) {
    if (!await findWorkspace(db, key)) throw error;
  }
  return listProducts(db, key);
}

async function updateWorkspace(db, key, action, viewer, labels = teamLabels, members = null) {
  if (!validProductId(action.id)) throw new ProductError('Choose a product to update.');
  if (action.type === 'add') {
    await db.prepare('INSERT OR IGNORE INTO qa_products (workspace_key, id, product, added_at) VALUES (?, ?, ?, ?)')
      .bind(key, action.id, JSON.stringify({ ...newProduct(action.id, action.productKind ?? 'single'), uploader: viewer?.id ?? '' }), Date.now()).run();
    return;
  }
  if (action.type === 'delete') {
    await db.prepare('DELETE FROM qa_products WHERE workspace_key = ? AND id = ?').bind(key, action.id).run();
    return;
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const row = await db.prepare('SELECT product, revision FROM qa_products WHERE workspace_key = ? AND id = ?')
      .bind(key, action.id).first();
    if (!row) throw new ProductError('This product is no longer in the workspace.', 404);
    const previous = normaliseProduct(JSON.parse(row.product), labels);
    if (['resubmit', 'qa-response-draft'].includes(action.type) && viewer?.role !== 'admin' && !isProductUploader(previous, viewer, labels)) {
      throw new ProductError('The uploader or an admin can update its resubmission.', 403);
    }
    const product = changeProduct(previous, action, labels);
    const update = db.prepare(`UPDATE qa_products SET product = ?, revision = revision + 1
      WHERE workspace_key = ? AND id = ? AND revision = ?`)
      .bind(JSON.stringify(product), key, action.id, row.revision);
    const event = members && notificationForChange(action, previous, product, viewer, members, labels);
    if (event) {
      await ensureNotificationStorage(db);
      const [, result] = await db.batch([insertNotification(db, key, product.id, row.revision, event), update]);
      if (result.meta.changes === 1) return;
    } else if ((await update.run()).meta.changes === 1) {
      return;
    }
  }
  throw new ProductError('The product changed while saving. Refresh the workspace and try again.', 409);
}

export const workspace = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;
    const teamRoute = url.pathname === '/api/workspace/members';
    if (!teamRoute && url.pathname !== '/api/workspace') return json({ error: 'Page not found.' }, 404);
    if (!['GET', 'POST', 'PATCH'].includes(method)) return json({ error: 'Method not allowed.' }, 405);
    if (teamRoute && method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    if (!env.DB) return json({ error: 'Shared storage is temporarily unavailable.' }, 503);

    try {
      const key = await workspaceKey(request);
      const db = env.DB;
      const protectedWorkspace = key === env.QA_TEAM_WORKSPACE_SHA256;
      if (teamRoute) {
        if (!protectedWorkspace || !await findWorkspace(db, key)) throw new ProductError('Team workspace not found.', 404);
        return json(await updateTeam(request, env, key, await readBody(request)));
      }
      const viewer = protectedWorkspace ? await requireTeamMember(request, env, key) : null;
      if (method === 'POST' && !protectedWorkspace) {
        return json({ products: await createWorkspace(db, key, await readBody(request)), viewer }, 201);
      }
      if (!await findWorkspace(db, key)) throw new ProductError('This workspace link could not be found.', 404);
      if (method === 'PATCH') {
        const action = await readBody(request);
        if (viewer && action.type === 'review') action.reviewer = viewer.id;
        await updateWorkspace(db, key, action, viewer);
      }
      const response = { products: await listProducts(db, key), viewer };
      if (viewer?.owner && method === 'GET') response.roster = await getTeamRoster(db, key);
      return json(response);
    } catch (error) {
      if (error instanceof ProductError) return json({ error: error.message, code: error.code }, error.status);
      console.error('QA workspace storage operation failed.', error.name);
      return json({ error: 'Shared storage could not save or load the workspace. Try again.' }, 503);
    }
  }
};

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url);
      const method = request.method;
      if (Object.hasOwn(routeTypes, pathname) && (method === 'GET' || method === 'HEAD')) {
        const type = routeTypes[pathname];
        let body = method === 'GET' ? assets[pathname] : null;
        if (body && type === 'font/woff2') body = Uint8Array.from(atob(body), char => char.charCodeAt(0));
        return new Response(body, { headers: { ...headers, 'Content-Type': type } });
      }
      return workspace.fetch(request, env);
    }
  };
}

const shelfRelayWorkspace = 'shelfrelay-team-v1';
const sitesWorkspaceOrigin = 'https://shopify-product-upload-checklist.devotedhawthorn128.chatgpt.site';

async function readSitesWorkspace(token, labels) {
  let response;
  try {
    // Send the workspace credential only to the original Sites deployment.
    response = await fetch(new URL('/api/workspace', sitesWorkspaceOrigin), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    throw new ProductError('Could not reach the original ChatGPT Sites workspace. Try again.', 502);
  }
  if (response.status === 404) throw new ProductError('That workspace link was not found on ChatGPT Sites.', 404);
  if ([401, 403].includes(response.status) || (response.status >= 300 && response.status < 400)) {
    throw new ProductError('ShelfRelay could not open that ChatGPT Sites workspace. Check the original link and its access settings.', 403);
  }
  if (!response.ok) throw new ProductError('ChatGPT Sites could not load the workspace. Try again.', 502);
  const { products } = await readBody(response);
  if (!Array.isArray(products)) throw new ProductError('The original workspace did not return a product list.', 502);
  const normalised = products.map(product => normaliseProduct(product, labels));
  if (normalised.some(product => !product)) throw new ProductError('The original workspace contains an invalid product.', 502);
  return normalised;
}

const storefronts = {
  'garden-art': 'gardenart.com.au',
  'jardin-de-chloe': 'jardindechloe.com.au',
  'overstock-furnitures': 'overstockfurniture.com.au'
};

async function importCsvProducts(db, body, viewer, labels) {
  const { store, products: rows } = body;
  if (!Object.hasOwn(storeLabels, store) || !Array.isArray(rows) || !rows.length) {
    throw new ProductError('Choose a store and a CSV with products.');
  }
  const existing = await listProducts(db, shelfRelayWorkspace, labels);
  const identities = new Set();
  const manualProducts = new Set();
  for (const product of existing) {
    if (product.store !== store) continue;
    if (product.shopifyHandle) identities.add('handle:' + product.shopifyHandle);
    if (product.shopifyUrl) identities.add('url:' + product.shopifyUrl);
    if (!product.shopifyHandle && !product.shopifyUrl) {
      const key = 'item:' + JSON.stringify([product.name, product.sku]);
      identities.add(key);
      if (product.sku) manualProducts.add(key);
    }
  }
  const products = [];
  for (const row of rows) {
    if (!row || typeof row.name !== 'string' || !row.name.trim()) {
      throw new ProductError('Each imported product needs a title.');
    }
    const name = row.name.trim().slice(0, 160);
    const handle = typeof row.handle === 'string' && /^[a-z0-9-]{1,255}$/i.test(row.handle) ? row.handle.toLowerCase() : '';
    const url = normaliseShopifyUrl(row.url) || (handle ? 'https://' + storefronts[store] + '/products/' + handle : '');
    const sku = typeof row.sku === 'string' ? row.sku.slice(0, skuLimit).trim() : '';
    const itemKey = 'item:' + JSON.stringify([name, sku]);
    const productKeys = [];
    if (handle) productKeys.push('handle:' + handle);
    if (url) productKeys.push('url:' + url);
    if (!productKeys.length) productKeys.push(itemKey);
    if (productKeys.some(key => identities.has(key)) || manualProducts.has(itemKey)) continue;
    for (const key of productKeys) identities.add(key);
    const id = 'csv.' + await hashToken(JSON.stringify([store, productKeys[0]]));
    products.push(normaliseProduct({
      id, name, sku, store, uploader: viewer.id, shopifyUrl: url, shopifyHandle: handle, shopifyStatus: row.status
    }, labels));
  }
  const result = await db.prepare(`INSERT OR IGNORE INTO qa_products (workspace_key, id, product, added_at)
    SELECT ?, json_extract(value, '$.id'), value, ? - CAST(json_each.key AS INTEGER) FROM json_each(?)`)
    .bind(shelfRelayWorkspace, Date.now(), JSON.stringify(products)).run();
  return {
    products: await listProducts(db, shelfRelayWorkspace, labels),
    imported: result.meta.changes,
    duplicates: rows.length - result.meta.changes
  };
}

const bulkQaLimit = 500;
function qaEligibleMember(member) {
  return Boolean(member?.active && (member.role === 'admin' || (member.roles ?? [member.role]).includes('product-manager')));
}
async function bulkAssignQa(db, viewer, members, body) {
  if (!(viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('product-manager'))) {
    throw new ProductError('Product Manager access is required.', 403);
  }
  const { ids, assignee, replaceExisting = false } = body;
  if (!Array.isArray(ids) || !ids.length || ids.length > bulkQaLimit ||
      ids.some(id => !validProductId(id)) || new Set(ids).size !== ids.length ||
      typeof replaceExisting !== 'boolean') {
    throw new ProductError('Select between 1 and 500 different products.');
  }
  if (typeof assignee !== 'string' || !members.some(member => member.id === assignee && qaEligibleMember(member))) {
    throw new ProductError('Choose an active team member with QA access.');
  }
  await ensureNotificationStorage(db);
  // Recheck permissions and current assignments inside the transaction.
  // Read/write the JSON field directly so concurrent edits to other fields survive.
  const eligible = `workspace_key = ? AND id IN (SELECT value FROM json_each(?))
    AND trim(COALESCE(json_extract(product, '$.name'), '')) <> ''
    AND COALESCE(json_extract(product, '$.qaStatus'), 'pending') = 'pending'
    AND COALESCE(json_extract(product, '$.qaAssignee'), '') <> ?
    AND (? = 1 OR COALESCE(json_extract(product, '$.qaAssignee'), '') = '')
    AND EXISTS (SELECT 1 FROM shelfrelay_accounts a LEFT JOIN shelfrelay_role_sets r ON r.email = a.email
      WHERE a.id = ? AND a.active = 1 AND (a.role = 'admin' OR EXISTS
        (SELECT 1 FROM json_each(CASE WHEN json_valid(r.roles) THEN r.roles ELSE json_array(a.role) END) WHERE value = 'product-manager')))
    AND EXISTS (SELECT 1 FROM shelfrelay_accounts a LEFT JOIN shelfrelay_role_sets r ON r.email = a.email
      WHERE a.id = ? AND a.active = 1 AND (a.role = 'admin' OR EXISTS
        (SELECT 1 FROM json_each(CASE WHEN json_valid(r.roles) THEN r.roles ELSE json_array(a.role) END) WHERE value = 'product-manager')))`;
  const args = [shelfRelayWorkspace, JSON.stringify(ids), assignee, replaceExisting ? 1 : 0, assignee, viewer.id];
  const statements = [];
  if (assignee !== viewer.id) statements.push(db.prepare(`INSERT INTO shelfrelay_notifications
    (recipient_id, actor_id, workspace_key, product_id, product_name, kind, created_at)
    SELECT ?, ?, workspace_key, id, trim(json_extract(product, '$.name')), 'assigned', ?
    FROM qa_products WHERE ${eligible}`).bind(assignee, viewer.id, Date.now(), ...args));
  statements.push(db.prepare(`UPDATE qa_products SET product = json_set(product, '$.qaAssignee', ?), revision = revision + 1
    WHERE ${eligible}`).bind(assignee, ...args));
  const result = await db.batch(statements);
  const assigned = result.at(-1).meta.changes;
  return { assigned, skipped: ids.length - assigned, requested: ids.length };
}

export async function shelfRelayProducts(request, db, viewer, members) {
  const path = new URL(request.url).pathname;
  const labels = { ...teamLabels, ...Object.fromEntries(members.map(member => [member.id, member.name])) };
  const method = request.method;
  const canEdit = viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('product-manager');
  if (method !== 'GET' && method !== 'PATCH' && !canEdit) throw new ProductError('Product Manager access is required.', 403);
  if (path === '/api/workspace/bulk-qa' && method === 'POST') {
    const result = await bulkAssignQa(db, viewer, members, await readBody(request, 131072));
    return { ...result, products: await listProducts(db, shelfRelayWorkspace, labels) };
  }
  if (path === '/api/workspace/import-csv' && method === 'POST') {
    return importCsvProducts(db, await readBody(request), viewer, labels);
  }
  if (path === '/api/workspace/import' && method === 'POST') {
    if (viewer.role !== 'admin') throw new ProductError('An admin account is required.', 403);
    const body = await readBody(request);
    const sourceKey = /^[a-f0-9]{64}$/.test(body.workspaceToken ?? '') ? await hashToken(body.workspaceToken) : null;
    let products;
    if (sourceKey) {
      if (body.workspaceOrigin === sitesWorkspaceOrigin) {
        products = await readSitesWorkspace(body.workspaceToken, labels);
      } else {
        if (!await findWorkspace(db, sourceKey)) throw new ProductError('The old workspace was not found on this deployment.', 404);
        products = await listProducts(db, sourceKey, labels);
      }
    } else if (Array.isArray(body.products)) {
      products = body.products.map(product => normaliseProduct(product, labels)).filter(Boolean);
    } else {
      throw new ProductError('Choose a workspace link or a browser checklist to import.');
    }
    // Existing records in the signed-in workspace take precedence over earlier copies.
    const result = await db.prepare(`INSERT OR IGNORE INTO qa_products (workspace_key, id, product, added_at)
      SELECT ?, json_extract(value, '$.id'), value, ? - CAST(json_each.key AS INTEGER) FROM json_each(?)`)
      .bind(shelfRelayWorkspace, Date.now(), JSON.stringify(products)).run();
    return {
      products: await listProducts(db, shelfRelayWorkspace, labels),
      imported: result.meta.changes,
      duplicates: products.length - result.meta.changes
    };
  }
  if (path !== '/api/workspace') throw new ProductError('Page not found.', 404);
  if (method === 'PATCH') {
    const action = await readBody(request, 16384);
    if (!canEdit && action?.type !== 'delete') throw new ProductError('Product Manager access is required.', 403);
    if (action?.type === 'uploader' && viewer.role !== 'admin') {
      throw new ProductError('An admin account is required.', 403);
    }
    if (action.type === 'assign-qa' && action.value !== '' && !members.some(member => member.id === action.value && member.active)) {
      throw new ProductError('Choose an active team member to review the product.');
    }
    if (action.type === 'resubmit') {
      action.actor = viewer.id;
      action.at = Date.now();
    }
    if (['review', 'qa-draft', 'qa-response-draft'].includes(action.type)) {
      action.authoredBy = viewer.id;
      action.at = Date.now();
    }
    if (action.type === 'review') {
      action.enforceReview = true;
      action.reviewer = viewer.id;
      action.qaCheckedBy = viewer.id;
    }
    await updateWorkspace(db, shelfRelayWorkspace, action, viewer, labels, members);
  } else if (method !== 'GET') {
    throw new ProductError('Method not allowed.', 405);
  }
  return { products: await listProducts(db, shelfRelayWorkspace, labels), viewer,
    members: members.map(({ id, name, active, role, roles }) => ({ id, name, active, role, roles })) };
}
