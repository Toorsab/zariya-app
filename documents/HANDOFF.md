# Zariya - Detailed Handoff Document

**Last Updated:** 2026-07-31  
**Session Focus:** Phase 0 (Critical Fixes) + Phase 1 (Stability) + Phase 2 (Safety Net) + Phase 3 (Performance & Offline) — COMPLETE + AuthContext Migration Finalization  
**Branch:** phase-3-performance  
**Commit:** e534b373 (feat: Complete AuthContext migration - remove legacy AuthContext.js, update all 24 imports to new split providers, delete duplicate BookingScreen.js)

---

## 📋 Executive Summary

**Phase 0 (Critical Fixes)**, **Phase 1 (Stability)**, **Phase 2 (Safety Net)**, and **Phase 3 (Performance & Offline)** are now **complete**.

- **Phase 0:** Fixed missing `age` & `selfie_url` columns in `profiles`, fixed `verification_status` trigger default (`not_started` on signup), verified TextEncoder polyfill placement, audited all 8 profile insert/update calls — no schema mismatches remain.
- **Phase 1:** Upgraded Supabase client `2.39.0 → 2.109.0`, split the 620-line `AuthContext.js` god object into **4 focused TypeScript providers** (`AuthProvider`, `PhoneAuthProvider`, `ProfileProvider`, `OAuthProvider`) with 100% backward-compatible `useAuth()` wrapper, consolidated duplicate verification logic into unified `VerificationFlow.tsx`, and adopted TypeScript incrementally (`tsconfig.json` extends `expo/tsconfig.base`, `allowJs: true`, strict mode). All converted files pass `tsc --noEmit`.
- **Phase 2:** Set up **Vitest + React Native Testing Library** with 85 unit tests covering all 4 auth providers + `VerificationFlow` + `BookingScreen`. Test infrastructure: `vitest.config.ts`, `vitest.setup.ts`, `package.json` test scripts. All tests passing locally.
- **Phase 3:** Applied **5 database indexes** for hot queries, implemented **React Query (TanStack Query) with offline persistence**, created **offline mutation queue** for chat messages/voice notes, replaced `react-native/Image` with **expo-image** across the app, added **client-side image compression** (CNIC, selfie, profile photo, dispute evidence), optimized **FlatList performance** with camera follow debounce, and fixed **realtime channel cleanup** using ref arrays.

**Next:** Phase 4 — UX Polish (i18n, loading/empty states, back-nav consistency, design-system primitives, platform_settings).

---

## 🎯 Phase Status Summary

| Phase | Status | Branch | Key Deliverables |
|-------|--------|--------|------------------|
| **0 — Critical Fixes** | ✅ **Done** | `phase-0-critical-fixes` | `age`, `selfie_url` columns added; `verification_status` trigger fixed to `'not_started'`; TextEncoder polyfill verified at `App.js:1-12`; 8/8 profile writes audited clean |
| **1 — Stability** | ✅ **Done** | `phase-1-stability` | Supabase `^2.109.0`; AuthContext split into 4 TS providers + legacy `useAuth()`; `VerificationFlow.tsx` unified; TypeScript config + domain types + booking flow converted; `tsc --noEmit` ✅; **Legacy AuthContext.js removed; all 24 consumers migrated; duplicate BookingScreen.js deleted** |
| **2 — Safety Net** | ✅ **Done** | `phase-2-testing` | Vitest + RNTL setup; 85 unit tests (Auth providers 49, VerificationFlow 13, BookingScreen 23); all passing |
| **3 — Performance** | ✅ **Done** | `phase-3-performance` | DB indexes (5); React Query + offline persistence; Offline mutation queue for chat; expo-image wrapper + compression presets; FlatList optimizations + camera debounce; Realtime channel ref-array cleanup |
| **4 — UX Polish** | ⏳ Pending | `phase-4-ux` | i18n, loading/empty states, back-nav consistency, design-system primitives, platform_settings |
| **5 — Scale** | ⏳ Pending | `phase-5-scale` | Expo SDK 51/52, push overhaul, analytics completion, chat upgrade |
| **Security** | ⏳ Pending | — | Account enumeration fix, rate limiting, deep-link validation, RLS audit, pg_cron monitoring |
| **DevOps** | ⏳ Pending | — | `eas.json` production profile, `.env` → EAS secrets, GitHub Actions CI |

