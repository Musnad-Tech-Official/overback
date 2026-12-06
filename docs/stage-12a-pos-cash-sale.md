# Stage 12A — direct cash sale candidate

POS uses the existing sales role (owner/admin/sales), real region/currency/catalog pricing, and active same-currency cash drawer. Fresh quote and exact receipt confirmation required. Common accounting lock before stock rows, FEFO available stock excluding all active/converted online holds, cumulative moving-average cost, immutable sale and lot records, exact original currency and frozen FX, cash/revenue and COGS/inventory journal in one transaction. Exact request replay only. No anonymous or customer access, no fake customer, delivery, or credit/refund operation. Local clean-cutover rollback tests SAR sale, online hold protection, invalid drawer/amount, replay, inventory/cash reconciliation. No live migration. Next add deferred source completeness verification, receipt/read model, POS dashboard with barcode search and cash drawer selector, concurrency tests and phone/WhatsApp orders with explicit delivery recipient.

## 12B — receipt and independent source checks

Deferred sale, lot, journal and movement checks reconcile source identity, exact cash/revenue/COGS and FX, frozen quote and per-lot movements. Receipt and history reuse active order-manager roles and frozen display fields; no cost, balances or account identity. History is bounded to 20 rows plus one next-page sentinel. Stable UUID receipt reference, not a sequential tax invoice number. Rollback tests cover receipt access, amounts, pagination and orphan movement denial. UI/print, barcode, cross-session QA and formal invoice numbering remain.

## 12C — shared API and receipt dashboard

Strict Zod request/response checks, exact display totals with bigint, confirmed quote identity and replay ID, authorized server actions gated by OVERBACK_POS_ENABLED (off by default). Order navigation links to real receipt history and a separate print-friendly receipt. No fake data, no service role. Cashier cart, barcode, formal invoice numbering and concurrency remain. No live migration or deployment; CI required.

## 12D — cashier UI

Real catalog lookup (exact barcode or escaped name/SKU search), region/currency selection, bounded cart, quote confirmation, same-currency cash drawer, local persisted exact pending request before network, retry without new sale ID. Specific pre-post database rejection allows re-quote; unknown result stays blocked. Desktop scanner uses keyboard input, no camera. UI uses existing RTL components. Cross-tab simultaneous creation of distinct references is not fully serialized by localStorage; use one counter session per cashier until concurrency QA. No live enablement.

## 12D.1 — exclusive cashier session and concurrency

Web Locks API holds a user-scoped exclusive lock for the cashier page lifetime before localStorage recovery and posting. Other tabs fail closed and must close/reload; unsupported browsers fail closed (modern HTTPS browser required). Cross-device coordination remains server-side, not browser-local. Extended disposable accounting cutover CI fixture runs three independent PostgreSQL sessions: eight-unit sale, exact replay plus competing sale, and competing online hold; both contenders must visibly wait on advisory lock and reject oversell; assert one sale and original COD order, reconciled drawer/stock/ledger. This is a candidate pending CI. Actual enabled browser workflow, physical scanner and printer remain unverified.

## 11E — real authenticated COMMIT correction

12D.1 exposed a latent defect in the already-installed ledger: at real authenticated COMMIT, the deferred invoker trigger `assert_ledger_balance` cannot read private ledger tables after the posting definer function has returned. The earlier rollback fixtures reset role before flushing, masking this issue. The candidate patch changes six existing deferred accounting assertions to SECURITY DEFINER with empty fixed search path and explicit revocations; no checks, deferral, table grants, RLS, or existing applied migration files are altered. Delivery and POS assertions already use definer. Apply the separate 11E candidate in local test chains and in the real multi-session COMMIT test, with explicit privilege checks. CI must pass before considering a separate live migration. Error source: https://github.com/Musnad-Tech-Official/overback/pull/2#issuecomment-7463654725.

## 12D.2 — real browser lease regression

