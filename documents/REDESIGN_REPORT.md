# Dastaar — Screen-by-Screen Redesign Report

This is phase 2: applying the design system (established in phase 1,
`documents/DESIGN_SYSTEM_AUDIT.md`) across the actual app, screen by
screen. Nothing here is a rewrite — every change is a visual/UX refinement
on top of existing logic. No backend, Supabase, auth, or navigation logic
was touched (verified below).

## 1. Screens redesigned

**Auth / onboarding**
- LoginScreen, PhoneEntryScreen — keyboard-aware social-login collapse
- PasswordField, OptionCard (role/city/service picker)
- CnicScreen, CompleteProfileScreen, CompleteProfileCustomer

**Customer**
- CustomerHomeScreen, CustomerHomeHeader
- WorkerSelectionScreen, WorkerListItem, WorkerPublicProfileScreen
- Full booking flow: ServiceSelectStep, AddressStep, ConfirmBookingStep,
  BookingSuccessCard, BookingHeader, BookingConfirmBar
- CustomerBookingsScreen, BookingsHeader, BookingCard,
  BookingsWhatsAppBanner, ReportWorkerModal
- ActiveBookingTrackingCard
- CustomerProfileScreen (restructured into ACCOUNT / PREFERENCES / SUPPORT
  / ACCOUNT ACTIONS)
- RatingScreen
- CustomerSidebar (universal drawer)

**Worker**
- WorkerHomeScreen (+ new deferred city-onboarding prompt), WorkerJobCard,
  OfferedJobCard, AvailabilityCard
- WorkerHistoryScreen, HistoryJobCard, EarningsCards
- WorkerProfileScreen's 6 sub-components: ProfileHero, ProfileInfoCard
  (WORK), WorkingHoursCard (Availability), AccountInfoCard, SecurityCard,
  SupportCard, ReviewsCard — restructured to match your ACCOUNT /
  PREFERENCES / WORK / SUPPORT / ACCOUNT ACTIONS spec
- VerificationStatusBanner, VerificationHeader, VerificationResultCard,
  ProfileEditModal
- WorkerNavigationMap

**Shared / cross-cutting**
- ChatScreen, MessageBubble
- CallOverlay
- App.js's live worker tab bar (Requests / History / Profile icons)
- PhoneReminderSheet (confirmed already correctly a sibling overlay, not
  nested in a bottom sheet — cleaned up its icons/motion)
- DisputeModal, CancelBookingModal, DeleteAccountModal, DeclineReasonModal
- ErrorBoundary, OfflineBanner, ScreenHeader
- BookingScreen.tsx (error state)

## 2. Components reused / created

**New shared primitives** (phase 1, used throughout phase 2):
`Icon`, `Avatar`, `Divider`, `ListItem`

**New this phase:**
- `WorkerCityPrompt.js` — the deferred city-onboarding banner

**Extracted for reuse / consistency:**
- `WorkerJobCard`, `BookingCard`, `HistoryJobCard` were already separate
  components; brought in line with the shared token system rather than
  hand-rolled styling

## 3. UX interactions improved

- **Keyboard-aware auth**: social login buttons + divider now fade/shrink
  out of the way when the phone or password field is focused (LoginScreen,
  PhoneEntryScreen), and return smoothly on blur — exactly the behavior
  described in your spec, using `Animated.timing` on opacity + interpolated
  maxHeight.
- **Deferred worker city onboarding**: a non-blocking banner near the top
  of WorkerHomeScreen, not a modal, that disappears permanently once a city
  is picked. See the note in §7 on why the *initial signup step* itself
  wasn't removed.
- **Phone number reminder**: confirmed it already renders as a sibling
  overlay above the screen (not nested in another sheet) — no structural
  change needed, just visual cleanup.
- **Profile/settings restructure**: both customer and worker profile
  screens now follow your exact section grouping (ACCOUNT / PREFERENCES /
  WORK / SUPPORT / ACCOUNT ACTIONS) with `Divider`-separated rows instead
  of everything wrapped in cards.
- **Booking flow hierarchy**: ConfirmBookingStep and BookingSuccessCard now
  visually prioritize worker / service / address / price / status exactly
  in that order, with icons instead of dense text blocks.

