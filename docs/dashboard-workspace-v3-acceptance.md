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