Extract the actual cashier Web Locks lease into a shared browser module with typed declaration, retain fail-closed policy and capture the lease per submitted request so a stale callback cannot remove another session's pending data. CI Chromium exercises same-user exclusion, independent user lock, unsupported-browser path, explicit/implicit release, local pending marker recovery and stale-lease invalidation. Test-only local server, external network blocked, no real/mocked business sale in application. Enabled full dashboard workflow and hardware remain separate QA; no live rollout.

## 12E.1 — manual delivery order backend

Separate candidate for staff-entered phone/WhatsApp COD orders. No fabricated auth user: explicit source, nullable customer/hold identity restricted by source constraint and null-safe hold/dispatch check, actual staff actor in private order event. Quote follows existing online pricing, regional FX, delivery fee and free stock; address reference is the manual order UUID (no customer_addresses row). Exact replay checks actor, channel, contact, lines and frozen quote under commercial lock. Atomic FEFO hold + existing pending order/lines/event; no physical deduction/revenue until standard dispatch/delivery. RLS excludes null ownership from customer reads. Local tests create/replay/conflict/customer denial/cancellation and reconcile stock/ledger. Shared API candidate and dashboard recognizes null ownership. Source-specific list and creation UI, manual transfer receipts, full manual dispatch/delivery and concurrency QA remain. No live changes; CI required.

## 12E.2 — staff manual order UI

Default-off OVERBACK_MANUAL_ORDERS_ENABLED route /orders/manual/new with verified staff, accounting and cash currency gate; real region/area/currency/catalog and barcode lookup, customer contact fields, bounded cart, server delivery quote and explicit confirmation. Separate same-user Web Lock and exact request replay. Full payload (including contact data) only in tab sessionStorage, opaque ID in localStorage; clear on confirmed success or precise post-lock rejection. Closed tab with lost payload can verify existing order by ID but must escalate unresolved reference rather than creating a duplicate. Staff order list opt-in source field and exact ID view keep old deployment query compatible. No transfer receipt flow yet. CI and enabled browser/full lifecycle QA required, no live rollout.

## 12E.3 — manual order full lifecycle regression

Local isolated test covers phone and WhatsApp SAR COD orders, real regional fee/FX, staff preparation/assignment, warehouse issue and exact replay, courier delivery and failure, exact cash collection and accountant settlement, failed delivery physical return and historical cost. Flush deferred constraints under authenticated roles, assert one net unit sold, drawer movement, separate delivery/product revenue, no residual custody or in-transit value, reconciled inventory ledger, correct journal counts and restricted completed contact visibility. Runs both rollback fixture and committed disposable post-POS-race database. This is a test candidate, not yet passed; no live operations.

## 12E.4 — staff manual transfer backend

Shared staff order core with optional bank/wallet destination, frozen regional/currency/payment snapshot, active linked finance account and same commercial lock, exact payment-method replay. Staff creator-only screenshot upload and receipt-presence/submit RPC, private existing image-only 2 MiB bucket, no broad receipt read/update/delete grant, same accountant verification and advance journal. Local policy/ledger fixture (no actual image bytes) tests missing proof, upload scope, replay, payment method conflict, sales/customer denial, accountant verification. Candidate; UI, actual storage upload bytes and full paid delivery QA remain. No live rollout.

## 12E.5 — manual transfer dashboard candidate

Optional bank/wallet destination in existing order form, separate resumable screenshot receipt route, same exact order replay and creator-only upload. Server validates JPEG/PNG/WebP signature and 2 MiB limit, immutable private path, recovery via presence check, separate accountant approval. Default-off separate transfer flag; no live upload or full UI QA yet. Next.js server action body limit must be reviewed before enabling 2 MiB uploads. CI required.

## 12E.6 — transfer availability and upload limit

Next.js server actions capped at 3 MiB including multipart overhead; application still rejects files above 2 MiB. Transfer option hidden until its flag is enabled; cash currency availability independent from transfer currencies; server filters payment destinations to active region/currency and active linked finance account. No direct finance table grants. Known safe destination errors release pending request; recovery links to actual order rather than guessing its method. Local fixture checks linked/unlinked and customer denial. Actual Storage bytes and enabled dashboard workflow remain unverified. Config reference: https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions.
