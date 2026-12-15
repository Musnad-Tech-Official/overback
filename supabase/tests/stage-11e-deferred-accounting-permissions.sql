-- Verify the permission boundary without weakening private-table RLS/grants.
do $$declare n text;f oid;begin
 foreach n in array array['assert_ledger_balance','assert_opening_subledger','assert_receipt_accounting','assert_transfer_accounting','assert_shipment_accounting','assert_courier_settlement_accounting','assert_delivery_accounting'] loop
  select p.oid into strict f from pg_catalog.pg_proc p join pg_catalog.pg_namespace ns on ns.oid=p.pronamespace
  where ns.nspname='overback_private' and p.proname=n and p.pronargs=0
   and p.prorettype='pg_catalog.trigger'::regtype and p.prosecdef
   and ('search_path=""'=any(p.proconfig) or 'search_path='=any(p.proconfig));
  if has_function_privilege('authenticated',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') then raise exception 'deferred accounting trigger directly exposed: %',n;end if;
 end loop;
 if has_table_privilege('authenticated','overback_private.ledger_journals','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','overback_private.ledger_lines','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','overback_private.finance_subledger_lines','SELECT,INSERT,UPDATE,DELETE') then raise exception 'private accounting table exposed';end if;
end$$;