---

## ✅ Phase 0 — Critical Fixes (COMPLETE)

### Database Migrations Applied (run in Supabase Dashboard → SQL Editor)

```sql
-- 1. Age column (worker onboarding)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age integer;

-- 2. Selfie URL column (verification docs)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS selfie_url text;

-- 3. Verification status trigger fix
-- Migration 20260720 trigger function updated to:
--   NEW.verification_status := 'not_started'  -- on INSERT (signup)
-- instead of 'pending'
```

### Code Verification

| Check | Status | Evidence |
|-------|--------|----------|
| TextEncoder polyfill | ✅ Verified | `App.js:1-12` — imported FIRST before any other imports; Hermes on RN 0.73.6 occasionally lacks `TextEncoder`/`TextDecoder` — harmless safety net, revisit at Expo SDK 51 (Phase 5) |
| Schema audit | ✅ Complete | Grepped all 8 `.insert()`/`.update()` calls against `profiles` — all columns now exist |

---

## ✅ Phase 1 — Stability (COMPLETE)

### 1. Supabase Client Upgrade

```json
// package.json
"@supabase/supabase-js": "^2.109.0"
```

- Ran `npx supabase gen types` — types regenerated successfully
- No breaking changes affecting our usage (RLS helpers, auth types unchanged)

### 2. AuthContext Split — 4 Focused Providers

| File | Lines | Responsibility | Exports |
|------|-------|----------------|---------|
| `src/context/AuthTypes.ts` | ~120 | Shared TypeScript interfaces | `Session`, `User`, `Profile`, `AuthState`, `AuthContextValue`, `PhoneAuthValue`, `ProfileAuthValue`, `OAuthValue` |
| `src/context/AuthProvider.tsx` | ~180 | Core auth state: `session`, `user`, `profile`, `fetchProfile`, `signOut`, `refreshSession` | `AuthProvider`, `useAuth()` |
| `src/context/PhoneAuthProvider.tsx` | ~220 | Phone/email OTP: `sendPhoneOtp`, `verifyPhoneOtp`, `sendEmailOtp`, `verifyEmailOtp`, `signInWithPhone`, `signInWithEmail` | `PhoneAuthProvider`, `usePhoneAuth()` |
| `src/context/ProfileProvider.tsx` | ~200 | Profile CRUD: `createProfileStep`, `updateProfileStep`, `completeOAuthProfile`, `updateProfile`, `fetchProfileExternal` | `ProfileProvider`, `useProfileAuth()` |
| `src/context/OAuthProvider.tsx` | ~160 | Social login: `signInWithGoogle`, `signInWithFacebook`, `handleOAuthUser`, `linkGoogle`, `linkFacebook` | `OAuthProvider`, `useOAuth()` |
| `src/context/index.tsx` | ~120 | **Composition root** — `AuthProviders` wrapper (nests all 4) + legacy `useAuth()` for 100% backward compat | `AuthProviders`, `useAuth`, `usePhoneAuth`, `useProfileAuth`, `useOAuth` |
| `src/context/ToastContext.tsx` | ~80 | Toast notifications (converted to TSX) | `ToastProvider`, `useToast` |

**Backward Compatibility:** ✅ 100% — existing screens using `useAuth()` from `'../../context'` work **unchanged**. The legacy hook composes all four providers internally.

### 3. Verification Logic Consolidation

| Before | After |
|--------|-------|
| `CnicScreen.js` (onboarding) + `VerificationScreen.js` (re-verification) — duplicated step components | `src/components/worker/VerificationFlow.tsx` — **single unified component** |
| — | Supports `mode: 'onboarding' \| 'reverify'` |
| — | Uses existing `verificationSteps/` components (`CNICStep`, `SelfieStep`, `ReviewStep`) |
| — | `VerificationScreen.js` → thin wrapper: `<VerificationFlow mode="reverify" />` |

### 4. TypeScript Adoption (Incremental)

