# Dastaar — Deployment Guide (v2)

Copy-paste each command block, then run the verify step under it before
moving on. Covers: Supabase backend, admin panel (`zariya-admin-final.html`,
separate file, not in the app repo), and the Expo mobile app.

Project ref: `bzsnijnvmxosytqzunxp`

---

## PART A — Supabase Backend

### A1. Link and push migrations

```bash
supabase login
supabase link --project-ref bzsnijnvmxosytqzunxp
supabase db push
```

22 migrations total, `supabase/migrations/`. The last 5 (all same day,
2026-07-22/23/24) fixed a real production incident this session — read
them in order if you want the full story, short version below:

| Migration | What it did |
|---|---|
| `20260722091608_profile_location_columns.sql` | Added missing `last_lat`/`last_lng`/`location_updated_at` — fixed "Abhi Chahiye" auto-assign silently failing |
| `20260723092252_fix_profiles_column_select_grant.sql` | Closed a critical PII leak — `anon`+`authenticated` could dump the entire `profiles` table (phone/email/cnic/is_admin/push_token) because a table-level `GRANT SELECT` was overriding an earlier column-level `REVOKE` |
| `20260723093008_restrict_profiles_select_to_authenticated_only.sql` | Tightened further — `anon` never actually needed any `profiles` access; only `authenticated` does |
| `20260723093530_admin_panel_rpcs.sql` | The column-grant fix broke the admin panel (it reads full rows as `authenticated`) — added `SECURITY DEFINER` admin-only RPCs so it can still work without reopening the leak |
| `20260724113451_grant_is_admin_for_rls_policy_evaluation.sql` | **Important one to understand** — the same column-grant fix also broke RLS policy evaluation on `bookings`, `disputes`, `platform_settings`, `services`, `sub_services` for EVERY authenticated user (not just admin), because those tables' admin-check RLS policies internally query `profiles.is_admin`, which wasn't granted. This is why bookings briefly stopped showing app-wide. Fixed by granting that one column. |

**Verify (SQL Editor):**
```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = 'profiles' AND column_name = 'location_updated_at';

SELECT grantee, column_name FROM information_schema.column_privileges
WHERE table_name='profiles' AND column_name IN ('phone','is_admin') AND grantee='authenticated';
```
Expect: first query returns 1 row. Second query returns `is_admin` (granted)
but **not** `phone` (should still be blocked).

### A2. Edge Function secrets

```bash
supabase secrets set AGORA_APP_ID=your_agora_app_id
supabase secrets set AGORA_APP_CERTIFICATE=your_agora_app_certificate
supabase secrets set PUSH_WEBHOOK_SECRET=$(openssl rand -hex 32)
```
Then store the **same** `PUSH_WEBHOOK_SECRET` value in Vault (SQL Editor):
```sql
select vault.create_secret('<same value as above>', 'push_webhook_secret');
```

**Verify both sides exist (name only, not value):**
```bash
supabase secrets list
```
```sql
SELECT name FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';
```
If push notifications stop working later and this is the suspect, the
fastest fix is regenerating a fresh value and setting it in **both** places
again — don't try to guess/match an old value.

### A3. Deploy Edge Functions

```bash
supabase functions deploy agora-token
supabase functions deploy send-push-notification
supabase functions deploy admin-delete-user
supabase functions deploy admin-broadcast-notification
```

**Verify:** Dashboard → Edge Functions → confirm all 4 show a recent deploy
timestamp.

### A4. Post-deploy security check

```bash
supabase db lint
```
Or Dashboard → Database → Advisors → Security. Known, deliberately-open item:
`get_email_by_phone` is `anon`-callable by design (phone-login needs it
pre-session) — don't revoke that. Do fix if flagged: leaked-password
protection (Auth → Policies, one toggle).

---

## PART B — Admin Panel (`zariya-admin-final.html`)

Single static HTML file, talks to Supabase directly with the publishable
key — no build step, no separate deploy pipeline of its own. Host it
anywhere that serves static files (Vercel, Netlify, even just open the file
locally for testing).

