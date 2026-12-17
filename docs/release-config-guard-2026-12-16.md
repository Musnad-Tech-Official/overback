> تعليمات CircleCI أدناه تاريخية. اتبع [بوابات GitHub Actions](release-12.md) للتحقق الحالي. لا يُنفذ النشر تلقائيًا.

# R0 release guard — 2026-12-16

## Verified baseline (read-only)
- Candidate `de52e4e9c5c01c6223dd86762d2e58e1c600ccd6`, draft PR #13, base feat/03-auth-rbac. GitHub Actions push run 49806891578 completed successfully: qualification and both disposable SQL jobs. PR mergeable=false at inspection; do not merge parallel work.
- Production dashboard dpl_GDudjtMWmcLLzTpGX58QY1hNidXN, source c61e263f5c0ba44dd6f0a4218d9a7badaec27428. Web dpl_83v2oGcxW7DbwpBKDfWqTuAyCjhW, source SHA unverified. Both READY; neither is proven to be the candidate. Do not promote.
- Both Vercel projects list the two correct public connection variable names for production and preview. Key values not decrypted; no backend or environment writes.
- Production and preview key-name sets match per project in the returned visible metadata; this is not value parity. Current missing feature keys below; a missing key does not establish runtime state on historical deployments or justify enabling it.

## First guard
Both checked-in Vercel build commands require release-preflight.mjs before the application build. The guard requires each app's own hosted Supabase HTTPS origin and a publishable-key-shaped value, rejecting missing configuration, secret keys and the isolated QA fixture. It prints names/errors only. CI checks it without live credentials; isolated browser builds remain unchanged. The origin rule deliberately supports hosted *.supabase.co project refs; review explicitly before introducing custom domains. This is a format gate, not proof of connectivity, key/project correspondence, roles, flags, or readiness. Confirm effective Vercel build settings and a staged build before release.

## Initial missing-feature register (not activation authorization)
All keys below absent from the visible production/preview metadata at inspection. Dashboard keys have OVERBACK_ prefix; web keys have EXPO_PUBLIC_OVERBACK_ prefix. Status: blocked pending qualification; do not turn on globally.

| Feature | Dashboard suffix | Web suffix | Area | Required acceptance |
|---|---|---|---|---|
| Product lifecycle | PRODUCT_LIFECYCLE_ENABLED | — | /catalog/products/[id] | owner/catalog role; archive/restore/delete guards; order history retained |
| Category management | CATEGORY_MANAGEMENT_ENABLED | — | /catalog | role checks and linked-category deletion |
| Option builder | PRODUCT_OPTION_BUILDER_ENABLED, OPTION_LIFECYCLE_ENABLED, CUSTOM_OPTIONS_ENABLED | CUSTOM_OPTIONS_ENABLED | catalog/product | duplicate prevention, legacy options, lifecycle, exact SQL contract |
| Price matrix | PRODUCT_PRICE_MATRIX_ENABLED, PRODUCT_SUMMARY_ENABLED | PRODUCT_INFORMATION_ENABLED | catalog/product | region/currency, publishing readiness, historical prices |
| Catalog transfer | CATALOG_TRANSFER_ENABLED | — | /catalog/transfer | import/export authorization, preview and idempotency |
| Catalog presentation | SEARCH_V2_ENABLED, VARIANT_PRESENTATION_ENABLED, HOME_SECTIONS_V2_ENABLED | VARIANT_PRESENTATION_ENABLED, HOME_SECTIONS_V2_ENABLED, SEARCH_V2_ENABLED, BROWSE_V3_ENABLED, HOME_SIGNALS_ENABLED | storefront/catalog | coherent paired rollout, real regional data, pagination and browsing QA |
| Manual orders | MANUAL_ORDERS_ENABLED, ORDER_DISPLAY_ENABLED | — | /orders | quote/stock/payment/state contracts, role and receipt checks |
| Dispatch | DISPATCH_TEST_ENABLED | — | /inventory/dispatch | isolated delivery, failure, idempotency and stock checks |
| Finance | FINANCE_POSTING_ENABLED, ACCOUNTING_ACTIVATION_ENABLED, FINANCE_DRAFT_SETUP_ENABLED | — | /payments | actual owner-approved setup and balances; ledger and reconciliation; never activate as a cosmetic fix |
| Workspace contracts | WORKSPACE_CONTRACTS_ENABLED | — | dashboard | role/RPC mapping, authenticated and forbidden cases |
| Phone | — | PHONE_SIGNUP_ENABLED, PHONE_AUTH_ENABLED, PHONE_RECOVERY_ENABLED | authentication | provider delivery in Yemen, verified ownership, rate limits, recovery |
| Receipt correction | RECEIPT_HASH_ENABLED, TRANSFER_CORRECTION_ENABLED | — | payments | hash dependency, private media, exact transition and correction rules |
| Multi-transfer and history | — | MULTI_TRANSFER_ENABLED, ORDER_HISTORICAL_MEDIA_ENABLED | checkout/orders | applied SQL, receipt storage/retention, duplicate and authorization checks |

Next R0: enumerate remaining source flags and exact RPC/migration dependencies, compare non-secret flag values with a reviewed release manifest, provision isolated staging with separate backend, verify exact commit and authenticated/unauthenticated smoke, document paired alias promotion and rollback. Existing legacy CircleCI preview shell is not a production deployment pipeline. No production deployment or changes to finance/phone/checkout permissions are authorized by this commit.
