# Architecture
- apps/mobile: Expo Router universal storefront; responsive web.
- apps/dashboard: Next.js admin, POS and mobile-first courier views.
- packages/theme: shared tokens, not shared UI runtime.
- supabase: one backend and versioned migrations. RLS with explicit least-privilege grants; receipts private; staff roles not in user-editable metadata.
- Sensitive checkout, stock, money, and refunds: server-side atomic and idempotent operations, exact decimal values, historical snapshots.
- No demo business records. Each phase must include real integrations, focused tests, RTL, accessibility, loading/error/empty states. No deployment or EAS update until configured.
- Free-tier limits, SMTP/SMS delivery in Yemen, Cloudflare Next.js compatibility and regional accounting policies must be verified.
