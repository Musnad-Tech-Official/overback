# Project status

Stage 02 merged at 750570e. Stage 03 remains open in draft PR #2.
- Hosted customer and staff RLS migration and owner-only staff management/audit migration applied; rollback tests passed.
- Resend default sender delivers signup and recovery OTP to the account email; one confirmed account and profile. Domain verification pending. Password reset OTP verification passed, but changing to a different password is not yet verified.
- First owner assigned with explicit operator approval. One active owner and one initial audit event verified in database. Bootstrap audit actor is the approved owner identity; actual action performed by the operator via SQL.
- CircleCI on 1b6123d passed 37 tests and deployed both test applications. User screenshots confirm actual owner login and successful rendering of /staff with one owner and bootstrap audit record. Actual staff mutations in browser and multi-user denial remain unverified.
- Interim staff select/form/table styling updated; no permission logic changed. New CI pending. Final dashboard visual system, native runtime, email domain, multi-user and recovery checks remain. No commercial release, merge or paid service authorized.

Stage 03.1 started: shared semantic tokens, mobile ThemeProvider (system default), generated dashboard CSS and drift tests. NativeWind/Tailwind/Tajawal/next-themes/shadcn dependency compatibility pilot prepared; no new dependencies committed pending exact candidate lock and CI. Final UI not approved. Stage 03 live recovery/multi-user checks remain.

Design pilot first run failed separately from passing code gate on 87d7051; exact log unavailable through current integration. Retrying with documented Expo 58 RC pair NativeWind 5.0.0-rc.2 / react-native-css 4.0.0-rc.1 (release 2026-11-30, https://github.com/nativewind/nativewind/releases). CI uses SDK-aligned native deps, explicit v5 types, frozen candidate reinstallation, separately identified builds, candidate source/lock identity and separate bounded failure reporting. No production manifests, lockfile, or deployment changes; RC runtime still needs device test.

Pilot report on 2fe982b confirms SDK-native dependencies and NativeWind RC2 / Tajawal install succeeded. Tailwind installation stopped on ERR_PNPM_IGNORED_BUILDS for @tailwindcss/oxide@4.1.12. Approve only that package using pnpm add --allow-build in the isolated candidate; preserve workspace policy and Expo app.json artifacts with the candidate lock. No blanket build-script approval. Re-run requested; actual Metro and Next builds still unverified.

Design candidate passed on 6200ae0; transferred exact lockfile blob 5eb748da5a5ab4f754559ab13f4d4af715614d8e. Integrate manifests, Expo config, Tailwind/NativeWind setup, Tajawal typography, persistent theme controls and initial shadcn-style Button/next-themes provider into the Stage 03 branch. Retire one-off pilot and transfer from normal CI. Integrated build and device runtime still need validation; no merge or deployment.

## Delivery focus
User requires real end-to-end business results and adherence to approved requirements. No hardcoded business demo data in runtime. Enter sample business records through authenticated Dashboard forms into the test database. Automated isolated test fixtures are not storefront data. Batch work by completed vertical slices, not repeated visual-only releases. Stage 04/05 candidate pending database review and verification; next stage inventory/purchasing after live catalog acceptance.

Stage 04/05: verified schema now applied to the test Supabase project (20261205221249). Previous CI and database-contract checks passed; live catalog empty and guest write permissions denied. Retired fake business data removed. Current source must pass CI and approved test deployment, then actual authenticated Dashboard CRUD and client read acceptance. Do not treat this as a completed delivery stage.

Stage 06: exact CI-tested inventory candidate activated as migration 20261205224633_stage_06_inventory. RLS and restricted grants verified; no business rows inserted. Mobile reads real stock availability; checkout remains disabled. New code verification, test preview and authenticated Dashboard sample-entry acceptance remain.

Stage 07a: actual persistent cart stores only variant IDs and bounded quantities. Catalog and cart fetch the current regional price and public stock flag; integer decimal totals, no stored authoritative prices. Cart is not a stock reservation; delivery and order placement remain disabled. CI and authenticated business acceptance pending.

Stage 08 candidate: delivery areas linked to price zones, independent fees, own-address RLS and authenticated server quote with exact prices, FX and non-expired quantity check. Dashboard delivery management and mobile address/quote form added. Not activated; reservation/expiry/order lifecycle not implemented. CI and actual UI acceptance pending.

Architecture correction: TanStack Query 5.108.0 and Zod 4.6.7 pinned from Siraj lock metadata, shared packages types/api/validation/utils, provider, catalog infinite queries and cart queries, shared catalog validation and dashboard money/ID validation. Corrected stage 08 phone check from escaped plus to character class after CI failure. New frozen install/typecheck/SQL and browser checks pending; checkout and remaining form migrations not yet complete.

Checkout address reads and writes now use shared API/Zod plus TanStack Query and mutations, private cache keyed by user and region with gcTime 0, quote scope tied to address/currency/cart. Remaining legacy auth/staff/inventory form validation and dashboard interactive query decisions are follow-up; new CI not yet verified.

Stage 08 exact CI-tested SQL applied on dedicated test Supabase as 20261205230312_stage_08_delivery_quote; two RLS tables and anon restrictions verified. Shared Zod auth/profile/staff/inventory forms and unified email API introduced; fresh CI pending. Checkout still not a reservation/order.

Stage 08b candidate: private timed FEFO checkout holds, shared inventory locks, reservation-aware quote and stock availability, inventory decrease guard, own release/idempotency. No live migration or enabled checkout UI; requires SQL and concurrent integration testing. TypeScript import extension fixed for Expo.

Stage 08b candidate hardened with read-committed reservation, balance row version conflict, midnight guard, active-hold recovery, shared full-quote Zod/API and deterministic two-connection PostgreSQL race gate. CI required; no live activation, order conversion or customer UI enabled.

Stage 08c candidate: COD order conversion from owned active hold, immutable price/FX/address/line snapshots, committed allocations survive hold timeout, idempotent order creation, RLS customer and authorized sales staff read, audited confirmation/cancellation and stock release. Not live; no UI enabled, manual transfer/fulfillment/accounting still pending. CI rollback tests added.

Stage 08b/08c verified on a46a70f (including real two-session race) and applied exactly in test Supabase as 20261205232558/20261205232602. Orders UI: customer history, active hold recovery, cancellation and gated test COD, dashboard real order list/filters/confirm/cancel via shared Zod/API. Checkout test flag defaults off. Latest UI CI and actual business acceptance pending; manual transfer, dispatch and physical issue/accounting still missing.

V2 product detail gap addressed in code: dedicated full-screen modal, current offers/variants queried via shared API, quantity and exact total, sticky add/checkout-to-cart footer, favorites, gallery/thumbnails and structured spec lines managed through dashboard. Real delivery areas and YER fees. Product content SQL candidate + RLS rollback checks; not yet applied. Ratings/return policy/comparison and variant-level structured attributes/storage image upload remain their designated stages. No fake catalog data. New CI pending.
