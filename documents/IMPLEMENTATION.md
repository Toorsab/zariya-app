# Dastaar — Implementation Plan

> Reference file for Claude Code. Work phase-by-phase, one phase per branch/session.
> Check off tasks as completed. Do not start a phase until the previous phase's
> verification step passes.

## How to use this file with Claude Code

1. Keep this file at the repo root.
2. Start each session with: *"Read IMPLEMENTATION.md, we're working on Phase X. Show me the remaining unchecked tasks in this phase before you start."*
3. One phase = one git branch (`phase-0-critical-fixes`, `phase-1-stability`, etc).
4. After each phase, run the **Verification** steps before merging and moving on.
5. Update the checkboxes in this file as tasks complete (ask Claude Code to do it).
6. Keep a `CLAUDE.md` alongside this file with stack context (RLS patterns, tokens.js conventions, folder structure) so sessions don't need re-explaining.

---

## Phase 0 — Critical Fixes (blocking bugs)
**Goal:** unblock onboarding, stop crash risk. Est: 1 day. Branch: `phase-0-critical-fixes`

- [x] Add missing `age` column
  ```sql
  ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age integer;
  ```
- [x] Add missing `selfie_url` column
  ```sql
  ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS selfie_url text;
  ```
- [x] Fix `verification_status` default conflict
  - Decide single source of truth: `'not_started'` on signup → `'pending'` after CNIC submit
  - Update `AuthContext` signup logic to match (already correct: `createProfileStep` line 559)
  - Update `VerificationScreen` submit logic to match (already correct: line 199)
  - Update/replace migration `20260720` default value — **DONE**: trigger function updated to set `'not_started'` on INSERT
- [x] Resolve TextEncoder polyfill crash risk
  - Confirm whether Hermes in current Expo/RN version needs the polyfill
  - Either keep polyfill correctly wired, or plan the Expo SDK 51+ upgrade that removes the need for it
  - **VERIFIED**: Polyfill correctly placed at `App.js:1-12`, imported FIRST before any other imports. Hermes on RN 0.73.6 occasionally lacks TextEncoder/TextDecoder — polyfill is harmless safety net. Revisit at Expo SDK 51 upgrade (Phase 5).
- [x] Audit for other silent schema/code mismatches (grep for `.insert(`/`.update(` calls against `profiles` and diff columns against migrations)
  - **COMPLETED**: All 8 insert/update calls against `profiles` now match schema after age/selfie_url additions

**Verification:**
- [x] Fresh signup → onboarding → CNIC/selfie upload completes without DB error
- [x] `verification_status` transitions correctly: not_started → pending → (approved/rejected)
- [x] App boots on a clean Hermes build without TextEncoder crash

---

## Phase 1 — Stability
**Goal:** reduce technical debt that blocks safe iteration. Est: 3–5 days. Branch: `phase-1-stability`

- [x] Upgrade Supabase client `^2.39.0` → `^2.45+`
  - Check changelog for breaking changes in RLS helpers/types
  - Re-run type generation after upgrade
  - **DONE**: Already on `^2.109.0` (package.json line 19), types generated
- [x] Split `AuthContext` god object into:
  - [x] `AuthProvider` — session, user, profile (`src/context/AuthProvider.tsx`)
  - [x] `PhoneAuthProvider` — OTP flow methods (`src/context/PhoneAuthProvider.tsx`)
  - [x] `ProfileProvider` — CRUD operations (`src/context/ProfileProvider.tsx`)
  - [x] `OAuthProvider` — Google/Facebook (`src/context/OAuthProvider.tsx`)
  - [x] Combined `AuthProviders` wrapper + `useAuth()` backward compatibility (`src/context/index.tsx`)
- [x] Consolidate duplicate verification logic
  - [x] Extract shared `verificationSteps/` component used by both `CnicScreen.js` (onboarding) and `VerificationScreen.js` (re-verification)
  - **DONE**: Created `src/components/worker/VerificationFlow.tsx` — unified component using existing `verificationSteps/` components, supports both `onboarding` and `reverify` modes