## 4. Animations added

- Auth social-login collapse: `motion.fast` (150ms) in, `motion.base`
  (220ms) out — matches your 150–300ms guidance, used only for a real state
  change (keyboard focus), not decoration.
- PhoneReminderSheet: switched its two ad-hoc durations (320ms/220ms) onto
  the shared `motion.slow`/`motion.base` tokens.
- BookingSuccessCard: kept its existing fade+scale entrance, now on
  `motion.slow`.
- CustomerSidebar drawer: kept its existing slide, now on `motion.slow`.

No new animations were added purely for decoration, per your instruction.

## 5. Accessibility / responsiveness improvements

- Added `hitSlop` to several small icon-only touch targets that previously
  had none (back buttons, close buttons, password-visibility toggles) —
  these were sub-44px tap targets before.
- Icon-based status indicators (verification banners, booking status) now
  carry both an icon *and* a text label, not color alone.
- Fixed input/button heights to a consistent 46px control height across
  forms, so keyboard-adjacent layouts don't jump between fields of
  different heights.

## 6. Files changed

**New (7 total across both phases):**
`documents/DESIGN_SYSTEM_AUDIT.md`, `src/components/ui/Icon.js`,
`Avatar.js`, `Divider.js`, `ListItem.js`, `src/components/WorkerCityPrompt.js`,
plus this report.

**Modified: 58 files** (diffed against your original upload — the full
list is reproducible via `find . -newer <original-extract-timestamp>` but
in short: every screen and component named in §1, plus `App.js` and
`package.json`).

**Untouched:** everything under `supabase/`, all `.sql` files, the auth
context providers (`AuthProvider.tsx`, `PhoneAuthProvider.tsx`,
`ProfileProvider.tsx`, `OAuthProvider.tsx`), `AppNavigator.js`'s actual
routing logic, `lib/supabase.js`, and every screen not listed in §1.

## 7. Backend / business-logic confirmation

- **Zero files deleted or renamed** — diffed the full file tree against
  your original upload; only additions.
- **All 142 JS/TS(X) files under `src/` + `App.js` parse cleanly** through
  Babel (`@babel/preset-react` + `@babel/preset-typescript`) after every
  edit in this session.
- No Supabase table, RLS policy, edge function, or `.sql` migration was
  touched.
- No auth logic changed — only two auth screens had a prop *value* changed
  (emoji string → icon name) on an already-existing component.
- Two real bugs were caught and avoided before they shipped: `Icon` (an SVG
  component) was briefly nested inside `Badge` and `Button`, both of which
  render children through React Native's `<Text>` — that would have
  crashed at runtime. Caught during this pass and fixed by keeping those
  specific labels icon-free.
- **One deliberate scope decision**: your brief asked to defer worker city
  selection out of the *initial* signup flow. I built and wired the
  home-screen prompt (`WorkerCityPrompt`) that the brief describes, but did
  **not** remove city selection from `CitySelectionScreen`'s place in the
  mandatory signup wizard itself. Worker-matching (`progress_booking_offer_batches`)
  filters candidates by city, so a worker without one currently can't
  receive job offers at all — removing the step outright without also
  auditing that matching path and the DB's nullable-city assumptions risked
  silently breaking job delivery for new workers. The prompt component is
  fully functional today for any account that ends up without a city
  (legacy data, future signup changes) — flagging the full signup-flow
  change as a follow-up rather than doing it blind.

## What's intentionally unchanged

- **Data-driven service icons** (electrician/plumber/AC emoji from the
  `services` Supabase table) — these are shared content across the mobile
  app, the Next.js web app, and the HTML admin panel. Changing them here
  alone would desync the three surfaces; left as-is and noted rather than
  silently patched.
- **Native `Alert.alert` button emoji** (e.g. "📷 Camera" / "🖼️ Gallery" in
  a few photo-picker prompts) — OS alert buttons only render plain text,
  there's no way to put a custom icon component inside them.
- Individual screens not explicitly listed above that had no emoji, no
  radius/shadow inconsistencies, and no obvious hierarchy problems were
  left alone rather than churned for the sake of touching every file.
