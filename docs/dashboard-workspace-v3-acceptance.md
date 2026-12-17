> تعليمات CircleCI أدناه تاريخية. اتبع [بوابات GitHub Actions](release-12.md) للتحقق الحالي. لا يُنفذ النشر تلقائيًا.

# Dashboard workspace V3 — approved direction and continuation
Approved 2026-12-15 in chat. Base PR #2 head 6f2486be6f9ea63597f74b0e6a4bfd49d05439ac. Work in feat/dashboard-workspace-v3-redesign, not the deployment branch. No publication without user instruction.
 
## Design contract
- Preserve existing Overback brand (#673DE6, #D6F75B, #201B32, #F8FAF7), Tajawal, Arabic RTL, light/dark, existing logo assets.
- shadcn/ui registry components first: reuse checked-in Sidebar, Collapsible, Sheet, Command, Breadcrumb, Button, Card, Table, Dialog, AlertDialog, DropdownMenu, Tabs, Input, Select, NativeSelect, Skeleton and Sonner; Lucide icons only. Adapt for RTL, accessibility, pending state and native form behavior; no parallel widget library.
- Desktop: compact right sidebar grouped by workspaces; one group expanded at a time, current destination highlighted; topbar with page title, command search, tasks and account. Mobile: permission-specific bottom tabs and drawer. Preserve authorized links and feature gates.
- Overview: compact linked metric cards, actionable current task cards, quick actions, sales chart, latest orders, readiness details on demand. Real authorized queries only, currency-separated totals, no fictional data. No fake metrics or claims about measured latency.
- Each workspace: consistent heading and tools, compact responsive records, specific details/actions, contextual empty/error/loading states. Product editor has core fields, media, optional attributes/variants, regional prices and availability. POS/manual order have product picker, basket and payment. Inventory count/damage/receipt use explicit quantities and review. Financial records require guarded posting/reversal, not direct deletion. Content uses visual media preview. Avoid technical identifiers in primary workflows, generate safe codes where supported.
- Preserve role restrictions, backend validation, historical snapshots, transactional stock/financial rules and feature flags. Complete missing CRUD safely, test store app synchronization, measure authenticated performance before/after.
 
## Candidate work saved
19ec98b: StoreOverview uses existing shadcn Card/CardContent/Button for metric cards, full-width task cards and responsive quick actions; original authorized query logic unchanged.
fab2fcb: AdminShell uses existing shadcn SidebarMenuSub/SubItem/SubButton; one expanded area at a time, no repeated header breadcrumb text.
88df8f1: scoped RTL submenu and desktop search label/shortcut styles.
No dependencies, SQL, permissions, deployment or production data changed. Build, browser, authenticated acceptance and performance not run. Visual parity with the chat preview has not been established. Existing route map still needs detailed coverage review.
 
## Next work
1. Verify candidate build and shell/overview responsive visual and functional behavior; finish workspace navigation coverage without adding unauthorized or disabled routes.
2. Catalog: products, categories, attributes/choices, variants, prices, labels, bulk prices, transfer, product details; close missing safe actions and integrated storefront tests.
3. Inventory and purchases: balances, suppliers and details, receipts and details, lots, movements/report, count, damage, alerts, reconciliation, plans/details, dispatch.
4. Orders/manual order/POS/receipts/returns and policies; delivery/courier; payment review and financial accounts, trial balance, collections, opening, supplier accounts, failed refunds.
5. Content/sections/information/promotions/reviews/support/privacy, staff/access/applications/account, reports/auth and full integration.
6. Batch CI and deployment only when approved; verify exact SHA and both browser suites, SQL, deployment report, authenticated acceptance and measured performance.

## Catalog candidate — 2026-12-15
- e2af953: direct product edit and copy source reads run in the same Promise.all as independent lookup reads; retain existing RLS, errors and no-list editor behavior. Search/filter forms retain code-search mode and workspace return context. Hide transfer tool when disabled. No database or API changes.
- 7cfef6f: product creation step summary and review use the existing shadcn Card, CardHeader, CardContent, Badge and Button; clear stale step error when returning; confirm dirty cancel callback. Preserve wizard validation and draft/publish workflow.
- 5c83b91: product details expose direct shadcn buttons for data/photos, options and regional prices, with anchor fallback when the matrix is unavailable. Existing protected lifecycle actions unchanged.
- Next: verify TypeScript/build and browser QA of add/edit/copy, search/filter context, variant/pricing, labels, bulk/transfer and storefront propagation; continue catalog list UX and safe actions before inventory. No CI/deployment run in this batch, no measured improvement or live acceptance claimed.

## Catalog tools candidate — 2026-12-15
- 6c954b9: import workflow uses existing shadcn Card, Badge, Input, Textarea, Checkbox, Button; clears previous payload before new file reads; version guard rejects stale async reads when replacing file, typing or clearing; prevents submit while reading/invalid/unconfirmed; memoizes parsing. Existing import schema, server action, draft-only semantics unchanged.
- 5301d43: bulk price editor adds local product/SKU search, retains all rows/values in form, displays visible/changed counts, explicit positive integer validation and unsaved browser-exit warning. All page changes remain included even when filtered; existing expected-price atomic action unchanged.
- e13f2c3: barcode print controls use shadcn Card/Badge/Button/NativeSelect/Input and copy +/- controls; unchanged Code 128 encoder, physical barcode size and print-only sheet.
- 4297faf: retain explicit by=code during debounced search, consistent with preserved query fields.
- Still unqualified: build/typecheck, browser regressions (file replacement/clear, bulk filtered edits, barcode printing and exact-code search), visual parity, storefront integration. No tests, migrations or publication in this batch. Next inventory workspace and remaining catalog acceptance; continue isolated branch and preserve existing deployment head.

## Inventory and purchasing candidate — 2026-12-15
- 835eb66: inventory balances use shared shadcn cards for explicitly page-scoped counts, unavailable availability remains unknown, direct per-variant actions for lots/count, movement history and receipt; supplier edit fetch uses validated ID independently of list pagination, displays missing record notice. Existing role and RLS constraints unchanged.
- 7b7d2a3: count/damage form uses Card, Badge, Notice and Button for current balance and calculated result; blocks invalid submit; preserves expected quantity, request ID and existing guarded action.
- 07a1de1: shared receipt/plan line accepts Arabic and Persian digits and Arabic decimal separator; inline errors for invalid quantity or cost; shadcn total card; existing BigInt accounting and bounds unchanged.
- 099397e: supplier detail direct edit link; 509ca5a and e968c11: receipt and purchase-plan submission guards mirror existing readiness conditions.
- Still pending: alerts, reconciliation, purchase plan details and receipt details review; browser/TypeScript/build, authenticated inventory and storefront propagation acceptance and measured latency. No new SQL, no production mutations, no publication.

## Inventory alerts, reconciliation and purchase details — 2026-12-15
- d5e3375: alert summaries explicitly scoped to current page, shadcn Card and Button, active navigation aria-current, direct balance/lot/receipt links, threshold editor current values. Threshold mutation and concurrency guards unchanged.
- 259f905: reconciliation page summary and direct lot/count and balance investigation links; decimal zero comparison recognizes 0.0 as well as 0. No automatic repair or mutation.
- 80d8f24: receipt detail uses shared ResponsiveRecords for supplier returns, independent returns pagination included in Suspense key, anchor navigation and original cost emphasis. Existing financial return safeguards unchanged.
- a794ff5: purchase order details use shadcn cards and responsive records for requested/received/remaining quantities and original/current approved costs; existing approval, partial receipt, closure and cost revision actions unchanged.
- 5262b5d: purchase history separates original and received totals, state and quick links to receipt and revision records.
- Remaining inventory acceptance: dispatch, movement report and lookup usability review; real authenticated operations and integration, visual parity, typecheck/build and browser regression. No production mutations or deployment. Next orders and POS after inventory outstanding review.

## Inventory completion candidate and sales start — 2026-12-15
- e774759: receipt lookup cancels in-flight requests and clears stale results when search text/field changes; shadcn result buttons select directly, existing select and explicit bounded search retained. No API changes.
- c7c9d58: dispatch queue streamed under Suspense, shadcn Card/Badge and shared responsive records for order lines, shared bounded pagination; existing dispatch/return confirmations, feature gate and mutations unchanged.
- 6ed9e42, 9ac52e1: movement report quick Aden date ranges, page-scoped directional counts, signed quantity badges, exact integer comparisons with BigInt constructor; export scope unchanged.
- acea377: orders list quick status links retaining search, page-scoped metrics and payment method column, existing order transition safeguards unchanged.
- 97b12a4: POS receipt history streamed with page-scoped counts and currency-separated exact totals; feature gate retained.
- Inventory presentation pass now covers the planned screens; acceptance remains pending. Continue order details/actions, manual orders, POS new sale and receipt, then returns/exchanges. No CI, browser or authenticated integration checks run; no measured performance or pixel parity established, no deploy, no database modifications.

## Orders and POS presentation pass — 2026-12-15
- 1125db4: shared SaleBasket/SaleSearchResults shadcn cards/buttons/badges show quantities already selected, quantity cap and direct line removal. Same callback adjusts totals and invalidates quote.
- c60921a: cashier selects a supported default currency, confirms before clearing a nonempty basket for region/currency changes, selects a single eligible cash drawer after verified quote, resets search after success and emphasizes verified amount. Existing session lease, pending-reference recovery and server stock/accounting validation retained.
- 1299068: manual orders guard context changes, show destination loading state, select a sole transfer destination, reset search after success and structure verified quote total and delivery costs. Existing recovery and guarded mutations retained.
- 3563192, e6c217f: cashier/manual settings reads run under Suspense after shell; configuration and role checks unchanged.
- 4fccd16: manual receipt upload uses shadcn cards and matching 2 MiB/type client validation; server signature/size/type checks still authoritative.
- 4b4fb16: order detail section shortcuts and verified total emphasis.
- 3687e39: POS receipt uses shared shadcn table primitives, structured return status card, preserves existing return forms and print-only behavior.
- Next: customer returns/exchanges/policies, POS return workflow review, finance and payments. All source changes still require build/typecheck/browser, print and authenticated acceptance. No production database changes, no publication, no measured speed or visual parity claimed.

## Returns, exchanges and failed refunds candidate — 2026-12-15
- 8c419bf: returns list uses page-scoped shadcn status cards, structured refund totals and role/state-specific confirmation text. New return uses order number where available and responsive product records. Exchange and policy pagination use bounded shared controls. Failed policy-target loading disables submission. Existing mutation and role guards retained.
- 05bcf79: return policy form requires a target and fresh explicit confirmation after editing allowed/days/delivery fields; existing expected updated_at and guarded server action unchanged.
- 2f3dec7: shared partial return quantities use shadcn Card/Badge/Button and Lucide controls with original bounds and field names.
- c5a74d6: failed prepaid refunds queue streams under Suspense; clearer original account/amount/status; cancellation and refund confirmation moved into shared operation dialogs. Existing actual payment confirmation and backend guards unchanged. Cancellation still uses order ID when not entered via a scoped link; replace with authorized order selection in finance follow-up, without expanding accountant access.
- Next: finance and payments, followed by delivery, content, support, staff and reports. No tests/build/browser/production mutations or deployment in this batch. Visual parity, end-to-end returns, partial POS return, exchange and refund acceptance remain unverified.

## Finance and accounting candidate — 2026-12-15
- 35f65eb: shared shadcn FinanceNavigation using existing WorkspaceNavigation, with feature gates for supplier settlements, failed refunds and returns. Applied across transfer review/destinations, accounts, account details, collections, trial balance, opening and suppliers (8265a00..5125fdc).
- a556fb3: collection queue uses Suspense after shell; preserves settled/unsettled filter; shadcn cards, status and operation dialog; sole matching cash drawer preselected, actual received amount and confirmation still required. Existing actions unchanged.
- b110150: finance subaccount list uses responsive shared records and bounded pagination; opening preview and account creation headings clarified.
- c665bb7: transfer review page summary/status/amount cards, direct order lookup ignores status filter, missing edited destination notice and bounded pagination; receipt hash/correction, verification and rejection safeguards unchanged.
- 9053ae5: trial balance streams under Suspense, uses shared responsive records and shadcn totals, preserves exact BigInt ledger arithmetic, debit/credit checks and report caveats.
- Remaining finance work: detailed account balances/linking, opening proposal forms, supplier statements and settlement UX; authorized order selection for prepaid cancellation; failed refund page navigation consistency. Then delivery, marketing, service, staff and reports.
- No build, CI, browser, authenticated financial acceptance, production mutations or deployment. Visual parity and latency improvements not measured.

## Finance detail presentation pass — 2026-12-15
- b42c789: account balance and destination-link screens stream under Suspense, use shared responsive records, status badges and independent bounded pagination; preserve original amounts, opening guards, permanent linking and owner-only lifecycle.
- 52b9cd5: opening proposals and readiness use shared shadcn cards/badges, responsive snapshot records, clear account entry headings, and bounded pagination. No changes to opening approval/posting/activation or accounting arithmetic.
- 4ef2626: supplier accounts and statements use shared responsive records, status and debt summary, navigation and separate funding/statement pagination; owner-only payment action unchanged.
- 4de6c23, 3b10f36: replace raw prepaid cancellation order ID entry with selection from existing authorized verified transfer review; scoped verified lookup and confirmation dialog. Finance navigation added to failed refunds. Verified transfers are candidates, NOT a prevalidated list of cancellable orders; existing backend exclusively checks dispatch, hold, payment and ledger eligibility at mutation time. No expanded RLS or new RPC/migration.
- Finance presentation pass now covers all planned screens. Remaining: actual authenticated financial acceptance and dedicated eligible-order read model if needed, build/typecheck/CI/browser, visual parity and measured performance. Next delivery and courier, marketing/content, support and customers, staff/settings and reports. No production data change or publication.

## Delivery and courier candidate — 2026-12-15
- 4f486d2: courier workspace reuses shadcn Card/Header/Title/Description/Content and Badge for task and custody summaries, task status, address and safe phone link. Existing desktop and bottom tabs (all/tasks/history/cash), courier-only access, own assigned order queries, payment and delivery mutation guards preserved. Suspense key includes operation feedback and bounded shared PagePagination replaces custom paging.
- b0f6203: delivery coverage can be filtered by pricing region, region filter retained during status navigation/search, new delivery area uses selected region, regional list has direct coverage link. Delivery records show pricing region and free-delivery label for zero fees; entry instructions distinguish delivery fee from region price. Existing immutable region relation, snapshots, validation and guarded visibility operations unchanged.
- d4ebfdb: courier refresh uses shared shadcn Spinner and Lucide icon, with existing pending protection.
- Gap: no pickup fulfillment contract found in inspected packages/api/index.ts, packages/validation/index.ts, docs/requirements.md or docs/status.md. Store pickup remains an explicit unimplemented requirement, not equivalent to free delivery. Need dedicated checkout fulfillment choice and location configuration, order state and staff handover, fee/quote/hold/financial rules and app/dashboard parity, migrations and authenticated acceptance. Do not expose a mock pickup setting or treat courier delivery as pickup.
- Delivery presentation pass is candidate-only; verify courier tabs, phone, real assignment/dispatch/failure/return/collection and region-fee propagation to checkout. Next marketing and content, support/customers, staff/settings and reports, then close actual pickup and integration gaps and qualify the candidate. No CI/build/browser, production mutation or publication; speed and visual parity not measured.

## Marketing, content and reviews candidate — 2026-12-15
- dcf6d60: MarketingNavigation reuses WorkspaceNavigation and preserves admin-only links and feature gates; specialist content users retain banner-only navigation.
- d2cf7bf, 1960c32: banner editor renders only the selected destination fields, required product/category selection, visual shadcn banner cards preserve image aspect ratio, publication status and schedules, shared pagination and existing guarded inactive-delete/state actions. No changes to banner storage or storefront read contract. Existing bounded target lists (1000) still require searchable remote selection for very large catalogs.
- 9ffb708: eight homepage section slots use responsive shadcn selection controls with status badges; settings data loaded under Suspense after shell; preserves source modes, slot revision, region, scheduling and guarded removal.
- 0041d64: store info pages use unified navigation, publication state and Lucide order controls; load content/preferences under Suspense. Draft vs published revision, public contacts and publication actions unchanged.
- 8a5831f: campaigns show discount value, timing and approval status in shadcn cards, confirmation dialogs for preview/live approval, simulator in operation dialog, bounded pagination and preserved filters. Existing automatic code generation and backend snapshots remain.
- 3cbc063: reviews use rating stars, moderation status and shared confirmation dialog; existing versioned moderation decision unchanged.
- Next support/customer service, staff and settings, reports, integrated acceptance and actual missing pickup flow. No build/typecheck/CI/browser, no publish, no production writes. Verify banner destination switching, publish/delete and store rendering, section ordering, info draft/publish, actual coupon checkout and moderation on the app; no visual parity or measured speed claim.

## Support, staff and personal settings candidate — 2026-12-15
- 9cb2ccc: shared shadcn ticket cards and RTL conversation layout, attachment link, reply and guarded closure; list state/page retained on opening ticket, admin-only marketing navigation and order link unchanged. No real-time delivery or reopening added.
- 5d2b525: staff directory and audit trail use shared ResponsiveRecords, status badges and count cards; owner-only directory/mutations, protected owner membership and existing audit retained.
- 57b9ef5: pending staff applications loaded under Suspense; shared cards and review dialog retain identity review, role selection and accept/reject confirmation.
- 3225234: account erasure request queue streams under Suspense, clearly distinguishes review from deletion and marks associated orders/holds. Read-only preflight and owner-only review preserved. Actual erasure fulfillment remains separate and incomplete.
- c29115a: account security uses shared PasswordInput, operation dialogs and session list under Suspense, existing password change, other-session revocation and PWA/theme actions preserved.
- Remaining: reports and auth screens review, consistency cleanup, actual pickup flow, account erasure completion and integrated acceptance. No tests/build/deployment/production mutations; no verified pixel parity or measured latency.

## Reports and authentication candidate — 2026-12-15
- f7b9a4c: operations and financial reports use shared shadcn Card, PageToolbar, ResponsiveRecords and EmptyState; separate currencies and period ledger arithmetic, 90-day validation, CSV download scopes and authorization retained.
- e44de32: password recovery follows shared login style, separates request and code/password confirmation, preserves generic responses against enumeration and existing OTP/password actions.
- dc1c1ed, ecc8f5d, 351728f: registration, membership status and login share existing AuthMark, notices, pending actions and theme control; authentication and role guards unchanged.
- 959ca02: linked banner CTA required and defaults to existing suggested text, matching homeBannerSchema; no CTA submitted for no-link banner.
- Spot source review checked opening snapshot, transfer status, return status, dispatch and stock movement schema fields and existing integer/exact decimal semantics. This is not a compiler or runtime check.
- Next phase: qualify the accumulated candidate with actual TypeScript/build/tests (use a non-deploying check path; do not promote the branch without explicit authorization), fix resulting defects, audit duplicated controls/styles/role-specific navigation and complete end-to-end integration gaps. Store pickup and actual privacy erasure still unimplemented; authenticated acceptance and visual parity unverified. No CI, build or browser run in this batch, no production changes or deployment.

## Candidate qualification checkpoint — 2026-12-15
- ffcbd2d: added branch-filtered CircleCI workflow for full verify, isolated commerce SQL, dashboard and mobile browser QA. No deployment jobs, approval or Vercel context for this branch. Draft PR #13 targets feat/03-auth-rbac, remains unmerged. Initial run-ci label triggered verify and commerce-sql-qa; both reported failure, no failure-stage log available.
- e8cb0b1: added existing no-checkout bounded/redacted reporter jobs for PR #13, allowlisting only that additional PR in the existing reporter. No credential access in verification jobs. Retried run-ci; verify, SQL and both reporter jobs reported failure. GitHub returned no comments or log excerpts, so exact root cause remains unknown. Do not infer TypeScript or database defect from status alone. Failed run: https://app.circleci.com/workflow/e32fc983-43c1-41c1-b48f-c36c25957b7c . No authenticated CircleCI log access from current connector.
- ae87371, 42de28f, c1ddbe2: remove duplicate overview action dropdown, retain action cards, gate POS shortcut, skip empty task region for roles without tasks, clarify privacy request label. d900ab2: remove duplicate product edit shortcut and misleading price anchor when price matrix absent.
- Source checks confirmed existing catalog transfer feature gate matches AdminShell navigation, so it was retained. No build pass or runtime acceptance claimed. Parallel open PRs #6–12 target other branches; not merged or modified. Release branch remains at 6f2486be as checked. Need actual sanitized CI failure log (or authorized CircleCI session) to correct specific errors; reconcile parallel changes before promotion. Pickup and erasure gaps remain open. No publish, no production data changes.

## Automated qualification and visual follow-up — 2026-12-16
- Exact baseline `650a5cfeffe88dce4aa9d7bea440651d4aec7dfd`: all three GitHub Actions jobs passed, including full dashboard/mobile browser, POS lease and both SQL replays: https://github.com/Musnad-Tech-Official/overback/actions/runs/49791321188 . Local isolated catalog shell appeared in 425 ms while data was held; not a production speed measurement.
- Visual review of actual 1440px screenshot revealed command text and Ctrl K escaping its narrow trigger into adjacent notification/account controls. Follow-up sets desktop command width/flex bounds and clips only excess label text, uses approved 190px sidebar and compact desktop padding, preserves mobile touch targets. Added responsive header geometry and sidebar assertions across 320/390/768/1024/1440px. New candidate requires requalification.
- Store pickup and actual account erasure still require implementation, live integration/native acceptance and production visual/performance checks remain outstanding. No release branch change or deployment.

## Performance qualification follow-up — 2026-12-16
- `9c7f8c5` compact workspace, `345f10b` bounded recent-order projection and `b536bc4` streamed promotion workspace passed all three GitHub Actions jobs (49792944594, 49793794546, 49795201373). These remain isolated acceptance, not live latency measurements.
- Finance accounts follow-up moves authenticated shell, navigation and toolbar before account/preview/option data, skips setup-only currency/supplier reads when disabled, and adds a held finance RPC browser regression. All monetary and authorization boundaries retained. Requalification required.
