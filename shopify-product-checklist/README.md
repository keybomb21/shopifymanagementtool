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
