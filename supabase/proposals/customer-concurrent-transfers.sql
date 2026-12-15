-- Candidate only. Apply after qualification, not directly to hosted production.
-- Existing conversion routines already serialize per customer with lock 847201.
-- Keep one awaiting-proof order; permit up to three concurrently submitted transfers.
-- Exact source guard avoids overwriting unrelated accounting/security improvements.
do $migration$
declare signature text; definition text;
 old_guard text := $old$if exists(select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id where o.customer_id=actor and o.status='pending_confirmation' and t.status in ('awaiting_proof','submitted')) then raise exception 'pending_transfer_exists' using errcode='22023';end if;$old$;
 new_guard text := $new$if exists(select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id where o.customer_id=actor and o.status='pending_confirmation' and t.status='awaiting_proof') then raise exception 'pending_transfer_exists' using errcode='22023';end if;
  if (select count(*) from public.customer_orders o join public.order_transfers t on t.order_id=o.id where o.customer_id=actor and o.status='pending_confirmation' and t.status='submitted')>=3 then raise exception 'pending_transfer_limit' using errcode='22023';end if;$new$;
begin
 foreach signature in array array['overback_private.place_order(uuid,uuid)','overback_private.place_coupon_order(uuid,uuid)'] loop
  definition:=pg_get_functiondef(signature::regprocedure);
  if position('pg_advisory_xact_lock(hashtextextended(actor::text,847201))' in definition)=0 or
    (length(definition)-length(replace(definition,old_guard,'')))/length(old_guard)<>1 then
   raise exception 'unexpected checkout function definition: %',signature;
  end if;
  execute replace(definition,old_guard,new_guard);
 end loop;
end $migration$;
-- Existing verified_transfer_reference uniqueness and accounting transaction guards remain unchanged.
