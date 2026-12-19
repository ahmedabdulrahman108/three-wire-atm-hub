<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- The portal's look lives in plain CSS under `src/styles/threewire/` (imported from `src/styles.css`); screens use those class names, not shadcn components. Why: keeps the original site's design intact.
- All database reads/writes go through `src/lib/db.ts` with the browser client under RLS; only account creation and password setting use the admin client, in `src/lib/users.server.ts`, after a `has_role` check. Why: access rules are enforced in the database.
- Migration status is tracked in `.lovable/migrate-external-project/ledger.json`. Why: records and users from the original project are still pending.
- Each permission in `src/lib/permissions.ts` mirrors a database rule; visit deletion (`delete_visits`) is separate from setup deletion (`delete_records`), and verifying a visit goes through the `verify_visit` database function. Why: Reviewer accounts verify without any other write access.

- Machine absence reasons live in a separate RLS-protected table: only active Team Leaders and Operations Managers in location scope write; visit triggers clear temporary reasons, never permanent removal. Why: note permissions differ from visits and machine setup.
- Admin/Team Leader data scope uses explicit bank-governorate pairs in user_bank_locations, saved atomically by an Operations-Manager-checked RPC; no assignments grants no data access. Why: separate bank/location lists would accidentally grant cross-bank access.
