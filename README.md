# Zariya (Warkin) — Mobile App

Pakistan's on-demand blue-collar services marketplace — connects customers directly with verified electricians, plumbers, AC technicians, carpenters, painters, and other skilled workers. Currently live/piloting in **Lahore** (Johar Town, DHA).

One codebase, two roles: `profiles.role` (`customer` / `worker`) decides which app the person sees — `CustomerStack` (map home, service booking, live tracking) or `WorkerStack` (job offers, verification, active-job flow).

> **Note on naming:** the app's internal/build name is `Warkin` (see `app.config.js`) — same product as `Zariya`, name carried over from an earlier rebrand. `zariya-web` (the companion Next.js website) and this repo share the exact same Supabase backend.

---

## Tech stack

| Layer | Tech |
|---|---|
| App framework | React Native + Expo SDK 51 (RN 0.74.5) |
| Navigation | React Navigation (Stack + Bottom Tabs) |
| Data/cache | TanStack React Query v5, with offline persistence |
| Backend | Supabase — Postgres, Auth, Realtime, Storage, Edge Functions, `pg_cron` |
| Maps + routing | Mapbox GL (`@rnmapbox/maps`) + Mapbox Directions API |
| Voice calls | Agora RTC (`react-native-agora`) |
| Push notifications | Expo Push Notification service |
| Crash reporting | Sentry (`@sentry/react-native`) |
| Analytics | PostHog (`posthog-react-native`) |
| Build/CI | EAS Build |

Full system architecture, every screen's backend wiring, the worker-matching engine, edge functions, and security model are documented separately in [`Zariya_Complete_System_Documentation.md`](../Zariya_Complete_System_Documentation.md) — read that first if you're new to the project.

---

## Project structure

```
zariya_app/
├── App.js                      # Entry point — providers, navigation stacks, error boundaries
├── app.config.js                # Dynamic Expo config (reads secrets from env at build time)
├── src/
│   ├── screens/
│   │   ├── auth/                # Signup/login wizard (phone OTP, Google, role/city/service selection)
│   │   ├── customer/             # Home, booking flow, bookings list, rating, worker profile
│   │   ├── worker/                # Requests inbox, verification, active job, history, profile
│   │   └── chat/                  # Shared chat screen (customer + worker)
│   ├── components/               # Screen-specific components, grouped by domain (customer/, worker/, auth/, chat/, ui/)
│   ├── context/                    # AuthProvider, PhoneAuthProvider, OAuthProvider, ProfileProvider, CallProvider
│   ├── lib/                          # supabase.js, mapbox.js, agora.js, chat.js, notifications.ts, services.js
│   ├── navigation/                 # navigationRef (imperative nav helper — real nav tree lives in App.js)
│   ├── theme/                       # tokens.js, palettes.js, ThemeContext (light/dark)
│   ├── hooks/                       # useWorkerLocationUpdate, useOfflineMutation, useScreenTracking, etc.
│   └── utils/                        # logger, retry, pagination, errors, api, phone, imageCompression
├── supabase/
│   ├── functions/                  # 5 Deno Edge Functions (agora-token, send-push-notification, admin-*, delete-my-account)
│   └── migrations/                 # All schema, triggers, RPCs, cron jobs — chronological, never edit an applied one
├── documents/
│   └── DEPLOYMENT.md              # Scenario-based deploy runbook (migrations, edge functions, EAS builds, secrets)
└── eas.json                          # EAS build profiles (development / preview / production / production-apk)
```

---

## Prerequisites

- **Node.js 20.18.0** — required exactly this line; Node 24 breaks Expo SDK 51.
- An Expo/EAS account with access to the project (`toorsahib`).
- Access to the Supabase project (`bzsnijnvmxosytqzunxp`) — ask for the anon key.
- Android device/emulator for testing (primary target platform for this market).

---

## Local setup

```bash
git clone <repo-url>
cd zariya_app
npm install

cp .env.example .env
# fill in .env with real values (ask a team member — never commit this file):
#   EXPO_PUBLIC_SUPABASE_URL
#   EXPO_PUBLIC_SUPABASE_ANON_KEY
#   EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN
#   EXPO_PUBLIC_MAPBOX_STYLE_URL      (optional — falls back to Mapbox Dark preset)
#   EXPO_PUBLIC_SENTRY_DSN
#   EXPO_PUBLIC_POSTHOG_API_KEY
#   MAPBOX_DOWNLOAD_TOKEN            (secret sk. token — needed only for native builds, not EXPO_PUBLIC_)

npm start
```

