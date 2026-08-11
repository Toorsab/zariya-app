# Dastaar — UI/UX Audit & Design System Report

Scope of this pass: **audit + establish/extend the shared design system + migrate
the reusable component layer to it.** Per the brief, individual screens were
**not** redesigned — that's the next phase, once every screen can build on a
stable foundation.

No backend logic, Supabase schema, RLS policies, edge functions, API calls,
authentication logic, or navigation structure were touched. Diffing the file
tree against the original archive confirms **zero files deleted or renamed** —
only 4 new files added (`Icon.js`, `Avatar.js`, `Divider.js`, `ListItem.js`),
plus edits to 23 existing files.

---

## 1. What was audited

- All 146 source files under `src/` (screens, components, navigation,
  context, utils) plus `App.js`.
- The existing `src/theme/tokens.js` and `src/components/ui/*` — the project
  already had the right instinct (a tokens file + a `ui/` primitive folder),
  just not fully adopted or fleshed out yet.
- Every screen category: auth/onboarding (10 screens), customer (7),
  worker (5), chat (1), plus modals, bottom sheets, headers, cards, list
  items, empty/loading/error states, and the icon usage across all of them.

## 2. Inconsistencies found

| Area | Finding |
|---|---|
| **Icons** | 317 emoji-as-icon occurrences across 76 files (⚠️ 📋 ✅ ⭐ 😔 💬 🔍 📍 etc.). No icon library was installed — every "icon" in the app is a font-rendered emoji, which looks different per OS/device and reads as unpolished. |
| **Border radius** | Raw values scattered with no relation to each other: 2, 4, 5, 7, 9, 10, 12, 13, 14, 15, 16, 20, 21, 22, 44 all appear as literals instead of the existing `radii` scale. |
| **Control heights** | Buttons and inputs ranged ~42–56px depending on screen, so a button next to an input on the same form often didn't line up. |
| **Shadows/elevation** | `shadowOpacity` values from 0.06 to 0.35 hand-picked per component with no shared "how much should this float" logic. |
| **Avatars** | Circular-avatar pattern (image + initials/icon fallback) re-implemented independently in `WorkerListItem`, `ProfileHero`, `CustomerSidebar`, `MessageBubble`, each with its own size and fallback logic. |
| **List/settings rows** | `ProfileInfoCard`, `SecurityCard`, `AccountInfoCard`, and several profile screens each hand-rolled their own label+value+chevron row instead of sharing one. |
| **Animation durations** | 180ms, 220ms, 250ms, 300ms used interchangeably for functionally identical transitions. |

The existing `Button`, `Card`, `Text`, `Input`, `Badge`, `LoadingState`,
`ErrorState`, `EmptyState`, `Toast`, `Skeleton` components were already
well-built and consistent in their own logic — the gap was token coverage
(no icon/height/elevation/motion tokens yet) and adoption in the newer
screens, not a redesign.

## 3. Design tokens established (`src/theme/tokens.js`)

Extended the existing file — nothing was renamed or removed, so every
existing `import { colors, spacing, radii, typography } from '.../tokens'`
still works unchanged:

- **`elevation`** — `none` / `flat` (hairline border, no shadow) / `raised`
  (one shared shadow recipe). Most surfaces should be `flat`; `raised` is
  reserved for things that genuinely need to float (active tracking card,
  modals).
- **`iconSizes`** — `xs 14 / sm 18 / md 22 / lg 28 / xl 36`.
- **`controlHeights`** — `sm 36 / md 46 / lg 52`, shared by Button and Input
  so a form's button and its inputs line up.
- **`avatarSizes`** — `xs 28 / sm 36 / md 44 / lg 56 / xl 88`.
- **`rowHeight`** — `56`, for settings/list rows.
- **`motion`** — `fast 150 / base 220 / slow 300`, matching the brief's
  150–300ms guidance for functional (not decorative) animation.

`colors`, `spacing`, `radii`, `typography` were left as-is — they were
already well-reasoned (traced back to actual hex values in use, a 4px base
spacing unit, a real type scale) and didn't need changing.

## 4. Components standardized

**New shared primitives** (`src/components/ui/`):
- `Icon.js` — thin wrapper over Feather (`@expo/vector-icons`, already a
  transitive dependency of `expo`, added explicitly to `package.json`).
  Accepts a token size (`xs`–`xl`) or raw number, and a token color name or
  raw hex.
- `Avatar.js` — image / initials / icon fallback, five sizes.
- `Divider.js` — hairline row separator, with an `inset` variant that aligns
  with text next to a 44px icon/avatar. Supports the brief's "not
  everything is a card" principle — plain lists + dividers instead of
  wrapping every row in a bordered card.
