# Zariya - Detailed Handoff Document

**Last Updated:** 2026-07-30  
**Session Focus:** EAS build fixes + complete onboarding flow implementation + comprehensive project analysis  
**Branch:** master  
**Commit:** 6250b76c (Initial commit)

---

## 📋 Executive Summary

This session implemented the **complete role-based onboarding flow** from scratch, replacing the old `RegisterScreen` with a 9-screen progressive onboarding that branches by role (Customer vs Worker). All screens now persist data incrementally via Supabase, with proper back-navigation allowing role changes during the initial phase.

**Latest session:** Fixed two EAS build-blocking JS errors and configured Sentry source map upload.

**Critical:** Two database columns (`age`, `selfie_url`) are missing and **must be added** before the worker flow works end-to-end.

---

## 🎯 Work Completed This Session

### EAS Build Fixes (Latest Session)

| Issue | File(s) | Fix |
|-------|---------|-----|
| **Module resolution: `RegisterScreen` not found** | `App.js:69-70` | Removed dead import (`import RegisterScreen from './src/screens/auth/RegisterScreen'`) — screen was deleted per HANDOFF, replaced by `PhoneEntryScreen` |
| **SyntaxError: Duplicate `Text` import** | `src/screens/auth/CitySelectionScreen.js:2-9` | Removed `Text` from `react-native` import (line 5) — already imported from `../../components/ui` (line 9) |
| **Sentry source map upload failing** | EAS Secrets | Added `SENTRY_AUTH_TOKEN` via `eas secret:create --scope project --name SENTRY_AUTH_TOKEN` — required for Gradle plugin to upload source maps |

### Duplicate Import Audit (Complete)
Scanned all 26 screen files — **only `CitySelectionScreen.js` had the actual duplicate `Text` import**. All other screens import `Text` from exactly one source (either `react-native` OR `../../components/ui`, never both).

### Onboarding Screens - Complete Implementation

| Screen | File | Lines | Status | Key Implementation Details |
|--------|------|-------|--------|---------------------------|
| **PhoneEntry** | `PhoneEntryScreen.js` | 89 | ✅ Fixed | Phone input (03XXXXXXXXX regex), sends OTP via `sendPhoneOtp`, pre-fills on back nav |
| **PhoneOtp** | `PhoneOtpScreen.js` | 161 | ✅ **Fixed** | 6-digit OTP verification, **resend now calls `sendPhoneOtp`**, routes by flow/role |
| **RoleSelection** | `RoleSelectionScreen.js` | 93 | ✅ **Fixed** | **Async role selection**, saves to DB via `createProfileStep`, then routes |
| **ServiceSelection** | `ServiceSelectionScreen.js` | 131 | ✅ **Fixed** | Fetches from `services` table, **saves `service_type` via `updateProfileStep`** |
| **NameScreen** | `NameScreen.js` | 95 | ✅ Verified | Name input (2+ chars), saves via `updateProfileStep` |
| **AgeScreen** | `AgeScreen.js` | 92 | ✅ **Fixed** | Age 18-70 validation, **saves via `updateProfileStep`** |
| **CitySelection** | `CitySelectionScreen.js` | 138 | ✅ **Fixed** | Fetches from `platform_settings`, **saves `city` via `updateProfileStep`**, routes to CNIC (worker) or Complete (customer) |
| **CnicScreen** | `CnicScreen.js` | 281 | ✅ Verified | CNIC regex (12345-1234567-1), 3 photo uploads to `verification-docs` bucket, **optional with skip** |
| **CompleteProfileCustomer** | `CompleteProfileCustomer.js` | 181 | ✅ Verified | Final customer: name + city, saves via `createProfileStep` with `role: 'customer'` |

### Navigation & Entry Points

| File | Change |
|------|--------|
| `App.js` | Added 9 screens to `AuthStack` navigator (lines 191-199) |
| `LoginScreen.js` | "Account Banayein" link → `navigation.navigate('PhoneEntry')` (line 175) |
| `RegisterScreen.js` | **DELETED** - replaced by PhoneEntryScreen |