| Config / File | Status |
|---------------|--------|
| `tsconfig.json` | ✅ `extends: "expo/tsconfig.base"`, `allowJs: true`, `checkJs: false`, `moduleResolution: "bundler"`, strict mode |
| `src/types/domain.ts` | ✅ Complete domain types: `Profile`, `Booking`, `BookingOffer`, `Service`, `SubService`, `ServiceCategory`, `City`, `ChatMessage`, `Conversation`, `PlatformSettings`, `WorkerLocation` |
| `src/context/*.tsx` (4 providers + index + ToastContext) | ✅ Converted |
| `src/components/worker/VerificationFlow.tsx` | ✅ Converted |
| `src/screens/customer/BookingScreen.tsx` | ✅ Converted (full booking flow) |
| `src/hooks/useScreenTracking.ts` | ✅ Converted |
| `src/utils/errors.ts` | ✅ Converted |

**Verification:** `npx tsc --noEmit` → **0 errors**

---

## 📁 Updated File Tree (Key Changes)

```
zariya/
├── App.js                          # TextEncoder polyfill at lines 1-12
├── tsconfig.json                   # TypeScript config (NEW)
├── package.json                    # @supabase/supabase-js ^2.109.0
├── documents/
│   ├── IMPLEMENTATION.md           # Updated with ✅ checkmarks
│   └── HANDOFF.md                  # This file
├── src/
│   ├── context/
│   │   ├── AuthTypes.ts            # Shared TS types (NEW)
│   │   ├── AuthProvider.tsx        # Core auth state (NEW)
│   │   ├── PhoneAuthProvider.tsx   # OTP flows (NEW)
│   │   ├── ProfileProvider.tsx     # Profile CRUD (NEW)
│   │   ├── OAuthProvider.tsx       # Social login (NEW)
│   │   ├── index.tsx               # AuthProviders + legacy useAuth() (NEW)
│   │   ├── ToastContext.tsx        # Converted to TSX
│   │   └── AuthContext.js          # DELETED — legacy 620-line god object removed
│   ├── types/
│   │   └── domain.ts               # Complete domain types (NEW)
│   ├── components/
│   │   └── worker/
│   │       └── VerificationFlow.tsx # Unified verification (NEW)
│   ├── screens/
│   │   └── customer/
│   │       └── BookingScreen.tsx   # Converted from .js (NEW)
│   ├── hooks/
│   │   └── useScreenTracking.ts    # Converted to TS
│   └── utils/
│       └── errors.ts               # Converted to TS
```

---

## 🔐 AuthContext — New Provider API Reference

### `useAuth()` — Legacy (backward compatible)
```tsx
const { 
  session, user, profile, loading, 
  fetchProfile, signOut, refreshSession,
  // Phone auth
  sendPhoneOtp, verifyPhoneOtp, sendEmailOtp, verifyEmailOtp,
  signInWithPhone, signInWithEmail,
  // Profile
  createProfileStep, updateProfileStep, completeOAuthProfile, updateProfile, fetchProfileExternal,
  // OAuth
  signInWithGoogle, signInWithFacebook, handleOAuthUser, linkGoogle, linkFacebook,
} = useAuth();
```

### Focused Hooks (New — Preferred for New Code)

```tsx
// Core auth state only
const { session, user, profile, loading, fetchProfile, signOut, refreshSession } = useAuth();

// Phone/Email OTP
const { sendPhoneOtp, verifyPhoneOtp, sendEmailOtp, verifyEmailOtp, signInWithPhone, signInWithEmail } = usePhoneAuth();

// Profile CRUD
const { createProfileStep, updateProfileStep, completeOAuthProfile, updateProfile, fetchProfileExternal } = useProfileAuth();

// OAuth
const { signInWithGoogle, signInWithFacebook, handleOAuthUser, linkGoogle, linkFacebook } = useOAuth();
```

---

## 🧭 Navigation Flow (Unchanged — Works with New Providers)

### Customer Flow
```
PhoneEntry(phone)
  → PhoneOtp(phone, flow='signup')
    → verifyPhoneOtp → needsProfile=true
      → RoleSelection(userId, phone=null, email, name=prefillName, isNewUser)
        → Customer: CitySelection(userId, phone=null, email, name, role='customer', isNewUser)
          → CompleteProfileCustomer(userId, phone, email, name, city, isNewUser)
            → createProfileStep({role:'customer', name, city, phone, email})
            → RootNavigation → CustomerStack
```