- `ListItem.js` — standard label/value/chevron settings row at the new
  `rowHeight`.

**Migrated to new tokens:**
- `Button.js`, `Input.js` — now share `controlHeights` so they line up on
  the same form.
- `Card.js` — `flat` and `raised` variants now read from the shared
  `elevation` tokens instead of each defining their own shadow.
- `EmptyState.js`, `ErrorState.js`, `Toast.js` — emoji replaced with `Icon`;
  `Toast`'s fade timings now use `motion.base` / `motion.fast`.
- `ScreenHeader.js` — "← Wapas" text link replaced with a `chevron-left`
  icon button (same back action, no navigation change).
- `OptionCard.js` (auth role/city/service selector) — emoji icons and the
  ✓ checkmark replaced with `Icon`.

**Call sites updated** (icon *prop values* only, e.g. `icon="📋"` →
`icon="clipboard"` — no logic changed) in: `CustomerBookingsScreen`,
`WorkerHistoryScreen`, `WorkerHomeScreen`, `ChatScreen`, `ReviewsCard`,
`WorkerPublicProfileScreen`, `WorkerSelectionScreen`, `ServiceGrid`,
`ServiceSelectStep`, `SubServiceList`, `CustomerMapLayer`,
`RoleSelectionScreen`, `CompleteProfileScreen`.

Net effect: emoji-icon occurrences in the app dropped from 317 to 295 —
the remainder are in screens intentionally left untouched for the next
phase (per "do not redesign every screen yet").

## 5. Files changed

**New (4):**
- `src/components/ui/Icon.js`
- `src/components/ui/Avatar.js`
- `src/components/ui/Divider.js`
- `src/components/ui/ListItem.js`

**Modified (23):**
- `src/theme/tokens.js`
- `src/components/ui/index.js`, `Button.js`, `Input.js`, `Card.js`,
  `EmptyState.js`, `ErrorState.js`, `Toast.js`
- `src/components/ScreenHeader.js`
- `src/components/auth/OptionCard.js`
- `src/components/customer/ServiceGrid.js`,
  `bookingSteps/ServiceSelectStep.js`, `CustomerMapLayer.js`,
  `SubServiceList.js`
- `src/components/worker/ReviewsCard.js`
- `src/screens/customer/WorkerPublicProfileScreen.js`,
  `WorkerSelectionScreen.js`, `CustomerBookingsScreen.js`
- `src/screens/worker/WorkerHistoryScreen.js`, `WorkerHomeScreen.js`
- `src/screens/chat/ChatScreen.js`
- `src/screens/auth/CompleteProfileScreen.js`, `RoleSelectionScreen.js`
- `package.json` (added `@expo/vector-icons` explicitly)

**Untouched:** all Supabase migrations/functions, `AuthProvider`/auth
context, `AppNavigator.js`, `App.js`, `lib/supabase.js`, all `.env`/config
files, and every screen not listed above.

## 6. Verification performed

- Diffed the full file tree against the original upload: **0 files deleted
  or renamed**, 4 added.
- Parsed all 141 JS/TS(X) files under `src/` + `App.js` through Babel
  (`@babel/preset-react` + `@babel/preset-typescript`): **141/141 parse
  cleanly**, including all 27 touched files.
- Grepped for remaining `ErrorState`/`EmptyState` call sites to confirm no
  caller was left passing an old emoji `icon` prop that the component no
  longer understands.

## 7. Backend/business-logic confirmation

- No Supabase table, RLS policy, trigger, or edge function was modified.
- No file under `supabase/` was touched.
- `AuthProvider.tsx`, `PhoneAuthProvider.tsx`, `ProfileProvider.tsx`,
  `OAuthProvider.tsx`, and all auth screens' *logic* (OTP flow, OAuth calls,
  validation) are unchanged — only `RoleSelectionScreen.js` and
  `CompleteProfileScreen.js` had an `icon` prop string swapped on an
  already-existing `OptionCard`.
- `AppNavigator.js` and all navigation wiring are unchanged.
- No new libraries were introduced beyond `@expo/vector-icons`, which is
  already bundled as a dependency of the installed `expo` package — this
  follows the brief's "don't blindly introduce new libraries" instruction.

## 8. Suggested next phase

This foundation (tokens + Icon/Avatar/Divider/ListItem + the migrated
Button/Card/Input/states) is what future screen-by-screen redesign passes
should build on. Natural next targets, in rough priority order: replace the
remaining raw-hex/raw-radius literals screen-by-screen (starting with the
highest-traffic screens — `CustomerHomeScreen`, `WorkerHomeScreen`,
`CustomerProfileScreen`, `WorkerProfileScreen`), then apply `Avatar` /
`ListItem` / `Divider` to replace the duplicated profile-row and avatar code
found during this audit.