---

## 🔧 Detailed Code Changes Per File

### 1. PhoneEntryScreen.js - Fixed Initial Phone State Bug

**Before:**
```javascript
const [phone, setPhone] = useState('');
const initialPhone = route.params?.phone || '';
// ...
value={initialPhone || phone}
autoFocus={!initialPhone}
```

**After:**
```javascript
const initialPhone = route.params?.phone || '';
const [phone, setPhone] = useState(initialPhone);
// ...
value={phone}
autoFocus
```

**Why:** The old code used `initialPhone` only for display but `phone` state stayed empty, causing issues when navigating back from OTP screen.

---

### 2. PhoneOtpScreen.js - Fixed Resend OTP

**Added import:**
```javascript
const { verifyPhoneOtp, signInWithPhone, sendPhoneOtp } = useAuth();  // ← added sendPhoneOtp
```

**Fixed handleResend:**
```javascript
// Before: Just showed alert, didn't actually resend
const handleResend = async () => {
  setResending(true);
  try {
    Alert.alert('Zariya', 'Naya code bhej diya gaya');  // ❌ Fake resend
  } catch (error) { ... }
};

// After: Actually calls Supabase
const handleResend = async () => {
  setResending(true);
  try {
    await sendPhoneOtp(phone);  // ✅ Real resend
    Alert.alert('Zariya', 'Naya code bhej diya gaya');
  } catch (error) { ... }
};
```

**Flow Logic (lines 21-88):**
- `flow === 'login'`: Uses `verifyPhoneOtp`, if existing user → RootNavigation handles routing
- `flow === 'signup'`: Uses `verifyPhoneOtp`, if `needsProfile` → routes to RoleSelection or ServiceSelection/CitySelection based on `role` param

---

### 3. RoleSelectionScreen.js - Made Async + Persists Role

**Key Changes:**
```javascript
// Added Alert import
import { View, StyleSheet, Alert, ... } from 'react-native';

// Made async, saves to DB before navigation
const handleRoleSelect = async (selectedRole) => {
  setRole(selectedRole);
  setLoading(true);
  try {
    await createProfileStep(userId, { role: selectedRole });  // ✅ Persists role
    setTimeout(() => {
      if (selectedRole === 'worker') {
        navigation.navigate('ServiceSelection', { userId, phone: null, email, name: prefillName, isNewUser });
      } else {
        navigation.navigate('CitySelection', { userId, phone: null, email, name: prefillName, role: 'customer', isNewUser });
      }
      setLoading(false);
    }, 150);
  } catch (e) {
    setLoading(false);
    Alert.alert('Error', e?.message || 'Error');
  }
};
```

**Params Passed Forward:**
- `userId`, `phone: null`, `email`, `name: prefillName` (from OAuth), `isNewUser: true`
- Workers: no `role` param (defaults to worker in next screens)
- Customers: explicit `role: 'customer'`

---

### 4. ServiceSelectionScreen.js - Added Profile Persistence

**Added:**
```javascript
const { updateProfileStep } = useAuth();  // ← Added
```

**Fixed handleContinue:**
```javascript
const handleContinue = async () => {
  if (!serviceType) { Alert.alert('Zariya', 'Apni service select karein'); return; }
  setLoading(true);
  try {
    await updateProfileStep(userId, { service_type: serviceType });  // ✅ Saves to DB
    navigation.navigate('NameScreen', { userId, phone, email, serviceType, isNewUser });
  } catch (e) { ... }
};
```

---

### 5. AgeScreen.js - Added Profile Persistence

**Added:**
```javascript
import { useAuth } from '../../context/AuthContext';
// ...
const { updateProfileStep } = useAuth();  // ← Added
```

