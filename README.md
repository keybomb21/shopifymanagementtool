# ShelfRelay | Shopify Management Tool

ShelfRelay is an internal Shopify operations workspace for product managers and QA reviewers. It helps teams track product uploads, verify listing accuracy, manage rework and coordinate work across multiple stores. This repository also contains GitHub Projects workflows for marketing, inventory and theme development.

[![Open ShelfRelay](https://img.shields.io/badge/Open-ShelfRelay-2563eb)](https://shelfrelay.storecrew-au.workers.dev/) ![Vite](https://img.shields.io/badge/Vite-6.4.6-646CFF) ![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020) ![Supabase](https://img.shields.io/badge/Supabase-Auth-3ECF8E)

**[Open the workspace](https://shelfrelay.storecrew-au.workers.dev/)** · [Application documentation](shopify-product-checklist/README.md) · [Report an issue](https://github.com/keybomb21/shopifymanagementtool/issues)

## Contents

- [Features](#features)
- [Team roles](#team-roles)
- [Product workflow](#product-workflow)
- [Technology stack](#technology-stack)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Repository structure](#repository-structure)
- [GitHub Projects workflow](#github-projects-workflow)
- [Contributing](#contributing)
- [Security and privacy](#security-and-privacy)

## Features

The signed-in Dashboard is the default landing page. It summarises current QA assignments, personal rework and incomplete uploads, all product statuses, daily marketing schedules, recent changelogs and unread notifications. All signed-in members can read the limited marketing briefing; editing and complete marketing records retain their role restrictions.

| Module | Capabilities |
| --- | --- |
| Product management | Record product titles, SKUs, Shopify links, handles, uploader, store and listing status. |
| Upload checklist | Verify inventory, pricing, descriptions, images, product type, vendor, collections, tags and materials. |
| Checklist templates | Standard, outdoor furniture and clearance furniture. Includes relevant dimensions, packaging, seating, condition and pickup checks. |
| Quality assurance | Separate QA checklist, reviewer assignment, approval, rework, cancellation, notes and review history. |
| QA queue | My Queue and advanced filters to help reviewers find relevant work. |
| Data exchange | Import product CSV files and export QA records as CSV. Import eligible previous workspaces or browser records. |
| Team management | Invite members, manage permissions, disable or restore access and reset passwords. |
| Member profiles | Display name, position, biography, avatar, contact email, Microsoft Teams email, timezone and shift schedule. |
| Team directory | View member profiles and work schedules. |
| Notifications and changelog | Workspace notifications and categorized changelog interface. |

The supported stores in the current product configuration are Garden Art, Jardin de Chloe and Overstock Furnitures. ShelfRelay tracks the operational checklist separately from Shopify itself; it should not be treated as an automatic inventory synchronisation or publishing integration.

## Team roles

| Capability | Administrator | Product Manager |
| --- | :---: | :---: |
| Add and edit products | Yes | Yes |
| Complete upload checklists | Yes | Yes |
| Submit QA reviews | Yes | Yes |
| Maintain own profile | Yes | Yes |
| Manage invitations and member access | Yes | No |
| Initiate member password resets | Yes | No |
| Delete products | Yes | Yes |
| Import previous shared workspaces | Yes | No |

Accounts can have multiple roles, including Social Media Manager / Paid Ads Specialist. Administrators can select roles in Team settings. Marketing-only accounts have read access to product records for promotion planning but cannot modify product or QA records. Administrators can access every module. Existing accounts keep their original role until updated.

### Marketing & Paid Ads

Select the **Marketing & Paid Ads** tab beside Checklist and QA review to open the full-page workspace and use the content calendar, marketing and product promotion boards, paid campaign tracker, creative asset links and manually entered performance reports. The workspace stores shared records in D1. Content approval is controlled by administrators. Scheduling is for internal planning; it does not automatically publish content or launch ads. Creative assets are stored as HTTPS links, not uploaded files. Board items are moved using their status field. External ad account integrations are not included.

QA assignment is a workflow responsibility, not a separate account role. Profile position is distinct from account permissions.

### Account onboarding

1. An administrator generates an invitation in **Team settings**.
2. The member receives the invitation privately and creates a password using the invited email.
3. The member signs in and completes their profile.
4. The administrator can disable or restore access when necessary.

Invitation links expire after seven days or one use. Administrators can send password reset emails when SMTP is configured, or generate a temporary password that expires after 24 hours. Members must replace temporary passwords before accessing the workspace. See the [application documentation](shopify-product-checklist/README.md) for detailed configuration.

## Product workflow

```mermaid
flowchart TD
    A[Create product record] --> B[Complete upload checklist]
    B --> C[Submit for QA]
    C --> D[Review product]
    D --> E{QA decision}
    E -->|Approved| F[Approved listing]
    E -->|Rework| G[Correct issues and respond]
    G --> C
    E -->|Cancelled| H[Cancelled review]
```

1. Create or import a product record and choose the appropriate checklist template.
2. Verify the actual Shopify listing, including specifications, images and inventory by location.
3. Complete the upload checklist and coordinate the QA review.
4. Reviewers use the separate QA checklist and record their decision, notes and rework reasons.
5. Correct outstanding issues and resubmit when needed.
6. Confirm the listing status in Shopify independently of QA approval.

The application tracks Shopify listing status (Active, Draft, Unlisted, Archived) separately from QA status (Pending review, Approved, Rework, Cancelled).

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Production asset build | Vite 6.4.6 |
| API | Cloudflare Workers, TypeScript entry point and JavaScript modules |
| Shared storage | Cloudflare D1 (SQLite), SQL migrations |
| Account authentication | Supabase Auth |
| Local preview | Node.js 24+, in-memory SQLite for shared workspaces |
| Project tracking | GitHub Issues, Projects and pull requests |

The repository also retains the original ChatGPT Sites application build and a Webflow Cloud Vite configuration. These are distinct from the signed-in Cloudflare deployment.

## Getting started

### Prerequisites

- Git
- Node.js 24 or later and npm

### Clone and preview locally

```bash
git clone https://github.com/keybomb21/shopifymanagementtool.git
cd shopifymanagementtool/shopify-product-checklist
npm run dev
```

Open [http://localhost:4173](http://localhost:4173).

Personal checklists are stored in the browser. Shared workspaces in the local preview use an in-memory database and reset when the preview restarts. This is not a production account-authentication environment.

### Build production frontend assets

From the repository root:

```bash
npm ci
npm run build
```

The root Vite build writes assets to `dist/`. The separate application build (`npm run build` inside `shopify-product-checklist/`) produces the original Sites Worker and assets in its `dist/server/`.

## Deployment

The signed-in ShelfRelay application uses a Cloudflare Worker named `shelfrelay`, a D1 database bound as `DB`, static assets bound as `ASSETS`, and Supabase for authentication.

1. Configure the correct D1 database in `wrangler.json`; do not replace an existing production database.
2. Configure Supabase password authentication with public signups disabled.
3. Configure the Worker runtime values below. Store secrets in Cloudflare, not in Git.
4. Review pending SQL migrations and back up production data before applying changes.
5. Build and deploy using the existing Cloudflare deployment workflow.
6. For a new installation only, bootstrap the first administrator and remove the setup values afterwards.

| Runtime value | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Server-side Auth secret |
| `SHELFRELAY_SETUP_EMAIL` | Initial administrator email |
| `SHELFRELAY_SETUP_CODE` | Private one-time bootstrap code |

For an authorised deployment, the documented remote migration command is:

```bash
npx wrangler@4 d1 migrations apply DB --remote
```

Run this only against the intended database. For complete deployment steps, password reset email templates, SMTP settings and migration instructions, read the [application README](shopify-product-checklist/README.md).

## Repository structure

```text
shopifymanagementtool/
├── .github/
│   ├── ISSUE_TEMPLATE/            # Task forms
│   └── pull_request_template.md
├── docs/                          # Team workflow guides
├── shopify-product-checklist/
│   ├── drizzle/                   # SQL migrations
│   ├── scripts/                   # Build and local preview
│   ├── server/                    # Accounts, QA, profiles and API logic
│   ├── web/                       # Frontend and styles
│   ├── package.json
│   └── README.md                  # Detailed application documentation
├── src/
│   └── worker.ts                  # Cloudflare Worker entry point
├── package.json
├── package-lock.json
├── vite.config.js
├── webflow.json
├── wrangler.json
└── README.md
```

## GitHub Projects workflow

Use GitHub Projects for broader operational tasks, marketing schedules and theme development. Use ShelfRelay for individual product upload and QA records.

### Recommended project views

| View | Layout / purpose |
| --- | --- |
| Team Board | Kanban board grouped by status |
| My Tasks | Assigned active issues |
| Products & Inventory | Product and stock-related tasks |
| Marketing & SEO | Campaigns and optimisation tasks |
| Marketing Schedule | Roadmap organised by Publish Date |
| Theme Development | Theme changes and bug fixes |
| Completed | Finished tasks |

Recommended statuses: **Backlog → To Do → In Progress → For Review → Done**.

Recommended fields: Category, Priority, Store, Due Date, Publish Date, Marketing Channel and Campaign. Issue forms collect task details but do not automatically populate custom Project fields without additional automation. The views and fields above are recommendations, not a claim that they have all been configured.

### Team guides

- [Project setup checklist](docs/PROJECT-SETUP.md)
- [Marketing calendar workflow](docs/MARKETING-CALENDAR.md)
- [Theme development workflow](docs/THEME-DEVELOPMENT.md)

## Contributing

1. Create an issue using the appropriate template.
2. Assign an owner, priority and acceptance criteria.
3. Create a feature or fix branch and make focused changes.
4. Test the change locally, including relevant member roles and QA flows.
5. Open a pull request linked to the issue and request review.
6. Merge after review. Test Shopify theme changes in an unpublished theme before publishing.

For UI changes, check desktop and mobile layouts, long product titles, empty states and keyboard navigation. For account or database changes, also verify access restrictions, session handling and migration safety.

## Security and privacy

Treat this repository as potentially publicly accessible. Never commit passwords, recovery tokens, invitation links, API secrets, customer records, supplier pricing or internal inventory exports. Keep sensitive operational work in approved private systems. Review repository and Project visibility before adding confidential information.

Production access is invitation-based. Keep server-side secrets out of frontend code, use verified identities for protected API requests, and share temporary passwords privately. Use test data in development.

---

**ShelfRelay** · Shopify product operations and quality assurance


### Shared deletion permissions

All active signed-in members can delete ShelfRelay product records (including QA history) and unpublished posts, product promotions and paid campaigns. Dashboard > Manage shared records provides access even for members without the corresponding editing role. Marketing editors can also delete eligible items from their normal editor. Published marketing records and creative asset deletion remain administrator-only. Deleting internal records does not delete products from Shopify or cancel external posts or ads. Confirmation is required; marketing deletions also check the saved record revision.
