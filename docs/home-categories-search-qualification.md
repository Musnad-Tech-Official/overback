# Home, categories and search — deferred qualification

This candidate is not deployed. Keep the existing stable preview aliases and active PR branch unchanged until explicit user authorization to qualify and publish.

## Database proposals
- Replay the existing home-discovery signals, public product information and variant presentation proposals in the existing qualification sequence.
- Qualify `supabase/proposals/home-product-sections-v2.sql` and `supabase/proposals/catalog-search-relevance.sql` using the rollback runner and corresponding regression scripts.
- The search proposal adds optional `catalog_products.brand_name` with existing catalog RLS, the invoker-only search view and ranked search/facet RPCs. No synthetic brands or live seed data.
- After successful qualification, generate migration identities with the Supabase CLI and record exact SQL hashes and hosted migration history. Do not apply proposals separately from the authorized migration process.

## Feature switches after hosted contract verification
- Dashboard: `OVERBACK_HOME_SECTIONS_ENABLED`, `OVERBACK_HOME_SECTIONS_V2_ENABLED`, `OVERBACK_SEARCH_V2_ENABLED`.
- Mobile/Web: `EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_ENABLED`, `EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_V2_ENABLED`, `EXPO_PUBLIC_OVERBACK_SEARCH_V2_ENABLED`.
- Real bestseller and reduction sources require `EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED`; reductions are YER only.
- Before switching to managed-only shelves, configure desired active sections through the authorized dashboard. The V2 toggle intentionally removes fixed arrival/sales shelves. Retain flags off if the desired configuration is missing.
- Do not enable any flag until the corresponding hosted migration and public contract are verified. Check both project previews use the intended backend.

## Acceptance before publication
- Build/type/lint/unit/SQL and isolated web/browser checks; no assertion weakening. Validate brand create/update/clear and old forms preserving brands.
- Verify manual shelf picker searches beyond the first thousand products, retains selected names across pages, handles error/retry, prevents duplicate selection and unauthorized reads.
- Verify category widths 320/360/390, RTL, dark theme, search focus and keyboard behavior, empty/error states, category search scope, old query cancellation, saved history, filters and scroll restoration.
- Verify long feeds past 145 products, no duplicated product cards, stable prices, actual end and next-page retry; measure native FlatList and web content-visibility performance separately (the web implementation is not DOM virtualization).
- Verify guest/customer/admin isolation, brand search with real stored fields, ranking/typo scope, regional/currency/stock filtering, and old-price/stock-safe quick cart.
- Native device checks remain necessary. Run exact active-branch GitHub Actions after authorized consolidation and verify exact SHA and both stable preview aliases; do not report a successful deployment before confirmation.

Brand is an optional text field on individual product forms, not a separate brand directory. The export snapshot includes it when enabled; bulk draft import has not been extended with the brand field.
