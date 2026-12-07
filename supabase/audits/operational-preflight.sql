-- Administrative read-only snapshot. Run through authorized SQL console, never expose as public RPC.
select
 (select count(*) from overback_private.accounting_cutover) as cutovers,
 (select count(*) from overback_private.opening_postings) as opening_postings,
 (select count(*) from overback_private.opening_proposals) as opening_proposals,
 (select count(*) from overback_private.finance_subaccounts) as finance_subaccounts,
 (select count(*) from overback_private.finance_destination_links) as destination_links,
 (select count(*) from overback_private.ledger_journals) as journals,
 (select count(*) from public.current_exchange_rates) as exchange_rates,
 (select count(*) from public.payment_destinations) as payment_destinations,
 (select count(*) from public.customer_orders) as orders,
 (select count(*) from public.inventory_balances) as inventory_balances,
 (select count(*) from public.inventory_suppliers) as suppliers;

select n.nspname as schema,p.proname as function,pg_get_function_identity_arguments(p.oid) as args
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','overback_private')
and p.proname in ('overback_customer_checkout_ready','customer_checkout_ready','overback_courier_workspace_queue','courier_workspace_queue','overback_courier_workspace_summary','courier_workspace_summary','overback_accounting_readiness')
order by 1,2;
