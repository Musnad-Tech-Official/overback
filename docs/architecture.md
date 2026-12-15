# Architecture
- apps/mobile: Expo Router universal storefront; responsive web.
- apps/dashboard: Next.js admin, POS and mobile-first courier views.
- packages/theme: shared tokens, not shared UI runtime.
- supabase: one backend and versioned migrations. RLS with explicit least-privilege grants; receipts private; staff roles not in user-editable metadata.
- Sensitive checkout, stock, money, and refunds: server-side atomic and idempotent operations, exact decimal values, historical snapshots.
- No demo business records. Each phase must include real integrations, focused tests, RTL, accessibility, loading/error/empty states. No deployment or EAS update until configured.
- Free-tier limits, SMTP/SMS delivery in Yemen, Cloudflare Next.js compatibility and regional accounting policies must be verified.

- Server state: TanStack Query v5 in Expo, stable keys, cancellation, native focus refresh and bounded retries. Zustand remains for local UI preferences/onboarding and guest shopping drafts only; authenticated cart/favorites must be account-owned in Supabase, with TanStack Query as server cache and explicit per-account offline intent/reconciliation. The existing persisted device-wide stores are legacy and are NOT the accepted authenticated architecture. Next.js server components continue server-side reads; do not cache private data globally.
- Shared workspace packages: types, validation (Zod), utils, api; no duplicated sensitive money calculations. Zod input and response validation supplements SQL RLS and constraints, not replaces them. Migrate legacy forms and checkout queries in subsequent refactor before further functionality.

- Acceptance authority: docs/requirements.md + project Google Docs + later explicit user decisions; see docs/release-acceptance-register.md. A candidate, disabled feature, proposal, or prior CI pass is never sufficient to close a requirement. No new per-change CI runs; finish integrated work then qualify exact SHA before publication.
