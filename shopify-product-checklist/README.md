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

## Deploy the signed-in workspace to Cloudflare Workers

The repository-root Vite build and `src/worker.ts` are for ShelfRelay on Cloudflare Workers. The build in this folder still serves the existing ChatGPT Sites workspace. Cloudflare requires a signed-in account for every product and QA API request.

1. Use the existing `shelfrelay` Worker and bind its existing Cloudflare D1 database as `DB`. Replace the placeholder D1 ID in the repository-root `wrangler.json` with the ID of that database before deploying from GitHub or Wrangler. Keep `shopify-product-checklist/drizzle` as the migrations directory. Apply the pending migrations with `npx wrangler@4 d1 migrations apply DB --remote` from the repository root. The accounts migration adds tables and an empty signed-in workspace. It leaves earlier workspace records in place.
2. Create a Supabase Free project for password sign-in. Keep the Email provider enabled and turn off public signups in its Auth settings. ShelfRelay creates password accounts through the server-side Auth Admin API after checking your invitation. Supabase does not need to send invitation emails for this flow.
3. Add these values to the Worker under **Settings → Variables and Secrets**. Use Cloudflare secrets for `SUPABASE_SECRET_KEY` and `SHELFRELAY_SETUP_CODE`.

   | Name | Value |
   | --- | --- |
   | `SUPABASE_URL` | The Supabase project URL, such as `https://PROJECT.supabase.co` |
   | `SUPABASE_SECRET_KEY` | The Supabase project key that starts with `sb_secret_` |
   | `SHELFRELAY_SETUP_EMAIL` | The email address of the first admin |
   | `SHELFRELAY_SETUP_CODE` | A random, private, 64-character lowercase hexadecimal code |

   You can generate the setup code on your own computer with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Store the code and Supabase key in Cloudflare, outside the repository.
4. Run `npm ci` and `npm run build` from the repository root, then deploy to the existing Worker through your connected GitHub build or Wrangler. Open the production URL, enter your setup email and code, and choose a password. After the first admin is created, remove the two setup values from Cloudflare.
5. Open **Team settings → Invite a team member**. Choose the member's role, generate a link, and send it privately to their email address. The recipient uses that email address and link to create a password. Links expire after seven days or after one use. Generating another link for the same email replaces its pending invitation.

Admins manage invitations and member roles, restore or disable access, and delete products. Product Managers can add and edit products, work through upload checklists, and submit QA reviews. The signed-in account is recorded when a product is added or a review is saved.

An admin can use **Team settings → Bring over existing products** to import a previous shared workspace link. This supports shared links from the original ChatGPT Sites deployment and from workspaces in the same Cloudflare D1 database. Sign-in-protected ChatGPT Sites links require an authenticated export. The admin can also import personal products saved at the same address in that browser. The import copies products, checklists and QA records and keeps existing signed-in workspace records when IDs match.

## Enable password reset emails

1. In the ShelfRelay Supabase project, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) so Auth can deliver email to all team members. Turn off link tracking with your email provider.
2. In **Authentication → URL Configuration**, set **Site URL** to your live ShelfRelay address and add the exact address with a trailing slash under **Redirect URLs**. For production, use `https://shelfrelay.storecrew-au.workers.dev/`.
3. In **Authentication → Email Templates → Reset Password**, set the subject to **Reset your ShelfRelay password** and use this body. The fragment keeps the recovery token out of the URL sent to the Worker, and ShelfRelay uses it only when the member submits a new password.

   ```html
   <h2>Reset your ShelfRelay password</h2>
   <p>A ShelfRelay admin requested a password reset for your account. Use this link to choose a new password.</p>
   <p><a href="{{ .RedirectTo }}?password-reset#reset={{ .TokenHash }}">Reset my password</a></p>
   <p>If you did not request this, you can ignore this email.</p>
   ```

An admin can then use **Team settings → Members and invitations → Email reset link** for an active account. Supabase delivers the link to the email on file. The link works once, expires under the project's Auth token expiry settings, and a successful reset signs out the member's existing ShelfRelay sessions.

## Reset a password without email delivery

In **Team settings → Members and invitations**, choose **Temporary password** for another active member. Confirm the reset, copy the generated password, and share it with the member privately. It appears once, expires in 24 hours, and replaces any previous temporary password. Issuing it signs the member out of ShelfRelay on all devices.

The member opens the normal ShelfRelay sign-in page and enters their account email and the temporary password. They must set a new password before they can sign in to the workspace. If the temporary password expires, an admin can generate another one or send a reset email if email delivery has been configured.
