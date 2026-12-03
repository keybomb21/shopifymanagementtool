import { accountLabels, accountRoute, accountViewer, requireAccount } from '../shopify-product-checklist/server/accounts.js';
import { marketingRoute, marketingDashboardSummary } from '../shopify-product-checklist/server/marketing.js';
import { changelogRoute } from '../shopify-product-checklist/server/changelog.js';
import { notificationRoute } from '../shopify-product-checklist/server/notifications.js';
import { profileRoute } from '../shopify-product-checklist/server/profiles.js';
import { ProductError } from '../shopify-product-checklist/server/products.js';
import { json, readBody, shelfRelayProducts } from '../shopify-product-checklist/server/worker.js';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SHELFRELAY_SETUP_EMAIL?: string;
  SHELFRELAY_SETUP_CODE?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (!env.DB) return json({ error: 'Shared storage is temporarily unavailable.' }, 503);
    if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
      return json({ error: 'Make this request from ShelfRelay.' }, 403);
    }

    try {
      if (url.pathname.startsWith('/api/workspace')) {
        const viewer = requireAccount(await accountViewer(request, env.DB));
        if (url.pathname === '/api/workspace/marketing-summary') return json(await marketingDashboardSummary(request, env.DB));
        if (url.pathname === '/api/workspace/marketing') return json(await marketingRoute(request, env.DB, viewer, readBody));
        if (url.pathname === '/api/workspace/notifications') {
          return json(await notificationRoute(request, env.DB, viewer, readBody));
        }
        if (url.pathname === '/api/workspace/changelog') {
          return json(await changelogRoute(request, env.DB, viewer, readBody));
        }
        const members = await accountLabels(env.DB);
        return json(await shelfRelayProducts(request, env.DB, viewer, members));
      }
      if (['/api/account/profile', '/api/account/profiles', '/api/account/profile/avatar'].includes(url.pathname)) {
        const viewer = requireAccount(await accountViewer(request, env.DB));
        const result = await profileRoute(request, env.DB, viewer, readBody);
        return result instanceof Response ? result : json(result);
      }
      const { body, status, cookie } = await accountRoute(request, env, url.pathname, readBody);
      return json(body, status, cookie);
    } catch (error) {
      if (error instanceof ProductError) return json({ error: error.message, code: error.code }, error.status);
      console.error('ShelfRelay request failed', error instanceof Error ? error.name : 'Unknown error');
      return json({ error: 'ShelfRelay is temporarily unavailable. Try again or contact your admin.' }, 503);
    }
  }
};
