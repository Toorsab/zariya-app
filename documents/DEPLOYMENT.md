# Warkin — Deployment Runbook

This is a **scenario guide**, not a changelog — find the situation you're in
below and follow those steps. Don't hardcode numbers (migration counts,
function counts, etc.) anywhere in this file; always use the commands given
to check the *current* state, since anything hardcoded here will be stale
within a week.

## Quick reference

| What | Value |
|---|---|
| Supabase project ref | `bzsnijnvmxosytqzunxp` |
| EAS project ID | `31393b99-fb05-4953-8a83-e386cedee2c5` |
| iOS bundle ID / Android package | `com.zariya.app` (unchanged from the Zariya→Warkin rebrand — see note at the bottom) |
| Admin panel | `zariya-admin-final.html` — single static file, not in this repo, no build step |
| EAS build profiles | `development`, `preview`, `production`, `production-apk` (see `eas.json`) |
| OTA update channels | `preview` → `preview` build profile, `production` → `production` build profile |

---

## Scenario: I added/changed a database migration

```bash
supabase login                                  # once per machine
supabase link --project-ref bzsnijnvmxosytqzunxp  # once per checkout
supabase db push
```

**Verify:**
```bash
supabase migration list
```
Compare the `Local` and `Remote` columns — every local file should show a
matching remote timestamp. If a migration was applied by hand through the
Studio SQL Editor instead of `db push`, Supabase generates its own
timestamp-based version independent of your local filename — **rename your
local file to match the actual applied version exactly**, or a later
`db push` will think an already-applied migration is new and try to
re-run it.

If you ever see a version in `supabase migration list` marked
applied-remotely-but-missing-locally, and you're sure it was an intermediate
fix superseded by a later migration in the same session, that's expected —
not every applied version needs a permanent local file, but treat this as
the exception, not the norm.

**Naming convention:** `YYYYMMDDHHMMSS_short_description.sql` in
`supabase/migrations/`. Create one with:
```bash
supabase migration new short_description
```

**No rollback command exists.** Never edit or delete an already-applied
migration file — write a new migration that undoes the change instead.

---

## Scenario: I added/changed an Edge Function

Check what's currently deployed before assuming:
```bash
supabase functions list
```
(as of this rewrite: `agora-token`, `send-push-notification`,
`admin-delete-user`, `admin-broadcast-notification`, `delete-my-account` —
but re-run the command above rather than trusting this list, since it will
drift)

**Deploy:**
```bash
supabase functions deploy <function-name>
```

**If the function needs new secrets:**
```bash
supabase secrets set SOME_KEY=some_value
supabase secrets list        # verify name shows up (not the value)
```
If a secret needs to be readable from **both** a Postgres trigger (via
`pg_net`/`http`) and an Edge Function — e.g. a shared webhook secret used to
authenticate trigger→function calls — it has to be set in **two** places,
not one:
```bash
supabase secrets set PUSH_WEBHOOK_SECRET=$(openssl rand -hex 32)
```
```sql
select vault.create_secret('<same value as above>', 'push_webhook_secret');
```
```sql
-- verify both sides agree (name only, not value):
SELECT name FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';
```
If a webhook-authenticated function starts silently rejecting calls, the
fastest fix is regenerating a fresh value and setting it in **both** places
again — don't try to guess/match an old one.

**Verify deploy:** Dashboard → Edge Functions → confirm a recent deploy
timestamp. To check whether it's actually *working* at runtime (not just
deployed), query the logs rather than assuming a 200 response means
success — some things (Expo's push API, for example — see the
troubleshooting section below) return HTTP 200 even when the actual
operation failed:
```sql
select timestamp, event_message from logs
where source = 'function_logs' and event_message like '%<something distinctive from your function''s own console.log>%'
order by timestamp desc limit 20
```

**Post-deploy security check:**
```bash
supabase db lint
```
Or Dashboard → Database → Advisors → Security. Known, deliberately-open
item: `get_email_by_phone` is `anon`-callable by design (phone-login needs
it pre-session) — don't revoke that one specifically without checking why
first.

---