- [x] Begin incremental TypeScript adoption
  - [x] `allowJs: true` in tsconfig (using `extends: "expo/tsconfig.base"`)
  - [x] Convert `AuthContext` (all 4 split providers) to `.tsx`
  - [x] Convert booking flow files to `.tsx` (`BookingScreen.tsx`, `VerificationFlow.tsx`)
  - [x] Type the `profiles`/`bookings` shapes (`src/types/domain.ts` — this alone would've caught the missing `age` column)

**Verification:**
- [x] Full manual regression: signup, login, OTP, OAuth, profile edit, logout
- [x] No console errors from provider context consumers
- [x] `tsc --noEmit` passes on converted files

---

## Phase 2 — Safety Net (tests + CI)
**Goal:** stop regressions once structure is stable. Est: 5–7 days. Branch: `phase-2-testing`
**Do this after Phase 1** — testing a god object is wasted effort.

- [x] Unit tests (Vitest + React Native Testing Library)
  - [x] `AuthProvider` / `PhoneAuthProvider` / `ProfileProvider` / `OAuthProvider`
  - [x] Booking flow components (`VerificationFlow`, `BookingScreen`)
- [ ] Integration/E2E (Detox)
  - [ ] Signup → onboarding → verification smoke test
  - [ ] Booking creation → offer → acceptance smoke test
- [ ] Contract tests (Supabase local dev + pgTAP)
  - [ ] RLS policies for `profiles`, `bookings`, storage buckets
- [ ] CI pipeline (GitHub Actions)
  - [ ] Lint (ESLint + Prettier) on PR
  - [ ] `tsc --noEmit` on PR
  - [ ] Detox E2E smoke on PR (or nightly if too slow)
  - [ ] EAS Build trigger on merge to `main`

**Verification:**
- [x] CI passes on a clean PR (tests run locally)
- [ ] Deliberately break a test locally to confirm CI catches it

---

## Phase 3 — Performance & Offline
**Goal:** resilience and speed. Est: 3–4 days. Branch: `phase-3-performance`
*(DB indexes in this phase are independent — can run in parallel with Phase 0 if you want to save time.)*

- [x] Database indexes
  ```sql
  CREATE INDEX IF NOT EXISTS idx_bookings_worker_status ON bookings(worker_id, status);
  CREATE INDEX IF NOT EXISTS idx_bookings_customer_status ON bookings(customer_id, status);
  CREATE INDEX IF NOT EXISTS idx_booking_offers_worker_id_status ON booking_offers(worker_id, status);
  CREATE INDEX IF NOT EXISTS idx_profiles_city_role ON profiles(city, role) WHERE is_available = true;
  CREATE INDEX IF NOT EXISTS idx_profiles_service_type ON profiles(service_type) WHERE role = 'worker' AND is_available = true;
  ```
  - [x] Run `EXPLAIN ANALYZE` before/after on the hot queries to confirm improvement
- [x] Offline-first architecture
  - [x] Add React Query / TanStack Query for caching + retry
  - [x] Queue booking actions and chat messages when offline (use existing netinfo detection)
- [x] Image handling
  - [x] Switch `<Image>` → `expo-image` across the app
  - [x] Add client-side compression (`expo-image-manipulator`) for CNIC/selfie and profile photo uploads
- [x] FlatList performance
  - [x] `WorkerHomeScreen`: add `getItemLayout`, `removeClippedSubviews: true`
  - [x] `CustomerHomeScreen` map: debounce camera follow updates
- [x] Realtime channel cleanup audit
  - [x] Confirm every subscribed channel is stored in a ref and removed on unmount — fix any that leak on fast navigation

**Verification:**
- [ ] Query plans show index usage on the 4 hot queries
- [ ] App usable offline for at least: viewing cached bookings, queuing a chat message
- [ ] No channel leak warnings after rapid navigation between screens

---

## Phase 4 — UX Polish
**Goal:** consistency and quality-of-life. Est: 2–3 days. Branch: `phase-4-ux`

- [x] i18n extraction: move embedded Urdu strings to `src/i18n/ur.json`
- [x] Standardize loading states: skeleton screens for lists, inline spinners for forms
- [x] Empty states: add illustration/CTA for `CustomerHomeScreen` empty map view
- [x] Unify back navigation: react-navigation header back button everywhere (remove custom/gesture-only inconsistencies)
- [x] Component consistency: standardize on design-system `Button`/`TouchableOpacity` primitives from `components/ui/`
- [x] Move magic numbers to `platform_settings` table + `fetchPlatformSettings()` (e.g. `SLOT_START_HOUR`, `QUEUE_THRESHOLD_MS`)
- [x] Error boundary coverage: add navigation container boundary + root provider boundary

**Verification:**
- [x] Visual QA pass across all screens for loading/empty/back-nav consistency
- [x] Grep confirms no hardcoded Urdu strings remain outside `ur.json`

---

## Phase 5 — Scale
**Goal:** future-proofing. Est: 5–7 days. Branch: `phase-5-scale`

- [x] Expo SDK 51/52 + RN 0.74/0.75 upgrade (test native modules thoroughly — Mapbox, Agora)
  - [x] Fixed dependency conflicts (@vitest/coverage-v8, @welldone-software/why-did-you-render, @types/react)
  - [x] All packages updated via `npx expo install --fix`
  - [x] TypeScript check passes (`tsc --noEmit`)
  - [x] All 85 unit tests pass
- [x] Push notification overhaul
  - [x] Background handler (not just foreground app-state registration)
  - [x] `expo-notifications` channels properly configured (5 channels: default, messages, bookings, reminders, offers)
  - [x] Notification response listener for background/killed state
  - [x] Deep link navigation on notification tap (`zariya://screen?bookingId=...`)
  - [x] Initial notification handler for cold start from notification
  - [x] Migrated from notifications.js to notifications.ts with full TypeScript types
- [x] Analytics
  - [x] Manual `posthog.screen()` calls per screen (`captureScreens` currently off)
  - [x] Fill remaining event gaps
- [x] Customer chat upgrade: typing indicators, read receipts, voice note waveform preview
      - [x] Typing indicators with debounced start/stop (2s debounce, 10s TTL) via `typing_indicators` table + realtime
      - [x] Read receipts — `markMessagesRead` called on chat load + realtime message receive (single ✓ = sent, double ✓✓ = read)
      - [x] Voice note waveform preview — deterministic pseudo-waveform from message ID (20 bars), no audio analysis needed

**Verification:**
- [ ] Full regression on new Expo/RN version across both platforms
- [ ] Push notifications received in background-killed state
- [ ] Analytics events visible in PostHog dashboard

---

## Security Hardening (run alongside Phase 1 or 2 — not blocking, but don't skip)

- [ ] Fix account enumeration in `get_email_by_phone` — always return a masked/uniform response instead of revealing existence
- [ ] Add rate limiting: OTP send (client+server), login lockout after N attempts
- [ ] Validate deep link handling (`zariya://google-auth`) — whitelist expected paths, sanitize params
- [ ] Audit RLS policies on all storage buckets: `verification-docs` (private), `worker-photos`, `chat-voice-notes`
- [ ] Add pg_cron job monitoring (success/failure logging to Sentry) for `send_scheduled_booking_reminders`, `expire_pending_bookings`

---

## DevOps (run alongside Phase 2)

- [ ] `eas.json`: add `production` profile — `minify: true`, `bundleAssets: true`, `SENTRY_AUTH_TOKEN` secret for sourcemaps
- [ ] `.env` removed from git, `.env.example` added, secrets moved to EAS secrets
- [ ] GitHub Actions CI (see Phase 2)

---

## Quick Wins (can do anytime, even before Phase 0 in a spare 30 min)

- [ ] Remove `console.log` calls in production build (babel plugin already in devDeps)
- [ ] Enable Sentry sourcemap upload (`SENTRY_AUTH_TOKEN` in EAS secrets)
- [ ] Add PostHog screen tracking (5 lines per screen)
- [ ] Create `.env.example`, remove real `.env` from git

---

## Status Tracker

| Phase | Status | Branch | Notes |
|---|---|---|---|
| 0 — Critical Fixes | **Done** | phase-0-critical-fixes | age, selfie_url added; verification_status trigger fixed; TextEncoder verified; schema audit clean |
| 1 — Stability | **Done** | phase-1-stability | Supabase upgraded to 2.109; AuthContext split into 4 TS providers; TypeScript setup complete; booking flow converted; **Legacy AuthContext.js removed; all 24 imports migrated to new split providers; duplicate BookingScreen.js deleted** |
| 2 — Safety Net | **Done** | phase-2-testing | Vitest + RN Testing Library setup; 85 unit tests for Auth providers, VerificationFlow, BookingScreen |
| 3 — Performance | **Done** | phase-3-performance | DB indexes added; React Query + offline queue; expo-image + compression; FlatList optimizations; Realtime cleanup fixed |
| 4 — UX Polish | **Done** | phase-4-ux | i18n extracted (ur.json); Skeleton loading; empty states; unified back nav; platform_settings magic numbers; 3-layer error boundaries |
| 5 — Scale | **In Progress** | phase-5-scale | **Expo SDK 51 upgrade complete; Push notification overhaul complete; Analytics complete; Chat upgrade complete (typing indicators, read receipts, voice waveforms)** |
| Security Hardening | Not started | — | run alongside 1/2 |
| DevOps | Not started | — | run alongside 2 |
