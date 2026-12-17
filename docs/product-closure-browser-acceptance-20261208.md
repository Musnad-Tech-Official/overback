# Product closure — authenticated browser evidence and first remediation batch

Date: 2026-12-08. This is an acceptance register supplement, not a commercial release approval.

## Hosted observations (baseline 9b176c5cbc24ce3801c41d5e98ff565198afe382)

- Guest storefront: [51 browser steps](https://agent.tinyfish.ai/runs/7a789361-194c-430f-93a8-a23626f4ae62). Onboarding skip, product details, image enlargement, quantity calculation and guest add-to-cart observed. Search before region selection stops at the region prompt. Arabic search with a selected region was not tested.
- [Owner dashboard, 30 steps](https://agent.tinyfish.ai/runs/af1702a8-c66a-42f6-bc98-499fab691013): actual owner access, navigation, catalog, inventory, order list, accounts, employee and content pages. No row-level catalog visibility lifecycle or employee membership edit observed. Several finance pages and responsive breakpoints not tested. Browser summaries can mislabel controls; source and repeatable tests take precedence.
- [Signed-in customer, 121 steps](https://agent.tinyfish.ai/runs/67c7c596-b548-4321-977d-63ce647f46bb): five existing orders, account menu, support form and region prompt. Favorite count displayed without item; address section required region and no add action was observed in that state. Repeated navigation attempts may be automation limitations. Transfer recovery, address mutations, authenticated purchase, notification actions and Arabic search not qualified.
- [Payment management, 15 steps](https://agent.tinyfish.ai/runs/db7a8b36-0aa5-4ee8-8bef-ccc28ded1b92): two inactive destinations, logos present, unlinked Karimi destination, separate finance link page and create/edit forms. No delete or archive UI. Link/activation submission not attempted. Independent owner browser session worked; customer session needs a new verification if used. Do not copy browser session secrets, personal identifiers or bank numbers into reports.
- Database audit identified `pending_transfer_exists` and `active_destination_requires_account`. These are business safeguards, not reasons to bypass accounting rules. Hosted accounting cutover enabled for the demonstration; commercial opening approval is not established.

## Current candidate scope

Preserve six prior unqualified customer/account improvements and their browser fixture. Added:
- Destination activation prerequisite error messages, retain edit target on server rejection, guided inactive creation and direct navigation to finance linking.
- Checkout error recovery for pending transfer, unavailable destination, missing hold and payment conflict; review-orders action and explicit refresh before resubmission. Uncertain failures retain conservative guidance.
- Confirmed compare-and-set visibility action for product, category, variant. This is active/inactive, not a separate archive or hard delete. Existing staff authorization and RLS are retained.
- Employee row opens the existing membership form with selected email, role and state; owner excluded.
- Isolated browser acceptance scenarios for pending transfer rejection (no order created), activation prerequisites, reversible catalog visibility and employee edit. Existing mocks are not hosted business-data verification.

## Deletion design guardrails (verified hosted foreign keys)

- Categories: products, banners and private return policies.
- Products: variants, banners, private reviews and return policies.
- Variants: prices, customer order lines, stock balances, lots, movements, reorder settings, stock issue lines, partial returns, POS sale lots, purchase plan lines.
- Payment destinations: order transfers and permanent finance links (both ON DELETE RESTRICT).

Before hard deletion, inspect non-FK references such as shopping-state JSON and checkout quotes; validate active-state and historical constraints, authorization, concurrency and audit, then test unused and referenced rows separately in isolated SQL. Never delete posted accounting, order or stock history. Existing inactive entries and their linked accounts were not modified. No RLS weakening or hosted schema changes in this candidate.

## Outstanding acceptance

1. Complete lifecycle coverage including safe unused-record deletion, archive/restoration where justified, financial account lifecycle, suppliers, delivery zones and content; no cascade deletion of commercial history.
2. Integrated purchase with selected region, address, saved cart and favorites, transfer recovery and receipts, cancellation/refunds, role checks; cross-device and live staging with explicitly designated test data.
3. Inventory, purchases, POS, courier, finance/reports; complete staff role navigation.
4. Dashboard and storefront redesign, accessibility, measured performance and mobile widths.
5. Remaining features, push/OTA/native qualification, backup/security and release gate.

Candidate must pass GitHub Actions and preview deployment gate before marking any code qualified. No final APK, production merge, or commercial launch authorized by this register.