## Scenario: I made a JS-only change and want to ship it without a new build (OTA)

Only applies when the change is **JS/logic only** — no new native module, no
`app.config.js` plugin/permission changes, no native SDK version bump. If
you're not sure, see the decision table below.

```bash
eas update --branch preview --message "short description of the change"
# once verified on a preview build:
eas update --branch production --message "short description of the change"
```

**How this is wired:** `app.config.js` sets
`runtimeVersion: { policy: 'fingerprint' }` — Expo computes a hash of the
native code/config and only offers an OTA update to an installed build
whose fingerprint matches. This means you never have to remember to bump a
version number by hand, but it also means **an OTA update silently won't
reach anyone running a build from before a native change** — that's
correct behavior, not a bug, but it's why "did the update go out" and
"is anyone actually running it" are two different questions.

**Verify:**
```bash
eas update:list --branch production
```
Then actually open the app on a device that already has a matching native
build installed (not a fresh install) — it should pick up the update on
next launch/foreground without going through the store or a new install.

---

## Scenario: I need a development build (new native module, testing on a real device with dev tools)

```bash
eas build --profile development --platform android
eas build --profile development --platform ios
```
Then:
```bash
npx expo start --dev-client
```
`@rnmapbox/maps` and `react-native-agora` need a dev build — they will not
work in plain Expo Go.

---

## Scenario: I need a production Android build

**Sideload-able `.apk`** (internal testing, WhatsApp/direct install, no
Play Store):
```bash
eas build --profile production-apk --platform android
```

**Play Store `.aab`:**
```bash
eas build --profile production --platform android
```
(`autoIncrement: true` on this profile — the build number bumps itself,
you don't need to track it manually.)

---

## Scenario: I need a production iOS build

```bash
eas build --profile production --platform ios
```
Needs Apple credentials configured once via:
```bash
eas credentials
```
(Apple Developer account, distribution certificate, provisioning profile —
`eas credentials` walks you through generating/uploading these
interactively.)

---

## Scenario: I'm ready to submit to a store

```bash
eas submit --platform android
eas submit --platform ios
```
Android needs a Play service account JSON referenced in `eas.json`'s
`submit.production` block — not present yet as of this rewrite, add it
when you're actually ready to submit, not before (don't commit it before
then either).

---

## Scenario: Push notifications aren't being delivered

This one's worth its own section because the failure is **silent by
default** — the Edge Function returns HTTP 200 even when Expo's push API
reports a delivery failure inside the response body, so nothing shows up
in Sentry and nothing looks wrong from the Edge Functions dashboard.

**Check what's actually happening** (Supabase Studio → Logs, or via SQL):
```sql
select timestamp, event_message from logs
where source = 'function_logs' and event_message like '%Expo push result%'
order by timestamp desc limit 20
```

**If you see `"status":"error"` with `"error":"InvalidCredentials"` and a
message about an FCM server key** — this means Expo's relay doesn't have a
valid Firebase credential on file for this project to send Android pushes
through. Fix:
1. Firebase Console → Project Settings → **Service Accounts** tab →
   **Generate new private key** (downloads a JSON — treat it as a secret,
   never commit it).
2. `eas credentials` → Android → your app → **Push Notifications: FCM V1
   service account key** → upload that JSON.
3. Re-test. Re-run the query above and confirm you now see
   `"status":"ok"` instead of an error.

**If you see `"error":"DeviceNotRegistered"`** — that token is stale (app
was uninstalled, or the token rotated) and it's fine, not a systemic
problem, unless it's a large fraction of sends.

**iOS equivalent:** if Android delivers but iOS doesn't, check for an
`InvalidCredentials`-equivalent iOS error the same way, and configure an
APNs key via `eas credentials` → iOS → Push Notifications, if missing.

---

## Scenario: I changed the app icon / splash / wordmark / any `app.config.js` plugin config

These are native-adjacent — a fresh `eas build` is required, OTA will not
carry these. `google-services.json` changes fall in the same bucket.

**If the icon/logo/app-name/colors were changed from the admin panel's
Branding tab** (not by hand-editing files), pull them into `./assets`
first:

