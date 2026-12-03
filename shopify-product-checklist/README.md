# Shopify Product Checklist

Use the checklist to track Shopify uploads, record the store and uploader, and review products with a separate QA checklist and rework notes.

## Run locally

Use Node.js 24 or later.

```sh
cd shopify-product-checklist
npm run dev
```

Open http://localhost:4173. Personal checklists are saved in the browser. Shared workspaces created in the local preview use an in-memory SQLite database and reset when the preview restarts.

Run `npm run build` to build the Worker and its assets in `dist/server/`.

## Hosted deployment

The existing production app is hosted by ChatGPT Sites. This folder contains the app code and SQL schema migrations. Product records, QA reviews and team membership are stored in the hosted D1 database.

A separate deployment needs a Worker, a D1 database bound as `DB`, and the migrations in `drizzle/`. The protected team workspace uses `QA_TEAM_WORKSPACE_SHA256` and `QA_WORKSPACE_OWNER_EMAIL` as runtime configuration. Its authentication currently relies on Sites sign-in routes and identity headers verified by Sites. An independent host needs its own verified sign-in and identity integration before serving migrated team data.

## Deploy to Webflow Cloud

Connect the repository and use the repository root as the app directory. Keep the mount path at `/`. Webflow Cloud reads the Vite build settings in the root `webflow.json` and provisions a SQLite database using `wrangler.json` and the migrations in this folder. Run `npm ci` followed by `npm run build` from the repository root to verify the client build locally.

The Webflow deployment starts with an empty database. Personal lists are stored in the browser, and newly created shared lists use Webflow Cloud storage. Anyone with a shared workspace link can edit its products and QA reviews. The existing signed-in team workspace continues on ChatGPT Sites. Migrating it to Webflow requires a verified sign-in integration and an authorised data transfer.
