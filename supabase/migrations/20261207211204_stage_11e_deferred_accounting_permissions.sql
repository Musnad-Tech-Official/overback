-- Stage 11E candidate: deferred triggers run at transaction end, outside the
-- SECURITY DEFINER posting RPC, under the transaction's authenticated role.
-- Preserve the exact checks and deferred timing; grant no table or RPC access.
-- All six existing functions are fully qualified, fixed-search-path trigger
-- functions, contain no dynamic SQL, and are owned by the trusted schema owner.
alter function overback_private.assert_ledger_balance() security definer;
alter function overback_private.assert_ledger_balance() set search_path='';
revoke all on function overback_private.assert_ledger_balance() from public,anon,authenticated;
alter function overback_private.assert_opening_subledger() security definer;
alter function overback_private.assert_opening_subledger() set search_path='';
revoke all on function overback_private.assert_opening_subledger() from public,anon,authenticated;
alter function overback_private.assert_receipt_accounting() security definer;
alter function overback_private.assert_receipt_accounting() set search_path='';
revoke all on function overback_private.assert_receipt_accounting() from public,anon,authenticated;
alter function overback_private.assert_transfer_accounting() security definer;
alter function overback_private.assert_transfer_accounting() set search_path='';
revoke all on function overback_private.assert_transfer_accounting() from public,anon,authenticated;
alter function overback_private.assert_shipment_accounting() security definer;
alter function overback_private.assert_shipment_accounting() set search_path='';
revoke all on function overback_private.assert_shipment_accounting() from public,anon,authenticated;
alter function overback_private.assert_courier_settlement_accounting() security definer;
alter function overback_private.assert_courier_settlement_accounting() set search_path='';
revoke all on function overback_private.assert_courier_settlement_accounting() from public,anon,authenticated;
