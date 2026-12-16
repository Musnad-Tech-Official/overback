# مراجعة مسارات التشغيل — 2026-12-16

Baseline: `a25ee7a8683ee5cfd45ea9b61dc21ed32f388b19`. User reports the production mobile dashboard remains complex and visually inconsistent. Compact records are only an interim improvement, not acceptance of the design.

## Verified gaps
- Vercel production configuration audit: product lifecycle, category management, option builder, product summary, price matrix, option lifecycle, catalog transfer, manual orders, order display, dispatch, finance posting/activation and finance draft setup flags are absent. Customer phone signup/auth, product information, variant presentation, home sections v2, browse v3 and search v2 flags are absent. Existing POS, finance setup and checkout test flags are true. Missing flags are not evidence that corresponding database migrations or live integrations are qualified. Do not enable blindly.
- Navigation: shell and workspace navigation maintain separate link lists. The global command/side menu previously missed home sections, store pages, staff applications and owner privacy requests although module routes existed. Align route visibility with the existing server role/feature gates; do not relax authorization.
- Catalog: list tabs expose products, variants and prices as independent workflows; product editor/detail screens cross-link to them. Product readiness spans category, option, region price and inventory. Production legacy fallback hides advanced editor. Need product-centric workspace with one coherent draft, simple-product happy path, optional advanced variants, regional price defaults/overrides, media, stock readiness and clear publish blockers. No fake readiness or automatic overwrite of historical prices.
- Payments: creating a customer transfer destination, creating its ledger account, linking and activating are separate workflows. Design a guided setup with matching account selection/creation, clear actual readiness, and direct return to original context. Preserve owner-only activation, currency/type matching, permanent association and exact ledger rules.
- Orders: distinguish fulfillment, payment and delivery state; one contextual next action, separate history/details, payment review and inventory dispatch. Actual store pickup not implemented in audited contract. Do not equate pickup with free delivery.
- Inventory: separate daily operational tasks (receipt, count, dispatch) from inquiry screens; select product/supplier with searchable picker, preserve stock reservations, lot traceability, cost and exact decimal rules.
- Privacy: owner review/preflight exists; actual fulfillment is incomplete. Preserve statutory/financial history.
- Performance: defer secondary data after shell, no mass prefetch/duplicate client forms. Measure real authenticated navigation and mutations on mobile; isolated CI numbers are not production performance evidence.

## Delivery gates
1. Reconcile feature-to-route, API/RPC and migration dependencies against the hosted schema and both environments. Keep existing active production features working; separately approve consequential financial/checkout activation.
2. Specify realistic end-to-end workflows and expected UI at 320/390/1440 px, empty/error/loading/disabled/permission states, and state-preserving return links before implementation.
3. Implement each workflow using existing shadcn components and Lucide; tests must exercise successful and rejected operations, persisted data and app/dashboard parity, not only DOM layout. Avoid duplicate navigation and standalone generic CRUD for ordinary tasks.
4. Verify real browser screenshots and a non-destructive authenticated integration scenario. Stage same qualified commit with complete production configuration, smoke-test rendered pages before mapping live domains. No deployment in this audit.

First concrete fix: add missing enabled secondary routes to global navigation and search, with role/feature-gate regression tests; privacy request screen marked within settings. Further workflow redesign, hosted migration/feature qualification, pickup, erasure, and live authenticated acceptance remain open.