**Prerequisite:** at least one `profiles` row needs `role='admin'` (or
`is_admin=true`) — this isn't a signup flow, set it directly:
```sql
UPDATE profiles SET role = 'admin' WHERE id = '<the admin user''s auth id>';
```

**Verify after upload/hosting:**
- Log in with that admin account — should reach the dashboard, not an
  "account nahi hai" error
- Worker list, customer list, verification queue all show real rows
- Bookings tab shows real bookings with customer/worker names
- Open a worker detail modal — loads without error
- Try ban/unban on a test worker, verify/reject on a test verification —
  confirm the row actually updates
- Log in with a **non-admin** account (or hit the RPCs directly) and confirm
  it's rejected — the admin RPCs should throw, not return empty silently

---

## PART C — Mobile App (Expo / EAS)

### C1. Required files before building
- `google-services.json` at repo root
- `assets/icon.png`, `splash.png`, `adaptive-icon.png` — check these aren't
  placeholders before a Play Store build (fine for internal testing)
- `assets/verification-tutorial.mp4` — currently a ~6.5KB stub, needs a
  real recording before wide rollout

### C2. Install and local test
```bash
npm install
npx expo start
```
`@rnmapbox/maps` and Agora need a dev build, not Expo Go:
```bash
eas build --profile development --platform android
```

### C3. Production builds
```bash
eas build --profile production-apk --platform android   # sideload-able .apk
eas build --profile production --platform android       # Play Store .aab
```

### C4. When you need a fresh build vs. not
- JS-only changes (the `.catch()` fix, isMounted guards from this session) —
  a dev build already on a test device can pick these up via `expo start`
  without a new EAS build.
- Anything native-adjacent (Mapbox/Agora version, `app.config.js` plugins,
  `google-services.json`) — always needs a fresh EAS build. Note: `app.json`
  was replaced with `app.config.js` (dynamic config) so the Mapbox secret
  download token can be read from `MAPBOX_DOWNLOAD_TOKEN` env / EAS secret
  instead of being committed in plaintext.
- Everything from this session was JS/SQL only — no native changes — but
  build one anyway before wider distribution since several fixes landed
  (isMounted, `.catch()`) and haven't been through a real device test yet.

### C5. Submit to Play Store (when ready)
```bash
eas submit --platform android
```
Needs a Play service account JSON in `eas.json` — not present yet, add
when actually submitting.

---

## Full Release Checklist

- [ ] `supabase db push` — 22 migrations applied clean
- [ ] `is_admin` granted to `authenticated` (A1 verify query)
- [ ] `phone`/`cnic`/etc. still blocked for `authenticated` (A1 verify query)
- [ ] Edge function secrets set + Vault secret matches (A2)
- [ ] All 4 edge functions deployed (A3)
- [ ] Admin panel: login, all tabs, ban/verify actions — tested for real (Part B)
- [ ] Non-admin blocked from admin RPCs — tested for real, not assumed
- [ ] Fresh EAS build before wider distribution
- [ ] Friend's Vivo phone install — still not confirmed, do this

## Rollback

No `supabase db rollback` — write a new migration to undo, don't edit/delete
an applied one. For the mobile app, EAS keeps every build; point users at a
previous build's link if a release regresses while you fix forward.

## A note on migration file naming in this repo

Several of this session's migrations were applied directly via a database
tool (not `supabase db push` from a local file), which generates its own
timestamp-based version number independent of whatever the local file is
named. The local files in this repo have been renamed to match the actual
applied version exactly — check `supabase migration list` against filenames
if you ever add a new migration by hand, since a mismatched version prefix
makes `db push` think an already-applied migration is new.

One exception: an intermediate no-op fix attempt (`reapply_profile_column_revoke`,
version `20260723091046`) was applied and immediately superseded by
`fix_profiles_column_select_grant`. It has no corresponding local file since
it made no lasting change. If `supabase migration list` shows it as
applied-remotely-but-missing-locally, that's expected, not a bug.
