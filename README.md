# IdeaLab

A shared academic workspace for your study group.

## What's included

- Lavender responsive web app and installable PWA shell
- Email/password authentication using Supabase Auth
- Shared study tracker (members can create and manage their own sessions)
- Admin-managed daily/weekly study plan
- Peer teaching schedule with two presenters per session
- Member directory, shared resource links, group chat and academic Q&A
- Group statistics
- Supabase Row Level Security policies and realtime publication setup

## Important: connect the shared backend first

The app files are a working frontend scaffold, not a hosted live service yet. A shared group app needs a Supabase project.

1. Create a project at https://supabase.com.
2. In the Supabase dashboard, open **SQL Editor** and run all of `supabase.sql`.
3. Open **Project Settings → API**. Copy the Project URL and the `anon` / publishable public key.
4. Paste those values into `config.js`:
   - `supabaseUrl`
   - `supabaseAnonKey`
   Never use the `service_role` secret in browser code.
5. In **Authentication → URL Configuration**, set the Site URL to the final hosted app URL and add that URL to Redirect URLs.
6. For the first owner account, temporarily allow signups, then create your account in the app using your email and password.
7. In Supabase **Table Editor → profiles**, find your account row and set:
   - `role` = `admin`
   - `status` = `active`
8. Add your group's initial members using the app's shared URL. New accounts appear with `status = pending`; the owner activates them by setting `status = active` in the `profiles` table. Do not share the Supabase dashboard login with members.
9. After all invited members have signed up, consider disabling public signups in Supabase Auth settings. Existing members can still sign in.

## Deploy the frontend

You can host these static files on GitHub Pages, Netlify or another static host.

For GitHub Pages:
1. Create a private or public GitHub repository named `idealab` (the code contains no private credentials).
2. Upload all files in this folder to the repository root.
3. Enable GitHub Pages in repository Settings → Pages → Deploy from branch → `main` / root.
4. Use the resulting URL as the Supabase Site URL and Redirect URL.

GitHub Pages is static hosting. Supabase provides the shared database, authentication and realtime data.

## Roles and access

- Owner/admin: manage members, subjects, study plans, peer-teaching schedule and announcements; can moderate group data.
- Member: view shared group data; create study sessions, resources, chat messages, questions and answers; edit/delete only their own study entries.
- Database RLS policies enforce access. Hiding a button is not the security boundary.

## Notes / current scaffold limits

- Member activation/removal is performed in Supabase Table Editor in this first build. The UI lists members and shows an owner-only remove action, but full invitation/role-management should be added through a secure server-side Edge Function before using a browser-side admin workflow.
- File uploads are not included yet; resources currently store links (for example a shared Google Drive PDF link).
- The first dashboard is intentionally lean. Weekly rotation helpers, editable member profile photos, push notifications, calendar integrations, and moderation tools can be added in the next iteration.
- The current app uses the Supabase JavaScript CDN. A network connection is required for login and shared data.
- The PWA shell caches static app files, not private group records.

## Before inviting the whole group

Test with two accounts:
1. Create and activate the owner account.
2. Create a second member account and activate it.
3. Sign in on two separate browsers/devices.
4. Add a study session from the member account and confirm it appears on the owner's tracker.
5. Confirm the member cannot edit another member's study session.
6. Confirm a regular member cannot edit the schedule or peer-teaching assignments.

## Security

- Use a strong unique password.
- Never put Supabase `service_role` keys, database passwords, or private secrets in `config.js` or GitHub.
- If the app is publicly hosted, only the Supabase anon/publishable key belongs in the frontend; RLS must remain enabled.
