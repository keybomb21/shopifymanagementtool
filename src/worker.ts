import { workspace } from '../shopify-product-checklist/server/worker.js';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      // Only pass storage. Protected team workspaces require verified Sites identity.
      return workspace.fetch(request, { DB: env.DB });
    }
    return env.ASSETS.fetch(request);
  }
};
