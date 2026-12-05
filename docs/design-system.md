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
