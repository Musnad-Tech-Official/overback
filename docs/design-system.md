# Overback — brand and UI foundations

The approved concept is a shopping bag with a lime check, purple #673DE6, lime #D6F75B, ink #201B32, background #F8FAF7. The vector mark is in assets/brand; use the inverse mark on purple. Tajawal is the shared Arabic and Latin UI font for now. Keep Arabic spelling “أوفر باك”. The image boards are visual references, not production layouts. Do not use their fictional products/prices/accounts as live data.

## Foundations gate (before business modules)
- Implement shared brand, icon assets, native splash and favicon; verify Android/iOS and web.
- Shared spacing, type hierarchy, accessible semantic colors, responsive RTL, light/dark.
- Mobile: primary/accent/secondary/ghost/danger buttons, text fields, labels, password reveal, search, chips, empty/loading/error states, modal/sheet/toast, product card, quantity stepper, badges, navigation, banners.
- Dashboard: shadcn-style Button/Input/Select/Card/Badge, table, dialog, toast, sidebar, header, pagination, loading/empty/error, responsive layouts.
- Catalog demo states only in a dev-only preview; real screens consume real data when each phase is implemented. Customer tabs from approved analysis: home, categories, favorites, cart, account. Orders under account. No fake data in production.
- Visual QA at narrow phone, tablet, desktop, both themes; accessibility and native builds. No claim of final design before review.

## Current batch
Vector identity, app mark, shared runtime brand, semantic status palette, initial chips, quantity stepper, status badges and skeletons. Apply brand on home/auth/admin. Native splash/plugin, remaining components and visual QA are still pending. No database changes.

## Storefront foundations
Native launcher assets, adaptive foreground/monochrome and favicon are committed and referenced from Expo config. Splash image exists; native splash plugin is not installed yet. Shared SVG line icon set, RTL five-tab navigation, search field, controlled product card, and empty-state component are ready for integration. Product cards receive actual data and callbacks; no fixture catalog is wired into the live app. Dashboard gains reusable Table, Skeleton and EmptyState. Build and visual/device validation remain mandatory.

## Interactive foundation batch
Mobile ToastProvider, controlled Dialog/BottomSheet/ConfirmDialog, password visibility and focus styling; dashboard client ToastProvider, native HTML dialog, ConfirmDialog and PasswordInput. Design Gallery at /design-gallery is enabled only for local development or explicit EXPO_PUBLIC_DESIGN_GALLERY_ENABLED=true / OVERBACK_DESIGN_GALLERY_ENABLED=true (preview only). No data calls. CI validates actual PNG chunks, CRC, decompression, dimensions, alpha and SVG token consistency. These components still require visual/accessibility/device testing; native splash dependency remains pending.

## Responsive storefront foundation
StoreLayout, StoreHeader, HeroBanner, SectionHeading, Surface and ProductGrid replace the single centered placeholder with a scalable page structure. Live home displays an honest catalog-unavailable state and real account navigation. The gated design gallery includes an interactive storefront preview with locally simulated tabs/favorites/cart; no server calls, no actual checkout. Native splash dependency remains unresolved; password reveal focus bug corrected. Browser/native visual review pending.

The explicitly approved CircleCI preview build sets the public gallery flags for visual QA. Default ordinary builds keep the gallery disabled. The preview contains only component fixtures and local state; never customer or catalog records. No change to the production deploy path.

## Narrow-screen refinements
Product grids calculate columns and card width from measured container space; the shared pure layout function is covered by regression cases. Compact brand header prevents its actions competing with the wordmark, and narrow banners use a smaller decorative mark. Footer is constrained on wide displays; the navigation background and system status bar follow the theme. Visual and native checks remain pending.

## Published document review
Both e9627a5 preview gallery paths returned HTTP 200 through the Vercel integration. Dashboard HTML includes the rendered Arabic gallery and RTL attribute. Expo returns an initial document with JavaScript hydration resources and previously used lang=en; the new SDK 58 document wrapper sets lang=ar while preserving generated resources and current explicit layout direction. CI now checks exported HTML for language, root, script and favicon. Dashboard mark swaps in dark mode and narrow auth panels have smaller margins. HTTP response verification is not a browser interaction or native device test. Native splash integration remains pending.

## Native splash integration candidate
The isolated `native-splash-candidate` CircleCI job uses SDK-driven `expo install`, the official config plugin, and native startup control while fonts load. It verifies frozen installation, Expo compatibility, TypeScript, web export, and Android prebuild resources. It produces an ordinary small `splash.patch` artifact and source commit identifier for review and application. No reporting/deployment context is used. Candidate changes are not yet committed to the app dependency lock or native runtime; do not claim completion before applying the patch and checking the integrated commit. iOS/Android release-device splash QA remains required.

## V2 — replacement after mobile user feedback
The old visual direction was rejected. The design preview now uses compact fixed header/search, small preview label, original product vector illustrations (not product photographs), image-first categories, compact cards with accessible add actions, real local filtering/sorting, per-item cart and quantity, total, product details, region selector and account menu. Preview catalog and checkout remain fictional and isolated behind the existing preview flag. No data/auth changes. Preserve the successful splash candidate artifact at 24cfa1f; its patch targets separate files and must be reviewed against the new head before application. Visual QA still required.

## V2 onboarding and guarded account flow
Four original theme-aware SVG scenes: product discovery, browsing/favorites, delivery, and guest/account start. Explicit skip, next, previous, accessible progress, responsive scroll. Zustand 5.0.8 persists only completed onboarding to SecureStore (native) or localStorage (web), with explicit hydration. Supabase events drive a separate non-persisted session store; no persisted authentication boolean or token copy. SDK 58 Stack.Protected guards onboarding/shop, login/recovery and the new account route. Static export keeps definitions available during hydration; account UI checks session before rendering private data and RLS remains required. Preview route remains independently gated. Correct React Native 0.88 ScrollView ref types using ComponentRef. Lock entries sourced from matching public package metadata, pending frozen CI verification. No native splash patch applied. Future order/address/checkout routes are not implemented and must use the authenticated guard.

## Onboarding review and splash refresh
0f37906 passed frozen dependency install, TypeScript, route policy, storefront tests and both builds. OnboardingFlow is shared by the real entry flow and a gallery-only replay that never changes the persisted completed flag. Static HTML checks include account and onboarding. Refresh the isolated native splash candidate from the new dependency/layout head after verify: hold the native splash until fonts have loaded (AppNavigator mounted) and onboarding storage has hydrated, then hide on the next frame, without waiting for network auth. Candidate still generates a standard patch artifact for review; no runtime splash dependency committed by this batch. Native device startup and actual route transitions remain unverified.

## Auth V2
Shared mobile-first AuthLayout removes the large surrounding card, uses a compact wordmark, a distinct title and supporting copy, keyboard-aware scrolling, and a split layout with original brand illustration on wide screens. Login has separate registration and recovery actions; account-access accepts a constrained recovery query parameter and renders the existing secure email flows without changing their backend behavior. Account retains session guard, profile and sign-out, and exposes the existing theme picker. No new auth providers or production fixtures. Check actual device keyboard, screen readers, route transitions and email operations before acceptance.