Scan the QR code with Expo Go, or run on an emulator. **Note:** native modules (`@rnmapbox/maps`, `react-native-agora`) require a dev client or a real build — plain Expo Go will not render the map or handle calls correctly. Use `npm run android` for a local dev-client build, or pull a `development` profile APK from EAS.

---

## Available scripts

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm run android` | Build + run a dev client on a connected Android device/emulator |
| `npm run build` | `eas build -p android --profile preview` — cloud APK build |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:ui` | Vitest with the browser UI |
| `npm run test:coverage` | Test run with coverage report |

**Local EAS build (Windows):**
```bash
set EAS_NO_VCS=1 && eas build -p android --profile preview
```

---

## Environment & secrets

- `EXPO_PUBLIC_*` variables are bundled into the JS and shipped to every device — fine for the Supabase anon key (protected by Row Level Security) and the Mapbox public `pk.` token, **never** for anything meant to stay server-side.
- `MAPBOX_DOWNLOAD_TOKEN` is a **secret** (`sk.` token), read only by native build tooling via `app.config.js` — never prefix it with `EXPO_PUBLIC_`.
- Real service secrets (Agora App Certificate, Supabase service_role key, push webhook secret) live **only** in Supabase Edge Function secrets (`supabase secrets set ...`), never in this repo, never on-device.
- For EAS cloud builds, set build-time secrets via `eas secret:create`, not by editing `eas.json` directly with real values long-term (current `eas.json` has working values in it for this project's stage — treat that as team-shared config, not a public-repo pattern to copy elsewhere).

---

## Working with the backend

This app **does not have its own custom backend service** — Supabase Postgres is the backend, reached through:
- The `supabase-js` client (`src/lib/supabase.js`) for normal table reads/writes (governed by Row Level Security policies)
- `supabase.rpc(...)` calls for anything needing elevated/atomic server logic (e.g. `accept_booking_offer`, `get_my_profile`)
- `supabase.functions.invoke(...)` for the 5 Edge Functions (calls, push, account deletion, admin actions)

**Before writing a new migration or Edge Function, read [`documents/DEPLOYMENT.md`](./documents/DEPLOYMENT.md)** — it's a living scenario guide (not a changelog) covering exactly how to push migrations, deploy functions, manage secrets, and cut an EAS build, kept accurate to *current* state rather than hardcoded numbers.

Key backend behaviors worth knowing before touching booking/matching code:
- Booking `price`/`commission_amount`/`worker_earning` are **recomputed server-side** on every insert/update — whatever the client sends for those fields is ignored.
- Booking `status` transitions are enforced by a Postgres trigger in the exact forward sequence (`pending → accepted → on_the_way → arrived → in_progress → completed`, or `cancelled` from anywhere non-terminal). A client can't skip steps even if the UI logic is bypassed.
- Worker matching is a batched offer system run by `pg_cron` (`progress_booking_offer_batches()`, every 1 min) — not a single "assign nearest worker" call. See the system doc for the full algorithm.

---

## Testing

Vitest + React Testing Library. Test files sit next to the code they cover (`*.test.tsx`). Run `npm test` before opening a PR — CI (`.github/workflows/build-apk.yml`) also builds an APK on push, so a broken build surfaces fast.

---

## Known gaps (tracked, not yet fixed)

See the "Known Gaps / Deferred Items" section of `Zariya_Complete_System_Documentation.md` for the current list — includes the admin panel's "Suspend" action being weaker than "Ban", 4 admin feature-flag toggles that don't yet do anything in-app, and the login screen's phone-field `keyboardType`. Check there before assuming something is a new bug.

---

## Related repos

- **`zariya-web`** — Next.js marketing site + lightweight web booking flow, same Supabase backend, no worker-facing features.
- **Admin panel** (`warkin-admin.html`) — single static HTML file, run locally, service-role-gated via Edge Functions. Not in this repo.
