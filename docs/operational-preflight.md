# Operational preflight — 2026-12-07

Authorized read-only hosted inspection: 23 inventory balance rows, 3 suppliers; zero financial subaccounts, destination links, opening proposals/postings, ledger journals, current exchange rates, payment destinations, orders and accounting cutovers. Counts do not establish real physical stock or any opening balance. The installed accounting readiness RPC exists; customer checkout readiness and courier workspace RPCs were not found.

## Ordered gates

1. Qualify and apply only approved additive RPC/schema changes using exact migration history and isolated tests; do not replay installed integration.
2. Owner provides verified account identities, enabled currencies, actual cash and supplier balances, opening exchange rates, inventory valuation evidence, funding/equity and payment destinations. No synthetic financial figures in live DB.
3. Enable setup only in approved environment. Enter account identities, verify active currency/supplier coverage and record actual balances through opening proposal workflow. Review and post separately as owner, based on evidence.
4. Link verified payment destinations and transition eligible accounts; use actual readiness blockers. Owner explicitly approves cutover only when all checks pass.
5. Qualify isolated customer checkout, COD and transfer proof/review, sales preparation, inventory dispatch, courier delivery/failure, collections, reconciliation and returns. Verify no duplicates, correct ledger and stock. Only then consider commercial enablement.
6. Keep customer checkout, dispatch, posting and activation flags off until corresponding approvals. No default-on behavior introduced here.

Dashboard now shares the blocker labels and shows a linked remediation list; fallback unknown codes route to the opening screen. All account/role and financial mutation guards unchanged. Test candidate in CI before publication. SQL snapshot only reads aggregate counts/function signatures, does not expose financial amounts or personal data.