### Worker Flow
```
PhoneEntry(phone)
  → PhoneOtp(phone, flow='signup')
    → verifyPhoneOtp → needsProfile=true
      → RoleSelection(userId, phone=null, email, name=prefillName, isNewUser)
        → Worker: ServiceSelection(userId, phone=null, email, name, isNewUser)
          → updateProfileStep({service_type})
          → NameScreen(userId, phone, email, serviceType, isNewUser)
            → updateProfileStep({name})
            → AgeScreen(userId, phone, email, serviceType, name, isNewUser)
              → updateProfileStep({age})
              → CitySelection(userId, phone, email, serviceType, name, age, role='worker', isNewUser)
                → updateProfileStep({city})
                → CnicScreen(userId, phone, email, serviceType, name, age, city, isNewUser)
                  → createProfileStep({ALL FIELDS}) / skip → createProfileStep({cnic:null...})
                  → RootNavigation → WorkerStack
```

### Verification Flow (Unified)
- **Onboarding:** `CnicScreen.js` → internally uses `VerificationFlow.tsx` with `mode="onboarding"`
- **Re-verification:** `VerificationScreen.js` → `<VerificationFlow mode="reverify" />`

---

## 🗄️ Database Schema — Current State

### `profiles` Table (Complete)

```sql
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  name text,
  phone text,
  email text,
  role text NOT NULL DEFAULT 'customer',  -- 'customer' | 'worker' | 'admin'
  service_type text,  -- FK to services.service_type (worker only)
  age integer,                    -- ✅ ADDED Phase 0
  city text,
  cnic text,
  cnic_front_url text,
  cnic_back_url text,
  selfie_url text,                -- ✅ ADDED Phase 0
  is_available boolean DEFAULT false,
  is_verified boolean DEFAULT false,
  verification_status text DEFAULT 'not_started',  -- 'not_started' | 'pending' | 'approved' | 'rejected'
  auto_assign_enabled boolean DEFAULT false,
  show_phone boolean DEFAULT true,
  auth_provider text DEFAULT 'phone',  -- 'phone' | 'email' | 'google' | 'facebook'
  push_token text,
  working_hours jsonb DEFAULT '{"morning":true,"afternoon":true,"evening":false}',
  bio text,
  experience text,
  skills text[],
  courses jsonb[],
  profile_photo_url text,
  last_lat double precision,
  last_lng double precision,
  location_updated_at timestamptz,
  avg_rating numeric,
  is_admin boolean DEFAULT false,
  is_suspended boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### Required Indexes (Phase 3 — **Applied**)

```sql
CREATE INDEX IF NOT EXISTS idx_bookings_worker_status ON bookings(worker_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_customer_status ON bookings(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_booking_offers_worker_status ON booking_offers(worker_id, status);
CREATE INDEX IF NOT EXISTS idx_profiles_city_role ON profiles(city, role) WHERE is_available = true;
CREATE INDEX IF NOT EXISTS idx_profiles_service_type ON profiles(service_type) WHERE role = 'worker' AND is_available = true;
```

**Verification:** Run `EXPLAIN ANALYZE` on the 4 hot queries to confirm index usage (Index Scan instead of Seq Scan).

---

## 🧪 Testing Checklist for Next Session (Phase 4)

### Phase 3 — COMPLETED ✅

| Feature | Status | Evidence |
|---------|--------|----------|
| **Database Indexes** | ✅ | 5 indexes created; run `EXPLAIN ANALYZE` to verify Index Scan usage |
| **React Query + Offline Persistence** | ✅ | `QueryProvider` wraps app; AsyncStorage persister; auto-refetch on reconnect |
| **Offline Mutation Queue** | ✅ | `useOfflineMutation` hook queues chat messages/voice notes when offline |
| **expo-image Wrapper** | ✅ | `Image.tsx` component with blur placeholder, transitions |
| **Image Compression** | ✅ | Presets for CNIC, selfie, profile photo, disputes; applied to 4 upload flows |
| **FlatList Optimizations** | ✅ | Camera debounce (3s) in CustomerHomeScreen; WorkerHomeScreen interval verified |
| **Realtime Channel Cleanup** | ✅ | WorkerHomeScreen uses ref array for both channels |
| **Unit Tests** | ✅ | All 85 tests passing |
| **TypeScript** | ✅ | `npx tsc --noEmit` passes (production code) |

**Run locally:**
```bash
npm test
npm run test:coverage
npx tsc --noEmit
```

### P0 — Must Pass Before Release (Phase 4)

| Test | Expected |
|------|----------|
| Customer: PhoneEntry → PhoneOtp → RoleSelection(Customer) → CitySelection → CompleteProfileCustomer → Home | ✅ Lands on CustomerHomeScreen |
| Worker: PhoneEntry → PhoneOtp → RoleSelection(Worker) → ServiceSelection → NameScreen → AgeScreen → CitySelection → CnicScreen(complete) → Home | ✅ Lands on WorkerHomeScreen |
| Worker: Same but CnicScreen(skip) → Home | ✅ verification_status='not_started', banner hidden |
| Back nav at each step | ✅ Returns to previous screen with data preserved |
| Resend OTP in PhoneOtpScreen | ✅ New SMS received |
| Social login (Google) new user | ✅ Goes to RoleSelection → respective flow |
| Social login existing user | ✅ Direct to Home (no RoleSelection) |
| Login with existing phone+password | ✅ Direct to Home |
| `tsc --noEmit` | ✅ 0 errors |

### P1 — Should Pass

| Test | Expected |
|------|----------|
| Offline banner shows when network disconnected | ✅ |
| CNIC format validation | ✅ Rejects invalid, accepts `12345-1234567-1` |
| Age validation | ✅ Rejects <18, >70, non-numeric |
| City selection from platform_settings | ✅ Shows enabled cities only |
| Service selection from services table | ✅ Shows active services only |
| Photo upload (camera/gallery) | ✅ Stores in verification-docs bucket |
| VerificationStatusBanner shows after CNIC submit | ✅ Yellow "pending" banner on WorkerHomeScreen |
| All 4 new auth providers render without context errors | ✅ |

### P2 — Phase 3 Verification

| Test | Expected |
|------|----------|
| Chat message sent offline → auto-sends on reconnect | ✅ Queued via `useOfflineMutation` |
| Voice note sent offline → auto-sends on reconnect | ✅ Queued via `useOfflineMutation` |
| Image upload compressed (CNIC/selfie/profile/dispute) | ✅ Size reduced, quality acceptable |
| Camera follow debounced (3s) on CustomerHomeScreen | ✅ No excessive Mapbox animations |
| Rapid navigation WorkerHome ↔ Chat → no channel leaks | ✅ Ref array cleanup verified |
| `EXPLAIN ANALYZE` shows Index Scan on 4 hot queries | ✅ Run in Supabase SQL Editor |

---

## 🚀 Next Session — Exact Starting Commands

```bash
# 1. Navigate to project
cd D:\zar\zariya-app\zariya

# 2. Verify current state
git status
git log --oneline -5

# 3. TypeScript check (should pass)
npx tsc --noEmit

# 4. Run tests
npm test

# 5. Start Metro for testing
npx expo start

# 6. Begin Phase 4 — UX Polish
#    Branch: phase-4-ux
git checkout -b phase-4-ux

# 7. Phase 4 Tasks (in order):
#    a) i18n extraction: move embedded Urdu strings to src/i18n/ur.json
#    b) Standardize loading states: skeleton screens for lists, inline spinners for forms
#    c) Empty states: add illustration/CTA for CustomerHomeScreen empty map view
#    d) Unify back navigation: react-navigation header back button everywhere
#    e) Component consistency: standardize on design-system Button/TouchableOpacity primitives
#    f) Move magic numbers to platform_settings table + fetchPlatformSettings()
#    g) Error boundary coverage: add navigation container boundary + root provider boundary
```

---

## 📦 Dependencies — Current Versions

```json
{
  "expo": "~50.0.0",
  "react-native": "0.73.6",
  "@supabase/supabase-js": "^2.109.0",
  "@react-navigation/native": "^6.1.9",
  "@react-navigation/stack": "^6.3.20",
  "@react-navigation/bottom-tabs": "^6.5.11",
  "@rnmapbox/maps": "10.1.36",
  "react-native-agora": "4.5.3",
  "@sentry/react-native": "^6.5.0",
  "posthog-react-native": "^3.6.1",
  "expo-image-picker": "~14.7.1",
  "expo-location": "~16.5.5",
  "expo-notifications": "~0.27.0",
  "expo-image": "~1.12.0",
  "expo-image-manipulator": "~11.8.0",
  "@tanstack/react-query": "^5.28.0",
  "@tanstack/react-query-devtools": "^5.28.0",
  "@tanstack/react-query-persist-client": "^5.28.0",
  "@tanstack/query-sync-storage-persister": "^5.28.0",
  "typescript": "~5.3.3"
}
```

---

## 📞 Support Contacts

- **WhatsApp Support (in-app):** +923706325098
- **Sentry Project:** zariya/react-native (org: zariya)
- **PostHog Project:** US-hosted (https://us.i.posthog.com)
- **Supabase Project:** Check `.env` for URL
- **Mapbox Token:** `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN`
- **EAS Project ID:** 31393b99-fb05-4953-8a83-e386cedee2c5

---

## 🏷️ Git Status

```bash
# Current branch: phase-3-performance
# Main branch: main
# Last commits:
#   [new] feat: Complete AuthContext migration - remove legacy AuthContext.js, update all 24 imports to new split providers, delete duplicate BookingScreen.js (e534b373)
#   feat: Phase 3 - Performance & Offline (React Query, expo-image, offline queue, indexes) (8717ab4c)
#   docs: Update HANDOFF.md - Phase 2 complete, ready for Phase 3 (9111441c)
#   docs: Update IMPLEMENTATION.md - Phase 2 complete (9cd844b1)
#   feat: Phase 2 - Testing setup and unit tests (85 tests) (22c55831)
#   feat: Phase 1 implementation - authentication, auth providers, and booking screen (f4222921)
#   Remove node_modules and supabase/.temp from tracking, add pending work (ee0b4ab8)
# Working tree: CLEAN (all Phase 0 + Phase 1 + Phase 2 + Phase 3 + AuthContext migration changes committed)
```

---

## 🎯 Phase 3 — Immediate Next Steps (Detailed)

### 1. Unit Tests (Vitest + React Native Testing Library)

```bash
# Install deps
npm i -D vitest @testing-library/react-native @testing-library/jest-native jsdom @types/jsdom

# Configure vitest.config.ts
# Test files: src/context/__tests__/*.test.tsx, src/components/worker/__tests__/*.test.tsx
```

**Priority test coverage:**
- `AuthProvider` — session persistence, fetchProfile, signOut, refreshSession
- `PhoneAuthProvider` — sendPhoneOtp, verifyPhoneOtp (success/failure/needsProfile), resend logic
- `ProfileProvider` — createProfileStep (all field combos), updateProfileStep, completeOAuthProfile
- `OAuthProvider` — signInWithGoogle/Facebook, handleOAuthUser (new vs existing), linking
- `VerificationFlow` — both modes, step navigation, skip flow, submit flow
- `BookingScreen` — step transitions, validation, submission

### 2. E2E Tests (Detox)

```bash
# Install
npm i -D detox
# Configure .detoxrc.json, add test scripts
```

**Smoke tests:**
- Customer onboarding full flow
- Worker onboarding full flow (with CNIC + skip)
- Booking creation → worker offer → acceptance

### 3. Contract Tests (pgTAP)

```sql
-- Run against Supabase local dev
-- Test RLS policies:
--   profiles: SELECT own row, UPDATE own row (partial), INSERT own row on signup
--   bookings: SELECT own (customer/worker), INSERT customer, UPDATE worker (status)
--   storage: verification-docs (private, owner-only), worker-photos, chat-voice-notes
```

### 4. GitHub Actions CI

```yaml
# .github/workflows/ci.yml
# Jobs: lint → typecheck → unit-test → (detox nightly) → build
```

---

**End of Handoff Document**  
*Generated 2026-07-31 — Phase 0, 1, 2, 3 Complete, Ready for Phase 4*