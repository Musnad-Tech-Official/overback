# Stage 11C2 — verified transfer accounting (candidate)

- Only a verified transfer after independent manual receipt review posts debit 1110 (mapped active bank/wallet) and credit 2200 (customer advance). Proof upload, rejection and replay do not create a journal.
- The original amount and frozen checkout rate are retained. Foreign cash is measured as actual display amount × frozen rate, rounded to six YER decimals; the future delivery journal must allocate this advance consistently and explicitly reconcile pricing/rounding differences rather than assume the unrounded catalog base total.
- Review acquires 994116 before order/transfer rows, then 994115 for destination mapping. Missing/closed mappings fail the entire verification transaction. No public posting RPC; verified receipts immutable. Deferred constraint checks the linked control and advance lines.
- CI exercises actual customer quote/reserve/order/receipt and owner review for YER and SAR, atomic missing mapping failure and replay. No production fixture or cutover row. Cross-session cutover and destination/order lock ordering remain to be qualified before live enablement.