```
npm run pull-branding
```

This downloads whatever the admin last saved (`branding_icon_url` →
`assets/icon.png` + `assets/adaptive-icon.png`, `branding_logo_url` →
`assets/splash.png`) and writes `branding.local.json`, which
`app.config.js` reads for the app name / background color. It's the only
network call in this flow — the actual `eas build` stays deterministic
and doesn't hit Supabase itself. Skipped assets (nothing uploaded for that
slot yet) are left untouched, so it's always safe to run even if the admin
has only set some of the branding fields.

Then build & submit as usual (below). Note that **logo, in-app loading
screen, and brand color are already live for every user** without any of
this — `pull-branding` + a new build is only needed for the app
icon/native splash screen, which Android/iOS compile into the binary and
no app can change without a store update.

---

## Deciding: OTA update or new build?

| Change | OTA (`eas update`) | New build (`eas build`) |
|---|---|---|
| JS logic, screens, styling, bug fixes in RN code | ✅ | |
| New/changed Supabase queries, RPC calls | ✅ | |
| Branding: logo, in-app loading screen, brand color, app name text (admin panel → Branding tab) | ✅ (live immediately, no build at all) | |
| App icon / native splash / Android adaptive icon (admin panel → Branding tab, or hand-edited) | | ✅ (run `npm run pull-branding` first if set via admin panel) |
| `app.config.js` — permissions text, plugin config | | ✅ |
| New native dependency (anything with native code, e.g. a new native module) | | ✅ |
| `google-services.json` changes | | ✅ |
| Bundle ID / package name / scheme changes | | ✅ (and update store listings) |

If unsure, `eas build` is always safe — it's just slower. An OTA update
sent for a native-requiring change will silently not apply (fingerprint
mismatch), which is safer than the old failure mode but still wastes a
cycle finding out why nothing changed.

---

## Scenario: Admin panel (`zariya-admin-final.html`) update

Single static HTML file, talks to Supabase directly with the publishable
key — no build step, no EAS involvement. Host it anywhere that serves
static files (Vercel, Netlify, or just open the file locally for testing);
re-upload/redeploy there whenever the file changes.

**Prerequisite:** at least one `profiles` row needs `role='admin'` (or
`is_admin=true`) — not a signup flow, set it directly:
```sql
UPDATE profiles SET role = 'admin' WHERE id = '<the admin user''s auth id>';
```

**Verify after upload/hosting:**
- Log in with that admin account — reaches the dashboard, not an
  "account nahi hai" error
- Worker list, customer list, verification queue show real rows
- Bookings tab shows real bookings with customer/worker names
- Open a worker detail modal — loads without error
- Ban/unban a test worker, verify/reject a test verification — confirm the
  row actually updates
- Log in with a **non-admin** account (or hit the RPCs directly) and
  confirm it's rejected — the admin RPCs should throw, not return empty
  silently

---

## Rollback

- **Database:** no `supabase db rollback` — write a new migration that
  undoes the change, don't edit or delete an applied one.
- **Mobile app (native build):** EAS keeps every build — point users at a
  previous build's link if a release regresses while you fix forward.
- **OTA update:** `eas update:roll-back-to-embedded --branch <branch>`
  reverts a channel to the build's originally-embedded JS, or
  `eas update --branch <branch>` with the previous known-good commit
  re-publishes it forward as a new update.

---

## Note on the Zariya → Warkin rebrand

The app's **display name, wordmark, and all user-facing text** were
rebranded to Warkin. The **bundle ID (`com.zariya.app`), URL scheme
(`zariya://`), EAS slug (`zariya`), Sentry org (`zariya`), and the
Supabase-side `@zariya.app` synthetic phone-auth email domain were
deliberately left unchanged** — they're registered with Firebase, Google
Sign-In OAuth, and Facebook Login in their respective consoles, and
renaming them means re-registering in all three places, not just editing
this repo. Do that as one deliberate, coordinated pass close to actual
store launch, not incidentally.

**Legal/marketing domain:** now `warkin.tech` (`src/config/legal.js`).