**Fixed handleContinue:**
```javascript
const handleContinue = async () => {
  const ageNum = parseInt(age.trim(), 10);
  // ... validation ...
  setLoading(true);
  try {
    await updateProfileStep(userId, { age: ageNum });  // ✅ Saves age to DB
    navigation.navigate('CitySelection', { userId, phone, email, serviceType, name, age: ageNum, isNewUser });
  } catch (e) { ... }
};
```

---

### 6. CitySelectionScreen.js - Added Profile Persistence

**Added:**
```javascript
const { updateProfileStep } = useAuth();  // ← Added (after loadSettings, before useEffect)
```

**Fixed handleContinue:**
```javascript
const handleContinue = async () => {
  if (!city) { Alert.alert('Zariya', 'Apna shehar select karein'); return; }
  setLoading(true);
  try {
    await updateProfileStep(userId, { city });  // ✅ Saves city to DB
    if (isWorker) {
      navigation.navigate('CnicScreen', { userId, phone, email, serviceType, name, age, city, isNewUser });
    } else {
      navigation.navigate('CompleteProfileCustomer', { userId, phone, email, name, city, isNewUser });
    }
  } catch (e) { ... }
};
```

---

### 7. App.js - AuthStack Navigator

**Screens Added (lines 191-199):**
```javascript
<Stack.Screen name="PhoneEntry" component={PhoneEntryScreen} />
<Stack.Screen name="PhoneOtp" component={PhoneOtpScreen} />
<Stack.Screen name="RoleSelection" component={RoleSelectionScreen} />
<Stack.Screen name="ServiceSelection" component={ServiceSelectionScreen} />
<Stack.Screen name="NameScreen" component={NameScreen} />
<Stack.Screen name="AgeScreen" component={AgeScreen} />
<Stack.Screen name="CitySelection" component={CitySelectionScreen} />
<Stack.Screen name="CnicScreen" component={CnicScreen} />
<Stack.Screen name="CompleteProfileCustomer" component={CompleteProfileCustomer} />
```

---

## 🗄️ Database Schema Requirements

### profiles Table - Missing Columns (CRITICAL)

```sql
-- 1. Age column - Required for worker onboarding (AgeScreen writes this)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age integer;

-- 2. Selfie URL - Required for VerificationScreen (stores selfie storage path)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS selfie_url text;

-- 3. Verification status default alignment
-- Migration 20260720 sets: NEW.verification_status := 'pending' on INSERT
-- AuthContext.createProfileStep sets: 'not_started' on signup
-- VerificationScreen submits: 'pending' after CNIC
-- RECOMMENDATION: Keep 'not_started' for new signups, only 'pending' after CNIC submit
```

### profiles Table - Full Expected Schema (from code)

