import { ProductError, changeProduct, newProduct, normaliseProduct, validProductId } from './products.js';
import { getTeamRoster, hashToken, requireTeamMember, updateTeam } from './qa-team.js';

const routeTypes = {
  '/': 'text/html; charset=utf-8',
  '/styles.css': 'text/css; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/products.js': 'text/javascript; charset=utf-8'
};
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'"
};
const maxBodySize = 1024 * 1024;

function json(data, status = 200) {
  return Response.json(data, { status, headers });
}

async function readBody(request) {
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
    if (size > maxBodySize) {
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

async function listProducts(db, key) {
  const rows = await db.prepare('SELECT product FROM qa_products WHERE workspace_key = ? ORDER BY added_at DESC, id').bind(key).all();
  return rows.results.map(row => normaliseProduct(JSON.parse(row.product))).filter(Boolean);
}

async function createWorkspace(db, key, body) {
  if (await findWorkspace(db, key)) return listProducts(db, key);
  if (!Array.isArray(body.products)) throw new ProductError('The workspace has no product list.');
  const products = body.products.map(normaliseProduct);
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

async function updateWorkspace(db, key, action, viewer) {
  if (!validProductId(action.id)) throw new ProductError('Choose a product to update.');
  if (action.type === 'add') {
    await db.prepare('INSERT OR IGNORE INTO qa_products (workspace_key, id, product, added_at) VALUES (?, ?, ?, ?)')
      .bind(key, action.id, JSON.stringify({ ...newProduct(action.id), uploader: viewer?.id ?? '' }), Date.now()).run();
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
    const product = changeProduct(normaliseProduct(JSON.parse(row.product)), action);
    const result = await db.prepare(`UPDATE qa_products SET product = ?, revision = revision + 1
      WHERE workspace_key = ? AND id = ? AND revision = ?`)
      .bind(JSON.stringify(product), key, action.id, row.revision).run();
    if (result.meta.changes === 1) return;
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
        return new Response(method === 'GET' ? assets[pathname] : null, {
          headers: { ...headers, 'Content-Type': routeTypes[pathname] }
        });
      }
      return workspace.fetch(request, env);
    }
  };
}