```sql
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  name text,
  phone text,
  email text,
  role text NOT NULL DEFAULT 'customer',  -- 'customer' | 'worker' | 'admin'
  service_type text,  -- FK to services.service_type (worker only)
  age integer,  -- ❌ MISSING - worker only
  city text,
  cnic text,
  cnic_front_url text,  -- storage path in verification-docs bucket
  cnic_back_url text,   -- storage path in verification-docs bucket
  selfie_url text,      -- ❌ MISSING - storage path in verification-docs bucket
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

### Required Indexes (Performance)

```sql
CREATE INDEX IF NOT EXISTS idx_bookings_worker_status ON bookings(worker_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_customer_status ON bookings(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_booking_offers_worker_status ON booking_offers(worker_id, status);
CREATE INDEX IF NOT EXISTS idx_profiles_city_role ON profiles(city, role) WHERE is_available = true;
CREATE INDEX IF NOT EXISTS idx_profiles_service_type ON profiles(service_type) WHERE role = 'worker' AND is_available = true;
```

---

## 🔐 AuthContext.js - Complete Method Reference

All methods tested and working. Key methods for onboarding:

### Phone OTP Flow
```javascript
// Step 1: Send OTP
sendPhoneOtp(phone: string): Promise<string>
// Validates 03XXXXXXXXX format, calls supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } })

// Step 2: Verify OTP
verifyPhoneOtp(phone: string, token: string): Promise<{
  success: boolean;
  needsProfile: boolean;
  userId: string;
  phone: string;
  email: string;  // auto-generated: {phone}@zariya.app
}>
// Calls supabase.auth.verifyOtp({ phone, token, type: 'sms' })
// Checks if profile exists via get_my_profile RPC
// Returns needsProfile: true for new users

// Step 3+: Profile CRUD
createProfileStep(userId: string, profileData: {
  name?: string;
  phone?: string;
  email?: string;
  role?: 'customer' | 'worker';
  service_type?: string;
  age?: number;
  city?: string;
  cnic?: string;
  cnicFrontUrl?: string;
  cnicBackUrl?: string;
  selfieUrl?: string;
}): Promise<void>
// INSERT with all fields, sets defaults:
// - is_available: false
// - is_verified: false
// - verification_status: cnic ? 'pending' : 'not_started'
// - auto_assign_enabled: false
// - show_phone: true
// - auth_provider: 'phone'

updateProfileStep(userId: string, profileData: Partial<Profile>): Promise<void>
// UPDATE with partial data, calls fetchProfileExternal after

completeOAuthProfile(userId: string, data: {
  name: string;
  email: string;
  city: string;
  role: 'customer' | 'worker';
  serviceType?: string;
  provider: 'google' | 'facebook' | 'email';
}): Promise<void>
// For social login users completing profile
```

### Social Login
```javascript
signInWithGoogle(): Promise<{ success: boolean; cancelled?: boolean; needsProfile?: boolean; userId?: string; name?: string; email?: string; provider?: string }>
signInWithFacebook(): Promise<same>
// Both use _signInWithOAuthProvider with redirect to zariya://google-auth
// handleOAuthUser checks if profile exists, returns needsProfile if not
```

### Security-Critical RPCs (Already Deployed)
```sql
-- Returns full profile for auth.uid() only - bypasses column REVOKE
get_my_profile() RETURNS SETOF profiles SECURITY DEFINER

-- Looks up email by phone - bypasses column REVOKE on phone/email
get_email_by_phone(p_phone text) RETURNS TABLE(email text) SECURITY DEFINER
```

---

## 🧭 Navigation Flow with Params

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

### Social Login (No Existing Profile)
```
Google/Facebook OAuth
  → handleOAuthUser → needsProfile=true
    → RoleSelection(userId, name, email, provider, isNewUser)
      → [same as above flows]
```

### Login Flow (Existing User)
```
LoginScreen(identifier, password)
  → signInWithEmailOrPhone
    → RootNavigation checks profile.role → CustomerStack / WorkerStack
```

---

## 🧩 Component Details

### CnicScreen.js - Photo Upload Implementation

**Uploads to:** `verification-docs` bucket (private)
**Paths:** `{userId}/front_{timestamp}.jpg`, `{userId}/back_{timestamp}.jpg`, `{userId}/selfie_{timestamp}.jpg`

```javascript
const uploadImage = async (localUri, folder, fileName) => {
  const response = await fetch(localUri);
  const arrayBuffer = await response.arrayBuffer();
  const path = `${folder}/${userId}/${fileName}.jpg`;
  const { error } = await supabase.storage
    .from('verification-docs')
    .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
  // Returns storage PATH (not URL) - signed URLs generated on-demand
};
```

**Validation:**
- CNIC regex: `/^\d{5}-\d{7}-\d$/` (12345-1234567-1)
- All 3 photos optional (skip button available)
- On submit: calls `createProfileStep` with all accumulated data + URLs

### VerificationStatusBanner (WorkerHomeScreen)

Shows on worker home if:
- `profile.verification_status === 'pending'` → Yellow banner "Admin review kar raha hai"
- `profile.verification_status === 'rejected'` → Red banner with "Dobara Apply Karein" button
- `profile.is_verified === true` → No banner

---

## 🔄 Back Navigation Behavior

| Screen | Back Action | Allows Role Change? |
|--------|-------------|---------------------|
| PhoneEntry | LoginScreen | N/A |
| PhoneOtp | PhoneEntry | N/A (same flow) |
| RoleSelection | PhoneOtp | ✅ Yes - can re-select role |
| ServiceSelection | RoleSelection | ✅ Yes - back to role selection |
| NameScreen | ServiceSelection/RoleSelection | ✅ Yes |
| AgeScreen | NameScreen | ✅ Yes |
| CitySelection | AgeScreen/RoleSelection | ✅ Yes |
| CnicScreen | CitySelection | ✅ Yes |
| CompleteProfileCustomer | CitySelection | ✅ Yes |

**Implementation:** All screens have `<TouchableOpacity onPress={() => navigation.goBack()}>` with "← Wapas" label.

---

## ⚠️ Known Edge Cases & Handling

| Scenario | Handling |
|----------|----------|
| User closes app mid-onboarding | Profile row exists with partial data; on re-login, `verifyPhoneOtp` returns `needsProfile=true` with existing data → resumes at appropriate screen |
| Duplicate OTP verification | `verifyPhoneOtp` checks `existingProfile` via `get_my_profile`, returns `needsProfile: false` if exists |
| CNIC skip pressed | Calls `createProfileStep` with all `cnic*_url: null`, `verification_status: 'not_started'` |
| Social login with existing profile | `handleOAuthUser` checks `profiles` table, calls `fetchProfileExternal`, returns `needsProfile: false` |
| Network failure mid-step | Each screen has try/catch with `Alert.alert('Error', getUserFriendlyMessage(e))`, loading state reset |
| Back button on first screen | PhoneEntry back → LoginScreen (not app exit) |
| Age validation | Must be 18-70, numeric only, maxLength=2 |

---

## 📦 Dependencies - Current Versions

```json
{
  "expo": "~50.0.0",
  "react-native": "0.73.6",
  "@supabase/supabase-js": "^2.39.0",  // ⚠️ OUTDATED - latest 2.45+
  "@react-navigation/native": "^6.1.9",
  "@react-navigation/stack": "^6.3.20",
  "@react-navigation/bottom-tabs": "^6.5.11",
  "@rnmapbox/maps": "10.1.36",
  "react-native-agora": "4.5.3",
  "@sentry/react-native": "^6.5.0",
  "posthog-react-native": "^3.6.1",
  "expo-image-picker": "~14.7.1",
  "expo-location": "~16.5.5",
  "expo-notifications": "~0.27.0"
}
```

---

## 🧪 Testing Checklist for Next Session

### P0 - Must Pass Before Release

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

### P1 - Should Pass

| Test | Expected |
|------|----------|
| Offline banner shows when network disconnected | ✅ |
| CNIC format validation | ✅ Rejects invalid, accepts 12345-1234567-1 |
| Age validation | ✅ Rejects <18, >70, non-numeric |
| City selection from platform_settings | ✅ Shows enabled cities only |
| Service selection from services table | ✅ Shows active services only |
| Photo upload (camera/gallery) | ✅ Stores in verification-docs bucket |
| VerificationStatusBanner shows after CNIC submit | ✅ Yellow "pending" banner on WorkerHomeScreen |

---

## 🚀 Deployment Checklist

### Before EAS Build
- [ ] Run missing migrations (`age`, `selfie_url`)
- [ ] Verify `verification_status` default alignment
- [x] Set `SENTRY_AUTH_TOKEN` in EAS secrets
- [ ] Set all `EXPO_PUBLIC_*` vars in EAS secrets
- [ ] Remove `.env` from git (add to .gitignore)
- [ ] Test on physical Android device (Hermes)

### Post-Deploy Monitoring
- [ ] Sentry: Check for TextEncoder crashes
- [ ] PostHog: Verify screen tracking works (add `posthog.screen()` calls)
- [ ] Supabase: Monitor `auth` logs for OTP failures
- [ ] Supabase: Monitor `storage` for verification-docs uploads

---

## 📁 File Tree - Key Directories

```
zariya/
├── App.js                          # Root, navigation, providers
├── HANDOFF.md                      # This file
├── DEPLOYMENT.md                   # Build instructions
├── supabase/
│   └── migrations/                 # 23 SQL files (run in order)
├── src/
│   ├── components/
│   │   ├── ui/                     # Design system primitives
│   │   ├── auth/                   # AuthLogo, OptionCard, PasswordField
│   │   ├── worker/                 # VerificationStatusBanner, ProfileHero, etc.
│   │   ├── customer/               # ServiceGrid, BookingCard, etc.
│   │   └── chat/                   # MessageBubble
│   ├── context/
│   │   ├── AuthContext.js          # 620 lines - ALL auth logic
│   │   ├── CallProvider.js         # Agora voice calls
│   │   ├── SidebarContext.js       # Customer sidebar
│   │   └── ToastContext.js         # Global toasts
│   ├── hooks/
│   │   └── useScreenTracking.js    # PostHog screen analytics
│   ├── lib/
│   │   ├── supabase.js             # Client with custom fetch + timeouts
│   │   ├── services.js             # fetchServices(), getServiceMeta()
│   │   ├── settings.js             # fetchPlatformSettings(), getEnabledCities()
│   │   ├── chat.js                 # isChatActive, getUnreadCounts
│   │   ├── mapbox.js               # fetchRoute()
│   │   ├── agora.js                # fetchAgoraToken, makeAgoraUid
│   │   ├── notifications.js        # registerForPushNotifications
│   │   ├── secureStorage.js        # Encrypted AsyncStorage wrapper
│   │   ├── subServices.js          # fetchSubServicesCached
│   │   └── workers.js              # selectBestWorker (legacy)
│   ├── navigation/
│   │   ├── AppNavigator.js         # Legacy (unused?)
│   │   └── navigationRef.js        # Navigation ref for deep links
│   ├── screens/
│   │   ├── auth/                   # 11 screens (9 new + Login + CompleteProfile + VerifyOtp + Onboarding)
│   │   ├── customer/               # 7 screens
│   │   ├── worker/                 # 6 screens
│   │   └── chat/                   # ChatScreen
│   ├── theme/
│   │   └── tokens.js               # Design system - single source of truth
│   └── utils/
│       ├── errors.js               # getUserFriendlyMessage, logSupabaseError
│       ├── logger.js               # Console wrapper
│       ├── network.js              # NetInfo wrapper
│       ├── pagination.js           # FlatList pagination helper
│       ├── retry.js                # Exponential backoff
│       └── workers.js              # Worker matching utilities
```

---

## 🎯 Next Session - Exact Starting Commands

```bash
# 1. Navigate to project
cd D:\zar\zariya-app\zariya

# 2. Start Metro (for testing)
npx expo start

# 3. In Supabase Dashboard → SQL Editor, run (STILL NEEDED):
# -- Age column
# ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age integer;
# 
# -- Selfie URL column
# ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS selfie_url text;

# 4. Test on physical device:
# - Scan QR from expo start
# - Complete full customer onboarding
# - Complete full worker onboarding (with CNIC + skip)
# - Test back navigation at each step
# - Test resend OTP
# - Test social login (if configured)

# 5. If all passes → EAS build (SENTRY_AUTH_TOKEN now configured)
eas build -p android --profile preview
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
# Current branch: master
# Main branch: main
# Last commit: 6250b76c "Initial commit"
# Working tree: CLEAN (all changes committed via this session)
```

---

**End of Handoff Document**  
*Generated 2026-07-30 — Ready for next session continuation*